#!/usr/bin/env node
/**
 * yarn migrate:content: writes the site's hand-edited files from fern/, until cutover makes them the source.
 *
 *   docs/<instance>/**, browser-sdk_versioned_docs/**   pages, at the path of their URL
 *   docs/_snippets/**                                   partials that pages import
 *   changelog/*.mdx                                     one post per date, and the list page's intro
 *   sidebars/*.ts, browser-sdk_versioned_sidebars/**, browser-sdk_versions.json
 *   config/nav.ts, config/agents.ts, llms.txt, src/clientModules/signup-attribution.js, static/assets/**
 *   generated/sources.json                              the fern/ file of each page, for the sitemap's dates
 */
import fs from 'node:fs';
import path from 'node:path';
import {apiOfPage} from '../../config/api-specs.mjs';
import {FernNav} from './lib/nav.mjs';
import {LinkResolver} from './lib/links.mjs';
import {camel, instanceOf, literal, placePages, productList, sidebarFiles} from './lib/native.mjs';
import {SNIPPETS_DIR, convertFile} from './lib/pages.mjs';
import {Output, REPO_ROOT, joinUrl, readYaml, repoRel} from './lib/util.mjs';

/** Every file the site gets from a Fern folder. */
export function convertSite(fernDir) {
  const nav = new FernNav(fernDir);
  const out = new Output();
  const sources = {};

  placePages(nav);
  const categories = new Map();
  const {files, versioned} = sidebarFiles(nav, categories);

  // Sidebars and navigation
  const typed = "import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';\n\n";
  const inDefault = [];
  for (const [product, sidebars] of Object.entries(files)) {
    out.write(`sidebars/${product}.ts`, `${typed}const sidebars: SidebarsConfig = ${literal(sidebars)};\n\nexport default sidebars;\n`);
    if (instanceOf(product) === 'default') inDefault.push([product, camel(product)]);
  }
  out.write(
    'sidebars/default.ts',
    `${inDefault.map(([product, name]) => `import ${name} from './${product}';\n`).join('')}\nexport default {${inDefault.map(([, name]) => `...${name}`).join(', ')}};\n`,
  );
  for (const [file, sidebars] of Object.entries(versioned)) out.write(file, `${JSON.stringify(sidebars, null, 2)}\n`);
  for (const {path: product, versions} of nav.products.filter((p) => p.versions)) {
    out.write(`${product}_versions.json`, `${JSON.stringify(versions.slice(1).map((v) => v.name))}\n`);
  }
  for (const [dir, category] of categories) out.write(`${dir}/_category_.json`, `${JSON.stringify(category, null, 2)}\n`);
  out.write(
    'config/nav.ts',
    `import type {NavProduct} from '../src/lib/nav/types';\n\n` +
      `/** Products, with their header tabs. A tab opens the first page of its \`sidebar\`, or links \`to\` a page. */\n` +
      `export const PRODUCTS: NavProduct[] = ${literal(productList(nav))};\n`,
  );

  // What docs.yml says to agents and in the page-actions menu
  const docsYml = readYaml(path.join(fernDir, 'docs.yml'));
  out.write(
    'config/agents.ts',
    `/** The first line of every Markdown export and llms.txt index. */\n` +
      `export const PAGE_DIRECTIVE =\n  ${literal(docsYml.agents['page-directive'].trim())};\n\n` +
      `/** Entries of the page-actions menu that install SignalWire's MCP server. */\n` +
      `export const MCP_ACTIONS = ${literal(docsYml['page-actions'].options.custom)};\n`,
  );
  out.write('llms.txt', fs.readFileSync(path.join(fernDir, 'llms.txt'), 'utf8'));
  out.write('src/clientModules/signup-attribution.js', fs.readFileSync(path.join(fernDir, 'js/signup-attribution.js'), 'utf8'));

  // Pages, the changelog, and the snippets they import
  const posts = fs.readdirSync(nav.changelog.dir).map((name) => ({source: path.join(nav.changelog.dir, name), name}));
  const postUrls = posts.map(({name}) => joinUrl(nav.changelog.url.slice(5), ...path.parse(name).name.split('-').map((n) => n.replace(/^0/, ''))));
  const links = new LinkResolver(nav, new Set([...nav.urls.keys(), nav.changelog.url, ...postUrls]));

  const snippets = new Set();
  const convert = (source, file, page) => {
    const converted = convertFile(source, {links, page, isPartial: /(^|\/)_/.test(file)});
    out.write(file, converted.text);
    sources[file] = repoRel(source);
    for (const snippet of converted.snippets) {
      if (snippets.has(snippet)) continue;
      snippets.add(snippet);
      convert(path.join(fernDir, 'snippets', snippet), `${SNIPPETS_DIR}/${snippet}`);
    }
  };
  for (const page of nav.pages.values()) convert(page.source, page.file, page);
  for (const {source, name} of posts) convert(source, name === 'overview.mdx' ? 'changelog/_overview.mdx' : `changelog/${name}`);
  out.write('generated/sources.json', `${JSON.stringify(sources, null, 1)}\n`);

  for (const entry of fs.globSync('assets/**', {cwd: fernDir, withFileTypes: true})) {
    const source = path.join(entry.parentPath, entry.name);
    if (entry.isFile() && !entry.name.startsWith('.')) out.link(`static/${path.relative(fernDir, source)}`, source);
  }
  return {out, unresolved: links.unresolved, summary: `${nav.pages.size} pages, ${posts.length - 1} changelog entries, ${snippets.size} snippets`};
}

function main() {
  const {out, unresolved, summary} = convertSite(path.join(REPO_ROOT, 'fern'));
  const {written, deleted, total} = out.commit(
    ['docs', 'browser-sdk_versioned_docs', 'browser-sdk_versioned_sidebars', 'sidebars', 'changelog', 'static/assets'],
    (file) => Boolean(apiOfPage(file)),
  );
  console.log(`[migrate:content] ${summary}: ${written} of ${total} files written, ${deleted} deleted`);
  for (const [url, from] of unresolved) console.warn(`[migrate:content] no page at ${url}, linked from ${[...from].join(', ')}`);
}

if (import.meta.filename === process.argv[1]) main();
