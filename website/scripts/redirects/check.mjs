#!/usr/bin/env node
/**
 * Correctness checks for the ported redirects. Regenerates the model in memory,
 * then verifies the EMITTED files (deploy/redirects/nginx.conf, _redirects and
 * generated/redirects.json), not just the model.
 *
 *   1. no circular redirects
 *   2. no chains: every emitted redirect lands in one hop (its target is never itself redirected)
 *   3. no source equal to a live page URL (would shadow the page); reported, never emitted
 *   4. every internal destination resolves to a live URL (or a Fern-served page outside the
 *      sitemap, listed separately)
 *   5. first-match order: an nginx emulator (exact keys before regex keys, regexes in file
 *      order) and a `_redirects` emulator (file order) must give the same final answer as
 *      Fern's multi-hop first-match semantics over a large corpus (live pages, every source,
 *      old-URL candidates, wildcard expansions, synthetic children, trailing slashes)
 *   6. live parity: every first hop recorded in data/fern-live.json matches the model
 *   7. client redirects: from is never live, to is always live/unlisted/external
 *
 *   8. the committed deploy/redirects files and generated/redirects.json are current
 *   9. when a build exists (--build, default build/): no server redirect source is a built page
 *
 * Usage (from website/): node scripts/redirects/check.mjs [--json report.json] [--show 15] [--build build]
 * Exit 1 on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import {generate, render} from './generate.mjs';
import {isExternal, normalizePath, substitute} from './lib/rules.mjs';
import {PATHS} from './lib/inputs.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const SHOW = Number(opt('--show', 15));
const JSON_OUT = opt('--json', null);

const gen = generate();
const {model, flat, snapshot, fernRules, live} = gen;
const report = {checks: {}, counts: {}};
let failed = false;
const BUILD_DIR = path.resolve(PATHS.generatedJson, '../../', opt('--build', 'build'));

function check(name, items, {fatal = true, describe = (x) => JSON.stringify(x)} = {}) {
  const ok = items.length === 0;
  if (!ok && fatal) failed = true;
  report.checks[name] = {ok, count: items.length, fatal, sample: items.slice(0, 50)};
  const mark = ok ? 'PASS' : fatal ? 'FAIL' : 'WARN';
  console.log(`${mark}  ${name}${ok ? '' : `: ${items.length}`}`);
  for (const x of items.slice(0, SHOW)) console.log(`        ${describe(x)}`);
  if (items.length > SHOW) console.log(`        ... ${items.length - SHOW} more`);
}

// -----------------------------------------------------------------------------
// Parse the emitted files.
// -----------------------------------------------------------------------------
const nginxText = fs.readFileSync(path.join(PATHS.deployDir, 'nginx.conf'), 'utf8');
const netlifyText = fs.readFileSync(path.join(PATHS.deployDir, '_redirects'), 'utf8');
const generated = JSON.parse(fs.readFileSync(PATHS.generatedJson, 'utf8'));

function parseNginxMap(name) {
  const start = nginxText.indexOf(`map $sw_redirect_key ${name} {`);
  if (start < 0) throw new Error(`nginx.conf: map ${name} not found`);
  const body = nginxText.slice(start, nginxText.indexOf('\n}', start));
  const exact = new Map();
  const regex = [];
  const unq = (s) => s.slice(1, -1).replace(/\\(["\\])/g, '$1');
  for (const line of body.split('\n')) {
    const m = /^\s*("(?:[^"\\]|\\.)*")\s+("(?:[^"\\]|\\.)*");\s*$/.exec(line);
    if (!m) continue;
    const key = unq(m[1]);
    const val = unq(m[2]);
    if (key.startsWith('~')) regex.push({re: new RegExp(key.slice(1)), val});
    else exact.set(key, val);
  }
  return {exact, regex};
}
const nginxTemp = parseNginxMap('$sw_redirect_temporary');
const nginxPerm = parseNginxMap('$sw_redirect_permanent');

const expandVars = (val, groups = {}) =>
  val.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, n) => (n === 'sw_dollar' ? '$' : groups?.[n] ?? ''));
function nginxLookup(map, key) {
  if (map.exact.has(key)) return expandVars(map.exact.get(key)) || null;
  for (const {re, val} of map.regex) {
    const m = re.exec(key);
    if (m) return expandVars(val, m.groups) || null;
  }
  return null;
}
/** One request through the emitted nginx rules: {status, to} or null. */
function nginxEmulate(uri) {
  const key = uri.length > 1 ? uri.replace(/\/+$/, '') || '/' : uri;
  const t = nginxLookup(nginxTemp, key);
  if (t) return {status: 307, to: t};
  const p = nginxLookup(nginxPerm, key);
  return p ? {status: 308, to: p} : null;
}

