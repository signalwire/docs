#!/usr/bin/env node
/**
 * Snapshot how the LIVE Fern site answers redirect-relevant paths, for use as
 * ground truth by gen:redirects and check.mjs. Writes
 * scripts/redirects/data/fern-live.json (committed: once Fern is gone this
 * can't be regenerated).
 *
 * Usage (from website/): node scripts/redirects/probe-live.mjs [--origin https://signalwire.com]
 *                                                         [--concurrency 6] [--wildcard-samples 8]
 *
 * Probed:
 *   landings  every proper prefix of a live URL that is not itself live (Fern 307s these to a
 *             first child page; gen:redirects turns them into redirects)
 *   rules     every exact source in fern/redirects.yml, and per wildcard/param rule a sample of
 *             old-URL candidates that it is the first match for, plus its zero-segment form
 *   aliases   a sample of default-version (/docs/browser-sdk/v4/...) paths
 *   extras    trailing-slash and query-string behavior
 * Each entry is {status, location} with location relative to the origin when same-origin.
 */
import fs from 'node:fs';
import {matchRule} from './lib/rules.mjs';
import {
  PATHS,
  SITE_ORIGIN,
  defaultVersionAliases,
  landingPrefixes,
  loadCandidates,
  loadFernRules,
  loadLiveUrls,
} from './lib/inputs.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const ORIGIN = opt('--origin', SITE_ORIGIN);
const CONCURRENCY = Number(opt('--concurrency', 6));
const WILDCARD_SAMPLES = Number(opt('--wildcard-samples', 8));

const live = loadLiveUrls();
const {rules} = loadFernRules();
const candidates = loadCandidates();

const firstMatchIndex = (p) => rules.findIndex((r) => matchRule(r, p.split('?')[0]));

const groups = {landings: landingPrefixes(live), rules: [], aliases: [], extras: []};

for (const r of rules) if (r.kind === 'exact') groups.rules.push(r.source);
for (const r of rules) {
  if (r.kind === 'exact') continue;
  const own = candidates.filter((c) => !live.has(c) && firstMatchIndex(c) === r.index);
  const picks = new Set();
  // Spread the sample across the candidate list.
  for (let i = 0; i < own.length && picks.size < WILDCARD_SAMPLES; i += Math.max(1, Math.floor(own.length / WILDCARD_SAMPLES)))
    picks.add(own[i]);
  const prefix = r.source.split('/:')[0];
  if (firstMatchIndex(prefix) === r.index) picks.add(prefix);
  picks.add(`${prefix}/zz-probe-nonexistent/child`);
  groups.rules.push(...picks);
}
for (const a of defaultVersionAliases()) {
  const versionPrefix = `${a.prefix}/${a.defaultSlug}`;
  const isOther = (rest) => a.otherSlugs.some((v) => rest === `/${v}` || rest.startsWith(`/${v}/`));
  const rests = [...live].filter((u) => u.startsWith(a.prefix + '/')).map((u) => u.slice(a.prefix.length)).filter((r) => !isOther(r));
  groups.aliases.push(versionPrefix);
  for (let i = 0; i < rests.length; i += Math.max(1, Math.floor(rests.length / 12))) groups.aliases.push(versionPrefix + rests[i]);
  for (const l of groups.landings) if (l.startsWith(a.prefix + '/') && !isOther(l.slice(a.prefix.length))) groups.aliases.push(versionPrefix + l.slice(a.prefix.length));
}
groups.extras.push(
  '/docs/platform/voice/outbound-calling/',
  '/docs/platform/voice/outbound-calling?utm_source=probe',
  '/docs/server-sdk/guides/quickstart?utm_source=probe',
  '/docs/platform/getting-started/',
  '/docs/PLATFORM/getting-started',
);

async function probe(p) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(ORIGIN + p, {
        method: 'GET',
        redirect: 'manual',
        headers: {'user-agent': 'docs-redirect-audit/1.0'},
      });
      await res.body?.cancel();
      let location = res.headers.get('location');
      if (location) {
        const u = new URL(location, ORIGIN + p);
        location = u.origin === new URL(ORIGIN).origin ? u.pathname + u.search : u.href;
      }
      return {status: res.status, ...(location ? {location} : {})};
    } catch (err) {
      if (attempt === 2) return {status: 0, error: String(err.message ?? err)};
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

async function runAll(paths) {
  const out = {};
  const queue = [...new Set(paths)];
  let done = 0;
  await Promise.all(
    Array.from({length: CONCURRENCY}, async () => {
      while (queue.length) {
        const p = queue.shift();
        out[p] = await probe(p);
        if (++done % 100 === 0) process.stderr.write(`  ${done} probed\n`);
      }
    }),
  );
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

const snapshot = {
  capturedAt: new Date().toISOString(),
  origin: ORIGIN,
  note: 'Live Fern responses (redirect: manual). Regenerate with node scripts/redirects/probe-live.mjs while Fern still serves the site.',
};
for (const [name, paths] of Object.entries(groups)) {
  process.stderr.write(`probing ${name}: ${new Set(paths).size} paths\n`);
  snapshot[name] = await runAll(paths);
}
fs.mkdirSync(PATHS.dataDir, {recursive: true});
fs.writeFileSync(PATHS.liveSnapshot, JSON.stringify(snapshot, null, 2) + '\n');
const count = Object.values(snapshot).filter((v) => typeof v === 'object').reduce((n, g) => n + Object.keys(g).length, 0);
console.log(`wrote ${PATHS.liveSnapshot} (${count} responses)`);
