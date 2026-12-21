#!/usr/bin/env node
/**
 * yarn migrate:content — regenerate the Docusaurus content tree from the Fern sources.
 *
 * Reads (never writes) fern/docs.yml, fern/products/**, fern/snippets/**, fern/assets/**.
 * Writes, idempotently (unchanged files are not touched, stale files are removed):
 *   website/docs/**            converted pages, file path = URL path (except docs/api-reference/**, never touched)
 *   website/snippets/**        converted mirror of fern/snippets (pages inline snippets; see notes/content.md)
 *   website/changelog/**       changelog blog posts + _overview.mdx intro partial
 *   website/static/assets/**   fern/assets (hard links when possible)
 *   website/generated/sidebars.js, website/generated/nav.json
 *   website/migration/url-ownership.json   live URL -> content | api-reference
 *   website/migration/content-report.json  everything the run noticed (warnings, non-live pages, orphans)
 *
 * Options:
 *   --quiet        only print the summary
 *   --strict       exit 1 when an MDX-owned live URL is not produced
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {FERN_DIR, Log, OUT, OutputSet, REPO_ROOT, SITE_DIR, repoRel, toJson, urlToSlug} from './lib/util.mjs';
import {NavResolver} from './lib/nav.mjs';
import {Converter, convertChangelog} from './lib/pages.mjs';
import {LinkResolver} from './lib/links.mjs';

const args = new Set(process.argv.slice(2));
const quiet = args.has('--quiet');
const strict = args.has('--strict');
const t0 = Date.now();

const log = new Log();
const liveUrls = new Set(
  fs
    .readFileSync(path.join(OUT.migration, 'live-urls.txt'), 'utf8')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean),
);

// 1. Navigation and URLs
const nav = new NavResolver({log, liveUrls}).run().finalize();

// 2. Outputs
const out = new OutputSet();
out.manage(OUT.docs, {protect: [path.join(OUT.docs, 'api-reference'), path.join(OUT.docs, '.gitkeep')]});
out.manage(OUT.snippets);
out.manage(OUT.changelog);
out.manage(OUT.staticAssets);

const knownUrls = new Set([...liveUrls, ...[...nav.pages.values()].map((p) => p.url), ...nav.changelogNodes.map((c) => c.url)]);
const links = new LinkResolver({nav, knownUrls});
const converter = new Converter({log, out, links});

let failed = 0;
for (const page of nav.pages.values()) {
  const rel = page.docId === 'index' ? 'index.mdx' : `${page.docId}.mdx`;
  const dest = path.join(OUT.docs, rel);
  if (dest.startsWith(path.join(OUT.docs, 'api-reference') + path.sep)) {
    log.warn('url-clash', `${repoRel(page.source)} would write into docs/api-reference; skipped`);
    continue;
  }
  try {
    out.write(dest, converter.convertFile(page.source, {slug: urlToSlug(page.url)}));
  } catch (err) {
    failed++;
    log.warn('convert-failed', `${repoRel(page.source)}: ${err.message}`);
  }
}

// Changelog
const changelogs = nav.changelogNodes.map((node) => ({node, ...convertChangelog({converter, out, node, log})}));
if (changelogs.length > 1) log.warn('changelog', 'more than one Fern changelog node; only the first is wired in config/content.ts');

// Snippet mirror + assets
converter.writeSnippetMirror();
const assetsRoot = path.join(FERN_DIR, 'assets');
for (const entry of fs.readdirSync(assetsRoot, {recursive: true, withFileTypes: true})) {
  if (!entry.isFile() || entry.name.startsWith('.')) continue;
  const abs = path.join(entry.parentPath ?? entry.path, entry.name);
  out.copy(path.join(OUT.staticAssets, path.relative(assetsRoot, abs)), abs);
}

/** Docs sidebar items (generated/sidebars.js) -> the resolved items DocSidebar renders. Doc ids equal their URL path. */
function toPropSidebar(items) {
  const docHref = (id) => (id === 'index' ? '/docs' : `/docs/${id}`);
  return items.map((item) => {
    if (item.type === 'doc') {
      return {type: 'link', label: item.label ?? item.id, href: docHref(item.id), docId: item.id, unlisted: false, ...(item.customProps ? {customProps: item.customProps} : {})};
    }
    if (item.type === 'category') {
      const {link, items: children, ...rest} = item;
      return {...rest, items: toPropSidebar(children ?? []), ...(link?.type === 'doc' ? {href: docHref(link.id), linkUnlisted: false} : {})};
    }
    return item;
  });
}