const netlifyRules = netlifyText
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => {
    const [from, to, status] = l.trim().split(/\s+/);
    let re = '^';
    for (const seg of from.split('/').slice(1)) re += seg === '*' ? '(?:/(.*))?' : seg.startsWith(':') ? '/([^/]+)' : '/' + seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {from, to, status: Number(status), re: new RegExp(re + '/?$')};
  });
function netlifyEmulate(uri) {
  if (live.has(normalizePath(uri))) return null; // existing files win over non-forced rules
  for (const r of netlifyRules) {
    const m = r.re.exec(uri);
    if (!m) continue;
    let to = r.to;
    if (r.from.endsWith('/*')) to = to.replace('/:splat', m[m.length - 1] ? '/' + m[m.length - 1].replace(/\/+$/, '') : '');
    return {status: r.status, to};
  }
  return null;
}

// -----------------------------------------------------------------------------
// Counts.
// -----------------------------------------------------------------------------
const byKind = (k) => fernRules.filter((r) => r.kind === k).length;
report.counts = generated.counts;
console.log(
  `fern/redirects.yml: ${fernRules.length} rules (exact ${byKind('exact')}, param ${byKind('param')}, wildcard ${byKind('wildcard')}; external destinations ${fernRules.filter((r) => r.external).length})`,
);
console.log(
  `implicit Fern behaviors: ${generated.counts.implicitRules.landing} landing redirects, ${generated.counts.implicitRules.defaultVersionAlias} default-version aliases`,
);
console.log(
  `emitted: nginx ${generated.counts.server.exact} exact (${generated.counts.server.exactTemporary} temporary) + ${generated.counts.server.patterns} patterns (${generated.counts.server.patternsDerived} derived) + ${generated.counts.server.liveExclusions} live exclusions; _redirects ${netlifyRules.length} lines; client ${generated.counts.client}`,
);
console.log(snapshot ? `live snapshot: ${snapshot.capturedAt}` : 'live snapshot: none');
console.log('');

// -----------------------------------------------------------------------------
// Corpus.
// -----------------------------------------------------------------------------
const corpus = new Set();
for (const u of live) corpus.add(u);
for (const p of model.exactSources.keys()) corpus.add(p);
for (const p of model.expansions.keys()) corpus.add(p);
for (const r of [...model.rules, ...flat.patterns.map((x) => ({source: x.source, kind: 'pattern'}))]) {
  const prefix = r.source.split('/:')[0];
  corpus.add(prefix);
  if (r.kind !== 'exact') {
    corpus.add(`${prefix}/zz-synthetic`);
    corpus.add(`${prefix}/zz-synthetic/deeper/child`);
  }
}
for (const p of [...corpus].slice(0, 400)) corpus.add(p + '/'); // trailing-slash variants
const corpusList = [...corpus];
report.counts.corpus = corpusList.length;

// 1. cycles
const cycles = [];
for (const p of corpusList) {
  const r = model.resolve(p);
  if (r.cycle) cycles.push({from: p, hops: r.hops.map((h) => h.to)});
}
check('1. no circular redirects', cycles);

