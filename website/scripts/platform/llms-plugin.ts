/**
 * llms.txt and Markdown exports.
 *
 * Wraps @signalwire/docusaurus-plugin-llms-txt, which writes `<page>.md` for every page from
 * its MDX source and the specs (markdown/index.ts), and adds what it can't do:
 *
 * - /docs/llms.txt is fern/llms.txt, byte for byte (hand-maintained).
 * - llms.txt indexes per product, version, section and changelog (llms-indexes.ts).
 *
 * A wrapper, because Docusaurus runs every plugin's postBuild in parallel: the indexes quote the
 * exports, and the inner plugin writes an llms.txt of its own.
 */
import fs from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import logger from '@docusaurus/logger';
import type {AllContent, LoadContext, Plugin} from '@docusaurus/types';
import type {PluginOptions} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {readFernPlatformSettings} from './fern-settings';
import {
  buildLlmsIndexes,
  markdownPreamble,
  stripTrailingSlash,
  type ChangelogLike,
  type DocLike,
  type NavLike,
  type SidebarItemLike,
} from './llms-indexes';
import {markdownFromSource} from './markdown';

interface SiteContent {
  nav: NavLike;
  docs: DocLike[];
  sidebars: Record<string, SidebarItemLike[]>;
  changelogs: ChangelogLike[];
}

type AnyRecord = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function readContent(allContent: AllContent): SiteContent {
  const nav = ((allContent['signalwire-nav'] as AnyRecord | undefined)?.default ?? {products: []}) as NavLike;
  const docsContent = (allContent['docusaurus-plugin-content-docs'] as AnyRecord | undefined)?.default as
    | AnyRecord
    | undefined;
  const versions = (docsContent?.loadedVersions ?? []) as {docs: DocLike[]; sidebars: SiteContent['sidebars']}[];
  const blogs = Object.values((allContent['docusaurus-plugin-content-blog'] ?? {}) as Record<string, AnyRecord>);
  return {
    nav,
    docs: versions.flatMap((v) => v.docs),
    sidebars: Object.assign({}, ...versions.map((v) => v.sidebars)),
    changelogs: blogs.map((blog) => ({
      // The only list path in the blog plugin's content is that of the tags page below it.
      permalink: (blog.blogTagsListPath as string).replace(/\/tags\/?$/, ''),
      title: blog.blogTitle || 'Changelog',
      description: blog.blogDescription || undefined,
      posts: (blog.blogPosts as AnyRecord[]).map(({metadata: m}) => ({permalink: m.permalink, date: m.date, unlisted: m.unlisted})),
    })),
  };
}

/** Writes the root llms.txt and every index. The Markdown exports must be in `outDir` already. */
async function writeLlmsFiles(outDir: string, baseUrl: string, content: SiteContent): Promise<void> {
  const settings = readFernPlatformSettings();
  /** /docs/ -> index.md, /docs/a/b -> a/b.md */
  const exportFile = (permalink: string): string =>
    path.join(outDir, `${stripTrailingSlash(permalink).slice(baseUrl.length) || 'index'}.md`);
  const {files, warnings} = buildLlmsIndexes({
    ...content,
    directive: settings.pageDirective,
    readMarkdown: (permalink) => {
      const file = exportFile(permalink);
      return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    },
  });
  for (const w of warnings) logger.warn(`[platform] llms-txt: ${w}`);
  for (const file of files) {
    const target = path.join(outDir, file.urlPath.slice(baseUrl.length));
    await fs.mkdir(path.dirname(target), {recursive: true});
    await fs.writeFile(target, file.content);
  }
  await fs.copyFile(settings.llmsTxtPath, path.join(outDir, 'llms.txt'));
  logger.info(`[platform] llms-txt: root llms.txt and ${files.length} indexes written.`);
}

export default async function signalwireLlmsTxt(context: LoadContext, options: PluginOptions): Promise<Plugin<unknown>> {
  const {default: llmsTxtPlugin} = await import('@signalwire/docusaurus-plugin-llms-txt');
  const {pageDirective} = readFernPlatformSettings();
  let content: SiteContent;
  // Exports are written in postBuild, after allContentLoaded.
  const preamble = (permalink: string): string => markdownPreamble(content.nav, permalink, pageDirective);
  const inner = llmsTxtPlugin(context, {
    ...options,
    markdown: {...options.markdown, ...markdownFromSource({preamble})},
  }) as Plugin<unknown>;

  return {
    ...inner,
    async allContentLoaded(args) {
      await inner.allContentLoaded?.(args);
      content = readContent(args.allContent);
    },
    async postBuild(props) {
      await inner.postBuild?.(props);
      await writeLlmsFiles(props.outDir, props.baseUrl, content);
    },
  };
}
