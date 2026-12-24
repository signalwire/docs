/** Example requests and responses for the reference pages: the spec's own, else put together from its fields. */
import type {JsonSchema, LoadedApi, MediaType} from '../../../src/lib/spec/types';
import {exampleFor, hasDocumentedValue, resolve, unionVariants} from '../../../src/lib/spec/schema';

export interface Example {
  name?: string;
  value: unknown;
}

function documented(media: MediaType): Example[] {
  const named = Object.entries(media.examples ?? {}).map(([key, e]) => ({name: e.summary ?? key, value: e.value}));
  return named.length || media.example === undefined ? named : [{value: media.example}];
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

const isEmpty = (v: unknown): boolean => v === undefined || (typeof v === 'object' && v !== null && !Object.keys(v).length);

/** Bodies to send: what is required, else the first few fields the spec shows a value for. */
export function requestExamples(api: LoadedApi, media: MediaType | undefined): Example[] {
  if (!media) return [{value: undefined}];
  const own = documented(media);
  if (own.length) return own;
  const value = exampleFor(api, media.schema, {requiredOnly: true, skip: 'readOnly', documentedOnly: true});
  if (!isEmpty(value)) return [{value: withOneOf(api, media.schema, value)}];
  const optional = Object.entries(resolve(api, media.schema).schema.properties ?? {})
    .filter(([, p]) => hasDocumentedValue(api, p) && !resolve(api, p).schema.deprecated)
    .slice(0, 3)
    .map(([name, p]) => [name, exampleFor(api, p, {requiredOnly: true, documentedOnly: true})]);
  return [{value: optional.length ? Object.fromEntries(optional) : undefined}];
}

/** Bodies to receive. Without `synthesize`, only those the spec has. */
export function receivedExamples(api: LoadedApi, media: MediaType, synthesize: boolean): Example[] {
  const own = documented(media);
  if (own.length || !synthesize || !media.schema) return own;
  return [{value: exampleFor(api, media.schema, {requiredOnly: false, skip: 'writeOnly', documentedOnly: true})}].filter((e) => !isEmpty(e.value));
}
