import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import YAML from 'yaml';

export const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const REPO_ROOT = path.resolve(SITE_DIR, '..');

/** Path from the repo root. */
export const repoRel = (file) => path.relative(REPO_ROOT, file);

/** One Fern page starts with a byte-order mark. */
export const readText = (file) => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

export const readYaml = (file) => YAML.parse(readText(file));

export function splitFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  return m ? {data: YAML.parse(m[1]) ?? {}, body: text.slice(m[0].length)} : {data: {}, body: text};
}

const frontmatter = new Map();
export function readFrontmatter(file) {
  if (!frontmatter.has(file)) frontmatter.set(file, splitFrontmatter(readText(file)).data);
  return frontmatter.get(file);
}

/** How Fern makes a URL segment of a title. */
export const slugify = (title) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** An absolute /docs URL of the segments, which may hold slashes. */
export const joinUrl = (...segments) => ['/docs', ...segments.flat().flatMap((s) => s.split('/')).filter(Boolean)].join('/');

/** How Fern orders the entries of a folder. */
export function compareTitles(a, b) {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : Number(x > y);
}

/** Title of a folder without an index page: "PBX-Systems" -> "PBX Systems". */
export const dirTitle = (name) =>
  name
    .split(/[-_\s]+/)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

/** Files of a run, relative to website/. `commit` writes what changed and removes what the last run left over. */
export class Output {
  #files = new Map();

  write(file, text) {
    this.#files.set(file, text);
  }

  /** Hard links, because the assets are 100 MB. */
  link(file, source) {
    this.#files.set(file, {source});
  }

  /** The text of a file. */
  read(file) {
    return this.#files.get(file);
  }

  /** @param {string[]} folders  @param {(file: string) => boolean} keep  files of another generator */
  commit(folders, keep) {
    let written = 0;
    let deleted = 0;
    for (const folder of folders) {
      for (const entry of fs.globSync(`${folder}/**`, {cwd: SITE_DIR, withFileTypes: true})) {
        const file = path.relative(SITE_DIR, path.join(entry.parentPath, entry.name));
        if (entry.isDirectory() || this.#files.has(file) || keep(file)) continue;
        fs.rmSync(path.join(SITE_DIR, file));
        deleted++;
      }
    }
    for (const [file, content] of this.#files) {
      const target = path.join(SITE_DIR, file);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      if (content.source) {
        if (fs.statSync(target, {throwIfNoEntry: false})?.ino === fs.statSync(content.source).ino) continue;
        fs.rmSync(target, {force: true});
        try {
          fs.linkSync(content.source, target);
        } catch {
          fs.copyFileSync(content.source, target);
        }
      } else {
        if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') === content) continue;
        fs.writeFileSync(target, content);
      }
      written++;
    }
    return {written, deleted, total: this.#files.size};
  }
}
