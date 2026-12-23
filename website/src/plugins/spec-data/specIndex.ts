/**
 * Reads the Fern OpenAPI specs (read-only) for src/plugins/spec-data, which hands them to the
 * spec components (src/components/fern/spec) as generated JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import {load as loadYaml} from 'js-yaml';
import type {LoadedApi, OpenApiDoc} from '../../lib/spec/types';

export const SITE_DIR = path.resolve(__dirname, '../../..');
export const REPO_ROOT = path.resolve(SITE_DIR, '..');

/** Fern's API order (docs.yml): lookups without an `api` prop take the first hit. */
export const SPEC_FILES: {name: string; file: string; referenceBase: string}[] = [
  {name: 'signalwire-rest', file: 'fern/apis/signalwire-rest/openapi.yaml', referenceBase: '/docs/apis/rest'},
  {name: 'compatibility', file: 'fern/apis/compatibility/openapi.yaml', referenceBase: '/docs/compatibility-api/rest'},
];

export function loadApi(spec: (typeof SPEC_FILES)[number]): LoadedApi | null {
  const file = path.join(REPO_ROOT, spec.file);
  if (!fs.existsSync(file)) {
    console.warn(`[spec-data] ${spec.file} not found; spec components for the ${spec.name} API will not render.`);
    return null;
  }
  const doc = loadYaml(fs.readFileSync(file, 'utf8')) as OpenApiDoc;
  return {name: spec.name, doc, referenceBase: spec.referenceBase};
}

/** Live URLs, for linking an endpoint to its API reference page. */
export function loadLiveUrls(): string[] {
  const liveFile = path.join(SITE_DIR, 'migration/live-urls.txt');
  return fs.existsSync(liveFile) ? fs.readFileSync(liveFile, 'utf8').split('\n').filter(Boolean) : [];
}

export function specFilePaths(): string[] {
  return SPEC_FILES.map((s) => path.join(REPO_ROOT, s.file));
}
