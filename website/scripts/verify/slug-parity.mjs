#!/usr/bin/env node
/**
 * Slug parity: does the Docusaurus build serve every live Fern URL at the same path?
 *
 * Usage (from website/):
 *   node scripts/verify/slug-parity.mjs [buildDir] [--live migration/live-urls.txt]
 *        [--base /docs] [--json report.json] [--show 50]
 *
 * Reports
 *   (a) live URLs missing from the build  -> exit 1 if any
 *   (b) built routes not in the live list -> informational (new pages are fine)
 * with counts per top-level product (the first segment after the base path).
 *
 * A built route is an HTML file: <path>.html (trailingSlash: false) or
 * <path>/index.html (trailingSlash: true / index pages); build/index.html is the
 * base path itself and 404.html is ignored. HTML files that are only client-side
 * redirect stubs (meta refresh, from @docusaurus/plugin-client-redirects) are
 * listed separately and do NOT satisfy a live URL: live pages must be served
 * at their own path, not redirected.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const opts = {build: 'build', live: 'migration/live-urls.txt', base: '/docs', json: null, show: 50};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--live') opts.live = argv[++i];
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

const REDIRECT_STUB = /<meta\s+http-equiv=["']?refresh["']?/i;

function collectBuiltRoutes(buildDir, base) {
  const pages = new Set();
  const redirects = new Set();
  for (const file of walk(buildDir)) {
    const rel = path.relative(buildDir, file).split(path.sep).join('/');
    if (rel === '404.html' || rel.startsWith('assets/')) continue;
    let route;
    if (rel === 'index.html') route = base;
    else if (rel.endsWith('/index.html')) route = `${base}/${rel.slice(0, -'/index.html'.length)}`;
    else route = `${base}/${rel.slice(0, -'.html'.length)}`;
    route = decodeURIComponent(route);
    const head = fs.readFileSync(file, 'utf8').slice(0, 4096);
    (REDIRECT_STUB.test(head) ? redirects : pages).add(route);
  }
  return {pages, redirects};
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

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const buildDir = path.resolve(SITE_DIR, opts.build);
  const livePath = path.resolve(SITE_DIR, opts.live);
  if (!fs.existsSync(buildDir)) {
    console.error(`Build directory not found: ${buildDir}. Run \`yarn build\` first.`);
    process.exit(2);
  }
  const live = fs
    .readFileSync(livePath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => (l.length > 1 ? l.replace(/\/+$/, '') : l));
  const liveSet = new Set(live);

  const {pages, redirects} = collectBuiltRoutes(buildDir, opts.base);
  const missing = live.filter((u) => !pages.has(u)).sort();
  const missingButRedirected = missing.filter((u) => redirects.has(u));
  const extra = [...pages].filter((u) => !liveSet.has(u)).sort();
  const matched = live.length - missing.length;

  const liveByProduct = countBy(live, opts.base);
  const missingByProduct = countBy(missing, opts.base);
  const extraByProduct = countBy(extra, opts.base);
  const products = [...new Set([...Object.keys(liveByProduct), ...Object.keys(extraByProduct)])].sort();

  console.log(`Slug parity: ${buildDir}`);
  console.log(`  live URLs:            ${live.length}  (${path.relative(SITE_DIR, livePath)})`);
  console.log(`  built pages:          ${pages.size}`);
  console.log(`  built redirect stubs: ${redirects.size}`);
  console.log(`  matched:              ${matched}`);
  console.log(`  (a) missing:          ${missing.length}${missingButRedirected.length ? ` (${missingButRedirected.length} of them only as redirect stubs)` : ''}`);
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
    for (const u of list.slice(0, opts.show)) console.log(`  ${u}${redirects.has(u) ? '  [redirect stub only]' : ''}`);
  };
  show('(a) Live URLs missing from the build', missing);
  show('(b) Built routes not in the live list', extra);

  if (opts.json) {
    const out = path.resolve(SITE_DIR, opts.json);
    fs.writeFileSync(
      out,
      JSON.stringify(
        {
          buildDir,
          live: live.length,
          builtPages: pages.size,
          redirectStubs: redirects.size,
          matched,
          byProduct: Object.fromEntries(
            products.map((p) => [p, {live: liveByProduct[p] ?? 0, missing: missingByProduct[p] ?? 0, extra: extraByProduct[p] ?? 0}]),
          ),
          missing,
          missingButRedirected,
          extra,
        },
        null,
        2,
      ) + '\n',
    );
    console.log(`\nJSON report: ${out}`);
  }

  process.exit(missing.length ? 1 : 0);
}

main();
