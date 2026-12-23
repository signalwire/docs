/**
 * Fern's spec components, under Fern's names and props:
 *
 *   <EndpointSchemaSnippet endpoint="GET /api/video/streams/{id}" selector="request.body" />
 *   <EndpointRequestSnippet endpoint="POST /api/calling/calls" example="calling.end" />
 *   <EndpointResponseSnippet endpoint="GET /api/voice/logs" example="WhatsApp call" highlight={20} />
 *   <WebhookPayloadSnippet webhook="recording_status_callback" />
 *   <Schema type="Calling.CallResponse" api="signalwire-rest" exclude={["command"]} />
 *
 * Each looks its target up in the OpenAPI specs (fern/apis/signalwire-rest, fern/apis/compatibility,
 * in that order, as Fern searches them; `api` or an `api::` prefix pins one) and renders it with the
 * same components as hand-written content: <ParamField>s for fields, the theme CodeBlock for
 * examples. The spec is loaded on demand (spec/data.ts); the server render waits for it, so the
 * HTML holds every field. A target that isn't in the specs renders nothing and logs a warning.
 */
import React, {Component, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Lucide from '../icons/lucide';
import {useAnchor} from '../utils/useAnchor';
import styles from '../styles.module.css';
import {listProp, splitApi, truthyProp} from '../../../lib/spec/snippets';
import {useSpecLookup} from './data';
import {SnippetFrame} from './frames';
import {endpointRequest, endpointResponse, endpointSchema, schemaFields, warn, webhookPayload} from './render';
import {slugify} from '../utils/slug';

/** A spec problem never takes the page down: it renders nothing and logs why. */
class SpecBoundary extends Component<{what: string; children: ReactNode}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() {
    return {failed: true};
  }
  componentDidCatch(error: Error) {
    warn(`${this.props.what}: ${error.message}`);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * No <Suspense> here on purpose. React streams any boundary over ~12.8 KB out of place (a
 * placeholder plus content moved in by a script), which the Markdown export and non-JS readers
 * see as empty. The server has the spec before rendering (spec/data.ts), so nothing suspends
 * there; in the browser a first load suspends up to the root, and during hydration React keeps
 * the server HTML until the spec arrives.
 */
function Spec({what, children}: {what: string; children: ReactNode}) {
  return <SpecBoundary what={what}>{children}</SpecBoundary>;
}

function notFound(what: string): null {
  warn(`${what} not found in the OpenAPI specs.`);
  return null;
}

// --- EndpointSchemaSnippet ----------------------------------------------------------------------

type EndpointProps = {endpoint?: string; api?: string; className?: string};

function useEndpoint({endpoint, api}: EndpointProps) {
  const target = splitApi(endpoint, api);
  return useSpecLookup(target.api, (index) => index.findEndpoint(target.value));
}

function EndpointSchemaBody(props: EndpointProps & {selector?: string}) {
  const found = useEndpoint(props);
  if (!found) return notFound(`Endpoint "${props.endpoint}"`);
  return (
    <div className={clsx('fern-endpoint-schema-snippet', styles.schemaSnippet, props.className)}>
      {endpointSchema(found.index, found.hit, props.selector)}
    </div>
  );
}

export function EndpointSchemaSnippet(props: EndpointProps & {selector?: string}) {
  return (
    <Spec what={`<EndpointSchemaSnippet endpoint="${props.endpoint}">`}>
      <EndpointSchemaBody {...props} />
    </Spec>
  );
}

// --- EndpointRequestSnippet ---------------------------------------------------------------------

function EndpointRequestBody(props: EndpointProps & {example?: string}) {
  const found = useEndpoint(props);
  if (!found) return notFound(`Endpoint "${props.endpoint}"`);
  const {hit: match, index} = found;
  const path = match.path.replace(/\{([^}]+)\}/g, ':$1');
  const href = index.referenceUrl(match, slugify);
  const header = (
    <>
      <span className={clsx('fern-endpoint-method', styles.method)} data-method={match.method.toLowerCase()}>
        {match.method}
      </span>
      <span className={clsx('fern-endpoint-url', styles.endpointUrl)}>{path}</span>
      <span className={styles.endpointSpacer} />
      <span className={clsx('fern-endpoint-language', styles.endpointLanguage)}>cURL</span>
      {href ? (
        <Link to={href} className={clsx('fern-endpoint-reference-link', styles.endpointRefLink)} aria-label={`API reference for ${match.method} ${path}`}>
          <Lucide name="external-link" />
        </Link>
      ) : null}
    </>
  );
  return (
    <SnippetFrame kind="fern-endpoint-request-snippet" header={header} className={props.className}>
      {endpointRequest(index, match, props.example)}
    </SnippetFrame>
  );
}

export function EndpointRequestSnippet(props: EndpointProps & {example?: string}) {
  return (
    <Spec what={`<EndpointRequestSnippet endpoint="${props.endpoint}">`}>
      <EndpointRequestBody {...props} />
    </Spec>
  );
}

// --- EndpointResponseSnippet --------------------------------------------------------------------

function EndpointResponseBody(props: EndpointProps & {example?: string; highlight?: unknown}) {
  const found = useEndpoint(props);
  if (!found) return notFound(`Endpoint "${props.endpoint}"`);
  const body = endpointResponse(found.hit, props.example, props.highlight);
  if (!body) return null;
  return (
    <SnippetFrame kind="fern-endpoint-response-snippet" header={<span className={styles.snippetLabel}>Response</span>} className={props.className}>
      {body}
    </SnippetFrame>
  );
}

export function EndpointResponseSnippet(props: EndpointProps & {example?: string; highlight?: unknown}) {
  return (
    <Spec what={`<EndpointResponseSnippet endpoint="${props.endpoint}">`}>
      <EndpointResponseBody {...props} />
    </Spec>
  );
}

// --- WebhookPayloadSnippet ----------------------------------------------------------------------

type WebhookProps = {webhook?: string; api?: string; className?: string};

function WebhookPayloadBody({webhook, api, className}: WebhookProps) {
  const target = splitApi(webhook, api);
  const found = useSpecLookup(target.api, (index) => index.findWebhook(target.value));
  if (!found) return notFound(`Webhook "${webhook}"`);
  const {api: spec, name, operation} = found.hit;
  // Fern frames the payload like a request snippet, headed "Payload".
  return (
    <SnippetFrame
      kind="fern-endpoint-request-snippet fern-webhook-payload-snippet"
      header={<span className={styles.snippetLabel}>Payload</span>}
      className={className}>
      {webhookPayload(spec, name, operation)}
    </SnippetFrame>
  );
}

export function WebhookPayloadSnippet(props: WebhookProps) {
  return (
    <Spec what={`<WebhookPayloadSnippet webhook="${props.webhook}">`}>
      <WebhookPayloadBody {...props} />
    </Spec>
  );
}

// --- Schema -------------------------------------------------------------------------------------

type SchemaProps = {
  type?: string;
  api?: string;
  exclude?: unknown;
  include?: unknown;
  showDescription?: unknown;
  description?: unknown;
  className?: string;
};

function SchemaBody(props: SchemaProps) {
  const target = splitApi(props.type, props.api);
  const found = useSpecLookup(target.api, (index) => index.findSchema(target.value));
  // Fern anchors the schema at its type name.
  useAnchor(found ? target.value : undefined);
  if (!found) return notFound(`Schema "${props.type}"`);
  return (
    <div className={clsx('fern-schema-snippet', styles.schemaSnippet, props.className)} id={target.value}>
      {schemaFields(found.hit.api, found.hit.schema, target.value, {
        exclude: listProp(props.exclude),
        include: listProp(props.include),
        description: truthyProp(props.showDescription) || truthyProp(props.description),
      })}
    </div>
  );
}

export function Schema(props: SchemaProps) {
  return (
    <Spec what={`<Schema type="${props.type}">`}>
      <SchemaBody {...props} />
    </Spec>
  );
}
