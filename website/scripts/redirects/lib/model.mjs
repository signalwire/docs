/**
 * The redirect model: Fern rules plus implicit Fern behaviors, in first-match
 * order, with a Fern-faithful resolver (follow every hop, as a browser would)
 * and the flattened, host-agnostic outputs every emitter consumes.
 */
import {isExternal, matchRule, normalizePath, substitute, tokenize} from './rules.mjs';

/** @typedef {import('./rules.mjs').Rule} Rule */

const MAX_HOPS = 20;

/**
 * @param {object} opts
 * @param {Rule[]} opts.fernRules          parsed fern/redirects.yml, in order
 * @param {Set<string>} opts.live          live page paths
 * @param {object|null} opts.snapshot      data/fern-live.json
 * @param {{prefix:string,defaultSlug:string,otherSlugs:string[],displayName:string}[]} opts.aliases  versioned products
 * @param {string[]} opts.candidates       old URL candidates
 * @param {(path: string) => boolean} [opts.builtDoc]  true when website/docs has a page at this URL
 */
export function buildModel({fernRules, live, snapshot, aliases, candidates, builtDoc}) {
  const warnings = [];
  /** @type {Rule[]} */
  const rules = fernRules.map((r) => ({...r}));
  let next = rules.length;
  // Default-version aliases, enumerated: Fern serves `/docs/<product>/<default>/<rest>` (200)
  // for every unversioned page and section root, and nothing else under it.
  const landingSet = new Set(
    Object.entries(snapshot?.landings ?? {})
      .filter(([, res]) => res.status >= 300 && res.status < 400)
      .map(([p]) => p),
  );
  for (const a of aliases) {
    const versioned = (rest) => a.otherSlugs.some((v) => rest === `/${v}` || rest.startsWith(`/${v}/`));
    const rests = new Set(['']);
    for (const u of [...live, ...landingSet]) {
      if (!u.startsWith(a.prefix + '/')) continue;
      const rest = u.slice(a.prefix.length);
      if (!versioned(rest)) rests.add(rest);
    }
    for (const rest of [...rests].sort()) {
      rules.push({
        index: next++,
        line: 0,
        source: `${a.prefix}/${a.defaultSlug}${rest}`,
        destination: `${a.prefix}${rest}`,
        kind: 'exact',
        external: false,
        origin: 'implicit',
        implicit: 'default-version-alias',
        note: `Fern serves the default ${a.displayName} version (${a.defaultSlug}) with and without its version segment; the new site builds only the unversioned copy.`,
        status: 308,
      });
    }
  }
  // Pages Fern serves (200) that are not in the sitemap: valid destinations if content builds them.
  const unlisted = new Set();
  for (const group of ['landings', 'aliases']) {
    for (const [p, res] of Object.entries(snapshot?.[group] ?? {})) if (res.status === 200 && !live.has(p)) unlisted.add(p);
  }
  for (const p of unlisted) if (p.startsWith('/docs/browser-sdk/v4')) unlisted.delete(p); // aliases, redirected above

  if (snapshot?.landings) {
    for (const [p, res] of Object.entries(snapshot.landings)) {
      if (live.has(p)) continue;
      if (builtDoc?.(p)) {
        warnings.push(`landing ${p}: website/docs now has a page here, so Fern's landing redirect is not ported`);
        continue;
      }
      if (res.status >= 300 && res.status < 400 && res.location) {
        rules.push({
          index: next++,
          line: 0,
          source: p,
          destination: res.location.split('?')[0],
          kind: 'exact',
          external: isExternal(res.location),
          origin: 'implicit',
          implicit: 'landing',
          note: `Fern answers this section/product root with ${res.status} to its first page (live snapshot ${snapshot.capturedAt.slice(0, 10)}).`,
          status: res.status === 308 || res.status === 301 ? 308 : 307,
        });
      } else if (res.status === 200) {
        warnings.push(`${p}: Fern serves a page here (200) that is not in the sitemap; redirects that end here need content to build it`);
      }
    }
  } else {
    warnings.push('no live snapshot (scripts/redirects/data/fern-live.json): Fern landing redirects (section roots -> first page) are not generated');
  }

  const firstMatch = (path) => {
    for (const rule of rules) {
      const params = matchRule(rule, path);
      if (params) return {rule, params};
    }
    return null;
  };

  /**
   * Follow Fern's redirects for `path` the way a browser would, stopping at a
   * live page (the new site never lets a rule shadow a live page), an external
   * URL, a path no rule matches, or a cycle.
   */
  const resolve = (input) => {
    const start = normalizePath(input);
    if (live.has(start)) return {from: start, live: true, hops: [], to: start};
    const hops = [];
    const seen = new Set([start]);
    let cur = start;
    let cycle = false;
    for (;;) {
      if (hops.length && (live.has(cur) || unlisted.has(cur) || builtDoc?.(cur))) break;
      const m = firstMatch(cur);
      if (!m) break;
      const to = substitute(m.rule.destination, m.params);
      hops.push({rule: m.rule.index, to, status: m.rule.status});
      if (isExternal(to)) break;
      const n = normalizePath(to);
      if (seen.has(n) || hops.length >= MAX_HOPS) {
        cycle = true;
        break;
      }
      seen.add(n);
      cur = n;
    }
    const to = hops.length ? hops[hops.length - 1].to : start;
    const external = isExternal(to);
    return {
      from: start,
      live: false,
      hops,
      to,
      cycle,
      external,
      // Lands on a page the new site serves (or leaves the site).
      resolved:
        !cycle && (external || live.has(normalizePath(to)) || unlisted.has(normalizePath(to)) || Boolean(builtDoc?.(normalizePath(to)))),
      unlisted: unlisted.has(normalizePath(to)),
      // A temporary hop anywhere keeps the flattened redirect temporary.
      status: hops.some((h) => h.status === 307) ? 307 : 308,
    };
  };

  // ---------------------------------------------------------------------------
  // Pattern rules (param / wildcard) and their symbolic flattening.
  // ---------------------------------------------------------------------------

  /** Literal prefix of a pattern and whether it ends in a single trailing `/:x*`. */
  const tailShape = (pattern) => {
    const toks = tokenize(pattern);
    const last = toks[toks.length - 1];
    const lits = toks.slice(0, -1);
    if (!last?.star || lits.some((t) => t.lit === undefined)) return null;
    return {prefix: '/' + lits.map((t) => t.lit).join('/'), param: last.param};
  };

  const isUnder = (p, prefix) => p === prefix || p.startsWith(prefix + '/');

  /**
   * Derived rules for a slug-preserving wildcard W (`S/:x*` -> `D/:x*`): every
   * other rule R whose source lives under D is reached through W in two hops,
   * so it gets a one-hop twin under S, placed right before W.
   *   - exact R           -> concrete source S + rest (its value comes from resolve())
   *   - wildcard/param R  -> pattern S + rest(R) -> R.destination
   */
  const derivedFor = (w) => {
    const ws = tailShape(w.source);
    const wd = !w.external && tailShape(w.destination);
    if (!ws || !wd || ws.param !== wd.param) return {exact: [], patterns: []};
    const exact = [];
    const patterns = [];
    for (const r of rules) {
      if (r === w) continue;
      const rLit = r.kind === 'exact' ? r.source : r.source.split('/:')[0];
      if (!isUnder(rLit, wd.prefix)) continue;
      const rest = r.source.slice(wd.prefix.length);
      const derivedSource = ws.prefix + rest;
      if (r.kind === 'exact') exact.push(derivedSource);
      else patterns.push({...r, source: derivedSource, derivedFrom: [w.index, r.index], _re: undefined});
    }
    return {exact, patterns};
  };

  // Ordered pattern rules, with derived twins inserted before their parent.
  const patternRules = [];
  const derivedExactSources = new Set();
  for (const r of rules) {
    if (r.kind === 'exact') continue;
    const d = derivedFor(r);
    for (const p of d.exact) derivedExactSources.add(p);
    patternRules.push(...d.patterns, r);
  }

  // Flatten each pattern rule's destination template: if the template's
  // literal prefix itself is redirected by a (later or earlier) pattern rule
  // that catches everything under it, compose the two.
  const flattenTemplate = (rule) => {
    if (rule.external) return {template: rule.destination, composed: []};
    let template = rule.destination;
    const composed = [];
    for (let guard = 0; guard < MAX_HOPS; guard++) {
      const shape = tailShape(template);
      const probe = shape ? `${shape.prefix}/zz-generic-probe` : template.includes('/:') ? null : template;
      if (!probe) break;
      if (live.has(probe)) break;
      const m = firstMatch(probe);
      if (!m) break;
      if (!shape) {
        // Fixed destination: resolve concretely.
        const res = resolve(template);
        if (res.hops.length) composed.push(...res.hops.map((h) => h.rule));
        template = res.to;
        break;
      }
      // Generic child of the template prefix is caught by m.rule; compose only
      // when m.rule catches the whole subtree (a wildcard whose literal prefix
      // is an ancestor of, or equal to, our prefix).
      const ms = tailShape(m.rule.source);
      if (!ms || !isUnder(shape.prefix, ms.prefix)) break;
      const md = m.rule.external ? null : tailShape(m.rule.destination);
      const extra = shape.prefix.slice(ms.prefix.length);
      if (md && md.param === ms.param) template = `${md.prefix}${extra}/:${shape.param}*`;
      else template = m.rule.destination; // collapses the subtree to one page
      composed.push(m.rule.index);
    }
    return {template, composed};
  };

  const patterns = patternRules.map((r) => {
    const {template, composed} = flattenTemplate(r);
    return {rule: r, template, composed};
  });

  // ---------------------------------------------------------------------------
  // Concrete sources: every exact source we know, plus wildcard expansions.
  // ---------------------------------------------------------------------------

  const exactSources = new Map(); // path -> reason
  const addExact = (p, why) => {
    p = normalizePath(p);
    if (!exactSources.has(p)) exactSources.set(p, why);
  };
  for (const r of rules) if (r.kind === 'exact') addExact(r.source, r.origin === 'fern' ? 'rule' : r.implicit);
  for (const p of derivedExactSources) addExact(p, 'derived');
  // Zero-segment form of each wildcard (`/a/:x*` also matches `/a`).
  for (const r of rules) if (r.kind === 'wildcard') addExact(r.source.split('/:')[0], 'wildcard-root');

  // Expansion corpus for client-side redirects: old URL candidates, plus the
  // inverse image of live pages under each slug-preserving wildcard (a renamed
  // tree: every page under the new prefix existed, or is reachable, under the old).
  const expansions = new Map();
  const addExpansion = (p, why) => {
    p = normalizePath(p);
    if (!live.has(p) && !expansions.has(p) && !exactSources.has(p)) expansions.set(p, why);
  };
  for (const c of candidates) {
    const m = firstMatch(normalizePath(c));
    if (m && m.rule.kind !== 'exact') addExpansion(c, 'candidate');
  }
  for (const r of rules) {
    if (r.kind !== 'wildcard' || r.external) continue;
    const s = tailShape(r.source);
    const d = tailShape(r.destination);
    if (!s || !d || s.param !== d.param) continue;
    for (const u of live) if (u.startsWith(d.prefix + '/')) addExpansion(s.prefix + u.slice(d.prefix.length), 'mirror');
  }

  // Live pages that a pattern rule would capture: must be excluded explicitly
  // on the server, where rules run before static files.
  const shadowedLive = [];
  for (const u of live) {
    const m = firstMatch(u);
    if (m) shadowedLive.push({path: u, rule: m.rule.index, kind: m.rule.kind});
  }

  return {
    rules,
    patterns,
    exactSources,
    expansions,
    shadowedLive,
    warnings,
    unlisted,
    firstMatch,
    resolve,
    live,
  };
}
