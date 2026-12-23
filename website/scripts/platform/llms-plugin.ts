/**
 * llms.txt and Markdown export, Fern-compatible.
 *
 * Wraps @signalwire/docusaurus-plugin-llms-txt, which writes `<page>.md` for every
 * page and powers the theme's copy-page button, and adds what Fern serves on top:
 *
 * 1. /docs/llms.txt is fern/llms.txt, byte for byte (hand-maintained, never forked).
 * 2. Exports are written from the MDX source and the specs (markdown/index.ts), each
 *    with Fern's preamble: "This page is for <Product>." and the agents.page-directive line.
 * 3. Per-product, per-version, per-section and changelog llms.txt indexes,
 *    built from nav.json, the sidebars and page descriptions (llms-indexes.ts).
 * 4. Each HTML page with an export gets `<link rel="alternate" type="text/markdown">`.
 * 5. /docs/robots.txt, the same as Fern's minus its internal API paths.
 * 6. The raw API specs at the URLs Fern serves them from (spec-files.ts).
 *
 * Why a wrapper: Docusaurus runs every plugin's postBuild in parallel, so a
 * separate plugin could not reliably overwrite the llms.txt the inner plugin
 * writes. Here the inner postBuild is awaited first.
 */
import fs from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import logger from '@docusaurus/logger';
import type {AllContent, LoadContext, Plugin} from '@docusaurus/types';
import type {PluginOptions as LlmsTxtPluginOptions} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {readFernPlatformSettings} from './fern-settings';
import {writeSpecFiles} from './spec-files';
import {
  SITE_ORIGIN,
  buildLlmsIndexes,
  markdownPreamble,
  stripTrailingSlash,
  type ChangelogLike,
  type DocLike,
  type NavLike,
  type SidebarItemLike,
} from './llms-indexes';
import {markdownFromSource} from './markdown';

export type SignalWireLlmsOptions = {
  /** Options for @signalwire/docusaurus-plugin-llms-txt; the source pipeline is added to `markdown`. */
  plugin: LlmsTxtPluginOptions;
  /** Contents of /docs/robots.txt. */
  robotsTxt: string;
};

interface Captured {
  nav: NavLike;
  docs: DocLike[];
  sidebars: Record<string, SidebarItemLike[]>;
  changelogs: ChangelogLike[];
  /** Permalinks of the changelog's list page and entries, which also get exports. */
  blogPermalinks: string[];
}

type AnyRecord = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function capture(allContent: AllContent): Captured {
  const nav = ((allContent['signalwire-nav'] as AnyRecord | undefined)?.default ?? {products: []}) as NavLike;
  const docsContent = (allContent['docusaurus-plugin-content-docs'] as AnyRecord | undefined)?.default as
    | AnyRecord
    | undefined;
  const docs: DocLike[] = [];
  const sidebars: Record<string, SidebarItemLike[]> = {};
  for (const version of (docsContent?.loadedVersions ?? []) as AnyRecord[]) {
    docs.push(...(version.docs as DocLike[]));
    Object.assign(sidebars, version.sidebars as Record<string, SidebarItemLike[]>);
  }
  const changelogs: ChangelogLike[] = [];
  const blogPermalinks: Captured['blogPermalinks'] = [];
  for (const blog of Object.values((allContent['docusaurus-plugin-content-blog'] ?? {}) as AnyRecord)) {
    // Docusaurus 3.10's blog content no longer carries blogListPaginated (routes compute it), so
    // fall back to the content's own title/description and derive the list permalink from the
    // tags list path (<routeBasePath>/tags).
    const paginated = (blog?.blogListPaginated ?? [])[0]?.metadata as AnyRecord | undefined;
    const listPermalink =
      paginated?.permalink ??
      (typeof blog?.blogTagsListPath === 'string' ? (blog.blogTagsListPath as string).replace(/\/tags\/?$/, '') : undefined);
    if (!listPermalink) continue;
    const first = {
      permalink: listPermalink,
      blogTitle: paginated?.blogTitle ?? blog.blogTitle,
      blogDescription: paginated?.blogDescription ?? blog.blogDescription,
    } as AnyRecord;
    const posts = ((blog.blogPosts ?? []) as AnyRecord[]).map((p) => p.metadata as AnyRecord);
    changelogs.push({
      permalink: first.permalink,
      title: first.blogTitle || 'Changelog',
      description: first.blogDescription || undefined,
      posts: posts.map((m) => ({permalink: m.permalink, date: m.date, unlisted: m.unlisted})),
    });
    blogPermalinks.push(first.permalink, ...posts.map((m) => m.permalink as string));
  }
  return {nav, docs, sidebars, changelogs, blogPermalinks};
}

