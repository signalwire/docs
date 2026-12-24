/**
 * The API specs the exports read, parsed once per build.
 *
 * - Spec snippets: the Fern OpenAPI files through src/plugins/spec-data, as on the page, and the
 *   processed specs `yarn gen:api` writes to api-docs/specs, where `x-sw-slug` is an operation's page.
 * - Relay pages: the Fern AsyncAPI files.
 */
import fs from 'node:fs';
import {load as loadYaml} from 'js-yaml';
import {fromRepo, fromSite} from '../../../config/paths';
import {SPEC_FILES, loadApi, loadLiveUrls, specFilePaths} from '../../../src/plugins/spec-data/specIndex';
import {SpecIndex} from '../../../src/lib/spec/specIndex';
import type {JsonSchema, LoadedApi, OpenApiDoc} from '../../../src/lib/spec/types';

const processedFile = (name: string): string => fromSite('api-docs/specs', `${name}.json`);

export const RELAY_SPECS = ['relay-server', 'relay-client'] as const;
const relayFile = (name: string): string => fromRepo('fern/apis', name, `${name}.yaml`);

/** Every file the exports depend on besides the pages themselves. API pages hold their own operation. */
export const specFiles = (): string[] => [
  ...SPEC_FILES.map((s) => processedFile(s.name)),
  ...specFilePaths(),
  ...RELAY_SPECS.map(relayFile),
];

const memo = <T>(load: () => T): (() => T) => {
  let value: {v: T} | undefined;
  return () => (value ??= {v: load()}).v;
};

/** The page of an endpoint, from `POST` and `/api/x/{id}`. */
export function operationForEndpoint(method: string, path: string): string | undefined {
  for (const doc of processedSpecs()) {
    const operation = doc.paths?.[path]?.[method.toLowerCase()] as {'x-sw-slug'?: string} | undefined;
    if (operation?.['x-sw-slug']) return `/docs${operation['x-sw-slug']}`;
  }
  return undefined;
}

const processedSpecs = memo((): OpenApiDoc[] =>
  SPEC_FILES.map((s) => processedFile(s.name))
    .filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')) as OpenApiDoc),
);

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
