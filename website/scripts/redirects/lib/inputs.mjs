/**
 * Inputs shared by gen:redirects, check and test-nginx: the rules, the site's pages and versions,
 * the section roots that Fern redirected, and old URLs to test with.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPages} from '../../lib/pages.mjs';
import {parseRedirects} from './rules.mjs';

export const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const REPO_ROOT = path.resolve(SITE_DIR, '..');
export const fromSite = (...p) => path.resolve(SITE_DIR, ...p);
export const fromRepo = (...p) => path.resolve(REPO_ROOT, ...p);

export const BASE = '/docs';
const CHANGELOG = `${BASE}/platform/changelog`;

export const PATHS = {
  redirects: fromRepo('fern/redirects.yml'),
  liveSnapshot: fromSite('scripts/redirects/data/fern-live.json'),
  candidates: fromSite('scripts/redirects/data/old-url-candidates.txt'),
  nginxDir: fromSite('provisioning/nginx'),
};

const readLines = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

/** @returns {Set<string>} the site's pages, e.g. /docs/platform/getting-started. Run `yarn gen:api` before. */
export function loadLiveUrls() {
  const posts = fs.readdirSync(fromSite('changelog')).flatMap((file) => {
    const date = /^(\d+)-0?(\d+)-0?(\d+)\.mdx$/.exec(file);
    return date ? [`${CHANGELOG}/${date.slice(1).join('/')}`] : [];
  });
  return new Set([...[...pages().keys()].map((page) => (page === 'index' ? BASE : `${BASE}/${page}`)), CHANGELOG, ...posts]);
}

/** Old URL candidates (one path per line), used to expand wildcard rules. */
export function loadCandidates() {
  return fs.existsSync(PATHS.candidates) ? readLines(PATHS.candidates) : [];
}

export function loadLiveSnapshot() {
  return fs.existsSync(PATHS.liveSnapshot) ? JSON.parse(fs.readFileSync(PATHS.liveSnapshot, 'utf8')) : null;
}

export function loadFernRules() {
  return parseRedirects(PATHS.redirects);
}

/**
 * Fern served the current Browser SDK version both without and with its version segment
 * (/docs/browser-sdk/x and /docs/browser-sdk/v4/x). The site has the pages without it, so the others
 * redirect. `defaultSlug` is CURRENT_BROWSER_SDK in config/docs.ts.
 */
export const versionAliases = () => [
  {
    displayName: 'Browser SDK',
    prefix: `${BASE}/browser-sdk`,
    defaultSlug: 'v4',
    otherSlugs: JSON.parse(fs.readFileSync(fromSite('browser-sdk_versions.json'), 'utf8')),
  },
];

let cache;
const pages = () => (cache ??= readPages());
