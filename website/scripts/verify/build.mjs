#!/usr/bin/env node
/**
 * Checks the platform outputs of a finished build (no network):
 *
 *   error  build/llms.txt is not byte-identical to website/llms.txt
 *   error  a built page has no Markdown export, or the export lacks Fern's preamble
 *   error  a page doesn't link its export exactly once
 *   error  an llms.txt that Fern served (migration/live-llms-indexes.txt) is not in the build
 *   error  an llms.txt index links to a file that doesn't exist in the build
 *   error  sitemap.xml missing, a <loc> with no built page or no <lastmod>, or a homepage URL
 *          that isn't its canonical URL
 *   error  the GTM container or the signup-attribution chunk is missing
 *   error  robots.txt missing
 *
 * Usage (from website/): node scripts/verify/build.mjs [--build build]
 * Exit codes: 0 clean, 1 errors, 2 usage error.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ORIGIN = 'https://signalwire.com';
const HOME = '/docs';
const GTM_CONTAINER_ID = 'GTM-567VSN6';
/** Docusaurus-only routes that get no export (`excludeRoutes` in config/llms-txt.ts). */
const NO_EXPORT = [/^search$/, /(^|\/)tags(\/|$)/, /(^|\/)page\/\d+$/, /^404$/, /(^|\/)(archive|authors)(\/|$)/];

function parseArgs(argv) {
  let build = path.join(SITE_DIR, 'build');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--build') build = path.resolve(argv[++i]);
    else {
      console.error(`Unknown argument ${argv[i]}`);
      process.exit(2);
    }
  }
  return build;
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (path.relative(SITE_DIR, p) !== 'build/assets' && e.name !== 'assets') walk(p, out);
    } else out.push(p);
  }
  return out;
}

/** https://signalwire.com/docs/a/b.md -> build/a/b.md ; .../docs.md -> build/index.md */
function urlToBuildFile(build, url) {
  const p = url.replace(ORIGIN, '').split('#')[0];
  if (p === '/docs.md') return path.join(build, 'index.md');
  if (!p.startsWith('/docs/')) return null;
  return path.join(build, decodeURIComponent(p.slice('/docs/'.length)));
}

