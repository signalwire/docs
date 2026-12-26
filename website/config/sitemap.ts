/**
 * Sitemap at /docs/sitemap.xml: one <url> per page with <loc> and <lastmod>.
 *
 * An API page is as new as its spec. Until the cutover (migration/CUTOVER.md) every other page is as
 * new as the fern/ file it comes from, in generated/sources.json.
 *
 * Needs the full git history. Without git the build stops; SITEMAP_LASTMOD=off skips the dates.
 */
import path from 'node:path';
import type {VcsConfig} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {getVcsPreset} from '@docusaurus/utils';
import sources from '../generated/sources.json';
import {apiOfPage, specFile} from './api-specs.mjs';
import {fromRepo, fromSite} from './paths';

type SitemapOptions = NonNullable<Exclude<Preset.Options['sitemap'], false>>;

const git = getVcsPreset('git-eager');

function sourceOf(page: string): string {
  const api = apiOfPage(page);
  if (api) return specFile(api);
  const source = (sources as Record<string, string>)[path.relative(fromSite(), page)];
  return source ? fromRepo(source) : page;
}

/** `future.experimental_vcs`: git history, looked up by a page's source. */
export const sourceVcs: VcsConfig =
  process.env.SITEMAP_LASTMOD === 'off'
    ? getVcsPreset('disabled')
    : {
        initialize: git.initialize,
        getFileCreationInfo: (page) => git.getFileCreationInfo(sourceOf(page)),
        getFileLastUpdateInfo: (page) => git.getFileLastUpdateInfo(sourceOf(page)),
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
