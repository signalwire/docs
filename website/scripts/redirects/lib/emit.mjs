/**
 * Emitters: the flattened rule sets and the nginx maps built from them.
 * Everything is derived from the model (lib/model.mjs); nothing here decides
 * semantics.
 */
import {isExternal, tokenize} from './rules.mjs';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Compute the flattened rule sets the maps need.
 * @returns {{exact: {from:string,to:string,status:number,why:string}[],
 *            patterns: {source:string,template:string,status:number,rule:number,derivedFrom?:number[]}[],
 *            exclusions: string[], problems: object}}
 */
export function flatten(model) {
  const {resolve, live} = model;
  const problems = {shadowingExact: [], unresolved: [], cycles: []};

  const exact = [];
  for (const [from, why] of model.exactSources) {
    if (live.has(from)) {
      if (why === 'rule' || why === 'landing') problems.shadowingExact.push(from);
      continue;
    }
    const res = resolve(from);
    if (!res.hops.length) continue; // not redirected at all (e.g. a wildcard root that an earlier rule doesn't catch)
    if (res.cycle) {
      problems.cycles.push({from, hops: res.hops.map((h) => h.to)});
      continue;
    }
    if (!res.resolved) problems.unresolved.push({from, to: res.to, hops: res.hops.length, why});
    exact.push({from, to: res.to, status: res.status, hops: res.hops.length, why, resolved: res.resolved});
  }

  const seenPatterns = new Set();
  const patterns = model.patterns
    // A derived twin can coincide with an earlier rule; the earlier one already wins.
    .filter(({rule}) => !seenPatterns.has(rule.source) && seenPatterns.add(rule.source))
    .map(({rule, template, composed}) => ({
    source: rule.source,
    template,
    status: rule.status,
    rule: rule.index,
    ...(rule.derivedFrom ? {derivedFrom: rule.derivedFrom} : {}),
    ...(composed.length ? {composedWith: composed} : {}),
  }));

  // Live pages a pattern would capture get an explicit "no redirect" entry.
  const exclusions = model.shadowedLive.filter((s) => s.kind !== 'exact').map((s) => s.path);

  return {exact, patterns, exclusions, problems};
}

// -----------------------------------------------------------------------------
// nginx maps: one `from to;` per line, included by provisioning/nginx/nginx.conf
// -----------------------------------------------------------------------------

/**
 * PCRE for a Fern pattern. `:slug*` captures its leading slash, and only printable
 * ASCII: `$uri` is decoded and `return` doesn't re-encode, so a captured "%0d%0a"
 * would otherwise end up in the Location header.
 */
function nginxRegex(source) {
  let re = '^';
  for (const t of tokenize(source)) {
    if (t.lit !== undefined) re += '/' + escapeRe(t.lit);
    else re += t.star ? `(?<r_${t.param}>/[!-~]+)?` : `/(?<r_${t.param}>[!-.0-~]+)`;
  }
  return re + '$';
}

/** nginx expands `$` in map values; a literal `$` (131 live URLs end in one) is ${dollar}. */
const nginxLiteral = (s) => s.replace(/\$/g, '${dollar}');

function nginxValue(template, source) {
  if (isExternal(template)) return nginxLiteral(template);
  const params = new Set(tokenize(source).map((t) => t.param));
  return tokenize(template)
    .map((t) => {
      if (t.lit !== undefined) return '/' + nginxLiteral(t.lit);
      if (!params.has(t.param)) return `/:${t.param}${t.star ? '*' : ''}`;
      return t.star ? `$r_${t.param}` : `/$r_${t.param}`;
    })
    .join('');
}