function main() {
  const B = parseArgs(process.argv.slice(2));
  const errors = [];
  if (!fs.existsSync(B)) {
    console.error(`No build folder at ${B}. Run a build first.`);
    process.exit(2);
  }

  // Root llms.txt
  const rootLlms = path.join(B, 'llms.txt');
  if (!fs.existsSync(rootLlms)) errors.push('build/llms.txt is missing');
  else if (!fs.readFileSync(rootLlms).equals(fs.readFileSync(path.join(SITE_DIR, 'llms.txt'))))
    errors.push('build/llms.txt differs from website/llms.txt');

  // Exports for every page
  const files = walk(B);
  const pages = files.filter((f) => f.endsWith('.html')).map((f) => path.relative(B, f).replace(/\.html$/, ''));
  let exported = 0;
  for (const page of pages) {
    if (NO_EXPORT.some((re) => re.test(page))) continue;
    const md = path.join(B, `${page}.md`);
    if (!fs.existsSync(md)) {
      errors.push(`no Markdown export for /docs/${page === 'index' ? '' : page}`);
      continue;
    }
    exported++;
    const head = fs.readFileSync(md, 'utf8').slice(0, 2000);
    if (!/^> (This page is for |Fetch clean Markdown)/.test(head)) errors.push(`export ${page}.md lacks Fern's preamble`);
    const html = fs.readFileSync(path.join(B, `${page}.html`), 'utf8');
    const links = [...html.matchAll(/<link\b[^>]*text\/markdown[^>]*>/g)].map(([tag]) => /href=["']?([^"'\s>]+)/.exec(tag)?.[1]);
    const own = `${ORIGIN}/docs${page === 'index' ? '' : `/${page}`}.md`;
    if (links.length !== 1 || links[0] !== own)
      errors.push(`${page}.html must link its export once, as ${own}: found ${links.join(', ') || 'no link'}`);
  }

  // The paths agents already know
  const live = fs
    .readFileSync(path.join(SITE_DIR, 'migration/live-llms-indexes.txt'), 'utf8')
    .split('\n')
    .filter((l) => l.startsWith('/docs'));
  for (const url of live) {
    if (!fs.existsSync(path.join(B, url.slice('/docs/'.length)))) errors.push(`missing ${url}, which Fern served`);
  }

  // Index links
  const indexes = files.filter((f) => path.basename(f) === 'llms.txt' && f !== rootLlms);
  let links = 0;
  for (const idx of indexes) {
    const text = fs.readFileSync(idx, 'utf8');
    for (const m of text.matchAll(/\]\((https:\/\/signalwire\.com\/docs[^)\s]*)\)/g)) {
      const target = urlToBuildFile(B, m[1]);
      links++;
      if (target && !fs.existsSync(target)) errors.push(`${path.relative(B, idx)} links to ${m[1]}, which is not in the build`);
    }
  }

  // Sitemap
  const sitemapFile = path.join(B, 'sitemap.xml');
  let locs = [];
  if (!fs.existsSync(sitemapFile)) errors.push('sitemap.xml is missing');
  else {
    const xml = fs.readFileSync(sitemapFile, 'utf8');
    locs = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(<lastmod>[^<]+<\/lastmod>)?/g)];
    for (const [, loc] of locs) {
      const p = loc.replace(ORIGIN, '');
      const rel = p === HOME ? 'index' : decodeURIComponent(p.replace(/^\/docs\//, ''));
      if (!fs.existsSync(path.join(B, `${rel}.html`))) errors.push(`sitemap <loc> ${loc} has no built page`);
    }
    const noLastmod = locs.filter((m) => !m[2]).length;
    if (noLastmod) errors.push(`${noLastmod} of ${locs.length} sitemap entries have no <lastmod>`);
    if (!locs.some(([, loc]) => loc === ORIGIN + HOME)) errors.push(`the sitemap doesn't list ${ORIGIN + HOME}`);
  }

  // GTM, attribution, robots
  const indexHtml = fs.existsSync(path.join(B, 'index.html')) ? fs.readFileSync(path.join(B, 'index.html'), 'utf8') : '';
  if (!indexHtml.includes(`googletagmanager.com/gtm.js`) || !indexHtml.includes(GTM_CONTAINER_ID))
    errors.push(`GTM container ${GTM_CONTAINER_ID} not found in index.html`);
  const canonical = /<link\b[^>]*rel=["']?canonical[^>]*>/.exec(indexHtml)?.[0] ?? '';
  if (/href=["']?([^"'\s>]+)/.exec(canonical)?.[1] !== ORIGIN + HOME) errors.push(`the homepage's canonical URL is not ${ORIGIN + HOME}`);
  const jsDir = path.join(B, 'assets/js');
  const attribution = fs.existsSync(jsDir)
    ? fs.readdirSync(jsDir).filter((f) => f.endsWith('.js') && fs.readFileSync(path.join(jsDir, f), 'utf8').includes('__swAttrLoaded'))
    : [];
  if (attribution.length === 0) errors.push('signup-attribution chunk not found in assets/js');
  if (!fs.existsSync(path.join(B, 'robots.txt'))) errors.push('robots.txt is missing');

  for (const e of errors) console.log(`error  ${e}`);
  console.log(
    `\n${pages.length} HTML pages, ${exported} exports, ${indexes.length} indexes (${links} links), ` +
      `${locs.length} sitemap entries, attribution chunk ${attribution.join(', ') || 'missing'}: ` +
      `${errors.length} errors.`,
  );
  process.exitCode = errors.length ? 1 : 0;
}

main();