// 2. chains: Fern chains that were flattened (info) and emitted chains (fail)
const fernChains = fernRules
  .filter((r) => r.kind === 'exact')
  .map((r) => ({src: r.source, res: model.resolve(r.source)}))
  .filter(({res}) => res.hops.length > 1)
  .map(({src, res}) => ({from: src, via: res.hops.map((h) => h.to)}));
report.counts.fernChainsFlattened = fernChains.length;
check('2a. Fern rules whose destination is redirected again (flattened to one hop)', fernChains, {
  fatal: false,
  describe: (x) => `${x.from} -> ${x.via.join(' -> ')}`,
});
const emittedChains = [];
for (const p of corpusList) {
  for (const [host, emu] of [['nginx', nginxEmulate], ['_redirects', netlifyEmulate]]) {
    const first = emu(p);
    if (!first || isExternal(first.to)) continue;
    const second = emu(first.to);
    if (second) emittedChains.push({host, from: p, to: first.to, then: second.to});
  }
}
for (const c of generated.client) {
  if (!isExternal(c.to) && nginxEmulate(c.to)) emittedChains.push({host: 'client', from: c.from, to: c.to, then: nginxEmulate(c.to).to});
}
check('2b. no emitted redirect chains (every redirect lands in one hop)', emittedChains, {
  describe: (x) => `[${x.host}] ${x.from} -> ${x.to} -> ${x.then}`,
});

// 3. sources equal to live pages
const shadow = [
  ...flat.problems.shadowingExact.map((p) => ({path: p, by: 'exact source'})),
  ...model.shadowedLive.map((s) => ({path: s.path, by: `rule ${s.rule} (${s.kind})`})),
];
check('3. no redirect source equals a live page URL', shadow, {describe: (x) => `${x.path}  (${x.by})`});
const servedShadow = [];
for (const u of live) {
  for (const [host, emu] of [['nginx', nginxEmulate], ['_redirects', netlifyEmulate]]) if (emu(u)) servedShadow.push({host, path: u});
}
check('3b. emitted rules never redirect a live page', servedShadow, {describe: (x) => `[${x.host}] ${x.path}`});

// 4. internal destinations resolve
const unresolved = [];
const viaUnlisted = [];
for (const r of model.rules) {
  if (r.external) continue;
  if (r.kind === 'exact') {
    const res = model.resolve(r.source);
    if (res.live) continue;
    if (!res.resolved) unresolved.push({rule: r.index, line: r.line, from: r.source, to: res.to});
    else if (res.unlisted) viaUnlisted.push({rule: r.index, from: r.source, to: res.to});
  }
}
for (const p of flat.patterns) {
  if (isExternal(p.template)) continue;
  const prefix = p.template.split('/:')[0];
  const hasTail = p.template.includes('/:');
  const ok = live.has(prefix) || model.unlisted.has(prefix) || (hasTail && [...live].some((u) => u.startsWith(prefix + '/')));
  if (!ok) unresolved.push({rule: p.rule, from: p.source, to: p.template});
}
check('4. every internal destination resolves to a live URL', unresolved, {describe: (x) => `rule ${x.rule}${x.line ? ` (line ${x.line})` : ''}: ${x.from} -> ${x.to}`});
check('4b. destinations that are Fern pages outside the sitemap (content must build them)', viaUnlisted, {
  fatal: false,
  describe: (x) => `${x.from} -> ${x.to}`,
});

// 5. first-match order: emulators vs Fern semantics
const mismatches = [];
for (const p of corpusList) {
  const fern = model.resolve(p);
  const expected = fern.live || !fern.hops.length ? null : fern.to;
  for (const [host, emu] of [['nginx', nginxEmulate], ['_redirects', netlifyEmulate]]) {
    const got = emu(p)?.to ?? null;
    if (got !== expected) mismatches.push({host, path: p, expected, got});
  }
}
check('5. nginx and _redirects give Fern\'s first-match result for every corpus path', mismatches, {
  describe: (x) => `[${x.host}] ${x.path}: expected ${x.expected} got ${x.got}`,
});

