import path from 'node:path';

const SITE_DIR = path.resolve(__dirname, '..');

/** Absolute path of a file in website/. */
export const fromSite = (...segments: string[]): string => path.resolve(SITE_DIR, ...segments);

/** Absolute path of a file in the repo. */
export const fromRepo = (...segments: string[]): string => path.resolve(SITE_DIR, '..', ...segments);

/** Folders with the site's MDX: pages, partials and changelog entries. */
export const MDX_DIRS = ['docs', 'browser-sdk_versioned_docs', 'changelog'].map((dir) => fromSite(dir));
