/**
 * Sitemap at /docs/sitemap.xml: one <url> per page with <loc> and <lastmod>.
 *
 * website/docs and website/changelog are generated and gitignored, so a page's date is that of
 * the fern/ file it comes from (`fern_source` in its front matter). Once they are tracked,
 * `sourceVcs` can go: Docusaurus finds the dates itself.
 *
 * Needs the full git history. Without git the build stops; SITEMAP_LASTMOD=off skips the dates.
 */
import fs from 'node:fs/promises';
import type {VcsConfig} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {DEFAULT_PARSE_FRONT_MATTER, getVcsPreset} from '@docusaurus/utils';
import {fromRepo, fromSite} from '../../config/paths';

type SitemapOptions = NonNullable<Exclude<Preset.Options['sitemap'], false>>;

const git = getVcsPreset('git-eager');

async function sourceOf(page: string): Promise<string> {
  const file = fromSite(page);
  const fileContent = await fs.readFile(file, 'utf8');
  const {frontMatter} = await DEFAULT_PARSE_FRONT_MATTER({filePath: file, fileContent});
  return typeof frontMatter.fern_source === 'string' ? fromRepo(frontMatter.fern_source) : file;
}

/** `future.experimental_vcs`: git history, looked up by a page's source in fern/. */
export const sourceVcs: VcsConfig =
  process.env.SITEMAP_LASTMOD === 'off'
    ? getVcsPreset('disabled')
    : {
        initialize: git.initialize,
        getFileCreationInfo: async (page) => git.getFileCreationInfo(await sourceOf(page)),
        getFileLastUpdateInfo: async (page) => git.getFileLastUpdateInfo(await sourceOf(page)),
      };

/** Docusaurus routes that aren't pages of their own. */
const SITEMAP_IGNORE_PATTERNS = [
  '/docs/search',
  '/docs/**/tags',
  '/docs/**/tags/**',
  '/docs/**/archive',
  '/docs/**/authors',
  '/docs/**/authors/**',
  '/docs/**/page/+([0-9])',
];

const HOMEPAGE = 'https://signalwire.com/docs';
const CHANGELOG = `${HOMEPAGE}/platform/changelog`;

export const sitemapOptions: SitemapOptions = {
  changefreq: null,
  priority: null,
  lastmod: 'datetime',
  ignorePatterns: SITEMAP_IGNORE_PATTERNS,
  async createSitemapItems({defaultCreateSitemapItems, ...params}) {
    const items = await defaultCreateSitemapItems(params);
    // The changelog's list page has no source file: it changes with its newest entry.
    const entryDates = items.filter((i) => i.url.startsWith(`${CHANGELOG}/`)).map((i) => i.lastmod ?? '');
    return items.map((item) => {
      if (item.url === `${HOMEPAGE}/`) return {...item, url: HOMEPAGE};
      if (item.url === CHANGELOG) return {...item, lastmod: entryDates.sort().at(-1) || null};
      return item;
    });
  },
};
