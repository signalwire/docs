#!/usr/bin/env node
/**
 * gen:redirects: port fern/redirects.yml (plus Fern's implicit redirects) to
 * the Docusaurus site.
 *
 * Writes
 *   provisioning/nginx/redirects.map            308 rules, included by nginx.conf
 *   provisioning/nginx/redirects-temporary.map  307 rules, included by nginx.conf
 *
 * nginx is the only thing that redirects; the build contains no redirect pages.
 *
 * Inputs: fern/redirects.yml, fern/docs.yml (versions), migration/live-urls.txt,
 * scripts/redirects/data/fern-live.json (live Fern snapshot: landing redirects),
 * scripts/redirects/data/old-url-candidates.txt (test corpus).
 *
 * Usage (from website/): node scripts/redirects/generate.mjs [--quiet]
 * Exits 1 when fern/redirects.yml can't be parsed. Rule problems are reported by check.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import {buildModel} from './lib/model.mjs';
import {emitNginxMaps, flatten} from './lib/emit.mjs';
import {
  PATHS,
  SITE_DIR,
  defaultVersionAliases,
  docExists,
  loadCandidates,
  loadFernRules,
  loadLiveSnapshot,
  loadLiveUrls,
} from './lib/inputs.mjs';

const quiet = process.argv.includes('--quiet');
const log = (...a) => !quiet && console.log(...a);

export function generate() {
  const {rules: fernRules, problems: parseProblems} = loadFernRules();
  if (parseProblems.length) throw new Error(`fern/redirects.yml:\n  ${parseProblems.join('\n  ')}`);
  const live = loadLiveUrls();
  const snapshot = loadLiveSnapshot();
  const model = buildModel({
    fernRules,
    live,
    snapshot,
    aliases: defaultVersionAliases(),
    candidates: loadCandidates(),
    builtDoc: docExists,
  });
  const flat = flatten(model);
  return {model, flat, snapshot, fernRules, live};
}

/** Everything gen:redirects writes, as {absolutePath: content}. */
export function render(gen = generate()) {
  const {model, flat, fernRules} = gen;
  const byKind = (k) => fernRules.filter((r) => r.kind === k).length;
  const counts = {
    fernRules: fernRules.length,
    fernByClass: {
      exact: byKind('exact'),
      param: byKind('param'),
      wildcard: byKind('wildcard'),
      externalDestination: fernRules.filter((r) => r.external).length,
    },
    implicitRules: {
      defaultVersionAlias: model.rules.filter((r) => r.implicit === 'default-version-alias').length,
      landing: model.rules.filter((r) => r.implicit === 'landing').length,
    },
    server: {
      exact: flat.exact.length,
      exactPermanent: flat.exact.filter((e) => e.status === 308).length,
      exactTemporary: flat.exact.filter((e) => e.status === 307).length,
      patterns: flat.patterns.length,
      patternsDerived: flat.patterns.filter((p) => p.derivedFrom).length,
      liveExclusions: flat.exclusions.length,
    },
  };
  const countsLine = `fern rules ${counts.fernRules} (exact ${counts.fernByClass.exact}, param ${counts.fernByClass.param}, wildcard ${counts.fernByClass.wildcard}, external ${counts.fernByClass.externalDestination}); implicit ${counts.implicitRules.landing} landings + ${counts.implicitRules.defaultVersionAlias} version alias; server exact ${counts.server.exact}, patterns ${counts.server.patterns}`;

  const files = Object.fromEntries(
    Object.entries(emitNginxMaps(flat, fernRules)).map(([name, content]) => [path.join(PATHS.nginxDir, name), content]),
  );
  return {files, counts, countsLine, model, flat};
}

function main() {
  const {files, countsLine, model, flat} = render();
  for (const [file, content] of Object.entries(files)) {
    fs.writeFileSync(file, content);
  }
  const rel = (p) => path.relative(SITE_DIR, p);
  log(`gen:redirects  ${countsLine}`);
  for (const w of model.warnings) log(`  warning: ${w}`);
  const pr = flat.problems;
  if (pr.shadowingExact.length || pr.unresolved.length || pr.cycles.length)
    log(`  problems: ${pr.shadowingExact.length} sources shadow live pages, ${pr.unresolved.length} unresolved, ${pr.cycles.length} cycles (run scripts/redirects/check.mjs)`);
  log(`  wrote ${Object.keys(files).map(rel).join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
