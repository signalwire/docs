#!/usr/bin/env node
/**
 * Redirects check: the replacement for Fern's `no-circular-redirects` rule and
 * the redirect half of `broken-links`.
 *
 * Reads the redirect rules (fern/redirects.yml until cutover, first match wins,
 * Fern's `:param` / `:param*` / `*` source syntax) and checks them against the
 * live URL list and, when present, the build folder:
 *
 *   error  a rule's source matches a live page URL (the redirect would hide the page)
 *   error  a chain of exact rules loops back on itself
 *   error  an exact internal destination is neither served by the build/live list
 *          nor the source of another rule
 *   warn   duplicate sources (only the first one ever applies)
 *   warn   chains longer than one hop (each hop is an extra round trip)
 *
 * It does not test the deployed server; the redirects area's generated nginx
 * rules are checked by their own tooling (website/scripts/redirects/**).
 *
 * Usage (from website/):
 *   node scripts/platform/check-redirects.mjs                 # fern/redirects.yml vs live-urls.txt (+ build/ if built)
 *   node scripts/platform/check-redirects.mjs --build build   # build folder to check destinations against
 *   node scripts/platform/check-redirects.mjs --redirects path/to/redirects.yml
 *   node scripts/platform/check-redirects.mjs --json report.json
 *
 * Exit codes: 0 clean or warnings only, 1 errors, 2 usage error.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from 'yaml';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REPO_ROOT = path.resolve(SITE_DIR, '..');

function parseArgs(argv) {
  const opts = {
    redirects: process.env.REDIRECTS_FILE || path.join(REPO_ROOT, 'fern/redirects.yml'),
    build: path.join(SITE_DIR, 'build'),
    live: path.join(SITE_DIR, 'migration/live-urls.txt'),
    json: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--redirects') opts.redirects = path.resolve(argv[++i]);
    else if (a === '--build') opts.build = path.resolve(argv[++i]);
    else if (a === '--live') opts.live = path.resolve(argv[++i]);
    else if (a === '--json') opts.json = argv[++i];
    else if (a === '-h' || a === '--help') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else {
      console.error(`Unknown argument ${a}`);
      process.exit(2);
    }
  }
  return opts;
}

const isPattern = (source) => /[:*]/.test(source);
const stripHash = (p) => p.split('#')[0].split('?')[0];
const norm = (p) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

/** Fern/path-to-regexp style source -> RegExp. */
function sourceToRegExp(source) {
  let re = '';
  for (let i = 0; i < source.length; ) {
    const rest = source.slice(i);
    let m;
    if ((m = /^\/:([A-Za-z0-9_]+)\*/.exec(rest))) {
      re += '(?:/(.*))?';
      i += m[0].length;
    } else if ((m = /^:([A-Za-z0-9_]+)\*/.exec(rest))) {
      re += '(.*)';
      i += m[0].length;
    } else if ((m = /^:([A-Za-z0-9_]+)/.exec(rest))) {
      re += '([^/]+)';
      i += m[0].length;
    } else if (rest[0] === '*') {
      re += '(.*)';
      i += 1;
    } else {
      re += rest[0].replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`^${re}/?$`);
}

function servedByBuild(buildDir, urlPath) {
  if (!buildDir) return false;
  const rel = norm(urlPath).replace(/^\/docs\/?/, '');
  const candidates = rel ? [`${rel}.html`, rel, path.join(rel, 'index.html')] : ['index.html'];
  return candidates.some((c) => {
    const f = path.join(buildDir, c);
    return fs.existsSync(f) && fs.statSync(f).isFile();
  });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(opts.redirects)) {
    console.error(`Redirects file not found: ${opts.redirects}`);
    process.exit(2);
  }
  const rules = (parse(fs.readFileSync(opts.redirects, 'utf8'))?.redirects ?? []).map((r, index) => ({
    index,
    source: String(r.source),
    destination: String(r.destination),
    re: sourceToRegExp(String(r.source)),
  }));
  const live = fs.existsSync(opts.live)
    ? fs.readFileSync(opts.live, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
    : [];
  const liveSet = new Set(live.map(norm));
  const buildDir = fs.existsSync(opts.build) ? opts.build : null;

  const errors = [];
  const warnings = [];
  const exact = new Map();
  for (const r of rules) {
    if (isPattern(r.source)) continue;
    const key = norm(r.source);
    if (exact.has(key)) warnings.push(`duplicate source ${r.source} (rules #${exact.get(key).index + 1} and #${r.index + 1}); only the first applies`);
    else exact.set(key, r);
  }
  const firstMatch = (urlPath) => rules.find((r) => r.re.test(urlPath));

  // 1. Live pages hidden by a rule.
  for (const url of live) {
    const r = firstMatch(url);
    if (r) errors.push(`live page ${url} matches redirect #${r.index + 1} (${r.source} -> ${r.destination})`);
  }

  // 2 + 3. Loops, long chains, dead destinations.
  for (const r of exact.values()) {
    const dest = r.destination;
    if (/^https?:\/\//.test(dest) || !dest.startsWith('/docs')) continue;
    const seen = [norm(r.source)];
    let current = norm(stripHash(dest));
    let hops = 1;
    let loop = false;
    while (exact.has(current)) {
      if (seen.includes(current)) {
        loop = true;
        break;
      }
      seen.push(current);
      current = norm(stripHash(exact.get(current).destination));
      hops++;
      if (hops > 20) break;
    }
    if (loop) {
      errors.push(`redirect loop: ${[...seen, current].join(' -> ')}`);
      continue;
    }
    if (hops > 1) warnings.push(`chain of ${hops} hops: ${[...seen, current].join(' -> ')}`);
    if (/[:*]/.test(current) || !current.startsWith('/docs')) continue;
    const ok = liveSet.has(current) || servedByBuild(buildDir, current) || firstMatch(current);
    if (!ok) errors.push(`redirect #${r.index + 1} ${r.source} -> ${dest}: destination is not a live page${buildDir ? ' or a built file' : ''}`);
  }

  for (const w of warnings) console.log(`warn   ${w}`);
  for (const e of errors) console.log(`error  ${e}`);
  console.log(
    `\nChecked ${rules.length} rules (${exact.size} exact) against ${live.length} live URLs` +
      `${buildDir ? ` and ${path.relative(SITE_DIR, buildDir) || '.'}/` : ' (no build folder)'}: ` +
      `${errors.length} errors, ${warnings.length} warnings.`,
  );
  if (opts.json) fs.writeFileSync(opts.json, JSON.stringify({rules: rules.length, errors, warnings}, null, 2));
  process.exit(errors.length ? 1 : 0);
}

main();
