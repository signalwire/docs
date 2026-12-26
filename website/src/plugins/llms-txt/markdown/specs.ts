/**
 * The API specs the exports read, parsed once per build.
 *
 * - Spec snippets: the completed OpenAPI specs in api-docs/specs, as on the page.
 * - Relay pages: the Fern AsyncAPI files.
 */
import fs from 'node:fs';
import {load as loadYaml} from 'js-yaml';
import {fromRepo} from '../../../../config/paths';
import {API_SPECS} from '../../../../scripts/api-reference/lib/fern-nav.mjs';
import {SpecIndex} from '../../../lib/spec/specIndex';
import {loadApis, specPaths} from '../../../lib/spec/specs';
import type {JsonSchema, LoadedApi, OpenApiDoc} from '../../../lib/spec/types';

export const RELAY_SPECS = ['relay-server', 'relay-client'] as const;
type RelaySpec = (typeof RELAY_SPECS)[number];
const relayFile = (name: RelaySpec): string => fromRepo(API_SPECS[name].spec);

/** Every file the exports depend on besides the pages themselves. API pages hold their own operation. */
export const specFiles = (): string[] => [...specPaths(), ...RELAY_SPECS.map(relayFile)];

const memo = <T>(load: () => T): (() => T) => {
  let value: {v: T} | undefined;
  return () => (value ??= {v: load()}).v;
};

/** What the spec snippets look things up in. */
export const snippetIndex = memo((): SpecIndex => new SpecIndex(loadApis()));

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
  return {api: {name, doc}, spec: loadYaml(yaml) as AsyncApiDoc};
}

export function relayApi(name: RelaySpec): RelayApi {
  let loaded = relayApis.get(name);
  if (!loaded) {
    loaded = parseRelayApi(name, fs.readFileSync(relayFile(name), 'utf8'));
    relayApis.set(name, loaded);
  }
  return loaded;
}
