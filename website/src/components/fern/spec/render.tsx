/**
 * Renders what Fern's spec components show, straight from the OpenAPI spec:
 *
 *   <EndpointSchemaSnippet endpoint="GET /api/video/streams/{id}" />
 *     → "Path parameters" / "Query parameters" / "Headers" / "Request" / "Response" sections of
 *       nested <ParamField>s (the same component as hand-written fields)
 *   <EndpointRequestSnippet endpoint="POST /api/calling/calls" example="calling.end" />  → a cURL block
 *   <EndpointResponseSnippet endpoint="GET /api/voice/logs" highlight={20} />           → a JSON block
 *   <WebhookPayloadSnippet webhook="recording_status_callback" />                       → a JSON block
 *   <Schema type="Calling.CallResponse" exclude={["command"]} />                         → <ParamField>s
 *
 * Field ids follow Fern (`path.id`, `query.page_size`, `request.body.name`, `response.body.links.self`).
 * The cURL layout, the "required properties only" request examples and the placeholder values
 * were matched against the live site.
 */
import React, {type ReactNode} from 'react';
import ReactMarkdown, {defaultUrlTransform, type Components} from 'react-markdown';
import remarkGfm from 'remark-gfm';
import CodeBlock from '@theme/CodeBlock';
import MDXCode from '@theme/MDXComponents/Code';
import MDXPre from '@theme/MDXComponents/Pre';
import type {EndpointMatch, JsonSchema, LoadedApi, OperationObject, ParameterObject} from '../../../lib/spec/types';
import {constraints, resolve, typeLabel, unionVariants} from '../../../lib/spec/schema';
import {curl, exampleValue, jsonMedia, scalarDefault, successResponse} from '../../../lib/spec/snippets';
import type {SpecIndex} from '../../../lib/spec/specIndex';
import {ParamField} from '../ParamField';
import MdxLink from '../utils/MdxLink';
import {FernSchemaProperties, FernSchemaSection, FernSchemaVariants} from './frames';

const MAX_DEPTH = 6;

export function warn(message: string): void {
  if (process.env.NODE_ENV !== 'production' || typeof window === 'undefined') console.warn(`[spec] ${message}`);
}

// --- descriptions -------------------------------------------------------------------------------

// react-markdown hands every component its hast `node`; keep it off the DOM.
function strip<P extends {node?: unknown}>(Component: React.ComponentType<Omit<P, 'node'>>) {
  return ({node: _node, ...rest}: P) => <Component {...(rest as Omit<P, 'node'>)} />;
}

const markdownComponents: Components = {
  a: strip(MdxLink as React.ComponentType),
  code: strip(MDXCode as React.ComponentType),
  pre: strip(MDXPre as React.ComponentType),
};

/**
 * Spec descriptions are CommonMark. Raw HTML in them (`<project_id>`) is shown as text, which is
 * react-markdown's default without rehype-raw.
 */
/** `pathname://` (links to files outside the routes, set by src/plugins/spec-data) passes through. */
const urlTransform = (url: string) => (url.startsWith('pathname://') ? url : defaultUrlTransform(url));

function Description({text}: {text?: string}) {
  if (!text) return null;
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents} urlTransform={urlTransform}>
      {text}
    </ReactMarkdown>
  );
}

// --- fields -------------------------------------------------------------------------------------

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
  api: LoadedApi,
  name: string,
  schema: JsonSchema | undefined,
  required: boolean,
  opts: FieldOpts,
  extra: {description?: string; deprecated?: boolean} = {},
): ReactNode {
  const r = resolve(api, schema);
  const s = r.schema;
  // Fern anchors a field at `<prefix>.<name>`, with spaces (union variant titles) as dashes.
  const id = `${opts.prefix}.${name.replace(/\s+/g, '-')}`;
  const nested = nestedFields(api, r, {...opts, prefix: id, depth: opts.depth + 1, exclude: undefined, include: undefined});
  const enumValues = s.enum?.filter((v) => v !== null).map(String);
  // A one-value enum shows as its literal type instead (typeLabel), with no "Allowed values".
  if (enumValues?.length === 1) enumValues.length = 0;
  const limits = constraints(api, schema);
  return (
    <ParamField
      key={id}
      className="fern-schema-property"
      path={name}
      type={typeLabel(api, schema)}
      required={required}
      default={scalarDefault(s.default)}
      deprecated={Boolean(extra.deprecated || s.deprecated)}
      anchorId={id}
      constraints={limits.length ? JSON.stringify(limits) : undefined}
      enumValues={enumValues?.length ? JSON.stringify(enumValues) : undefined}>
      {extra.description ?? s.description ? <Description text={extra.description ?? s.description} /> : null}
      {nested}
    </ParamField>
  );
}

