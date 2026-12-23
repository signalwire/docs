/**
 * Sitemap at /docs/sitemap.xml, matching Fern's: one <url> per page with
 * <loc> and <lastmod> (ISO 8601 datetime), nothing else.
 *
 * lastmod: Fern stamps each page with when its content last changed. The
 * closest faithful source here is the last git commit that touched the page's
 * Fern source (`fern_source` frontmatter, which content writes on every
 * generated doc), or the doc file itself when it is tracked. Docusaurus' own
 * last-update support can't be used: website/docs is generated and gitignored.
 *
 * One `git log` call builds the whole map. A shallow clone gives every page
 * the same date, and no git at all gives no lastmod (logged, never invented).
 * Set SITEMAP_LASTMOD=off to skip the git call.
 *
 * Docusaurus-only routes that Fern never had (blog tag/archive/author and
 * pagination pages, search) are filtered out.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import logger from '@docusaurus/logger';
import {flattenRoutes, createMatcher} from '@docusaurus/utils';
import type {RouteConfig} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {REPO_ROOT, SITE_DIR} from '../../config/paths';

type SitemapOptions = NonNullable<Exclude<Preset.Options['sitemap'], false>>;

/** Docusaurus-generated routes Fern's sitemap never listed. */
export const SITEMAP_IGNORE_PATTERNS = [
  '/docs/search',
  '/docs/**/tags',
  '/docs/**/tags/**',
  '/docs/**/archive',
  '/docs/**/authors',
  '/docs/**/authors/**',
  '/docs/**/page/+([0-9])',
];

let gitDates: Map<string, string> | null | undefined;

/** Repo-relative path -> ISO date of the last commit touching it. */
function loadGitDates(): Map<string, string> | null {
  if (gitDates !== undefined) return gitDates;
  if (process.env.SITEMAP_LASTMOD === 'off') return (gitDates = null);
  try {
    const out = execFileSync(
      'git',
      ['log', '--format=%x00%cI', '--name-only', '--no-renames', '--', 'fern', 'website/docs', 'website/changelog'],
      {cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore']},
    );
    const map = new Map<string, string>();
    let current = '';
    for (const line of out.split('\n')) {
      if (line.startsWith('\0')) current = new Date(line.slice(1).trim()).toISOString();
      else if (line && current && !map.has(line)) map.set(line, current); // newest commit first
    }
    gitDates = map;
  } catch {
    logger.warn('[platform] sitemap: git history unavailable, so the sitemap has no lastmod.');
    gitDates = null;
  }
  return gitDates;
}

const FERN_SOURCE_RE = /^fern_source:\s*["']?([^"'\n]+?)["']?\s*$/m;

function fernSourceOf(sourceFilePath: string): string | undefined {
  try {
    const abs = path.resolve(SITE_DIR, sourceFilePath);
    const head = fs.readFileSync(abs, 'utf8').slice(0, 4096);
    const fm = head.startsWith('---') ? head.slice(0, head.indexOf('\n---', 3) + 1) : '';
    return FERN_SOURCE_RE.exec(fm)?.[1];
  } catch {
    return undefined;
  }
}

function lastmodFor(route: RouteConfig, dates: Map<string, string>): string | undefined {
  const source = route.metadata?.sourceFilePath;
  if (!source) return undefined;
  const fern = fernSourceOf(source);
  if (fern && dates.has(fern)) return dates.get(fern);
  const repoRel = path.relative(REPO_ROOT, path.resolve(SITE_DIR, source)).split(path.sep).join('/');
  return dates.get(repoRel);
}

export const sitemapOptions: SitemapOptions = {
  // Fern lists neither changefreq nor priority.
  changefreq: null,
  priority: null,
  lastmod: 'datetime',
  ignorePatterns: SITEMAP_IGNORE_PATTERNS,
  async createSitemapItems({defaultCreateSitemapItems, ...params}) {
    // Without `metadata`, Docusaurus doesn't look the dates up itself: its lookup throws when there
    // is no git history (a Docker build from a worktree or an archive). lastmodFor finds them below.
    const undated = flattenRoutes(params.routes).map((route) => ({...route, metadata: undefined}));
    const items = await defaultCreateSitemapItems({...params, routes: undated});
    const dates = loadGitDates();
    const ignore = createMatcher(SITEMAP_IGNORE_PATTERNS);
    const byUrl = new Map<string, RouteConfig>();
    for (const route of flattenRoutes(params.routes)) byUrl.set(params.siteConfig.url + route.path, route);
    // Fern lists the homepage as https://signalwire.com/docs, without the trailing slash.
    const homepage = params.siteConfig.url + params.siteConfig.baseUrl;
    return items
      .filter((item) => !ignore(item.url.slice(params.siteConfig.url.length)))
      .map((item) => {
        const route = byUrl.get(item.url);
        const lastmod = dates && route ? lastmodFor(route, dates) : undefined;
        const url = item.url === homepage ? homepage.replace(/\/$/, '') : item.url;
        return {...item, url, lastmod: lastmod ?? null};
      });
  },
};
