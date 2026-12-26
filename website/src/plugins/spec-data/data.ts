/** What the spec components in guides show, looked up in the specs. */
import {sampleFromSchema} from 'docusaurus-plugin-openapi-docs/lib/openapi/createSchemaExample';
import {curl, jsonMedia, lookupKey, splitApi, successResponse} from '../../lib/spec/snippets';
import type {SpecIndex} from '../../lib/spec/specIndex';
import type {EndpointMatch, JsonSchema, MediaType, OperationObject, ParameterObject} from '../../lib/spec/types';

/** An example of a body, with its name in the spec if it has one. */
export interface Example {
  name?: string;
  summary?: string;
  code: string;
}

/** The prop that names the target, and what a component gets for it. */
export interface SpecData {
  endpoint: {
    EndpointSchemaSnippet: {parameters: ParameterObject[]; request?: {description?: string; schema?: JsonSchema}; response?: JsonSchema};
    /** `href` is the endpoint's page in the API reference. */
    EndpointRequestSnippet: {method: string; path: string; href: string; requests: Example[]};
    EndpointResponseSnippet: {responses: Example[]};
  };
  webhook: {WebhookPayloadSnippet: {payload: string}};
  type: {Schema: {schema: JsonSchema}};
}

const json = (value: unknown): string => JSON.stringify(value, null, 2);

/** The examples of a body, or else one made from its schema, as on the reference page. */
function examples(media: MediaType, type: 'request' | 'response', print: (value: unknown) => string): Example[] {
  const named = Object.entries(media.examples ?? {}).map(([name, {summary, value}]) => ({name, summary, code: print(value)}));
  return named.length ? named : [{code: print(media.example ?? sampleFromSchema(media.schema as object, {type}))}];
}

const endpointData: {[C in keyof SpecData['endpoint']]: (match: EndpointMatch, index: SpecIndex) => SpecData['endpoint'][C]} = {
  EndpointSchemaSnippet(match, index) {
    const {requestBody} = match.operation;
    const request = jsonMedia(requestBody?.content);
    return {
      parameters: index.parameters(match),
      request: request ? {description: requestBody?.description, schema: request.media.schema} : undefined,
      response: successResponse(match.operation)?.media?.schema,
    };
  },
  EndpointRequestSnippet(match, index) {
    const {method, path, operation} = match;
    const request = jsonMedia(operation.requestBody?.content);
    return {
      method,
      path,
      href: `/docs${operation['x-sw-slug']}`,
      requests: request
        ? examples(request.media, 'request', (body) => curl(index, match, body, request.type))
        : [{code: curl(index, match, undefined, undefined)}],
    };
  },
  EndpointResponseSnippet({operation}) {
    const media = successResponse(operation)?.media;
    return {responses: media ? examples(media, 'response', json) : []};
  },
};

const payload = ({requestBody}: OperationObject): string => examples(jsonMedia(requestBody?.content)!.media, 'response', json)[0]!.code;

/** The file of a component's target, and what the component needs from it. */
function lookUp(index: SpecIndex, component: string, prop: string, key: string): {file: string; data: object} {
  const {value, api} = splitApi(key);
  if (prop === 'endpoint') {
    const match = index.findEndpoint(value, api);
    if (match) return {file: `.${match.operation['x-sw-slug']}.json`, data: endpointData[component as keyof typeof endpointData](match, index)};
  } else if (prop === 'webhook') {
    const match = index.findWebhook(value, api);
    if (match) return {file: `.${match.operation['x-sw-slug']}.json`, data: {payload: payload(match.operation)}};
  } else {
    const match = index.findSchema(value, api);
    if (match) return {file: `./schemas/${match.api.name}/${value}.json`, data: {schema: match.schema}};
  }
  throw new Error(`<${component} ${prop}="${key}">: not in the OpenAPI specs`);
}

const COMPONENT = /<(EndpointSchemaSnippet|EndpointRequestSnippet|EndpointResponseSnippet|WebhookPayloadSnippet|Schema)\s[^>]*>/g;

/**
 * The modules the components import: a JSON file for each target that the MDX sources name, and
 * `index.js`, which has the file of each lookup.
 * @param index over specs without `$ref`s, as the theme draws them
 */
export function specModules(index: SpecIndex, sources: string[]): Map<string, string> {
  const files: Record<string, object> = {};
  const lookups: Record<string, string> = {};
  for (const [tag, component] of sources.flatMap((source) => [...source.matchAll(COMPONENT)])) {
    const [, prop, value] = /\b(endpoint|webhook|type)="([^"]+)"/.exec(tag) ?? [];
    const key = lookupKey(value!, /\bapi="([^"]+)"/.exec(tag)?.[1]);
    const {file, data} = lookUp(index, component!, prop!, key);
    files[file] = {...files[file], ...data};
    lookups[key] = file;
  }
  const loaders = Object.entries(lookups).map(([key, file]) => `  ${json(key)}: () => import(${json(file)}),\n`);
  return new Map([
    ...Object.entries(files).map(([file, data]): [string, string] => [file, JSON.stringify(data)]),
    ['index.js', `export default {\n${loaders.join('')}};\n`],
  ]);
}