// 6. live parity: first hop from the snapshot equals the model's first hop
const liveMismatch = [];
const aliasServed = [];
const sameEnd = [];
if (snapshot) {
  for (const group of ['rules', 'landings', 'aliases', 'extras']) {
    for (const [p, res] of Object.entries(snapshot[group] ?? {})) {
      const [pathOnly, query] = p.split('?');
      const norm = normalizePath(pathOnly);
      const m = live.has(norm) ? null : model.firstMatch(norm);
      const hop = m ? m.rule : null;
      const ours = hop ? substitute(hop.destination, m.params) + (query ? `?${query}` : '') : null;
      if (res.status === 308 || res.status === 307) {
        if (ours === res.location) continue;
        // Implicit rules model Fern behavior rather than copy a rule, so they may take a
        // different first hop; the flattened end point must still match.
        const end = (x) => (x ? model.resolve(x.split('?')[0]).to : null);
        if (hop?.origin === 'implicit' && end(ours) === end(res.location)) {
          sameEnd.push({path: p, live: res.location, ours, end: end(ours)});
          continue;
        }
        liveMismatch.push({group, path: p, live: `${res.status} ${res.location}`, ours});
      } else if (res.status === 200) {
        if (hop && hop.implicit === 'default-version-alias') aliasServed.push({path: p, ours});
        else if (hop) liveMismatch.push({group, path: p, live: '200', ours});
      } else if (res.status === 404) {
        if (hop) liveMismatch.push({group, path: p, live: '404', ours});
      }
    }
  }
}
check('6. model first hop matches the live Fern site (data/fern-live.json)', liveMismatch, {
  describe: (x) => `[${x.group}] ${x.path}: live ${x.live}, ours ${x.ours}`,
});
check('6a. implicit rules: different first hop from Fern, same end point', sameEnd, {
  fatal: false,
  describe: (x) => `${x.path}: live -> ${x.live}, ours -> ${x.ours}; both end at ${x.end}`,
});
check('6b. Fern serves these default-version copies (200); the new site redirects them', aliasServed, {
  fatal: false,
  describe: (x) => `${x.path} -> ${x.ours}`,
});

// 7. client redirects
const badClient = generated.client.filter(
  (c) => live.has(c.from) || !(isExternal(c.to) || live.has(c.to) || model.unlisted.has(c.to)),
);
check('7. client redirects: from is never live, to is live/unlisted/external', badClient, {describe: (x) => `${x.from} -> ${x.to}`});

// 0. emitted files are current (the deploy/ files are committed)
const stale = Object.entries(render(gen).files)
  .filter(([file, content]) => !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content)
  .map(([file]) => path.relative(path.resolve(PATHS.generatedJson, '../..'), file));
check('8. emitted files match fern/redirects.yml (run gen:redirects if not)', stale, {describe: (x) => x});

// 9. against a build, when one exists: no server redirect source is a built page
if (fs.existsSync(BUILD_DIR)) {
  const built = [];
  const isStub = (f) => /http-equiv="refresh"/.test(fs.readFileSync(f, 'utf8').slice(0, 400));
  for (const e of flat.exact) {
    const rel = e.from.replace(/^\/docs/, '') || '/index';
    const f = path.join(BUILD_DIR, rel + '.html');
    if (fs.existsSync(f) && !isStub(f)) built.push(e.from);
  }
  check(`9. no server redirect source is a page in ${path.basename(BUILD_DIR)}/ (it would be shadowed)`, built, {describe: (x) => x});
} else console.log(`SKIP  9. no build at ${BUILD_DIR}`);

console.log(`\ncorpus: ${corpusList.length} paths checked against nginx and _redirects emulators`);
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 2));
console.log(failed ? '\ncheck: FAILED' : '\ncheck: OK');
process.exit(failed ? 1 : 0);
