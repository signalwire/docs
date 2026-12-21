/**
 * Turns Fern spec components into plain MDX at build time.
 *
 *   <EndpointSchemaSnippet endpoint="GET /api/video/streams/{id}" />
 *     → <FernSchemaSection title="Path parameters"><ParamField path="id" type="string" required …>…
 *       <FernSchemaSection title="Response"><ParamField path="url" …>…
 *   <EndpointRequestSnippet endpoint="POST /api/calling/calls" example="calling.end" />
 *     → method/path/href attributes + a ```bash cURL fence
 *   <EndpointResponseSnippet endpoint="GET /api/voice/logs" example="WhatsApp call" highlight={20} />
 *     → a ```json {20} fence
 *   <WebhookPayloadSnippet webhook="recording_status_callback" />  → a ```json fence
 *   <Schema type="Calling.CallResponse" api="signalwire-rest" exclude={["command"]} />
 *     → <ParamField> list
 *
 * Field ids follow Fern (`path.id`, `query.page_size`, `request.body.name`, `response.body.links.self`).
 * The cURL layout, the "required properties only" request examples and the placeholder values
 * were matched against the live site; see migration/notes/components.md for what is inferred.
 */
import type {EndpointMatch, JsonSchema, LoadedApi, MediaType, OperationObject, ParameterObject} from '../../lib/spec/types';
import {constraints, exampleFor, resolve, typeLabel, unionVariants, type ExampleOptions} from './schema';
import type {SpecIndex} from './specIndex';

// Loose mdast node: the expansion builds plain objects that remark then processes.
export type Node = {type: string; children?: Node[]; [key: string]: unknown};
type JsxAttr = {type: 'mdxJsxAttribute'; name: string; value: string | null};
export type JsxNode = {type: 'mdxJsxFlowElement'; name: string; attributes: JsxAttr[]; children: Node[]; data?: Record<string, unknown>};

export interface ExpandContext {
  index: SpecIndex;
  /** Markdown → mdast children (GFM), for descriptions. */
  parseMarkdown: (md: string) => Node[];
  slugify: (s: string) => string;
  warn: (msg: string) => void;
}

export interface ExpandResult {
  attributes: Record<string, string | null | undefined>;
  children: Node[];
}

const MAX_DEPTH = 6;

export function jsx(name: string, attributes: Record<string, string | null | undefined | false>, children: Node[] = []): JsxNode {
  const attrs: JsxAttr[] = [];
  for (const [k, v] of Object.entries(attributes)) {
    if (v === undefined || v === false) continue;
    attrs.push({type: 'mdxJsxAttribute', name: k, value: v});
  }
  return {type: 'mdxJsxFlowElement', name, attributes: attrs, children};
}

function code(lang: string, value: string, meta?: string): Node {
  return {type: 'code', lang, meta: meta ?? null, value} as Node;
}

function describe(ctx: ExpandContext, text?: string): Node[] {
  return text ? ctx.parseMarkdown(text) : [];
}

