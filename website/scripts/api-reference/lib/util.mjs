/**
 * Shared helpers for the API reference generator (area: api-reference).
 *
 * Slug and name casing follows Fern: Fern derives subpackage names with lodash
 * `camelCase` (tag "cXML Scripts" -> `cXmlScripts`) and URL slugs with lodash
 * `kebabCase` (`e911Addresses` -> `e-911-addresses`, operationId
 * `list_documents` -> `list-documents`). Using the same functions keeps every
 * generated URL identical to the live Fern site.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {load as loadYaml} from 'js-yaml';

const require = createRequire(import.meta.url);
const camelCase = require('lodash/camelCase');
const kebabCase = require('lodash/kebabCase');
const words = require('lodash/words');

export {camelCase, kebabCase};

/** website/ */
export const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
/** repo root (fern/ lives here) */
export const REPO_ROOT = path.resolve(SITE_DIR, '..');
export const fromSite = (...p) => path.resolve(SITE_DIR, ...p);
export const fromRepo = (...p) => path.resolve(REPO_ROOT, ...p);

export function readYaml(file) {
  return loadYaml(fs.readFileSync(file, 'utf8'));
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, text, 'utf8');
}

export function rmrf(p) {
  fs.rmSync(p, {recursive: true, force: true});
}

/** Join URL segments, dropping empty ones: urlJoin('/apis', '', 'rest') -> '/apis/rest'. */
export function urlJoin(...segments) {
  const parts = segments
    .flatMap((s) => String(s ?? '').split('/'))
    .filter((s) => s.length > 0);
  return '/' + parts.join('/');
}

/**
 * Words Fern keeps in capitals when it builds a display name from a package
 * name (live sidebar: "AI Chat", "AI Manual Say", but "Cxml Scripts" and
 * "Multi Factor Authentication"). Only used for packages the Fern yml doesn't
 * title explicitly.
 */
const ACRONYMS = new Set(['ai', 'api', 'id', 'sip', 'sms', 'mms', 'url', 'jwt', 'tts', 'swml', 'mfa', 'e911']);

/** Fern-style display name for a package name: `aiManualSay` -> "AI Manual Say". */
export function humanizePackageName(name) {
  return words(name)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

/** Case-insensitive, locale-aware label sort (matches Fern's `alphabetized` order). */
export function compareLabels(a, b) {
  return a.localeCompare(b, 'en', {sensitivity: 'base'});
}

/** Resolve a local JSON pointer ("#/components/schemas/Foo") inside `doc`. */
export function resolvePointer(doc, ref) {
  if (!ref.startsWith('#/')) throw new Error(`Only local $refs are supported: ${ref}`);
  return ref
    .slice(2)
    .split('/')
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((node, key) => (node == null ? undefined : node[key]), doc);
}
