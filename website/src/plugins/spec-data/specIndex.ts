/**
 * Loads the Fern OpenAPI specs (read-only) and answers the lookups Fern's spec components make:
 *
 *   endpoint="POST /api/calling/calls"   → operation (method + literal path, as Fern matches it)
 *   type="Calling.CallResponse"          → components.schemas["Calling.CallResponse"]
 *   webhook="recording_status_callback"  → the webhook whose operationId matches
 *
 * Fern searches its APIs in docs.yml order and takes the first hit; signalwire-rest comes first,
 * then compatibility. An `api` prop (or Fern's `api::endpoint` namespace prefix) pins one API.
 */
import fs from 'node:fs';
import path from 'node:path';
import {load as loadYaml} from 'js-yaml';
import type {EndpointMatch, JsonSchema, LoadedApi, OpenApiDoc, OperationObject, ParameterObject} from '../../lib/spec/types';

export const SITE_DIR = path.resolve(__dirname, '../../..');
export const REPO_ROOT = path.resolve(SITE_DIR, '..');

export const SPEC_FILES: {name: string; file: string; referenceBase: string}[] = [
  {name: 'signalwire-rest', file: 'fern/apis/signalwire-rest/openapi.yaml', referenceBase: '/docs/apis/rest'},
  {name: 'compatibility', file: 'fern/apis/compatibility/openapi.yaml', referenceBase: '/docs/compatibility-api/rest'},
];

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace'];

export class SpecIndex {
  readonly apis: LoadedApi[];
  private liveUrls: string[];

  constructor(apis: LoadedApi[], liveUrls: string[]) {
    this.apis = apis;
    this.liveUrls = liveUrls;
  }

  private pick(apiName?: string): LoadedApi[] {
    return apiName ? this.apis.filter((a) => a.name === apiName) : this.apis;
  }

  /** "POST /api/x/{id}" (optionally "api-name::POST /api/x/{id}") */
  findEndpoint(endpoint: string, apiName?: string): EndpointMatch | null {
    let spec = endpoint.trim();
    const ns = /^([\w-]+)::\s*(.*)$/.exec(spec);
    if (ns) {
      apiName = apiName ?? ns[1];
      spec = ns[2];
    }
    const m = /^([A-Za-z]+)\s+(\S+)$/.exec(spec);
    if (!m) return null;
    const method = m[1].toLowerCase();
    const wanted = m[2];
    // Path params may be written with different names than the spec (`{id}` vs `{queue_id}`).
    const shape = (p: string) => p.replace(/\{[^}]+\}/g, '{}').replace(/\/$/, '');
    for (const api of this.pick(apiName)) {
      const paths = api.doc.paths ?? {};
      const key = paths[wanted] ? wanted : Object.keys(paths).find((p) => shape(p) === shape(wanted));
      const item = key ? paths[key] : undefined;
      const op = item?.[method] as OperationObject | undefined;
      if (key && item && op) {
        const pathParameters = ((item.parameters as ParameterObject[] | undefined) ?? []).map((p) => this.param(api, p));
        return {api, method: method.toUpperCase(), path: key, operation: op, pathParameters};
      }
    }
    return null;
  }

  findSchema(name: string, apiName?: string): {api: LoadedApi; schema: JsonSchema} | null {
    for (const api of this.pick(apiName)) {
      const schemas = api.doc.components?.schemas ?? {};
      const schema = schemas[name] ?? Object.values(schemas).find((s) => s.title === name);
      if (schema) return {api, schema};
    }
    return null;
  }

  findWebhook(id: string, apiName?: string): {api: LoadedApi; name: string; operation: OperationObject} | null {
    let wanted = id.trim();
    const ns = /^([\w-]+)::\s*(.*)$/.exec(wanted);
    if (ns) {
      apiName = apiName ?? ns[1];
      wanted = ns[2];
    }
    for (const api of this.pick(apiName)) {
      for (const [name, item] of Object.entries(api.doc.webhooks ?? {})) {
        for (const method of METHODS) {
          const op = item[method];
          if (op && (op.operationId === wanted || name === wanted)) return {api, name, operation: op};
        }
      }
    }
    return null;
  }

  /** Resolve a parameter $ref. */
  param(api: LoadedApi, p: ParameterObject): ParameterObject {
    if (p.$ref) {
      const name = p.$ref.split('/').pop()!;
      return api.doc.components?.parameters?.[name] ?? p;
    }
    return p;
  }

  /** Every parameter of an operation (path-item level first), $refs resolved. */
  parameters(match: EndpointMatch): ParameterObject[] {
    const own = (match.operation.parameters ?? []).map((p) => this.param(match.api, p));
    const merged = new Map<string, ParameterObject>();
    for (const p of [...match.pathParameters, ...own]) merged.set(`${p.in}:${p.name}`, p);
    return [...merged.values()];
  }

  /**
   * Live URL of the operation's API reference page. Fern builds the page slug from the
   * operationId (kebab-cased) under tag and sub-package segments, so rather than recomputing the
   * navigation this finds the live page whose last segment matches, preferring one under the tag.
   * The operation summary slug is a fallback for operations without an operationId.
   */
  referenceUrl(match: EndpointMatch, slug: (s: string) => string): string | undefined {
    const {operationId, summary} = match.operation;
    const leaves = [
      operationId ? slug(operationId.replace(/_/g, '-').replace(/([a-z0-9])([A-Z])/g, '$1-$2')) : '',
      summary ? slug(summary) : '',
    ].filter(Boolean);
    const base = match.api.referenceBase + '/';
    const tag = match.operation.tags?.[0];
    const tagSlug = tag ? '/' + slug(tag) + '/' : '';
    for (const leaf of leaves) {
      const candidates = this.liveUrls.filter((u) => u.startsWith(base) && u.endsWith('/' + leaf));
      if (candidates.length === 1) return candidates[0];
      const underTag = candidates.find((u) => tagSlug && u.includes(tagSlug));
      if (underTag) return underTag;
    }
    return undefined;
  }
}

let cached: SpecIndex | null = null;

export function loadSpecIndex(): SpecIndex {
  if (cached) return cached;
  const apis: LoadedApi[] = [];
  for (const spec of SPEC_FILES) {
    const file = path.join(REPO_ROOT, spec.file);
    if (!fs.existsSync(file)) {
      console.warn(`[spec-data] ${spec.file} not found; snippets for the ${spec.name} API will not render.`);
      continue;
    }
    const doc = loadYaml(fs.readFileSync(file, 'utf8')) as OpenApiDoc;
    apis.push({name: spec.name, doc, referenceBase: spec.referenceBase});
  }
  const liveFile = path.join(SITE_DIR, 'migration/live-urls.txt');
  const liveUrls = fs.existsSync(liveFile) ? fs.readFileSync(liveFile, 'utf8').split('\n').filter(Boolean) : [];
  cached = new SpecIndex(apis, liveUrls);
  return cached;
}

export function specFilePaths(): string[] {
  return SPEC_FILES.map((s) => path.join(REPO_ROOT, s.file));
}
