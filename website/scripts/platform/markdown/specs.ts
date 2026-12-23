/**
 * The API specs the exports read, parsed once per build.
 *
 * - API pages: the processed specs `yarn gen:api` writes to api-docs/specs, which the pages are
 *   generated from. `x-sw-slug` on each operation is its page's `slug`.
 * - Spec snippets: the Fern OpenAPI files through src/plugins/spec-data, as on the page.
 * - Relay pages: the Fern AsyncAPI files.
 */
import fs from 'node:fs';
import {load as loadYaml} from 'js-yaml';
import {fromRepo, fromSite} from '../../../config/paths';
import {SPEC_FILES, loadApi, loadLiveUrls, specFilePaths} from '../../../src/plugins/spec-data/specIndex';
import {SpecIndex} from '../../../src/lib/spec/specIndex';
import type {EndpointMatch, JsonSchema, LoadedApi, OpenApiDoc, OperationObject, ParameterObject} from '../../../src/lib/spec/types';

const processedFile = (name: string): string => fromSite('api-docs/specs', `${name}.json`);

export const RELAY_SPECS = ['relay-server', 'relay-client'] as const;
const relayFile = (name: string): string => fromRepo('fern/apis', name, `${name}.yaml`);

/** Every file the exports depend on besides the pages themselves. */
export const specFiles = (): string[] => [
  ...SPEC_FILES.map((s) => processedFile(s.name)),
  ...specFilePaths(),
  ...RELAY_SPECS.map(relayFile),
];

const memo = <T>(load: () => T): (() => T) => {
  let value: {v: T} | undefined;
  return () => (value ??= {v: load()}).v;
};

export type PageOperation =
  | {kind: 'endpoint'; match: EndpointMatch; index: SpecIndex}
  | {kind: 'webhook'; api: LoadedApi; operation: OperationObject};

type SwOperation = OperationObject & {'x-sw-slug'?: string};

/** One spec's operations and webhooks by page slug. */
export function pageOperations(api: LoadedApi): Map<string, PageOperation> {
  const out = new Map<string, PageOperation>();
  const index = new SpecIndex([api], []);
  for (const [path, item] of Object.entries(api.doc.paths ?? {})) {
    const pathParameters = ((item.parameters as ParameterObject[] | undefined) ?? []).map((p) => index.param(api, p));
    for (const [method, value] of Object.entries(item)) {
      const operation = value as SwOperation;
      const slug = operation['x-sw-slug'];
      if (!slug) continue;
      out.set(slug, {kind: 'endpoint', index, match: {api, method: method.toUpperCase(), path, operation, pathParameters}});
    }
  }
  for (const item of Object.values(api.doc.webhooks ?? {})) {
    for (const operation of Object.values(item) as SwOperation[]) {
      if (operation['x-sw-slug']) out.set(operation['x-sw-slug'], {kind: 'webhook', api, operation});
    }
  }
  return out;
}

/** Every spec's operations and webhooks by page slug. */
const operations = memo((): Map<string, PageOperation> => {
  const out = new Map<string, PageOperation>();
  for (const {name, referenceBase} of SPEC_FILES) {
    const file = processedFile(name);
    if (!fs.existsSync(file)) continue;
    const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as OpenApiDoc;
    for (const [slug, operation] of pageOperations({name, doc, referenceBase})) out.set(slug, operation);
  }
  return out;
});

export const operationForSlug = (slug: string): PageOperation | undefined => operations().get(slug);

/** The page of an endpoint, from `POST` and `/api/x/{id}`. */
export function operationForEndpoint(method: string, path: string): string | undefined {
  for (const [slug, op] of operations()) {
    if (op.kind === 'endpoint' && op.match.method === method && op.match.path === path) return `/docs${slug}`;
  }
  return undefined;
}

/** The page of a webhook, from its key in the spec. */
export function webhookRoute(api: LoadedApi, key: string): string | undefined {
  const [operation] = Object.values(api.doc.webhooks?.[key] ?? {}) as SwOperation[];
  return operation?.['x-sw-slug'] && `/docs${operation['x-sw-slug']}`;
}

/** What the spec snippets look things up in, APIs in Fern's order. */
export const snippetIndex = memo((): SpecIndex => new SpecIndex(SPEC_FILES.flatMap((s) => loadApi(s) ?? []), loadLiveUrls()));

// --- Relay ----------------------------------------------------------------------------------------

export type AsyncApiDoc = OpenApiDoc & {
  channels: Record<string, {title?: string; description?: string; summary?: string; address?: string; 'x-fern-display-name'?: string}>;
};

const pointer = (name: string): string => `#/components/schemas/${name}`;

/**
 * AsyncAPI names a base schema's `discriminator` property and leaves the branches to extend the base
 * through `allOf`. Turn each such base into the OpenAPI union src/lib/spec understands.
 */
function unionsFromBases(schemas: Record<string, JsonSchema>): void {
  const bases = Object.entries(schemas).filter(([, s]) => typeof (s.discriminator as unknown) === 'string');
  for (const [name, base] of bases) {
    const property = base.discriminator as unknown as string;
    const branches = Object.entries(schemas).filter(([, s]) => s.allOf?.some((part) => part.$ref === pointer(name)));
    const {discriminator: _tag, ...fields} = base;
    if (!branches.length) {
      schemas[name] = fields;
      continue;
    }
    const mapping: Record<string, string> = {};
    for (const [branch, schema] of branches) {
      const {allOf, ...own} = schema;
      const tag = [schema, ...allOf!].map((part) => part.properties?.[property]).find(Boolean);
      mapping[String(tag?.const ?? tag?.enum?.[0] ?? branch)] = pointer(branch);
      schemas[branch] = {
        ...own,
        allOf: allOf!.filter((part) => part.$ref !== pointer(name)),
        // The base's own `type`, which the branch pins, is left out.
        properties: {...Object.fromEntries(Object.entries(fields.properties ?? {}).filter(([k]) => k !== property)), ...own.properties},
        required: [...new Set([...(fields.required ?? []), ...(own.required ?? [])])],
      };
      if (!schemas[branch]!.allOf!.length) delete schemas[branch]!.allOf;
    }
    schemas[name] = {
      description: base.description,
      discriminator: {propertyName: property, mapping},
      oneOf: branches.map(([branch]) => ({$ref: pointer(branch)})),
    };
  }
}

/** The spec writes `T | null` as `oneOf: [T, {}]`; the description says so. */
function nullsFromEmpty(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  const schema = value as JsonSchema;
  if (Array.isArray(schema.oneOf) && /`(?:null|undefined)`/.test(String(schema.description))) {
    schema.oneOf = schema.oneOf.map((s) => (Object.keys(s).length ? s : {type: 'null'}));
  }
  Object.values(value).forEach(nullsFromEmpty);
}

export interface RelayApi {
  api: LoadedApi;
  /** The spec as written. */
  spec: AsyncApiDoc;
}

const relayApis = new Map<string, RelayApi>();

export function parseRelayApi(name: string, yaml: string): RelayApi {
  const doc = loadYaml(yaml) as AsyncApiDoc;
  unionsFromBases(doc.components!.schemas!);
  nullsFromEmpty(doc.components!.schemas!);
  return {api: {name, doc, referenceBase: ''}, spec: loadYaml(yaml) as AsyncApiDoc};
}

export function relayApi(name: string): RelayApi {
  let loaded = relayApis.get(name);
  if (!loaded) {
    loaded = parseRelayApi(name, fs.readFileSync(relayFile(name), 'utf8'));
    relayApis.set(name, loaded);
  }
  return loaded;
}
