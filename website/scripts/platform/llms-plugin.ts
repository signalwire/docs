/**
 * llms.txt and Markdown export, Fern-compatible.
 *
 * Wraps @signalwire/docusaurus-plugin-llms-txt (which turns every built HTML
 * page into `<page>.md` and powers the theme's copy-page button) and, once it
 * has finished, adds what Fern serves on top:
 *
 * 1. /docs/llms.txt is fern/llms.txt, byte for byte (hand-maintained, never forked).
 * 2. Every export starts with Fern's preamble ("This page is for <Product>." and
 *    the agents.page-directive line) and carries the frontmatter description
 *    under the H1.
 * 3. Per-product, per-version, per-section and changelog llms.txt indexes,
 *    built from nav.json, the sidebars and page descriptions (llms-indexes.ts).
 * 4. Each HTML page with an export gets `<link rel="alternate" type="text/markdown">`.
 * 5. /docs/robots.txt, the same as Fern's minus its internal API paths.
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
import {
  DocCatalogue,
  SITE_ORIGIN,
  buildLlmsIndexes,
  decorateMarkdown,
  markdownPreamble,
  stripTrailingSlash,
  type ChangelogLike,
  type DocLike,
  type NavLike,
  type SidebarItemLike,
} from './llms-indexes';

export type SignalWireLlmsOptions = {
  /** Options passed unchanged to @signalwire/docusaurus-plugin-llms-txt. */
  plugin: LlmsTxtPluginOptions;
  /** Contents of /docs/robots.txt. */
  robotsTxt: string;
};

interface Captured {
  nav: NavLike;
  docs: DocLike[];
  sidebars: Record<string, SidebarItemLike[]>;
  changelogs: ChangelogLike[];
  /** Permalinks of blog posts (changelog entries), which also get exports. */
  blogPermalinks: {permalink: string; description?: string}[];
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
    blogPermalinks.push({permalink: first.permalink, description: first.blogDescription || undefined});
    for (const m of posts) {
      const d = typeof m.frontMatter?.description === 'string' ? m.frontMatter.description : undefined;
      blogPermalinks.push({permalink: m.permalink, description: d});
    }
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
  const inner = llmsTxtPlugin(context, options.plugin) as Plugin<unknown>;
  const settings = readFernPlatformSettings();
  const {baseUrl} = context.siteConfig;
  let captured: Captured | undefined;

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
      // Fern answers llms-full.txt with a redirect to llms.txt (deploy/nginx), so never ship one.
      await fs.rm(path.join(outDir, 'llms-full.txt'), {force: true});

      // 5. robots.txt
      await fs.writeFile(path.join(outDir, 'robots.txt'), options.robotsTxt);

      if (!captured) {
        logger.warn('[platform] llms-txt: no loaded content captured; skipped indexes and export preambles.');
        return;
      }
      const {nav} = captured;

      // 2 + 4. Decorate every export and point its HTML page at it.
      const pages = [
        ...captured.docs.map((d) => ({permalink: d.permalink, description: DocCatalogue.description(d.frontMatter)})),
        ...captured.blogPermalinks,
      ];
      let decorated = 0;
      await mapLimit(pages, 32, async ({permalink, description}) => {
        const mdFile = routeFile(outDir, baseUrl, permalink, '.md');
        if (!existsSync(mdFile)) return;
        const md = await fs.readFile(mdFile, 'utf8');
        await fs.writeFile(mdFile, decorateMarkdown(md, markdownPreamble(nav, permalink, settings.pageDirective), description));
        decorated++;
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
          `${decorated} Markdown exports decorated, ${files.length} indexes written (${Date.now() - started} ms).`,
      );
    },
  };
}
