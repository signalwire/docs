/** REST, Compatibility and webhook reference pages, written from the OpenAPI spec. */
import type {SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {IS_FIXTURE_BUILD} from '../../../config/paths';
import type {EndpointMatch, JsonSchema, LoadedApi, MediaType, OperationObject} from '../../../src/lib/spec/types';
import {exampleFor, hasDocumentedValue, resolve, unionVariants} from '../../../src/lib/spec/schema';
import type {SpecIndex} from '../../../src/lib/spec/specIndex';
import {curl, jsonMedia, serverUrl} from '../../../src/lib/spec/snippets';
import {FieldRenderer, type TaggedVariant} from './fields';
import {operationForSlug, webhookRoute, type PageOperation} from './specs';
import {blocks, bullet, code, descriptionMarkdown, fence, json, oneLine} from './text';

/** A request body with this many alternatives gets a heading and an example for each. */
const MIN_VARIANT_SECTIONS = 4;

const SITE_ORIGIN = 'https://signalwire.com';

const REASONS: Record<string, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  410: 'Gone',
  413: 'Content Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

/** What the page generator puts in the MDX besides the operation's description. */
const GENERATED = /^import .*$|^<(MethodEndpoint|ParamsDetails|RequestSchema|StatusCodes)\n[\s\S]*?^<\/\1>$/gm;

const letters = (text: string): string =>
  text.replace(/&(?:lt|gt|amp|quot|#\d+|#x[\da-f]+);/gi, '').replace(/[^\p{L}\p{N}]+/gu, '');

/** The export is written from the spec, so anything else on the page would be lost. */
function assertNothingElse(ctx: SourceContext, operation: OperationObject): void {
  const body = ctx.content.replace(GENERATED, '');
  const extra = letters(body) !== letters(operation.description ?? '');
  if (extra) {
    throw new Error(
      `${ctx.sourcePath}: the page holds text that is not in its OpenAPI operation, which the Markdown export would lose. ` +
        'Handle it in scripts/platform/markdown/api-page.ts.',
    );
  }
}

type Named = {name?: string; value: unknown};

function namedExamples(media: MediaType | undefined): Named[] {
  const entries = Object.entries(media?.examples ?? {}).map(([key, e]) => ({name: e.summary ?? key, value: e.value}));
  return entries.length || media?.example === undefined ? entries : [{value: media.example}];
}

/** "Required if `media` is not provided", "Either `From` or `MessagingServiceSid` must be provided". */
const ONE_OF = /Required if .*(?:not provided|not used|omitted)|Either .* must be provided|[^.]*at least one (?:is required|context)[^.]*/;

/** Adds the first of the optional fields of which the API needs one, at any depth. */
export function withOneOf(api: LoadedApi, schema: JsonSchema | undefined, value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  let object = resolve(api, schema);
  for (let variants = unionVariants(object); variants; variants = unionVariants(object)) object = resolve(api, variants[0]);
  const out: Record<string, unknown> = {...value};
  for (const [name, property] of Object.entries(object.schema.properties ?? {})) {
    if (name in out) {
      out[name] = withOneOf(api, property, out[name]);
      continue;
    }
    const others = ONE_OF.exec(resolve(api, property).schema.description ?? '')?.[0].match(/(?<=`)\w+(?=`)/g);
    if (others && !others.some((other) => other in out) && hasDocumentedValue(api, property)) {
      out[name] = exampleFor(api, property, {requiredOnly: true, documentedOnly: true});
    }
  }
  return out;
}

/** A body to send: what is required, else the first few fields the spec shows a value for. */
function requestExamples(api: LoadedApi, media: MediaType | undefined): Named[] {
  if (!media) return [{value: undefined}];
  const named = namedExamples(media);
  if (named.length) return named;
  const value = exampleFor(api, media.schema, {requiredOnly: true, skip: 'readOnly', documentedOnly: true});
  if (!value || typeof value !== 'object' || Object.keys(value).length) return [{value: withOneOf(api, media.schema, value)}];
  const optional = Object.entries(resolve(api, media.schema).schema.properties ?? {})
    .filter(([, p]) => hasDocumentedValue(api, p) && !resolve(api, p).schema.deprecated)
    .slice(0, 3)
    .map(([name, p]) => [name, exampleFor(api, p, {requiredOnly: true, documentedOnly: true})]);
  return [{value: optional.length ? Object.fromEntries(optional) : undefined}];
}

function responseExamples(api: LoadedApi, media: MediaType | undefined): Named[] {
  const named = namedExamples(media);
  if (named.length || !media?.schema) return named;
  return [{value: exampleFor(api, media.schema, {requiredOnly: false, skip: 'writeOnly', documentedOnly: true})}];
}

const isEmpty = (v: unknown): boolean => v === undefined || (typeof v === 'object' && v !== null && !Object.keys(v).length);

/**
 * The request and response examples, paired. With `variants`, a request is shown as its JSON body under
 * the variant it belongs to, and the Examples section has one full command.
 */
function examples(
  index: SpecIndex,
  match: EndpointMatch,
  variants: readonly TaggedVariant[] = [],
): {section: string; ofVariant: (variant: TaggedVariant) => string} {
  const {api, operation} = match;
  const request = jsonMedia(operation.requestBody?.content);
  const success = Object.keys(operation.responses ?? {}).filter((c) => /^2/.test(c)).sort()[0];
  const responseMedia = success ? operation.responses![success]!.content?.['application/json'] : undefined;
  const requests = requestExamples(api, request?.media);
  const responses = responseExamples(api, responseMedia).filter((r) => !isEmpty(r.value));

  const command = (value: unknown) =>
    fence('bash', curl(index, match, value, request?.type, {braces: true, urlencode: true}));
  const pairs = requests.map((r, i) => ({
    ...r,
    response: responses.find((x) => x.name && x.name === r.name) ?? (requests.length === responses.length ? responses[i] : undefined),
  }));
  const paired = new Set(pairs.map((p) => p.response).filter(Boolean));
  const rest = responses.filter((r) => !paired.has(r));
  // The answer to several requests that each have the same one is shown once.
  const distinct = new Set([...paired].map((r) => JSON.stringify(r!.value)));
  const shared = pairs.length > 1 && distinct.size === 1;

  type Pair = (typeof pairs)[number];
  const belongs = ({value}: Pair, v: TaggedVariant): boolean => (value as Record<string, unknown> | undefined)?.[v.property] === v.value;
  const placed = (pair: Pair) => variants.some((v) => belongs(pair, v));
  const ofVariant = (variant: TaggedVariant): string => {
    const own = pairs.filter((pair) => belongs(pair, variant));
    return blocks(
      ...own.map(({name, value, response}) =>
        blocks(
          own.length > 1 && name ? `Example (${name}):` : 'Example:',
          json(value),
          response && !shared && 'Response:',
          response && !shared && json(response.value),
        ),
      ),
    );
  };

  const full = pairs.find((pair) => variants[0] && belongs(pair, variants[0])) ?? pairs[0];
  const sections = pairs.filter((pair) => pair === full || !placed(pair)).map(({name, value, response}) =>
    blocks(
      pairs.length > 1 && `### ${name}`,
      '**Request**',
      command(value),
      response && !shared && '**Response**',
      response && !shared && json(response.value),
    ),
  );
  const others = shared ? [[...paired][0]!, ...rest] : rest;
  const titled = pairs.length > 1 || others.length > 1;
  const more = others.map((r) =>
    blocks(titled ? `### Response${others.length > 1 && r.name ? `: ${r.name}` : ''}` : '**Response**', json(r.value)),
  );
  const about = pairs.some(placed) && `Every request is sent the same way, with the JSON body shown for its ${code(variants[0]!.property)} above.`;
  return {section: blocks('## Examples', about, ...sections, ...more), ofVariant};
}

function authentication(api: LoadedApi, operation: OperationObject): string {
  const security = operation.security ?? api.doc.security ?? [];
  const schemes = security.flatMap((option) => Object.keys(option));
  if (!schemes.length) return '';
  const lines = schemes.map((name) => {
    const scheme = api.doc.components!.securitySchemes![name] as {scheme?: string; description?: string};
    const kind = scheme.scheme?.toLowerCase() === 'bearer' ? 'bearer token' : 'basic auth';
    return `- \`Authorization\` header (${kind}, required) — ${oneLine(scheme.description)}`;
  });
  return blocks('## Authentication', lines.length > 1 && 'Use one of:', lines.join('\n'));
}

const refName = (media: MediaType | undefined): string | undefined => media?.schema?.$ref?.split('/').pop();

/** What a body's schema says about it, unless that is only its name ("A page of projects.") or was said already. */
function bodyDescription(api: LoadedApi, media: MediaType, said: string | undefined): string {
  const text = resolve(api, media.schema).schema.description ?? '';
  const second = text.split(/(?<=[.:!?])\s+/)[1];
  return second && !letters(said ?? '').includes(letters(second)) ? descriptionMarkdown(text) : '';
}

function response(
  api: LoadedApi,
  fields: FieldRenderer,
  code_: string,
  heading: string,
  r: NonNullable<OperationObject['responses']>[string],
): string {
  const headers = Object.entries((r as {headers?: Record<string, {description?: string; required?: boolean}>}).headers ?? {});
  const media = r.content?.['application/json'];
  const types = Object.keys(r.content ?? {});
  const body = media
    ? fields.body(media.schema, {root: refName(media) ?? code_})
    : types.length
      ? `Body: ${types.map((t) => (t === 'text/plain' ? 'plain text' : code(t))).join(' or ')}.`
      : '';
  // The same status can also come as text, usually a fixed one.
  const others = media ? types.filter((t) => t !== 'application/json') : [];
  const also = others.map((t) => {
    const {schema} = resolve(api, r.content![t]!.schema);
    const values = schema.enum ?? (schema.const === undefined ? [] : [schema.const]);
    return `Or ${t === 'text/plain' ? 'plain text' : code(t)}${values.length ? `: ${values.map(code).join(', ')}` : ''}.`;
  });
  return blocks(
    `### ${heading}`,
    descriptionMarkdown(r.description),
    media && bodyDescription(api, media, r.description),
    headers.map(([name, h]) => bullet(`${code(name)} header`, h.description)).join('\n'),
    body,
    ...also,
  );
}

function responses(api: LoadedApi, fields: FieldRenderer, operation: OperationObject): {ok: string; errors: string} {
  const all = Object.entries(operation.responses ?? {});
  const ok = all
    .filter(([c]) => /^[123]/.test(c))
    .map(([c, r]) => response(api, fields, c, c.startsWith('3') ? `${c} redirect` : c, r));
  const errors = all
    .filter(([c]) => /^[45]/.test(c))
    .map(([c, r]) => {
      const reason = REASONS[c] ?? '';
      return response(api, fields, c, `${c} ${/Error$/.test(reason) ? reason : `${reason} Error`}`.replace(/\s+/g, ' '), r);
    });
  return {
    ok: ok.length ? blocks('## Response', ...ok) : '',
    errors: errors.length ? blocks('## Errors', ...errors) : '',
  };
}

function endpointPage(ctx: SourceContext, index: SpecIndex, match: EndpointMatch): string {
  const {api, operation, method, path} = match;
  const fields = new FieldRenderer(api, {types: 'section'});
  const params = index.parameters(match);
  const media = jsonMedia(operation.requestBody?.content);
  const parameters = (where: string, title: string) => {
    const list = params.filter((p) => p.in === where);
    return list.length ? blocks(`### ${title}`, fields.parameters(list)) : '';
  };
  const name = refName(media?.media);
  const tagged = media && /json/.test(media.type) ? fields.taggedVariants(media.media.schema) : undefined;
  const variants = tagged && tagged.length >= MIN_VARIANT_SECTIONS ? tagged : undefined;
  const common = variants?.[0]!.fields.filter((f) => variants.every((v) => v.fields.includes(f))) ?? [];
  const {section, ofVariant} = examples(index, match, variants);
  const request = blocks(
    parameters('path', 'Path parameters'),
    parameters('header', 'Headers'),
    parameters('query', 'Query parameters'),
    media &&
      blocks(
        `### Body (${media.type})`,
        descriptionMarkdown(operation.requestBody?.description),
        name && `This endpoint expects a${/^[AEIOU]/.test(name) ? 'n' : ''} ${name}.`,
        bodyDescription(api, media.media, `${operation.description}${operation.requestBody?.description}`),
        variants
          ? blocks(
              common.length > 0 && `These fields go with every ${code(variants[0]!.property)}:`,
              common.join('\n'),
              `The ${common.length ? 'rest' : 'other fields'} depend${common.length ? 's' : ''} on ${code(variants[0]!.property)}:`,
              ...variants.map((v) =>
                blocks(
                  `#### ${v.value}`,
                  descriptionMarkdown(v.description),
                  // Keeps the fields apart from a list the description ends with.
                  'Fields:',
                  [`- ${code(v.property)}: ${code(v.value)}`, ...v.fields.filter((f) => !common.includes(f))].join('\n'),
                  ofVariant(v),
                ),
              ),
            )
          : fields.body(media.media.schema, {root: name}),
      ),
  );
  const {ok, errors} = responses(api, fields, operation);
  return blocks(
    fence('http', [`${method} ${serverUrl(api, 'spec')}${path}`, media && `Content-Type: ${media.type}`].filter(Boolean).join('\n')),
    availability(ctx),
    descriptionMarkdown(operation.description),
    reference(ctx),
    authentication(api, operation),
    request && blocks('## Request', request),
    ok,
    errors,
    fields.typesSection(),
    section,
  );
}

function webhookPage(ctx: SourceContext, api: LoadedApi, operation: OperationObject): string {
  const fields = new FieldRenderer(api, {types: 'section'});
  const media = jsonMedia(operation.requestBody?.content);
  const examples = responseExamples(api, media?.media).filter((e) => !isEmpty(e.value));
  return blocks(
    `SignalWire sends this request to your URL (\`POST\`${media ? `, ${code(media.type)}` : ''}).`,
    availability(ctx),
    // Links between webhooks are written for the old API explorer.
    descriptionMarkdown(operation.description).replace(
      /\(#tag\/[^)/]+\/webhook\/(\w+)\)/g,
      (link, key: string) => `(${webhookRoute(api, key) ?? link.slice(1, -1)})`,
    ),
    reference(ctx),
    '## Request',
    '### Payload',
    media && bodyDescription(api, media.media, operation.description),
    media && fields.body(media.media.schema, {root: refName(media.media)}),
    fields.typesSection(),
    examples.length > 0 && '## Examples',
    media && /form/.test(media.type) && examples.length > 0 && 'The payload arrives as form fields. Shown here as JSON.',
    ...examples.map((e) => blocks(examples.length > 1 && e.name && `### ${e.name}`, json(e.value))),
  );
}

export const reference = (ctx: SourceContext): string => `Reference: ${SITE_ORIGIN}${ctx.routePath}`;

export const availability = (ctx: SourceContext): string =>
  typeof ctx.frontMatter.availability === 'string' ? `Availability: ${ctx.frontMatter.availability}` : '';

/** The export of one operation's or webhook's page. */
export function renderOperation(ctx: SourceContext, page: PageOperation): string {
  const operation = page.kind === 'endpoint' ? page.match.operation : page.operation;
  assertNothingElse(ctx, operation);
  const body = page.kind === 'endpoint' ? endpointPage(ctx, page.index, page.match) : webhookPage(ctx, page.api, page.operation);
  return blocks(`# ${operation.summary ?? ctx.title}`, body);
}

/** The export of a generated API page; undefined for any other page. */
export function renderApiPage(ctx: SourceContext): string | undefined {
  if (!ctx.frontMatter.api_method) return undefined;
  const slug = String(ctx.frontMatter.slug);
  const page = operationForSlug(slug);
  // Fixture builds have API pages without the generated specs.
  if (!page && IS_FIXTURE_BUILD) return undefined;
  if (!page) throw new Error(`No operation with x-sw-slug "${slug}" in api-docs/specs. Run yarn gen:api.`);
  return renderOperation(ctx, page);
}
