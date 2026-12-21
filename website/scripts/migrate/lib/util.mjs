/**
 * Shared helpers for the Fern -> Docusaurus content converter.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import YAML from 'yaml';

export const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const REPO_ROOT = path.resolve(SITE_DIR, '..');
export const FERN_DIR = path.join(REPO_ROOT, 'fern');

export const OUT = {
  docs: path.join(SITE_DIR, 'docs'),
  snippets: path.join(SITE_DIR, 'snippets'),
  changelog: path.join(SITE_DIR, 'changelog'),
  staticAssets: path.join(SITE_DIR, 'static', 'assets'),
  generated: path.join(SITE_DIR, 'generated'),
  migration: path.join(SITE_DIR, 'migration'),
};

/** Repo-relative POSIX path. */
export const repoRel = (abs) => path.relative(REPO_ROOT, abs).split(path.sep).join('/');

/** Read a UTF-8 text file, dropping a leading byte-order mark (one Fern page has one). */
export const readText = (p) => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');

export function readYaml(p) {
  return YAML.parse(readText(p));
}

/**
 * Split a Fern MDX file into frontmatter (parsed YAML object) and body.
 * Fern frontmatter is a leading `---` fenced YAML block.
 */
export function splitFrontmatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!m) return {data: {}, body: src, raw: ''};
  let data;
  try {
    data = YAML.parse(m[1]) ?? {};
  } catch (err) {
    throw new Error(`invalid frontmatter YAML: ${err.message}`);
  }
  return {data, body: src.slice(m[0].length), raw: m[1]};
}

/** Cache of parsed frontmatter per absolute path. */
const fmCache = new Map();
export function readFrontmatter(abs) {
  if (!fmCache.has(abs)) fmCache.set(abs, splitFrontmatter(readText(abs)).data);
  return fmCache.get(abs);
}

/**
 * Fern-style slugify for nav titles (only used where a page has no frontmatter
 * slug: tab/section/variant/changelog segments). Lowercase, ASCII words joined by '-'.
 */
export function slugify(s) {
  return String(s)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Join URL segments into an absolute /docs path. */
export function joinUrl(...segments) {
  const parts = segments
    .flat()
    .filter((s) => s !== undefined && s !== null && s !== '')
    .flatMap((s) => String(s).split('/'))
    .filter(Boolean);
  return '/docs' + (parts.length ? '/' + parts.join('/') : '');
}

/** "/docs/platform/foo" -> "/platform/foo"; "/docs" -> "/". */
export const urlToSlug = (url) => (url === '/docs' ? '/' : url.replace(/^\/docs/, ''));

/** "/docs/platform/foo" -> "platform/foo"; "/docs" -> "index". */
export const urlToDocId = (url) => (url === '/docs' ? 'index' : url.replace(/^\/docs\//, ''));

/** Case-insensitive code-point compare (how Fern orders folder entries by title). */
export function compareTitles(a, b) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Title for a directory with no index page: "PBX-Systems" -> "PBX Systems", "methods" -> "Methods". */
export function dirTitle(name) {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** Stable JSON for generated files. */
export const toJson = (v) => JSON.stringify(v, null, 2) + '\n';

/**
 * Idempotent output writer. Collects every file the run produces; `commit()`
 * writes only files whose bytes changed and deletes stale files under the
 * managed roots (never touching protected paths).
 */
export class OutputSet {
  constructor() {
    /** @type {Map<string, {content?: string|Buffer, copyFrom?: string}>} */
    this.files = new Map();
    this.roots = [];
    this.protect = [];
  }
  manage(root, {protect = []} = {}) {
    this.roots.push(root);
    this.protect.push(...protect);
  }
  write(abs, content) {
    if (this.files.has(abs) && this.files.get(abs).content !== content) {
      throw new Error(`two different outputs for ${repoRel(abs)}`);
    }
    this.files.set(abs, {content});
  }
  copy(abs, from) {
    this.files.set(abs, {copyFrom: from});
  }
  has(abs) {
    return this.files.has(abs);
  }
  isProtected(abs) {
    return this.protect.some((p) => abs === p || abs.startsWith(p + path.sep));
  }
  commit() {
    const stats = {written: 0, unchanged: 0, copied: 0, deleted: 0};
    for (const [abs, spec] of this.files) {
      fs.mkdirSync(path.dirname(abs), {recursive: true});
      if (spec.copyFrom) {
        const src = fs.statSync(spec.copyFrom);
        let same = false;
        try {
          const dst = fs.statSync(abs);
          same = dst.size === src.size && dst.mtimeMs >= src.mtimeMs;
        } catch {}
        if (same) {
          stats.unchanged++;
          continue;
        }
        try {
          fs.rmSync(abs, {force: true});
          fs.linkSync(spec.copyFrom, abs); // hard link: no extra disk for ~100 MB of images
        } catch {
          fs.copyFileSync(spec.copyFrom, abs);
        }
        stats.copied++;
        continue;
      }
      let prev = null;
      try {
        prev = fs.readFileSync(abs, typeof spec.content === 'string' ? 'utf8' : undefined);
      } catch {}
      if (prev !== null && (typeof spec.content === 'string' ? prev === spec.content : Buffer.compare(prev, spec.content) === 0)) {
        stats.unchanged++;
        continue;
      }
      fs.writeFileSync(abs, spec.content);
      stats.written++;
    }
    for (const root of this.roots) {
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root, {recursive: true, withFileTypes: true})) {
        if (!entry.isFile() && !entry.isSymbolicLink()) continue;
        const abs = path.join(entry.parentPath ?? entry.path, entry.name);
        if (this.files.has(abs) || this.isProtected(abs)) continue;
        fs.rmSync(abs, {force: true});
        stats.deleted++;
      }
      pruneEmptyDirs(root, this);
    }
    return stats;
  }
}

function pruneEmptyDirs(dir, set) {
  if (set.isProtected(dir)) return false;
  let empty = true;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!pruneEmptyDirs(abs, set)) empty = false;
      else if (!set.roots.includes(abs)) fs.rmdirSync(abs);
    } else empty = false;
  }
  return empty;
}

export class Log {
  constructor() {
    this.warnings = [];
    this.notes = [];
  }
  warn(kind, message, extra = {}) {
    this.warnings.push({kind, message, ...extra});
  }
  note(kind, message, extra = {}) {
    this.notes.push({kind, message, ...extra});
  }
}
