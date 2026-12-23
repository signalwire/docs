/**
 * The frames around spec content: Fern's schema sections, the "Show N properties" collapsible, the
 * "OR" divider between union branches, and the header + body frame of the request, response and
 * payload snippets. Used by render.tsx and SpecSnippets.tsx only; pages never write these.
 */
import React, {useState, type ReactNode} from 'react';
import clsx from 'clsx';
import Lucide from '../icons/lucide';
import {useAnchor} from '../utils/useAnchor';
import styles from '../styles.module.css';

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
    <div className="fern-api-property-children" data-state={open ? 'open' : 'closed'}>
      <button
        type="button"
        className={clsx('fern-expand-button', styles.schemaToggle)}
        aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <Lucide name={open ? 'minus' : 'plus'} className={styles.schemaToggleIcon} />
        {open ? 'Hide' : 'Show'} {n} {noun}
      </button>
      {/* Kept in the HTML when collapsed so search and llms.txt see every field. */}
      <div className={clsx('fern-api-property-children-body', styles.schemaChildrenBody)} hidden={!open}>
        {children}
      </div>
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

export function SnippetFrame({kind, header, className, children}: {kind: string; header: ReactNode; className?: string; children?: ReactNode}) {
  return (
    <div className={clsx(kind, 'fern-endpoint-snippet', styles.endpointSnippet, className)}>
      <div className={clsx('fern-endpoint-snippet-header', styles.endpointSnippetHeader)}>{header}</div>
      <div className={clsx('fern-endpoint-snippet-body', styles.endpointSnippetBody)}>{children}</div>
    </div>
  );
}