/** Child properties (object, list of objects, union of objects), wrapped in the collapsible. */
function nestedFields(api: LoadedApi, r: ReturnType<typeof resolve>, opts: FieldOpts): ReactNode {
  if (opts.depth > MAX_DEPTH) return null;
  if (r.refName && opts.stack.includes(r.refName)) return null;
  const stack = r.refName ? [...opts.stack, r.refName] : opts.stack;
  let target = r;
  if (r.schema.type === 'array' && r.schema.items) target = resolve(api, r.schema.items);
  if (target.refName && stack.includes(target.refName) && target !== r) return null;
  const innerStack = target.refName && target !== r ? [...stack, target.refName] : stack;

  const variants = unionVariants(target);
  if (variants) {
    const items = variantFields(api, target.schema, variants, false, {...opts, stack: innerStack});
    return items.length ? <FernSchemaProperties count={items.length} label="variants">{items}</FernSchemaProperties> : null;
  }
  const props = objectFields(api, target.schema, {...opts, stack: innerStack});
  return props.length ? <FernSchemaProperties count={props.length}>{props}</FernSchemaProperties> : null;
}

/**
 * One field per object branch of a union. Fern names a branch by its discriminator mapping key
 * when the union has one (`reply`, `url`), else by the branch title (`Call Leg`).
 */
function variantFields(api: LoadedApi, union: JsonSchema, variants: JsonSchema[], required: boolean, opts: FieldOpts): ReactNode[] {
  const mapping = Object.entries(union.discriminator?.mapping ?? {});
  const out: ReactNode[] = [];
  variants.forEach((v, i) => {
    const vr = resolve(api, v);
    if (!vr.schema.properties) return;
    const key = v.$ref ? mapping.find(([, ref]) => ref === v.$ref)?.[0] : undefined;
    const name = key ?? vr.schema.title ?? vr.refName ?? `Variant ${i + 1}`;
    out.push(field(api, name, v, required, opts));
  });
  return out;
}

function objectFields(api: LoadedApi, schema: JsonSchema, opts: FieldOpts): ReactNode[] {
  const s = resolve(api, schema).schema;
  const required = new Set(s.required ?? []);
  const out: ReactNode[] = [];
  for (const [name, prop] of Object.entries(s.properties ?? {})) {
    if (opts.exclude?.has(name)) continue;
    if (opts.include && !opts.include.has(name)) continue;
    if (opts.skip && resolve(api, prop).schema[opts.skip]) continue;
    out.push(field(api, name, prop, required.has(name), opts));
  }
  return out;
}

function parameterFields(api: LoadedApi, params: ParameterObject[], prefix: string): ReactNode[] {
  return params.map((p) =>
    field(api, p.name, p.schema, p.in === 'path' || Boolean(p.required), {prefix, depth: 0, stack: []}, {
      description: p.description,
      deprecated: p.deprecated,
    }),
  );
}

// --- examples -----------------------------------------------------------------------------------

/** Logs a missing named example; a generated one is shown instead. */
const missingExample = (what: string) => (wanted: string) =>
  warn(`${what}: no example named "${wanted}"; using a generated example.`);

