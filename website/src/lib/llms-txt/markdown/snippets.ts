/**
 * Spec snippets (`<EndpointSchemaSnippet>`, `<Schema>` ...) as Markdown field lists and examples.
 * Props and lookups are those of src/components/fern/spec.
 */
import type {EndpointMatch, ParameterObject} from '../../../lib/spec/types';
import type {SpecIndex} from '../../../lib/spec/specIndex';
import {resolve} from '../../../lib/spec/schema';
import {
  curl,
  exampleValue,
  jsonMedia,
  listProp,
  serverUrl,
  splitApi,
  successResponse,
  truthyProp,
} from '../../../lib/spec/snippets';
import {FieldRenderer} from './fields';
import {snippetIndex} from './specs';
import {blocks, code, descriptionMarkdown, fence, json} from './text';

type Props = Record<string, unknown>;

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

const missingExample = (what: string) => (wanted: string): never => {
  throw new Error(`${what}: no example named "${wanted}"`);
};

function endpoint(props: Props): {index: SpecIndex; match: EndpointMatch; what: string} {
  const target = splitApi(str(props.endpoint), str(props.api));
  const index = snippetIndex();
  const match = index.findEndpoint(target.value, target.api);
  if (!match) throw new Error(`endpoint "${target.value}" is not in the OpenAPI specs`);
  return {index, match, what: `${match.method} ${match.path}`};
}

export function endpointSchema(props: Props): string {
  const {index, match} = endpoint(props);
  const {api, operation, method, path} = match;
  const selector = str(props.selector);
  const want = (part: string) => !selector || selector === part || selector.startsWith(`${part}.`) || part.startsWith(`${selector}.`);
  const fields = new FieldRenderer(api, {types: 'nested'});
  const params = index.parameters(match);
  const where = (kind: ParameterObject['in'], part: string, label: string) => {
    const list = params.filter((p) => p.in === kind);
    return list.length && want(`request.${part}`) ? blocks(`**${label}**`, fields.parameters(list)) : '';
  };
  const request = jsonMedia(operation.requestBody?.content);
  const response = successResponse(operation);
  return blocks(
    code(`${method} ${serverUrl(api, 'spec')}${path}`),
    where('path', 'path', 'Path parameters'),
    where('query', 'query', 'Query parameters'),
    where('header', 'headers', 'Headers'),
    request &&
      want('request.body') &&
      blocks(`**Body** (${code(request.type)})`, descriptionMarkdown(operation.requestBody?.description), fields.body(request.media.schema)),
    response &&
      want('response.body') &&
      blocks(`**Response** (${response.code})`, response.media?.schema ? fields.body(response.media.schema) : 'No body.'),
    `Permissions, errors and every nested type: [${operation.summary ?? 'API reference'}](/docs${operation['x-sw-slug']})`,
  );
}

export function endpointRequest(props: Props): string {
  const {index, match, what} = endpoint(props);
  const request = jsonMedia(match.operation.requestBody?.content);
  const body = request
    ? exampleValue(match.api, request.media, str(props.example), {requiredOnly: true, skip: 'readOnly', documentedOnly: true}, missingExample(what))
    : undefined;
  return fence('bash', curl(index, match, body, request?.type, {braces: true, urlencode: true}));
}

export function endpointResponse(props: Props): {code: string; body: string} {
  const {match, what} = endpoint(props);
  const response = successResponse(match.operation);
  if (!response?.media) throw new Error(`${what}: no success response with a body`);
  const value = exampleValue(match.api, response.media, str(props.example), {requiredOnly: false, skip: 'writeOnly', documentedOnly: true}, missingExample(what));
  return {code: response.code, body: json(value)};
}

/** The example of Fern's payload box: the required fields. Fern's own export left the component out. */
export function webhookPayload(props: Props): string {
  const target = splitApi(str(props.webhook), str(props.api));
  const found = snippetIndex().findWebhook(target.value, target.api);
  if (!found) throw new Error(`webhook "${target.value}" is not in the OpenAPI specs`);
  const media = jsonMedia(found.operation.requestBody?.content);
  if (!media) throw new Error(`webhook "${target.value}" has no JSON payload`);
  const value = exampleValue(found.api, media.media, undefined, {requiredOnly: true, skip: 'writeOnly', documentedOnly: true}, missingExample(target.value!));
  return blocks('**Payload**', json(value));
}

export function schema(props: Props): {name: string; body: string} {
  const target = splitApi(str(props.type), str(props.api));
  const found = snippetIndex().findSchema(target.value, target.api);
  if (!found) throw new Error(`schema "${target.value}" is not in the OpenAPI specs`);
  const {api, schema: definition} = found;
  const include = listProp(props.include);
  const all = Object.keys(resolve(api, definition).schema.properties ?? {});
  const exclude = [...(listProp(props.exclude) ?? []), ...(include ? all.filter((p) => !include.includes(p)) : [])];
  const described = truthyProp(props.showDescription) || truthyProp(props.description);
  return {
    name: target.value,
    body: blocks(
      described && descriptionMarkdown(resolve(api, definition).schema.description),
      new FieldRenderer(api, {types: 'nested'}).body(definition, {exclude}),
    ),
  };
}
