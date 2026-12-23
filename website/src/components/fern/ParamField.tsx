/**
 * Fern <ParamField path type required default deprecated toc> and <Indent>.
 *
 * Markup mirrors Fern's (brand-overrides.css targets `.fern-api-property-key`):
 *   <div class="fern-api-property" data-fern-param-field>
 *     <div class="fern-api-property-header">
 *       <h6 class="fern-api-property-key" id="questionskey_name">questions[].key_name</h6>
 *       <div class="fern-api-property-meta"><span>str</span><span>Required</span>…</div>
 *     </div>
 *     <div class="fern-api-property-description">…</div>
 *   </div>
 *
 * The anchor id is the github-slug of `path`, exactly like Fern (`rawData.call` → `rawdatacall`),
 * made unique on the page (`status`, `status-1`; utils/pageIds).
 *
 * `toc` is accepted and ignored: Fern's "On this page" list never shows fields either.
 *
 * Extra props set only by the spec components (spec/render.tsx): `constraints` (JSON string
 * array), `enumValues` (JSON string array), `anchorId`.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {slugify} from './utils/slug';
import {useAnchor} from './utils/useAnchor';
import {usePageId} from './utils/pageIds';
import styles from './styles.module.css';

export interface ParamFieldProps {
  path?: string;
  /** Fern also accepts query/body/header/param as the name prop. */
  query?: string;
  body?: string;
  header?: string;
  param?: string;
  type?: string;
  required?: boolean | string;
  default?: string | number | boolean | null;
  deprecated?: boolean | string;
  toc?: boolean | string;
  availability?: string;
  constraints?: string;
  enumValues?: string;
  /** Anchor id override (spec snippets use Fern's `response.body.id` style ids). */
  anchorId?: string;
  className?: string;
  children?: ReactNode;
}

function truthy(v: unknown): boolean {
  return v === true || v === 'true' || v === '';
}

function parseList(json?: string): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export function ParamField(props: ParamFieldProps) {
  const {type, required, deprecated, availability, className, children} = props;
  const name = props.path ?? props.query ?? props.body ?? props.header ?? props.param ?? '';
  const def = props.default;
  const ownId = usePageId('field', props.anchorId ?? (name ? slugify(name) : undefined));
  useAnchor(ownId);
  const constraints = parseList(props.constraints);
  const enumValues = parseList(props.enumValues);

  const hasBody = React.Children.toArray(children).length > 0;

  const showDefault = def !== undefined && def !== null && def !== '';
  return (
    <div data-fern-param-field="" className={clsx('fern-api-property', styles.param, className)}>
      <div className={clsx('fern-api-property-header', styles.paramHeader)}>
        <h6 className={clsx('fern-api-property-key', styles.paramKey)} id={ownId}>
          {name}
        </h6>
        <div className={clsx('fern-api-property-meta', styles.paramMeta)} data-markdown-ignore="">
          {type ? <span className={clsx('fern-api-property-type', styles.paramType)}>{type}</span> : null}
          {truthy(required) ? (
            <span className={clsx('fern-api-property-required', styles.paramRequired)}>Required</span>
          ) : null}
          {showDefault ? (
            <span className={clsx('fern-api-property-default', styles.paramDefault)}>Defaults to {String(def)}</span>
          ) : null}
          {truthy(deprecated) ? (
            <span className={clsx('fern-api-property-deprecated', styles.paramDeprecated)}>Deprecated</span>
          ) : null}
          {availability ? (
            <span className={clsx('fern-api-property-availability', styles.paramAvailability)}>{availability}</span>
          ) : null}
          {constraints.map((c) => (
            <code key={c} className={clsx('fern-api-property-constraint', styles.paramConstraint)}>
              {c}
            </code>
          ))}
        </div>
      </div>
      {hasBody || enumValues.length > 0 ? (
        <div className={clsx('fern-api-property-description', 'fern-prose', styles.paramBody)}>
          {children}
          {enumValues.length > 0 ? (
            <div className={clsx('fern-api-property-enum', styles.paramEnum)}>
              <span>Allowed values: </span>
              {enumValues.map((v) => (
                <code key={v}>{v}</code>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function Indent({className, children}: {className?: string; children?: ReactNode}) {
  return <div className={clsx('fern-indent', styles.indent, className)}>{children}</div>;
}