/** `highlight={20}` / `highlight="1-3,5"` / `highlight={[2, 4]}` → `{20}` line-highlight meta. */
function highlightMeta(highlight?: unknown): string | undefined {
  if (highlight === undefined || highlight === null || highlight === false) return undefined;
  const nums = (Array.isArray(highlight) ? highlight.join(',') : String(highlight)).replace(/[[\]{}\s]/g, '');
  return nums ? `{${nums}}` : undefined;
}

// --- what each component shows ------------------------------------------------------------------

export function endpointSchema(index: SpecIndex, match: EndpointMatch, selector?: string): ReactNode[] {
  const {api, operation} = match;
  const params = index.parameters(match);
  const want = (section: string) => !selector || selector === section || selector.startsWith(section + '.') || section.startsWith(selector + '.');
  const sections: ReactNode[] = [];
  const addParams = (where: ParameterObject['in'], title: string, id: string) => {
    const list = params.filter((p) => p.in === where);
    if (list.length && want(`request.${id}`)) {
      sections.push(
        <FernSchemaSection key={id} title={title} sectionId={id}>
          {parameterFields(api, list, id)}
        </FernSchemaSection>,
      );
    }
  };
  addParams('path', 'Path parameters', 'path');
  addParams('query', 'Query parameters', 'query');
  addParams('header', 'Headers', 'headers');

  const req = jsonMedia(operation.requestBody?.content);
  if (req?.media.schema && want('request.body')) {
    const fields = objectFields(api, req.media.schema, {prefix: 'request.body', depth: 0, stack: [], skip: 'readOnly'});
    const intro = operation.requestBody?.description;
    if (fields.length || intro) {
      sections.push(
        <FernSchemaSection key="request" title="Request" sectionId="request">
          <Description text={intro} />
          {fields}
        </FernSchemaSection>,
      );
    }
  }
  const res = successResponse(operation);
  if (res?.media?.schema && want('response.body')) {
    const fields = objectFields(api, res.media.schema, {prefix: 'response.body', depth: 0, stack: [], skip: 'writeOnly'});
    if (fields.length) {
      sections.push(
        <FernSchemaSection key="response" title="Response" sectionId="response">
          {fields}
        </FernSchemaSection>,
      );
    }
  }
  return sections;
}

export function endpointRequest(index: SpecIndex, match: EndpointMatch, example?: string): ReactNode {
  const req = jsonMedia(match.operation.requestBody?.content);
  const what = `${match.method} ${match.path}`;
  const body = req ? exampleValue(match.api, req.media, example, {requiredOnly: true, skip: 'readOnly'}, missingExample(what)) : undefined;
  return <CodeBlock language="bash">{curl(index, match, body, req?.type)}</CodeBlock>;
}

export function endpointResponse(match: EndpointMatch, example?: string, highlight?: unknown): ReactNode {
  const res = successResponse(match.operation);
  const what = `${match.method} ${match.path}`;
  if (!res?.media) {
    warn(`${what}: no JSON success response to show.`);
    return null;
  }
  const value = exampleValue(match.api, res.media, example, {requiredOnly: false, skip: 'writeOnly'}, missingExample(what));
  return (
    <CodeBlock language="json" metastring={highlightMeta(highlight)}>
      {JSON.stringify(value, null, 2)}
    </CodeBlock>
  );
}

export function webhookPayload(api: LoadedApi, name: string, operation: OperationObject): ReactNode {
  const media = jsonMedia(operation.requestBody?.content);
  const value = exampleValue(api, media?.media, undefined, {requiredOnly: false}, missingExample(`webhook ${name}`));
  return <CodeBlock language="json">{JSON.stringify(value, null, 2)}</CodeBlock>;
}

export function schemaFields(
  api: LoadedApi,
  schema: JsonSchema,
  type: string,
  opts: {exclude?: string[]; include?: string[]; description?: boolean},
): ReactNode {
  const r = resolve(api, schema);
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
    return <FernSchemaVariants>{variantFields(api, r.schema, variants, true, fieldOpts)}</FernSchemaVariants>;
  }
  return (
    <>
      {opts.description ? <Description text={r.schema.description} /> : null}
      {objectFields(api, schema, fieldOpts)}
    </>
  );
}
