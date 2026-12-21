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
 * The anchor id is the github-slug of `path`, exactly like Fern (`rawData.call` → `rawdatacall`).
 *
 * `toc`: the remark plugin inserts a real Markdown heading (level = enclosing heading + 1) as the
 * first child of every `<ParamField toc>`, so Docusaurus puts the field in the right-hand TOC and
 * de-duplicates its id against the page's headings. That heading arrives here as a child with
 * `data-fern-param-key`; it is lifted into the header in place of the plain <h6>. It is rendered by
 * the theme's Heading component (`.anchor` + hash link), so TOC highlighting works.
 *
 * Extra props set only by the spec snippets (remark/spec): `constraints` (JSON string array),
 * `enumValues` (JSON string array), `nested` (count of child properties).
 */
import React, {Children, isValidElement, type ReactElement, type ReactNode} from 'react';
import clsx from 'clsx';
import {slugify} from './utils/slug';
import {useAnchor} from './utils/useAnchor';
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

function isKeyHeading(node: ReactNode): node is ReactElement<Record<string, unknown>> {
  return isValidElement(node) && (node.props as Record<string, unknown>)['data-fern-param-key'] !== undefined;
}

export function ParamField(props: ParamFieldProps) {
  const {type, required, deprecated, availability, className, children} = props;
  const name = props.path ?? props.query ?? props.body ?? props.header ?? props.param ?? '';
  const def = props.default;
  const all = Children.toArray(children);
  const heading = all.find(isKeyHeading);
  const rest = heading ? all.filter((c) => c !== heading) : all;
  const ownId = heading ? undefined : (props.anchorId ?? (name ? slugify(name) : undefined));
  useAnchor(ownId);
  const constraints = parseList(props.constraints);
  const enumValues = parseList(props.enumValues);

  const keyNode = heading
    ? React.cloneElement(heading, {
        className: clsx('fern-api-property-key', styles.paramKey, heading.props.className as string),
        'data-fern-param-key': undefined,
      })
    : (
        <h6 className={clsx('fern-api-property-key', styles.paramKey)} id={ownId}>
          {name}
        </h6>
      );

  const showDefault = def !== undefined && def !== null && def !== '';
  return (
    <div data-fern-param-field="" className={clsx('fern-api-property', styles.param, className)}>
      <div className={clsx('fern-api-property-header', styles.paramHeader)}>
        {keyNode}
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
      {rest.length > 0 || enumValues.length > 0 ? (
        <div className={clsx('fern-api-property-description', 'fern-prose', styles.paramBody)}>
          {rest}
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