const line = (from, to) => {
  for (const s of [from, to])
    if (/[\s;"'#]/.test(s)) throw new Error(`redirect "${from}" -> "${to}": character that needs quoting in an nginx map`);
  return `${from} ${to};`;
};

/** Exact entries, grouped: redirects.yml rules in file order under their comments, then the implied ones. */
function exactLines(entries, ruleBySource) {
  const L = [];
  const groups = [
    ['rule', 'fern/redirects.yml, in file order, chains flattened'],
    ['landing', 'Section and product roots without a page of their own: go to their first page'],
    ['default-version-alias', 'Browser SDK /v4/ URLs that VERSION_ALIAS below does not cover'],
    ['derived', 'Old prefixes whose new URL is redirected again: go straight to the final page'],
    ['wildcard-root', 'Wildcard rules, without a slug'],
  ];
  for (const [why, title] of groups) {
    const list = entries.filter((e) => e.why === why);
    if (!list.length) continue;
    L.push('', '# ' + '-'.repeat(76), `# ${title} (${list.length})`, '# ' + '-'.repeat(76));
    let group = null;
    for (const e of list) {
      const rule = why === 'rule' ? ruleBySource.get(e.from) : null;
      if (rule && rule.group !== group) {
        group = rule.group;
        L.push('', ...(rule.comment ?? []).map((c) => `# ${c}`.trimEnd()));
      }
      L.push(line(e.from, nginxLiteral(e.to)));
    }
  }
  const known = new Set(groups.map(([why]) => why));
  const lost = entries.find((e) => !known.has(e.why));
  if (lost) throw new Error(`no map group for "${lost.why}" (${lost.from})`);
  return L;
}

/**
 * Browser SDK v4 is the default version, so its pages have no version segment. The llms.txt
 * files under /v4/ are real files.
 */
const VERSION_ALIAS = {
  covers: ({from, to, status}) => status === 308 && from.startsWith('/docs/browser-sdk/v4/') && to === from.replace('/v4/', '/'),
  key: '~^/docs/browser-sdk/v4(?<r_slug>/[!-~]+)(?<!\\.txt)$',
  value: '/docs/browser-sdk$r_slug',
};

const HEADER = [
  '# GENERATED by `yarn --cwd website gen:redirects` from fern/redirects.yml. Do not edit.',
  '# Included by nginx.conf. One "from to;" per line. Trailing slashes and ".md" are',
  '# stripped before the lookup, and the query string is added back after it.',
];

/** @returns {Record<string, string>} file name -> content */
export function emitNginxMaps(flat, fernRules) {
  // First rule wins when a source is listed twice, as in Fern.
  const ruleBySource = new Map();
  for (const r of fernRules) if (!ruleBySource.has(r.source)) ruleBySource.set(r.source, r);

  const temporary = [
    ...HEADER,
    '#',
    '# 307 Temporary Redirect.',
    ...exactLines(flat.exact.filter((e) => e.status === 307), ruleBySource),
    '',
  ];

  const permanent = [
    ...HEADER,
    '#',
    '# 308 Permanent Redirect. nginx tries the exact paths before the patterns ("~"), so',
    '# each exact line already holds the result of Fern\'s first-match order.',
    ...exactLines(flat.exact.filter((e) => e.status === 308 && !VERSION_ALIAS.covers(e)), ruleBySource),
  ];
  if (flat.exclusions.length) {
    permanent.push('', '# Live pages that a pattern below would match: not redirected.');
    for (const p of flat.exclusions) permanent.push(`${p} "";`);
  }
  permanent.push('', '# ' + '-'.repeat(76), `# Wildcard rules, in first-match order (${flat.patterns.length})`, '# ' + '-'.repeat(76));
  for (const p of flat.patterns) {
    if (p.status !== 308) throw new Error(`${p.source}: temporary wildcard rules are not supported (none exist today)`);
    permanent.push('', `# ${p.source} -> ${p.template}`, line('~' + nginxRegex(p.source), nginxValue(p.template, p.source)));
  }
  permanent.push('', '# Default Browser SDK version: /v4/ URLs go to the unversioned page.', line(VERSION_ALIAS.key, VERSION_ALIAS.value), '');

  return {'redirects.map': permanent.join('\n'), 'redirects-temporary.map': temporary.join('\n')};
}
