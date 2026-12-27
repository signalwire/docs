#!/usr/bin/env node
/**
 * Slug parity: does every URL of the Fern site still work?
 *
 * Usage (from website/):
 *   node scripts/verify/slug-parity.mjs [buildDir] [--live] [--base /docs] [--json report.json] [--show 50]
 *
 * The live URLs are the snapshot in migration/live-urls.txt. `--live` reads the live sitemap
 * instead, and lists what the snapshot lacks.
 *
 * Reports
 *   (a) live URLs with neither a page in the build nor a redirect  -> exit 1 if any
 *   (b) built routes not in the live list -> informational (new pages are fine)
 * with counts per top-level product (the first segment after the base path).
 *
 * A built route is <path>.html (trailingSlash: false), because that is the file nginx
 * serves for <path>; build/index.html is the base path itself and 404.html is ignored.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generate} from '../redirects/generate.mjs';

const SITEMAP = 'https://signalwire.com/docs/sitemap.xml';
const SNAPSHOT = 'migration/live-urls.txt';
const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const opts = {build: 'build', live: false, base: '/docs', json: null, show: 50};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--live') opts.live = true;
    else if (a === '--base') opts.base = argv[++i];
    else if (a === '--json') opts.json = argv[++i];
    else if (a === '--show') opts.show = Number(argv[++i]);
    else if (a === '-h' || a === '--help') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else positional.push(a);
  }
  if (positional[0]) opts.build = positional[0];
  opts.base = '/' + opts.base.replace(/^\/+|\/+$/g, '');
  return opts;
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile() && entry.name.endsWith('.html')) yield full;
  }
}

function collectBuiltRoutes(buildDir, base) {
  const pages = new Set();
  for (const file of walk(buildDir)) {
    const rel = path.relative(buildDir, file).split(path.sep).join('/');
    if (rel === '404.html' || rel.startsWith('assets/') || rel.endsWith('/index.html')) continue;
    pages.add(decodeURIComponent(rel === 'index.html' ? base : `${base}/${rel.slice(0, -'.html'.length)}`));
  }
  return pages;
}

function productOf(route, base) {
  const rest = route.slice(base.length).replace(/^\//, '');
  return rest.split('/')[0] || '(home)';
}

function countBy(routes, base) {
  const counts = {};
  for (const r of routes) {
    const p = productOf(r, base);
    counts[p] = (counts[p] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

const readSnapshot = () =>
  fs
    .readFileSync(path.join(SITE_DIR, SNAPSHOT), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));

async function fetchSitemap() {
  const res = await fetch(SITEMAP);
  if (!res.ok) throw new Error(`${SITEMAP}: ${res.status}`);
  return [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeURIComponent(new URL(m[1]).pathname));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const buildDir = path.resolve(SITE_DIR, opts.build);
  if (!fs.existsSync(buildDir)) {
    console.error(`Build directory not found: ${buildDir}. Run \`yarn build\` first.`);
    process.exit(2);
  }
  const live = opts.live ? await fetchSitemap() : readSnapshot();
  const liveSet = new Set(live);

  const pages = collectBuiltRoutes(buildDir, opts.base);
  const {model} = generate();
  const moved = live.filter((u) => !pages.has(u) && model.resolve(u).hops.length);
  const missing = live.filter((u) => !pages.has(u) && !moved.includes(u)).sort();
  const extra = [...pages].filter((u) => !liveSet.has(u)).sort();
  const matched = live.length - moved.length - missing.length;

  const liveByProduct = countBy(live, opts.base);
  const missingByProduct = countBy(missing, opts.base);
  const extraByProduct = countBy(extra, opts.base);
  const products = [...new Set([...Object.keys(liveByProduct), ...Object.keys(extraByProduct)])].sort();

  console.log(`Slug parity: ${buildDir}`);
  console.log(`  live URLs:            ${live.length}  (${opts.live ? SITEMAP : SNAPSHOT})`);
  console.log(`  built pages:          ${pages.size}`);
  console.log(`  matched:              ${matched}`);
  console.log(`  redirected:           ${moved.length}`);
  console.log(`  (a) missing:          ${missing.length}`);
  console.log(`  (b) not in live list: ${extra.length}`);
  console.log('');
  console.log('  product                 live  missing  extra');
  for (const p of products) {
    console.log(
      `  ${p.padEnd(22)} ${String(liveByProduct[p] ?? 0).padStart(5)}  ${String(missingByProduct[p] ?? 0).padStart(7)}  ${String(extraByProduct[p] ?? 0).padStart(5)}`,
    );
  }

  const show = (title, list) => {
    if (!list.length) return;
    console.log(`\n${title} (${list.length}${list.length > opts.show ? `, first ${opts.show}` : ''}):`);
    for (const u of list.slice(0, opts.show)) console.log(`  ${u}`);
  };
  show('(a) Live URLs with neither a page nor a redirect', missing);
  show('(b) Built routes not in the live list', extra);
  if (opts.live) {
    const snapshot = new Set(readSnapshot());
    show(`Live URLs that ${SNAPSHOT} lacks: refresh it`, live.filter((u) => !snapshot.has(u)));
  }

  if (opts.json) {
    const out = path.resolve(SITE_DIR, opts.json);
    fs.writeFileSync(
      out,
      JSON.stringify(
        {
          buildDir,
          live: live.length,
          builtPages: pages.size,
          matched,
          byProduct: Object.fromEntries(
            products.map((p) => [p, {live: liveByProduct[p] ?? 0, missing: missingByProduct[p] ?? 0, extra: extraByProduct[p] ?? 0}]),
          ),
          missing,
          extra,
        },
        null,
        2,
      ) + '\n',
    );
    console.log(`\nJSON report: ${out}`);
  }

  process.exitCode = missing.length ? 1 : 0;
}

await main();
