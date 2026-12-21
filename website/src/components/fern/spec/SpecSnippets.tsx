/**
 * Spec-driven Fern components: <EndpointSchemaSnippet>, <EndpointRequestSnippet>,
 * <EndpointResponseSnippet>, <WebhookPayloadSnippet>, <Schema>.
 *
 * They read nothing from the spec themselves. At build time the remark plugin
 * (src/plugins/spec-data) looks each one up in fern/apis/signalwire-rest/openapi.yaml or
 * fern/apis/compatibility/openapi.yaml and writes the result into the element as ordinary MDX:
 * schema fields become nested <ParamField>s (the same component and look as hand-written ones),
 * examples become fenced code blocks (rendered by the theme CodeBlock). These wrappers add Fern's
 * frame and header. When the lookup failed, the element arrives with `status="missing"`, the build
 * has already warned, and nothing renders.
 */
import React, {useState, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Lucide from '../icons/lucide';
import {useAnchor} from '../utils/useAnchor';
import styles from '../styles.module.css';

type Status = 'ok' | 'missing';

function isMissing(status: Status | undefined, what: string): boolean {
  if (status !== 'missing') return false;
  if (process.env.NODE_ENV !== 'production') console.warn(`[fern] ${what} not found in the OpenAPI specs.`);
  return true;
}

/** Fern's "Path parameters" / "Query parameters" / "Request" / "Response" sections. */
export function FernSchemaSection({title, sectionId, children}: {title?: string; sectionId?: string; children?: ReactNode}) {
  useAnchor(sectionId);
  return (
    <div className={clsx('fern-endpoint-section', styles.schemaSection)} id={sectionId}>
      <h3 className={clsx('fern-endpoint-section-title', styles.schemaSectionTitle)}>{title}</h3>
      <div className={styles.schemaSectionBody}>{children}</div>
    </div>
  );
}

/** Nested properties of an object field, collapsed behind "Show N properties" as on Fern. */
export function FernSchemaProperties({
  count,
  label = 'properties',
  children,
}: {
  count?: number | string;
  label?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const n = Number(count) || 0;
  const noun = n === 1 ? label.replace(/ies$/, 'y').replace(/s$/, '') : label;
  return (
    <div className={clsx('fern-api-property-children', styles.schemaChildren)} data-state={open ? 'open' : 'closed'}>
      <button
        type="button"
        className={clsx('fern-expand-button', styles.schemaToggle)}
        aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <Lucide name="chevron-right" className={clsx(styles.schemaToggleArrow, open && styles.schemaToggleArrowOpen)} />
        {open ? 'Hide' : 'Show'} {n} {noun}
      </button>
      {/* Kept in the HTML when collapsed so search and llms.txt see every field. */}
      <div className={clsx('fern-api-property-children-body', styles.schemaChildrenBody)} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

export function EndpointSchemaSnippet(props: {endpoint?: string; selector?: string; status?: Status; className?: string; children?: ReactNode}) {
  if (isMissing(props.status, `Endpoint "${props.endpoint}"`)) return null;
  return <div className={clsx('fern-endpoint-schema-snippet', styles.schemaSnippet, props.className)}>{props.children}</div>;
}

export function Schema(props: {type?: string; api?: string; anchorId?: string; status?: Status; className?: string; children?: ReactNode}) {
  useAnchor(props.status === 'missing' ? undefined : props.anchorId);
  if (isMissing(props.status, `Schema "${props.type}"`)) return null;
  return (
    <div className={clsx('fern-schema-snippet', styles.schemaSnippet, props.className)} id={props.anchorId}>
      {props.children}
    </div>
  );
}

/** The branches of a top-level union <Schema>, with Fern's "OR" divider between them. */
export function FernSchemaVariants({children}: {children?: ReactNode}) {
  const items = React.Children.toArray(children);
  return (
    <div className={clsx('fern-schema-variants', styles.schemaVariants)}>
      {items.map((child, i) => (
        <React.Fragment key={i}>
          {i > 0 ? (
            <div className={clsx('fern-schema-variant-divider', styles.schemaVariantDivider)} role="separator">
              <span>OR</span>
            </div>
          ) : null}
          {child}
        </React.Fragment>
      ))}
    </div>
  );
}

function SnippetFrame({kind, header, className, children}: {kind: string; header: ReactNode; className?: string; children?: ReactNode}) {
  return (
    <div className={clsx(kind, 'fern-endpoint-snippet', styles.endpointSnippet, className)}>
      <div className={clsx('fern-endpoint-snippet-header', styles.endpointSnippetHeader)}>{header}</div>
      <div className={clsx('fern-endpoint-snippet-body', styles.endpointSnippetBody)}>{children}</div>
    </div>
  );
}

export function EndpointRequestSnippet(props: {
  endpoint?: string;
  example?: string;
  method?: string;
  path?: string;
  href?: string;
  status?: Status;
  className?: string;
  children?: ReactNode;
}) {
  const {endpoint, method, path, href, status, className, children} = props;
  if (isMissing(status, `Endpoint "${endpoint}"`)) return null;
  const header = (
    <>
      <span className={clsx('fern-endpoint-method', styles.method)} data-method={method?.toLowerCase()}>
        {method}
      </span>
      <span className={clsx('fern-endpoint-url', styles.endpointUrl)}>{path}</span>
      <span className={styles.endpointSpacer} />
      <span className={clsx('fern-endpoint-language', styles.endpointLanguage)}>cURL</span>
      {href ? (
        <Link to={href} className={clsx('fern-endpoint-reference-link', styles.endpointRefLink)} aria-label={`API reference for ${method} ${path}`}>
          <Lucide name="external-link" />
        </Link>
      ) : null}
    </>
  );
  return (
    <SnippetFrame kind="fern-endpoint-request-snippet" header={header} className={className}>
      {children}
    </SnippetFrame>
  );
}

export function EndpointResponseSnippet(props: {endpoint?: string; example?: string; highlight?: unknown; status?: Status; className?: string; children?: ReactNode}) {
  if (isMissing(props.status, `Endpoint "${props.endpoint}"`)) return null;
  return (
    <SnippetFrame kind="fern-endpoint-response-snippet" header={<span className={styles.snippetLabel}>Response</span>} className={props.className}>
      {props.children}
    </SnippetFrame>
  );
}

export function WebhookPayloadSnippet(props: {webhook?: string; status?: Status; className?: string; children?: ReactNode}) {
  if (isMissing(props.status, `Webhook "${props.webhook}"`)) return null;
  // Fern frames the payload like a request snippet, headed "Payload".
  return (
    <SnippetFrame
      kind="fern-endpoint-request-snippet fern-webhook-payload-snippet"
      header={<span className={styles.snippetLabel}>Payload</span>}
      className={props.className}>
      {props.children}
    </SnippetFrame>
  );
}
