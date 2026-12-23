/**
 * What the spec components show, as data: which response, which example, which request line.
 *
 * Pure functions shared by the React components (src/components/fern/spec) and the Markdown
 * exports (scripts/platform/markdown), so a page and its `.md` file resolve the same thing.
 */
import type {EndpointMatch, LoadedApi, MediaType, OperationObject} from './types';
import {exampleFor, type ExampleOptions} from './schema';
import type {SpecIndex} from './specIndex';

/** Fern's API order: a lookup without an `api` prop takes the first hit. */
export const API_ORDER = ['signalwire-rest', 'compatibility'] as const;

/** Splits Fern's `api-name::value` namespace prefix off a lookup string. */
export function splitApi(value: string | undefined, api?: string): {value: string; api?: string} {
  const m = /^([\w-]+)::\s*(.*)$/.exec((value ?? '').trim());
  return m ? {value: m[2], api: api ?? m[1]} : {value: (value ?? '').trim(), api};
}

/** Fern list props arrive as arrays (`exclude={["a"]}`); accept a JSON or comma string too. */
export function listProp(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const parsed = JSON.parse(value.replace(/'/g, '"'));
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* fall through */
  }
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

export const truthyProp = (v: unknown): boolean => v === true || v === '' || v === 'true';

export function scalarDefault(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** The media type to show: JSON first, then a form, then whatever is there. */
export function jsonMedia(content?: Record<string, MediaType>): {type: string; media: MediaType} | null {
  if (!content) return null;
  const type =
    Object.keys(content).find((t) => /json/.test(t)) ??
    Object.keys(content).find((t) => /form/.test(t)) ??
    Object.keys(content)[0];
  return type ? {type, media: content[type]} : null;
}

export function successResponse(op: OperationObject): {code: string; media: MediaType | null} | null {
  const codes = Object.keys(op.responses ?? {}).filter((c) => /^2/.test(c)).sort();
  if (!codes.length) return null;
  const res = op.responses![codes[0]];
  return {code: codes[0], media: jsonMedia(res.content)?.media ?? null};
}

/** The named example (by key or summary), else the first named example, else `example`. */
export function pickExample(media: MediaType | null | undefined, wanted?: string): {found: boolean; value?: unknown} {
  if (!media) return {found: false};
  const entries = Object.entries(media.examples ?? {});
  if (wanted) {
    const hit = entries.find(([k, v]) => k === wanted || v.summary === wanted);
    return hit ? {found: true, value: hit[1].value} : {found: false};
  }
  if (entries.length) return {found: true, value: entries[0][1].value};
  if (media.example !== undefined) return {found: true, value: media.example};
  return {found: false};
}

export function exampleValue(
  api: LoadedApi,
  media: MediaType | null | undefined,
  wanted: string | undefined,
  opts: ExampleOptions,
  onMissing: (example: string) => void,
): unknown {
  const picked = pickExample(media, wanted);
  if (picked.found) return picked.value;
  if (wanted) onMissing(wanted);
  return exampleFor(api, media?.schema, opts);
}

/** Server URL with its variable as a placeholder: `{Your_Space_Name}` → `{your_space_name}`, or as the spec writes it. */
export function serverUrl(api: LoadedApi, casing: 'lower' | 'spec' = 'lower'): string {
  const server = api.doc.servers?.[0];
  if (!server) return '';
  return server.url.replace(/\{([^}]+)\}/g, (_m, v: string) => {
    const name = (server.variables?.[v]?.default ?? v).replace(/^\{|\}$/g, '');
    return `{${casing === 'lower' && server.variables?.[v]?.default ? name.toLowerCase() : name}}`;
  });
}

function authFlag(api: LoadedApi, op: OperationObject): string | null {
  const security = op.security ?? api.doc.security ?? [];
  const schemeName = Object.keys(security[0] ?? {})[0];
  const scheme = schemeName ? api.doc.components?.securitySchemes?.[schemeName] : undefined;
  if (!scheme) return null;
  if (scheme.type === 'http' && scheme.scheme?.toLowerCase() === 'basic') {
    const u = scheme['x-fern-basic']?.username?.name ?? 'username';
    const p = scheme['x-fern-basic']?.password?.name ?? 'password';
    return `-u "<${u}>:<${p}>"`;
  }
  if (scheme.type === 'http' && scheme.scheme?.toLowerCase() === 'bearer') return '-H "Authorization: Bearer <token>"';
  return null;
}

export interface CurlOptions {
  /** Placeholders as the spec writes them, `{id}`. The page component shows Fern's bare `id`. */
  braces?: boolean;
  /** Form fields as quoted `--data-urlencode` arguments. The page component shows Fern's bare `-d`. */
  urlencode?: boolean;
}

/** A value inside single quotes in a shell command. */
const shellQuote = (s: string): string => s.replace(/'/g, `'\\''`);

export function curl(
  index: SpecIndex,
  match: EndpointMatch,
  body: unknown,
  bodyType: string | undefined,
  options: CurlOptions = {},
): string {
  const params = index.parameters(match);
  let url = serverUrl(match.api, options.braces ? 'spec' : 'lower') + (options.braces ? match.path : match.path.replace(/\{([^}]+)\}/g, '$1'));
  const query = params.filter((p) => p.in === 'query' && p.required);
  if (query.length) {
    url += '?' + query.map((p) => `${p.name}=${encodeURIComponent(String(exampleFor(match.api, p.schema, {requiredOnly: true}) ?? p.name))}`).join('&');
    if (options.braces) url = `"${url}"`;
  }
  const lines: string[] = [match.method === 'GET' ? `curl ${url}` : `curl -X ${match.method} ${url}`];
  for (const h of params.filter((p) => p.in === 'header' && p.required)) {
    lines.push(`-H "${h.name}: ${String(exampleFor(match.api, h.schema, {requiredOnly: true}))}"`);
  }
  const hasBody = body !== undefined && match.method !== 'GET' && match.method !== 'DELETE';
  if (hasBody && bodyType && /json/.test(bodyType)) lines.push('-H "Content-Type: application/json"');
  const auth = authFlag(match.api, match.operation);
  if (auth) lines.push(auth);
  if (hasBody) {
    if (bodyType && /form/.test(bodyType) && body && typeof body === 'object') {
      for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
        const value = typeof v === 'object' ? JSON.stringify(v) : String(v);
        lines.push(options.urlencode ? `--data-urlencode '${k}=${shellQuote(value)}'` : `-d ${k}=${value}`);
      }
    } else {
      lines.push(`-d '${shellQuote(JSON.stringify(body, null, 2))}'`);
    }
  }
  return lines.map((l, i) => (i === 0 ? l : `     ${l}`)).join(' \\\n');
}