/** Build-folder path of a route's file: /docs/ -> index.<ext>, /docs/a/b -> a/b.<ext>. */
function routeFile(outDir: string, baseUrl: string, permalink: string, ext: string): string {
  const rel = stripTrailingSlash(permalink).slice(stripTrailingSlash(baseUrl).length).replace(/^\/+/, '');
  return path.join(outDir, `${rel || 'index'}${ext}`);
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({length: Math.min(limit, items.length)}, async () => {
    while (next < items.length) await fn(items[next++]!);
  });
  await Promise.all(workers);
}

export default async function signalwireLlmsTxt(
  context: LoadContext,
  options: SignalWireLlmsOptions,
): Promise<Plugin<unknown>> {
  const {default: llmsTxtPlugin} = await import('@signalwire/docusaurus-plugin-llms-txt');
  const settings = readFernPlatformSettings();
  const {baseUrl} = context.siteConfig;
  let captured: Captured | undefined;
  // The nav is only there once content is loaded; exports are written in postBuild.
  const preamble = (permalink: string): string =>
    markdownPreamble(captured?.nav ?? {products: []}, permalink, settings.pageDirective);
  const inner = llmsTxtPlugin(context, {
    ...options.plugin,
    markdown: {...options.plugin.markdown, ...markdownFromSource({preamble})},
  }) as Plugin<unknown>;

  return {
    ...inner,
    async allContentLoaded(args) {
      await inner.allContentLoaded?.(args);
      captured = capture(args.allContent);
    },
    async postBuild(props) {
      await inner.postBuild?.(props);
      const {outDir} = props;
      const started = Date.now();

      // 1. Root llms.txt, verbatim.
      await fs.copyFile(settings.llmsTxtPath, path.join(outDir, 'llms.txt'));
      // Fern answers llms-full.txt with a redirect to llms.txt (provisioning/nginx), so never ship one.
      await fs.rm(path.join(outDir, 'llms-full.txt'), {force: true});

      // 5. robots.txt
      await fs.writeFile(path.join(outDir, 'robots.txt'), options.robotsTxt);

      // 6. The raw OpenAPI and AsyncAPI specs, linked from the indexes.
      await writeSpecFiles(outDir, baseUrl);

      if (!captured) {
        logger.warn('[platform] llms-txt: no loaded content captured; skipped indexes and alternate links.');
        return;
      }
      const {nav} = captured;

      // 4. Point every HTML page at its export.
      const pages = [...captured.docs.map((d) => d.permalink), ...captured.blogPermalinks];
      let exported = 0;
      await mapLimit(pages, 32, async (permalink) => {
        if (!existsSync(routeFile(outDir, baseUrl, permalink, '.md'))) return;
        exported++;
        const htmlFile = routeFile(outDir, baseUrl, permalink, '.html');
        if (!existsSync(htmlFile)) return;
        const html = await fs.readFile(htmlFile, 'utf8');
        if (html.includes('type="text/markdown"')) return;
        const href = `${SITE_ORIGIN}${stripTrailingSlash(permalink)}.md`;
        const tag = `<link rel="alternate" type="text/markdown" href="${href}">`;
        await fs.writeFile(htmlFile, html.replace('</head>', `${tag}</head>`));
      });

      // 3. Indexes.
      const {files, warnings} = buildLlmsIndexes({
        nav,
        sidebars: captured.sidebars,
        docs: captured.docs,
        changelogs: captured.changelogs,
        directive: settings.pageDirective,
        readMarkdown: (permalink) => {
          const f = routeFile(outDir, baseUrl, permalink, '.md');
          return existsSync(f) ? readFileSync(f, 'utf8') : undefined;
        },
      });
      for (const w of warnings) logger.warn(`[platform] llms-txt: ${w}`);
      for (const file of files) {
        const target = path.join(outDir, file.urlPath.slice(stripTrailingSlash(baseUrl).length));
        await fs.mkdir(path.dirname(target), {recursive: true});
        await fs.writeFile(target, file.content);
      }
      logger.info(
        `[platform] llms-txt: root llms.txt copied from ${path.relative(context.siteDir, settings.llmsTxtPath)}, ` +
          `${exported} Markdown exports, ${files.length} indexes written (${Date.now() - started} ms).`,
      );
    },
  };
}