function scalarDefault(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

interface FieldOpts {
  prefix: string;
  depth: number;
  stack: string[];
  skip?: 'readOnly' | 'writeOnly';
  exclude?: Set<string>;
  include?: Set<string>;
}

/** One ParamField for a property / parameter, with nested properties when it is an object. */
function field(
  ctx: ExpandContext,
  api: LoadedApi,
  name: string,
  schema: JsonSchema | undefined,
  required: boolean,
  opts: FieldOpts,
  extra: {description?: string; deprecated?: boolean} = {},
): JsxNode {
  const r = resolve(api, schema);
  const s = r.schema;
  // Fern anchors a field at `<prefix>.<name>`, with spaces (union variant titles) as dashes.
  const id = `${opts.prefix}.${name.replace(/\s+/g, '-')}`;
  const children: Node[] = [...describe(ctx, extra.description ?? s.description)];
  const nested = nestedFields(ctx, api, r, {...opts, prefix: id, depth: opts.depth + 1, exclude: undefined, include: undefined});
  if (nested) children.push(nested);
  const enumValues = s.enum?.filter((v) => v !== null).map(String);
  return jsx(
    'ParamField',
    {
      path: name,
      type: typeLabel(api, schema),
      required: required ? null : undefined,
      default: scalarDefault(s.default),
      deprecated: extra.deprecated || s.deprecated ? null : undefined,
      anchorId: id,
      constraints: constraints(api, schema).length ? JSON.stringify(constraints(api, schema)) : undefined,
      enumValues: enumValues?.length ? JSON.stringify(enumValues) : undefined,
    },
    children,
  );
}

/** Child properties (object, list of objects, union of objects), wrapped in the collapsible. */
function nestedFields(ctx: ExpandContext, api: LoadedApi, r: ReturnType<typeof resolve>, opts: FieldOpts): JsxNode | null {
  if (opts.depth > MAX_DEPTH) return null;
  if (r.refName && opts.stack.includes(r.refName)) return null;
  const stack = r.refName ? [...opts.stack, r.refName] : opts.stack;
  let target = r;
  if (r.schema.type === 'array' && r.schema.items) target = resolve(api, r.schema.items);
  if (target.refName && stack.includes(target.refName) && target !== r) return null;
  const innerStack = target.refName && target !== r ? [...stack, target.refName] : stack;

  const variants = unionVariants(target);
  if (variants) {
    const items = variantFields(ctx, api, target.schema, variants, false, {...opts, stack: innerStack});
    return items.length ? jsx('FernSchemaProperties', {count: String(items.length), label: 'variants'}, items) : null;
  }
  const props = objectFields(ctx, api, target.schema, {...opts, stack: innerStack});
  return props.length ? jsx('FernSchemaProperties', {count: String(props.length)}, props) : null;
}

/**
 * One field per object branch of a union. Fern names a branch by its discriminator mapping key
 * when the union has one (`reply`, `url`), else by the branch title (`Call Leg`).
 */
function variantFields(
  ctx: ExpandContext,
  api: LoadedApi,
  union: JsonSchema,
  variants: JsonSchema[],
  required: boolean,
  opts: FieldOpts,
): JsxNode[] {
  const mapping = Object.entries(union.discriminator?.mapping ?? {});
  return variants
    .map((v, i) => {
      const vr = resolve(api, v);
      if (!vr.schema.properties) return null;
      const key = v.$ref ? mapping.find(([, ref]) => ref === v.$ref)?.[0] : undefined;
      const name = key ?? vr.schema.title ?? vr.refName ?? `Variant ${i + 1}`;
      return field(ctx, api, name, v, required, opts);
    })
    .filter(Boolean) as JsxNode[];
}

export function objectFields(ctx: ExpandContext, api: LoadedApi, schema: JsonSchema, opts: FieldOpts): JsxNode[] {
  const s = resolve(api, schema).schema;
  const required = new Set(s.required ?? []);
  const out: JsxNode[] = [];
  for (const [name, prop] of Object.entries(s.properties ?? {})) {
    if (opts.exclude?.has(name)) continue;
    if (opts.include && !opts.include.has(name)) continue;
    if (opts.skip && resolve(api, prop).schema[opts.skip]) continue;
    out.push(field(ctx, api, name, prop, required.has(name), opts));
  }
  return out;
}

function parameterFields(ctx: ExpandContext, api: LoadedApi, params: ParameterObject[], prefix: string): JsxNode[] {
  return params.map((p) =>
    field(ctx, api, p.name, p.schema, p.in === 'path' || Boolean(p.required), {prefix, depth: 0, stack: []}, {
      description: p.description,
      deprecated: p.deprecated,
    }),
  );
}

function jsonMedia(content?: Record<string, MediaType>): {type: string; media: MediaType} | null {
  if (!content) return null;
  const type =
    Object.keys(content).find((t) => /json/.test(t)) ??
    Object.keys(content).find((t) => /form/.test(t)) ??
    Object.keys(content)[0];
  return type ? {type, media: content[type]} : null;
}

function successResponse(op: OperationObject): {code: string; media: MediaType | null; type?: string} | null {
  const codes = Object.keys(op.responses ?? {}).filter((c) => /^2/.test(c)).sort();
  if (!codes.length) return null;
  const res = op.responses![codes[0]];
  const m = jsonMedia(res.content);
  return {code: codes[0], media: m?.media ?? null, type: m?.type};
}

/** The named example (by key or summary), else the first named example, else `example`. */
function pickExample(media: MediaType | null | undefined, wanted?: string): {found: boolean; value?: unknown} {
  if (!media) return {found: false};
  const named = media.examples ?? {};
  const entries = Object.entries(named);
  if (wanted) {
    const hit = entries.find(([k, v]) => k === wanted || v.summary === wanted);
    if (hit) return {found: true, value: hit[1].value};
    return {found: false};
  }
  if (entries.length) return {found: true, value: entries[0][1].value};
  if (media.example !== undefined) return {found: true, value: media.example};
  return {found: false};
}

function exampleValue(api: LoadedApi, media: MediaType | null | undefined, wanted: string | undefined, opts: ExampleOptions, ctx: ExpandContext, what: string): unknown {
  const picked = pickExample(media, wanted);
  if (picked.found) return picked.value;
  if (wanted) ctx.warn(`${what}: no example named "${wanted}"; using a generated example.`);
  return exampleFor(api, media?.schema, opts);
}

function highlightMeta(highlight?: string | null): string | undefined {
  if (!highlight) return undefined;
  const nums = highlight.replace(/[[\]{}\s]/g, '');
  return nums ? `{${nums}}` : undefined;
}

// --- cURL ---------------------------------------------------------------------------------------

function serverUrl(api: LoadedApi): string {
  const server = api.doc.servers?.[0];
  if (!server) return '';
  // Fern shows the space variable in lower case: default '{Your_Space_Name}' → {your_space_name}.
  return server.url.replace(/\{([^}]+)\}/g, (_m, v: string) => {
    const def = server.variables?.[v]?.default;
    if (!def) return `{${v}}`;
    const bare = def.replace(/^\{|\}$/g, '').toLowerCase();
    return `{${bare}}`;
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

function curl(index: SpecIndex, match: EndpointMatch, body: unknown | undefined, bodyType: string | undefined): string {
  const params = index.parameters(match);
  let url = serverUrl(match.api) + match.path.replace(/\{([^}]+)\}/g, '$1');
  const query = params.filter((p) => p.in === 'query' && p.required);
  if (query.length) {
    url += '?' + query.map((p) => `${p.name}=${encodeURIComponent(String(exampleFor(match.api, p.schema, {requiredOnly: true}) ?? p.name))}`).join('&');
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
        lines.push(`-d ${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
      }
    } else {
      lines.push(`-d '${JSON.stringify(body, null, 2)}'`);
    }
  }
  return lines.map((l, i) => (i === 0 ? l : `     ${l}`)).join(' \\\n');
}

// --- the five components ------------------------------------------------------------------------

export function expandEndpointSchema(ctx: ExpandContext, endpoint: string, selector?: string, apiName?: string): ExpandResult | null {
  const match = ctx.index.findEndpoint(endpoint, apiName);
  if (!match) return null;
  const {api, operation} = match;
  const params = ctx.index.parameters(match);
  const want = (section: string) => !selector || selector === section || selector.startsWith(section + '.') || section.startsWith(selector + '.');
  const sections: Node[] = [];
  const addParams = (where: ParameterObject['in'], title: string, id: string) => {
    const list = params.filter((p) => p.in === where);
    if (list.length && want(`request.${where === 'header' ? 'headers' : where}`)) {
      sections.push(jsx('FernSchemaSection', {title, sectionId: id}, parameterFields(ctx, api, list, id)));
    }
  };
  addParams('path', 'Path parameters', 'path');
  addParams('query', 'Query parameters', 'query');
  addParams('header', 'Headers', 'headers');

  const reqMedia = jsonMedia(operation.requestBody?.content);
  if (reqMedia?.media.schema && want('request.body')) {
    const fields = objectFields(ctx, api, reqMedia.media.schema, {prefix: 'request.body', depth: 0, stack: [], skip: 'readOnly'});
    const intro = describe(ctx, operation.requestBody?.description);
    if (fields.length || intro.length) sections.push(jsx('FernSchemaSection', {title: 'Request', sectionId: 'request'}, [...intro, ...fields]));
  }
  const res = successResponse(operation);
  if (res?.media?.schema && want('response.body')) {
    const fields = objectFields(ctx, api, res.media.schema, {prefix: 'response.body', depth: 0, stack: [], skip: 'writeOnly'});
    if (fields.length) sections.push(jsx('FernSchemaSection', {title: 'Response', sectionId: 'response'}, fields));
  }
  return {attributes: {method: match.method, path: match.path, status: 'ok'}, children: sections};
}

export function expandEndpointRequest(ctx: ExpandContext, endpoint: string, example?: string, apiName?: string): ExpandResult | null {
  const match = ctx.index.findEndpoint(endpoint, apiName);
  if (!match) return null;
  const req = jsonMedia(match.operation.requestBody?.content);
  const body = req ? exampleValue(match.api, req.media, example, {requiredOnly: true, skip: 'readOnly'}, ctx, endpoint) : undefined;
  const displayPath = match.path.replace(/\{([^}]+)\}/g, ':$1');
  return {
    attributes: {
      method: match.method,
      path: displayPath,
      href: ctx.index.referenceUrl(match, ctx.slugify),
      status: 'ok',
    },
    children: [code('bash', curl(ctx.index, match, body, req?.type))],
  };
}

export function expandEndpointResponse(ctx: ExpandContext, endpoint: string, example?: string, highlight?: string | null, apiName?: string): ExpandResult | null {
  const match = ctx.index.findEndpoint(endpoint, apiName);
  if (!match) return null;
  const res = successResponse(match.operation);
  if (!res?.media) {
    ctx.warn(`${endpoint}: no JSON success response to show.`);
    return {attributes: {status: 'missing'}, children: []};
  }
  const value = exampleValue(match.api, res.media, example, {requiredOnly: false, skip: 'writeOnly'}, ctx, endpoint);
  return {attributes: {status: 'ok'}, children: [code('json', JSON.stringify(value, null, 2), highlightMeta(highlight))]};
}

export function expandWebhookPayload(ctx: ExpandContext, webhook: string, apiName?: string): ExpandResult | null {
  const hit = ctx.index.findWebhook(webhook, apiName);
  if (!hit) return null;
  const media = jsonMedia(hit.operation.requestBody?.content);
  const value = exampleValue(hit.api, media?.media, undefined, {requiredOnly: false}, ctx, webhook);
  return {attributes: {status: 'ok'}, children: [code('json', JSON.stringify(value, null, 2))]};
}

export function expandSchema(
  ctx: ExpandContext,
  type: string,
  opts: {api?: string; exclude?: string[]; include?: string[]; description?: boolean},
): ExpandResult | null {
  const hit = ctx.index.findSchema(type, opts.api);
  if (!hit) return null;
  const r = resolve(hit.api, hit.schema);
  // Fern anchors <Schema> fields at `<type>.<field>`, the type name verbatim.
  const fieldOpts: FieldOpts = {
    prefix: type,
    depth: 0,
    stack: r.refName ? [r.refName] : [type],
    exclude: opts.exclude ? new Set(opts.exclude) : undefined,
    include: opts.include ? new Set(opts.include) : undefined,
  };
  const variants = unionVariants(r);
  if (variants) {
    // A union lists its branches, each marked Required, separated by "OR". Fern shows no
    // description here even with showDescription.
    const items = variantFields(ctx, hit.api, r.schema, variants, true, fieldOpts);
    return {attributes: {status: 'ok', anchorId: type}, children: [jsx('FernSchemaVariants', {}, items)]};
  }
  const children: Node[] = [];
  if (opts.description && r.schema.description) children.push(...describe(ctx, r.schema.description));
  children.push(...objectFields(ctx, hit.api, hit.schema, fieldOpts));
  return {attributes: {status: 'ok', anchorId: type}, children};
}