// Generated nav data
fs.mkdirSync(OUT.generated, {recursive: true});
const sidebarsJs = nav.sidebarsJs();
const navJson = toJson(nav.navJson());
writeIfChanged(path.join(OUT.generated, 'sidebars.js'), sidebarsJs);
writeIfChanged(path.join(OUT.generated, 'nav.json'), navJson);
const changelogMeta = changelogs[0]
  ? {
      routeBasePath: changelogs[0].node.url.replace(/^\/docs\//, ''),
      title: changelogs[0].overviewData?.title ?? changelogs[0].node.title,
      description: changelogs[0].overviewData?.description ?? '',
      source: repoRel(changelogs[0].node.dir),
    }
  : null;
writeIfChanged(path.join(OUT.generated, 'changelog.json'), toJson(changelogMeta));
// The changelog pages are blog routes, so the docs plugin gives them no sidebar.
// Fern shows the product sidebar there, so hand the changelog its sidebar
// already resolved to the shape the theme's DocSidebar renders.
if (changelogs[0]) {
  const sidebars = createRequire(import.meta.url)(path.join(OUT.generated, 'sidebars.js'));
  const items = sidebars[changelogs[0].node.sidebarId] ?? [];
  out.write(path.join(OUT.changelog, '_entries', 'sidebar.json'), toJson({name: changelogs[0].node.sidebarId, items: toPropSidebar(items)}));
}

const stats = out.commit();

// 3. Validation against the live sitemap
const produced = new Map(); // url -> source
for (const p of nav.pages.values()) produced.set(p.url, repoRel(p.source));
for (const c of changelogs) {
  produced.set(c.node.url, repoRel(c.overview ?? c.node.dir));
  for (const e of c.entries) produced.set(e.url, repoRel(e.source));
}
const apiPrefixes = nav.apiNodes.map((n) => ({prefix: n.prefix, apiName: n.apiName}));
const ownership = [];
const missing = [];
for (const url of [...liveUrls].sort()) {
  if (produced.has(url)) {
    ownership.push({url, owner: 'content', source: produced.get(url)});
    continue;
  }
  const api = apiPrefixes.find((a) => url === a.prefix || url.startsWith(a.prefix + '/'));
  if (api) {
    ownership.push({url, owner: 'api-reference', source: `fern/apis (api-name: ${api.apiName})`});
    continue;
  }
  ownership.push({url, owner: 'unassigned', source: null});
  missing.push(url);
}
writeIfChanged(path.join(OUT.migration, 'url-ownership.json'), toJson(ownership));

const notLive = [];
for (const p of nav.pages.values()) {
  if (liveUrls.has(p.url)) continue;
  const fm = splitFm(p.source);
  notLive.push({url: p.url, source: repoRel(p.source), reason: fm.hidden || fm.noindex ? 'hidden/noindex (Fern serves it, sitemap omits it)' : 'not in live sitemap'});
}

// Orphans: Fern pages no nav entry reaches (Fern does not serve them).
const referenced = new Set(nav.pages.keys());
for (const c of changelogs) {
  if (c.overview) referenced.add(c.overview);
  for (const e of c.entries) referenced.add(e.source);
}
const orphans = [];
for (const entry of fs.readdirSync(path.join(FERN_DIR, 'products'), {recursive: true, withFileTypes: true})) {
  if (!entry.isFile() || !/\.mdx?$/.test(entry.name)) continue;
  const abs = path.join(entry.parentPath ?? entry.path, entry.name);
  if (!referenced.has(abs)) orphans.push(repoRel(abs));
}
const unusedSnippets = [...converter.snippetUsers.entries()].filter(([, users]) => users.size === 0).map(([abs]) => repoRel(abs));

const report = {
  $comment: 'GENERATED by yarn migrate:content. What the last run noticed; see website/migration/notes/content.md for how each class is handled.',
  counts: {
    pages: nav.pages.size,
    changelogEntries: changelogs.reduce((n, c) => n + c.entries.length, 0),
    sidebars: Object.keys(nav.sidebars).length,
    liveUrls: liveUrls.size,
    liveOwnedByContent: ownership.filter((o) => o.owner === 'content').length,
    liveOwnedByApiReference: ownership.filter((o) => o.owner === 'api-reference').length,
    liveUnassigned: missing.length,
    contentPagesNotLive: notLive.length,
    orphans: orphans.length,
  },
  transforms: Object.fromEntries(Object.entries(converter.counts).sort()),
  apiNodes: nav.apiNodes.map(({apiName, prefix, sidebarId, flattened, spliced, href}) => ({apiName, prefix, sidebarId, flattened, spliced, href})),
  liveUnassigned: missing,
  contentPagesNotLive: notLive.sort((a, b) => a.url.localeCompare(b.url)),
  orphans: orphans.sort(),
  unusedSnippets: unusedSnippets.sort(),
  linkRewrites: links.stats,
  unresolvedLinks: Object.fromEntries([...links.unresolved].sort().map(([u, from]) => [u, [...from].sort()])),
  warnings: log.warnings,
};
writeIfChanged(path.join(OUT.migration, 'content-report.json'), toJson(report));

// 4. Summary
const byKind = {};
for (const w of log.warnings) byKind[w.kind] = (byKind[w.kind] ?? 0) + 1;
console.log(`[migrate:content] ${nav.pages.size} pages, ${report.counts.changelogEntries} changelog entries, ${report.counts.sidebars} sidebars in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`[migrate:content] files: ${stats.written} written, ${stats.copied} copied, ${stats.unchanged} unchanged, ${stats.deleted} deleted`);
console.log(
  `[migrate:content] live URLs: ${liveUrls.size} = ${report.counts.liveOwnedByContent} content + ${report.counts.liveOwnedByApiReference} api-reference + ${missing.length} unassigned`,
);
console.log(`[migrate:content] internal links rewritten: ${JSON.stringify(links.stats)}; unresolved /docs link targets: ${links.unresolved.size}`);
console.log(`[migrate:content] content pages not in the live sitemap: ${notLive.length}; orphan Fern pages (not in nav, not served): ${orphans.length}`);
if (Object.keys(byKind).length) console.log(`[migrate:content] warnings: ${JSON.stringify(byKind)} (details: migration/content-report.json)`);
if (!quiet) {
  for (const w of log.warnings.filter((w) => !['expression'].includes(w.kind)).slice(0, 40)) console.log(`  - [${w.kind}] ${w.message}`);
  if (missing.length) console.log(`  unassigned live URLs:\n    ${missing.slice(0, 40).join('\n    ')}`);
}
if (failed || (strict && missing.length)) process.exit(1);

function writeIfChanged(file, content) {
  try {
    if (fs.readFileSync(file, 'utf8') === content) return;
  } catch {}
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, content);
}

function splitFm(abs) {
  const src = fs.readFileSync(abs, 'utf8');
  const m = /^---\n([\s\S]*?)\n---/.exec(src);
  return m ? {hidden: /^hidden:\s*true/m.test(m[1]), noindex: /^noindex:\s*true/m.test(m[1])} : {};
}

void REPO_ROOT;
void SITE_DIR;
