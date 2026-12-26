/**
 * The llms.txt files, which @signalwire/docusaurus-plugin-llms-txt leaves to the site (config/llms-txt.ts):
 *
 * - /docs/llms.txt is fern/llms.txt, byte for byte (hand-maintained).
 * - An index per product, version, section and changelog (indexes.ts).
 *
 * markdown/ has the rules for the Markdown exports themselves.
 */
import fs from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import logger from '@docusaurus/logger';
import type {LoadedPlugin} from '@docusaurus/types';
import type {AfterExport} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {readFernPlatformSettings} from '../../../config/fern-settings';
import {NAV_PATH} from '../../../config/paths';
import {
  buildLlmsIndexes,
  markdownPreamble,
  stripTrailingSlash,
  type ChangelogLike,
  type DocLike,
  type NavLike,
  type SidebarItemLike,
} from './indexes';

const readNav = (): NavLike => JSON.parse(readFileSync(NAV_PATH, 'utf8')) as NavLike;

/** The lines above the title of an export: product, version and the page directive. */
export function createPreamble(): (permalink: string) => string {
  const nav = readNav();
  const {pageDirective} = readFernPlatformSettings();
  return (permalink) => markdownPreamble(nav, permalink, pageDirective);
}

interface SiteContent {
  nav: NavLike;
  docs: DocLike[];
  sidebars: Record<string, SidebarItemLike[]>;
  changelogs: ChangelogLike[];
}

type AnyRecord = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function readContent(plugins: readonly LoadedPlugin[]): SiteContent {
  const contentOf = (name: string): AnyRecord[] => plugins.filter((p) => p.name === name).map((p) => p.content as AnyRecord);
  const versions = contentOf('docusaurus-plugin-content-docs').flatMap(
    ({loadedVersions}) => loadedVersions as {docs: DocLike[]; sidebars: SiteContent['sidebars']}[],
  );
  const blogs = contentOf('docusaurus-plugin-content-blog');
  return {
    nav: readNav(),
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

/** `afterExport`: writes the root llms.txt and every index, which quote the exports. */
export const writeLlmsFiles: AfterExport = async ({outDir, baseUrl, plugins}) => {
  const content = readContent(plugins);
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
  for (const w of warnings) logger.warn(`[llms-txt] ${w}`);
  for (const file of files) {
    const target = path.join(outDir, file.urlPath.slice(baseUrl.length));
    await fs.mkdir(path.dirname(target), {recursive: true});
    await fs.writeFile(target, file.content);
  }
  await fs.copyFile(settings.llmsTxtPath, path.join(outDir, 'llms.txt'));
  logger.info(`[llms-txt] root llms.txt and ${files.length} indexes written.`);
};
