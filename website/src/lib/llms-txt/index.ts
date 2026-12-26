/**
 * The llms.txt files, which @signalwire/docusaurus-plugin-llms-txt leaves to the site (config/llms-txt.ts):
 *
 * - /docs/llms.txt is website/llms.txt, byte for byte (hand-maintained).
 * - An index per product, version, section and the changelog's (indexes.ts).
 *
 * markdown/ has the rules for the Markdown exports themselves.
 */
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import logger from '@docusaurus/logger';
import type {LoadedPlugin} from '@docusaurus/types';
import type {LoadedContent as DocsContent} from '@docusaurus/plugin-content-docs';
import type {BlogContent} from '@docusaurus/plugin-content-blog';
import type {AfterExport} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {PAGE_DIRECTIVE} from '../../../config/agents';
import {CHANGELOG} from '../../../config/changelog';
import {PRODUCTS} from '../../../config/nav';
import {fromSite} from '../../../config/paths';
import type {NavProduct, NavTab} from '../nav/types';
import {buildLlmsIndexes, stripTrailingSlash, type ChangelogLike, type ProductLike, type SidebarItemLike} from './indexes';

/** The pages of each product, by the docs instance that has them. */
function readProducts(plugins: readonly LoadedPlugin[]): ProductLike[] {
  const instances = new Map(
    plugins.filter((p) => p.name === 'docusaurus-plugin-content-docs').map((p) => [p.options.id, (p.content as DocsContent).loadedVersions]),
  );
  const sidebarsOf = ({tabs = [], sidebar}: Pick<NavProduct, 'tabs' | 'sidebar'>) => [
    ...(sidebar ? [{name: sidebar, labels: []}] : []),
    ...tabs.flatMap(({label, sidebar: own, variants}: NavTab) => [
      ...(own ? [{name: own, labels: [label]}] : []),
      ...(variants ?? []).map((v) => ({name: v.sidebar, labels: [label, v.label]})),
    ]),
  ];
  // Home's index is the root llms.txt.
  return PRODUCTS.filter(({path}) => path).map((product) => ({
    label: product.label,
    path: `/docs/${product.path}`,
    versions: (instances.get(product.path) ?? instances.get('default')!).map((version) => ({
      label: version.label,
      path: product.versions ? version.path : `/docs/${product.path}`,
      sidebars: sidebarsOf(product.versions?.[version.versionName] ?? product).map(({name, labels}) => ({
        name,
        labels,
        items: version.sidebars[name] as SidebarItemLike[],
        docs: version.docs,
      })),
    })),
  }));
}

function readChangelog(plugins: readonly LoadedPlugin[]): ChangelogLike {
  const {blogPosts} = plugins.find((p) => p.name === 'docusaurus-plugin-content-blog')!.content as BlogContent;
  return {
    permalink: `/docs/${CHANGELOG.path}`,
    title: CHANGELOG.title,
    description: CHANGELOG.description,
    posts: blogPosts.map(({metadata: {permalink, title, unlisted}}) => ({permalink, title, unlisted})),
  };
}

/** `afterExport`: writes the root llms.txt and every index, which quote the exports. */
export const writeLlmsFiles: AfterExport = async ({outDir, baseUrl, plugins}) => {
  /** /docs/ -> index.md, /docs/a/b -> a/b.md */
  const exportFile = (permalink: string): string =>
    path.join(outDir, `${stripTrailingSlash(permalink).slice(baseUrl.length) || 'index'}.md`);
  const files = buildLlmsIndexes({
    products: readProducts(plugins),
    changelog: readChangelog(plugins),
    directive: PAGE_DIRECTIVE,
    readMarkdown: (permalink) => readFileSync(exportFile(permalink), 'utf8'),
  });
  for (const file of files) {
    const target = path.join(outDir, file.urlPath.slice(baseUrl.length));
    await fs.mkdir(path.dirname(target), {recursive: true});
    await fs.writeFile(target, file.content);
  }
  await fs.copyFile(fromSite('llms.txt'), path.join(outDir, 'llms.txt'));
  logger.info(`[llms-txt] root llms.txt and ${files.length} indexes written.`);
};
