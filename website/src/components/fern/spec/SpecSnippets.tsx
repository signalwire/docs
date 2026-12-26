/**
 * The spec components in guides, under Fern's names and props. src/plugins/spec-data looks each
 * target up at build time; the theme draws the fields, so a field looks the same here and on its
 * reference page.
 *
 *   <EndpointSchemaSnippet endpoint="GET /api/video/streams/{id}" selector="request.body" />
 *   <EndpointRequestSnippet endpoint="POST /api/calling/calls" example="calling.end" />
 *   <EndpointResponseSnippet endpoint="GET /api/voice/logs" example="WhatsApp call" highlight={20} />
 *   <WebhookPayloadSnippet webhook="recording_status_callback" />
 *   <Schema type="Calling.CallResponse" api="signalwire-rest" exclude={["command"]} />
 *
 * index.tsx loads this module on demand.
 */
import React, {use, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import CodeBlock from '@theme/CodeBlock';
import Markdown from '@theme/Markdown';
import ParamsItem from '@theme/ParamsItem';
import ThemeSchema from '@theme/Schema';
import {DottedAnchorScope} from '@theme/utils/fieldAnchors';
import loaders from '@generated/signalwire-spec-data/default/index';
import {InSchemaList} from '@site/src/components/api/Variants';
import {DiscriminatorIndex} from '@site/src/components/api/discriminators';
import {listProp, lookupKey, truthyProp} from '../../../lib/spec/snippets';
import type {JsonSchema, ParameterObject} from '../../../lib/spec/types';
import type {Example, SpecData} from '../../../plugins/spec-data/data';
import Lucide from '../icons/lucide';
import {useAnchor} from '../utils/useAnchor';
import styles from '../styles.module.css';

const loaded = new Map<string, Promise<unknown>>();

/**
 * Suspends while the data loads. There is no <Suspense> around it on purpose: the server would move
 * a large boundary to the end of the HTML, and in the browser the server's HTML stays until then.
 */
function useSpecData<T>(target: string, api?: string): T {
  const key = lookupKey(target, api);
  if (!loaded.has(key)) loaded.set(key, loaders[key]!().then((module) => module.default));
  return use(loaded.get(key) as Promise<T>);
}

type EndpointProps = {endpoint: string; api?: string; className?: string};

const useEndpoint = <C extends keyof SpecData['endpoint']>(_component: C, {endpoint, api}: EndpointProps) =>
  useSpecData<SpecData['endpoint'][C]>(endpoint, api);

// --- fields -------------------------------------------------------------------------------------

/** The classes that the theme's and our styles for API pages apply to (theme/ApiItem/api-reference.css). */
function Fields({className, id, children}: {className: string; id?: string; children: ReactNode}) {
  return (
    <div className={clsx('openapi-layout--modern sw-api-page', styles.schemaSnippet, className)} id={id}>
      <div className="theme-api-markdown">{children}</div>
    </div>
  );
}

function Section({title, id, className, children}: {title: string; id: string; className?: string; children: ReactNode}) {
  useAnchor(id);
  return (
    <section className={clsx('sw-api-section', className)} id={id}>
      <h3 className="fern-endpoint-section-title">{title}</h3>
      {children}
    </section>
  );
}

function SchemaFields({schema, type, anchor}: {schema: JsonSchema; type: 'request' | 'response'; anchor: string}) {
  // The theme would show the description of a union, and of nothing else.
  const {description: _description, ...fields} = schema;
  return (
    <InSchemaList.Provider value="mounted">
      <DiscriminatorIndex body={{content: {json: {schema: fields}}}}>
        <DottedAnchorScope prefix={anchor}>
          <div className="openapi-body__fields">
            <ThemeSchema schema={fields} schemaType={type} />
          </div>
        </DottedAnchorScope>
      </DiscriminatorIndex>
    </InSchemaList.Provider>
  );
}

const PARAMETERS: {in: ParameterObject['in']; id: string; title: string}[] = [
  {in: 'path', id: 'path', title: 'Path parameters'},
  {in: 'query', id: 'query', title: 'Query parameters'},
  {in: 'header', id: 'headers', title: 'Headers'},
];

export function EndpointSchemaSnippet(props: EndpointProps & {selector?: string}) {
  const {parameters, request, response} = useEndpoint('EndpointSchemaSnippet', props);
  const {selector} = props;
  const want = (part: string) => !selector || `${part}.`.startsWith(`${selector}.`) || selector.startsWith(`${part}.`);
  return (
    <Fields className={clsx('fern-endpoint-schema-snippet', props.className)}>
      {PARAMETERS.map(({in: where, id, title}) => {
        const params = parameters.filter((param) => param.in === where);
        return params.length > 0 && want(`request.${id}`) ? (
          <Section key={id} title={title} id={id}>
            <DottedAnchorScope prefix={id}>
              {params.map((param) => (
                <ParamsItem key={param.name} param={param} />
              ))}
            </DottedAnchorScope>
          </Section>
        ) : null;
      })}
      {request?.schema && want('request.body') && (
        <Section title="Request" id="request">
          {request.description && <Markdown>{request.description}</Markdown>}
          <SchemaFields schema={request.schema} type="request" anchor="request.body" />
        </Section>
      )}
      {response && want('response.body') && (
        <Section title="Response" id="response" className="sw-api-section--response">
          <SchemaFields schema={response} type="response" anchor="response.body" />
        </Section>
      )}
    </Fields>
  );
}

type SchemaProps = {
  type: string;
  api?: string;
  exclude?: unknown;
  include?: unknown;
  showDescription?: unknown;
  description?: unknown;
  className?: string;
};

/** The schema with only the properties that `keep` accepts. */
function withProperties(schema: JsonSchema, keep: (name: string) => boolean): JsonSchema {
  return {
    ...schema,
    ...(schema.properties && {properties: Object.fromEntries(Object.entries(schema.properties).filter(([name]) => keep(name)))}),
    ...(schema.allOf && {allOf: schema.allOf.map((part) => withProperties(part, keep))}),
  };
}

export function Schema({type, api, exclude, include, showDescription, description, className}: SchemaProps) {
  const {schema} = useSpecData<SpecData['type']['Schema']>(type, api);
  useAnchor(type);
  const [excluded, included] = [listProp(exclude), listProp(include)];
  return (
    <Fields className={clsx('fern-schema-snippet', className)} id={type}>
      {(truthyProp(showDescription) || truthyProp(description)) && <Markdown>{schema.description}</Markdown>}
      <SchemaFields
        schema={withProperties(schema, (name) => !excluded?.includes(name) && (!included || included.includes(name)))}
        type="response"
        anchor={type}
      />
    </Fields>
  );
}

// --- examples -----------------------------------------------------------------------------------

function SnippetFrame({kind, header, className, children}: {kind: string; header: ReactNode; className?: string; children: ReactNode}) {
  return (
    <div className={clsx(kind, 'fern-endpoint-snippet', styles.endpointSnippet, className)}>
      <div className={clsx('fern-endpoint-snippet-header', styles.endpointSnippetHeader)}>{header}</div>
      <div className={clsx('fern-endpoint-snippet-body', styles.endpointSnippetBody)}>{children}</div>
    </div>
  );
}

/** The example with that key or summary, or the first one. */
function pick(examples: Example[], wanted?: string): string {
  const found = wanted ? examples.find(({name, summary}) => wanted === name || wanted === summary) : examples[0];
  if (!found) throw new Error(`The OpenAPI spec has no example ${wanted ?? ''}`);
  return found.code;
}

export function EndpointRequestSnippet(props: EndpointProps & {example?: string}) {
  const {method, path, href, requests} = useEndpoint('EndpointRequestSnippet', props);
  const url = path.replace(/\{([^}]+)\}/g, ':$1');
  const header = (
    <>
      <span className={clsx('fern-endpoint-method', styles.method)} data-method={method.toLowerCase()}>
        {method}
      </span>
      <span className={clsx('fern-endpoint-url', styles.endpointUrl)}>{url}</span>
      <span className={styles.endpointSpacer} />
      <span className={clsx('fern-endpoint-language', styles.endpointLanguage)}>cURL</span>
      <Link to={href} className={clsx('fern-endpoint-reference-link', styles.endpointRefLink)} aria-label={`API reference for ${method} ${url}`}>
        <Lucide name="external-link" />
      </Link>
    </>
  );
  return (
    <SnippetFrame kind="fern-endpoint-request-snippet" header={header} className={props.className}>
      <CodeBlock language="bash">{pick(requests, props.example)}</CodeBlock>
    </SnippetFrame>
  );
}

const label = (text: string) => <span className={styles.snippetLabel}>{text}</span>;

/** `highlight` is a line number, a list of them, or a range like "1-3,5". */
export function EndpointResponseSnippet(props: EndpointProps & {example?: string; highlight?: number | number[] | string}) {
  const {responses} = useEndpoint('EndpointResponseSnippet', props);
  return (
    <SnippetFrame kind="fern-endpoint-response-snippet" header={label('Response')} className={props.className}>
      <CodeBlock language="json" metastring={props.highlight ? `{${String(props.highlight)}}` : undefined}>
        {pick(responses, props.example)}
      </CodeBlock>
    </SnippetFrame>
  );
}

export function WebhookPayloadSnippet({webhook, api, className}: {webhook: string; api?: string; className?: string}) {
  const {payload} = useSpecData<SpecData['webhook']['WebhookPayloadSnippet']>(webhook, api);
  return (
    <SnippetFrame kind="fern-endpoint-request-snippet fern-webhook-payload-snippet" header={label('Payload')} className={className}>
      <CodeBlock language="json">{payload}</CodeBlock>
    </SnippetFrame>
  );
}
