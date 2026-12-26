import fs from 'node:fs';
import path from 'node:path';

const SITE_DIR = path.resolve(import.meta.dirname, '../..');

/** Folders of pages, and their URL after /docs/. */
const folders = () => [
  ...fs.readdirSync(path.join(SITE_DIR, 'docs')).flatMap((name) => (/^[._]/.test(name) ? [] : [[`docs/${name}`, name === 'default' ? '' : `${name}/`]])),
  ...JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'browser-sdk_versions.json'), 'utf8')).map((v) => [`browser-sdk_versioned_docs/version-${v}`, `browser-sdk/${v}/`]),
];

/** The text of every doc by its path after /docs/, `index` for the homepage. */
export function readPages() {
  const pages = new Map();
  for (const [folder, base] of folders()) {
    const root = path.join(SITE_DIR, folder);
    for (const file of fs.readdirSync(root, {recursive: true}).filter((f) => f.endsWith('.mdx'))) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      const slug = /^slug: *["']?\/([^"'\n]+)/m.exec(text)?.[1] ?? file.replace(/(\.api)?\.mdx$/, '').replace(/(^|\/)index$/, '');
      pages.set((base + slug).replace(/\/$/, '') || 'index', text);
    }
  }
  return pages;
}
