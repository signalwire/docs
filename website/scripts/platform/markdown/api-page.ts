/**
 * REST, Compatibility and webhook reference pages. docusaurus-plugin-openapi-docs writes each as MDX:
 * the operation's description, then four components. These are the components' rules, so an API page is
 * exported like any other page.
 *
 *   MethodEndpoint   the method and URL
 *   ParamsDetails    authentication, then path, query and header parameters
 *   RequestSchema    the body, or a webhook's payload, and an example request
 *   StatusCodes      each response, with examples
 *
 * What a component shows comes from its props. The rest of the operation is in the page's `api` front matter.
 */
import {STATUS_CODES} from 'node:http';
import {inflateSync} from 'node:zlib';
import type {ComponentHandler, SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {curl, jsonMedia, serverUrl} from '../../../src/lib/spec/snippets';
import {SpecIndex} from '../../../src/lib/spec/specIndex';
import type {EndpointMatch, LoadedApi, MediaType, OpenApiDoc, OperationObject, ParameterObject} from '../../../src/lib/spec/types';
import {withUnsaid} from '../../api-reference/lib/descriptions.mjs';
import {bodyMarkdown, fieldMarkdown, tidy, variantsOf, type Variant} from './api-schema';
import {receivedExamples, requestExamples, type Example} from './examples';
import {blocks, code, descriptionMarkdown, fence, json, oneLine} from './text';

/** A request body with this many alternatives gets a heading and an example for each. */
const MIN_VARIANT_SECTIONS = 4;

const SITE_ORIGIN = 'https://signalwire.com';

type Content = Record<string, MediaType>;
type Header = Omit<ParameterObject, 'in' | 'name'>;
type Response = {description?: string; content?: Content; headers?: Record<string, Header>};
type Security = NonNullable<NonNullable<OpenApiDoc['components']>['securitySchemes']>;

type PageApi = OperationObject & {
  /** `event` for a webhook. */
  method: string;
  path: string;
  servers?: OpenApiDoc['servers'];
  securitySchemes?: Security;
};

interface Operation {
  api: LoadedApi;
  match: EndpointMatch;
  isWebhook: boolean;
  /** The body to send, or the payload of a webhook. */
  body?: {type: string; media: MediaType};
}

export const reference = (ctx: SourceContext): string => `Reference: ${SITE_ORIGIN}${ctx.routePath}`;

/** For examples: descriptions and circular references as the fields have them. */
const tidyMedia = (media: MediaType): MediaType => ({...media, schema: media.schema && tidy(media.schema)});

const operations = new WeakMap<object, Operation>();

/** The whole operation, which the plugin keeps in the page's front matter. */
function operationOf(ctx: SourceContext): Operation {
  let found = operations.get(ctx.frontMatter);
  if (!found) {
    const page = JSON.parse(inflateSync(Buffer.from(String(ctx.frontMatter.api), 'base64')).toString()) as PageApi;
    const {method, path, servers, securitySchemes} = page;
    const isWebhook = method === 'event';
    const api: LoadedApi = {name: '', referenceBase: '', doc: {openapi: '', servers, components: {securitySchemes}}};
    const body = jsonMedia(page.requestBody?.content);
    found = {
      api,
      isWebhook,
      match: {api, method: isWebhook ? 'POST' : method.toUpperCase(), path, operation: page, pathParameters: []},
      body: body ? {type: body.type, media: tidyMedia(body.media)} : undefined,
    };
    operations.set(ctx.frontMatter, found);
  }
  return found;
}

const examples = (title: string, list: Example[]): string =>
  blocks(...list.flatMap(({name, value}) => [`${title}${list.length > 1 && name ? ` (${name})` : ''}:`, json(value)]));

const methodEndpoint: ComponentHandler = (_node, ctx) => {
  const {api, isWebhook, match, body} = operationOf(ctx);
  return blocks(
    isWebhook
      ? `SignalWire sends this request to your URL (\`POST\`${body ? `, ${code(body.type)}` : ''}).`
      : fence('http', [`${match.method} ${serverUrl(api, 'spec')}${match.path}`, body && `Content-Type: ${body.type}`].filter(Boolean).join('\n')),
    reference(ctx),
  );
};

function authentication({security = []}: OperationObject, schemes: Security = {}): string {
  const lines = security.flatMap(Object.keys).map((name) => {
    const {scheme, description} = schemes[name] as {scheme?: string; description?: string};
    return `- \`Authorization\` header (${scheme?.toLowerCase() === 'bearer' ? 'bearer token' : 'basic auth'}, required): ${oneLine(description)}`;
  });
  return lines.length ? blocks('## Authentication', lines.length > 1 && 'Use one of:', lines.join('\n')) : '';
}

const parameter = (name: string, {schema = {}, description, required = false, deprecated}: Header): string =>
  fieldMarkdown(
    name,
    {
      ...schema,
      description: description ? withUnsaid(description, schema.description) : schema.description,
      deprecated: deprecated || schema.deprecated,
    },
    required,
  );

const paramsDetails: ComponentHandler = (node, ctx) => {
  const {api, match} = operationOf(ctx);
  const parameters = (ctx.attributes(node).parameters ?? []) as ParameterObject[];
  const sections = (['path', 'query', 'header', 'cookie'] as const).flatMap((where) => {
    const list = parameters.filter((p) => p.in === where).map((p) => parameter(p.name, p));
    return list.length ? [`## ${where[0]!.toUpperCase()}${where.slice(1)} parameters`, list.join('\n')] : [];
  });
  return blocks(authentication(match.operation, api.doc.components!.securitySchemes), ...sections) || null;
};

/** A section for each alternative of a body, after the fields that all of them have. */
function variantSections(variants: Variant[], list: Example[]): string {
  const {property} = variants[0]!;
  const common = variants[0]!.fields.filter((field) => variants.every((v) => v.fields.includes(field)));
  return blocks(
    common.length > 0 && `These fields go with every ${code(property)}:`,
    common.join('\n'),
    `The ${common.length ? 'rest depends' : 'other fields depend'} on ${code(property)}:`,
    ...variants.map((v) =>
      blocks(
        `### ${v.value}`,
        v.description,
        // Keeps the fields apart from a list the description ends with.
        'Fields:',
        [`- ${code(property)}: ${code(v.value)}`, ...v.fields.filter((field) => !common.includes(field))].join('\n'),
        examples('Example', list.filter((e) => isFor(v, e))),
      ),
    ),
  );
}

const isFor = (variant: Variant, {value}: Example): boolean => (value as Record<string, unknown> | undefined)?.[variant.property] === variant.value;

const requestSchema: ComponentHandler = (node, ctx) => {
  const {api, isWebhook, match, body} = operationOf(ctx);
  const shown = ctx.attributes(node).body as OperationObject['requestBody'];
  const title = isWebhook ? 'Payload' : 'Request body';
  const list = isWebhook ? (body ? receivedExamples(api, body.media, true) : []) : requestExamples(api, body?.media);
  const all = body && /json/.test(body.type) ? variantsOf(body.media.schema) : undefined;
  const variants = all && all.length >= MIN_VARIANT_SECTIONS ? all : undefined;

  // Next to its alternative, a request is shown as its body; one of them is also shown as a full command.
  const placed = variants ? list.filter((e) => variants.some((v) => isFor(v, e))) : [];
  const full = placed.find((e) => isFor(variants![0]!, e)) ?? placed[0];
  const commands = [...(full ? [full] : []), ...list.filter((e) => !placed.includes(e))];
  const command = ({name, value}: Example) =>
    blocks(
      commands.length > 1 && name && `### ${name}`,
      fence('bash', curl(new SpecIndex([api], []), match, value, body?.type, {braces: true, urlencode: true})),
    );

  return blocks(
    shown?.content && `## ${title}`,
    descriptionMarkdown(shown?.description),
    variants
      ? blocks(`${code(body!.type)} body`, body!.media.schema!.description, variantSections(variants, list))
      : blocks(...Object.entries(shown?.content ?? {}).map(([type, media]) => bodyMarkdown(type, media.schema))),
    isWebhook && list.length > 0 && body && /form/.test(body.type) && 'The payload arrives as form fields. Shown here as JSON.',
    isWebhook ? examples('Example', list) : '## Example request',
    placed.length > 0 && `Every request is sent the same way, with the JSON body shown for its ${code(variants![0]!.property)} above.`,
    ...(isWebhook ? [] : commands.map(command)),
  );
};

const statusCodes: ComponentHandler = (node, ctx) => {
  const {api} = operationOf(ctx);
  const responses = Object.entries((ctx.attributes(node).responses ?? {}) as Record<string, Response>);
  const success = responses.find(([status]) => /^2/.test(status))?.[0];
  const sections = responses.map(([status, response]) => {
    const headers = Object.entries(response.headers ?? {});
    const content = Object.entries(response.content ?? {});
    return blocks(
      `### ${status}${/^[45]/.test(status) ? ` ${STATUS_CODES[status] ?? ''}`.trimEnd() : ''}`,
      descriptionMarkdown(response.description),
      headers.length > 0 && 'Headers:',
      headers.map(([name, header]) => parameter(name, header)).join('\n'),
      ...content.flatMap(([type, media]) => [
        bodyMarkdown(type, media.schema),
        /json/.test(type) && examples('Example', receivedExamples(api, tidyMedia(media), status === success)),
      ]),
    );
  });
  return sections.length ? blocks('## Responses', ...sections) : null;
};

export const apiComponents = {
  MethodEndpoint: methodEndpoint,
  ParamsDetails: paramsDetails,
  RequestSchema: requestSchema,
  StatusCodes: statusCodes,
};
