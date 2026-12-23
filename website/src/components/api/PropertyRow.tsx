/**
 * One Fern property row (`.fern-api-property`), the markup Fern's endpoint
 * pages and our <ParamField> share: key and meta (type, Required, nullable,
 * deprecated, default) on one line, then the description, the allowed values
 * as badges, and the remaining constraints.
 *
 * Presentation only. The swizzled ParamsItem and SchemaItem pass in what the
 * openapi theme computes (anchor ids, type names, constraint text), so the
 * reading of the spec stays the theme's.
 */
import React, {useState, type ReactNode} from 'react';
import clsx from 'clsx';
import {translate} from '@docusaurus/Translate';
import Markdown from '@theme/Markdown';

const ENUM_PREVIEW = 8;

/** The enum of a schema (or of its items), unwrapping a single-entry allOf. */
export function enumValues(schema: any): unknown[] | undefined {
  const own = (s: any): unknown[] | undefined =>
    s && typeof s === 'object'
      ? (s.enum ?? (Array.isArray(s.allOf) ? s.allOf.find((x: any) => x?.enum)?.enum : undefined))
      : undefined;
  return own(schema) ?? own(schema?.items);
}

/**
 * The theme's constraint message without its "Possible values" lines: those
 * render as badges here. One entry per remaining line.
 */
export function constraintLines(message: string | undefined): string[] {
  if (!message) return [];
  const label = translate({id: 'theme.openapi.schemaItem.possibleValues', message: 'Possible values:'});
  return message
    .split(/ {2}\n|\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith(`**${label}**`));
}

function literal(value: unknown): string {
  return typeof value === 'string' && value !== '' ? value : JSON.stringify(value);
}

function EnumValues({values, descriptions}: {values: unknown[]; descriptions?: [string, string][]}): ReactNode {
  const [expanded, setExpanded] = useState(false);
  if (descriptions?.length) {
    return (
      <div className="fern-api-property-enum-values">
        <span className="fern-api-property-enum-label">Allowed values:</span>
        <dl className="sw-api-enum-list">
          {descriptions.map(([value, description]) => (
            <div key={value} className="sw-api-enum-list__item">
              <dt>
                <code className="fern-docs-badge small">{value}</code>
              </dt>
              <dd>
                <Markdown>{description}</Markdown>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }
  const shown = expanded ? values : values.slice(0, ENUM_PREVIEW);
  return (
    <div className="fern-api-property-enum-values">
      <span className="fern-api-property-enum-label">Allowed values:</span>
      {shown.map((value) => (
        <code key={literal(value)} className="fern-docs-badge small">
          {literal(value)}
        </code>
      ))}
      {values.length > ENUM_PREVIEW && (
        <button type="button" className="fern-api-property-enum-toggle" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show less' : `Show ${values.length - ENUM_PREVIEW} more`}
        </button>
      )}
    </div>
  );
}

/** `**Label:** value with `code`` -> "Label: value" with <code>, inline. */
function InlineConstraint({line}: {line: string}): ReactNode {
  const text = line.replace(/\*\*/g, '');
  const parts = text.split(/(`[^`]+`)/);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('`') && part.endsWith('`') ? <code key={i}>{part.slice(1, -1)}</code> : <React.Fragment key={i}>{part}</React.Fragment>,
      )}
    </>
  );
}

export type PropertyRowProps = {
  anchorId?: string;
  /** The key, with its anchor link (the theme's FieldName or name + link). */
  name: ReactNode;
  type?: string;
  required?: boolean;
  nullable?: boolean;
  deprecated?: boolean;
  defaultValue?: unknown;
  constValue?: unknown;
  description?: string;
  schema?: any;
  enumDescriptions?: [string, string][];
  qualifierMessage?: string;
  children?: ReactNode;
};

export default function PropertyRow({
  anchorId,
  name,
  type,
  required,
  nullable,
  deprecated,
  defaultValue,
  constValue,
  description,
  schema,
  enumDescriptions,
  qualifierMessage,
  children,
}: PropertyRowProps): ReactNode {
  const values = enumValues(schema);
  const constraints = constraintLines(qualifierMessage);
  return (
    <div className={clsx('fern-api-property', deprecated && 'fern-api-property--deprecated')} id={anchorId}>
      <div className="fern-api-property-header">
        <span className="fern-api-property-key">{name}</span>
        <span className="fern-api-property-meta">
          {type && <span className="fern-api-property-type">{type}</span>}
          {constraints.map((line) => (
            <span key={line} className="fern-api-property-constraint">
              <InlineConstraint line={line} />
            </span>
          ))}
          {nullable && <span className="fern-api-property-nullable">nullable</span>}
          {defaultValue !== undefined && (
            <span className="fern-api-property-default">
              Defaults to <code>{literal(defaultValue)}</code>
            </span>
          )}
          {deprecated && <span className="fern-api-property-deprecated">Deprecated</span>}
          {required && <span className="fern-api-property-required">Required</span>}
        </span>
      </div>
      {description && (
        <div className="fern-api-property-description fern-prose">
          <Markdown>{description}</Markdown>
        </div>
      )}
      {constValue !== undefined && (
        <div className="fern-api-property-enum-values">
          <span className="fern-api-property-enum-label">Constant value:</span>
          <code className="fern-docs-badge small">{literal(constValue)}</code>
        </div>
      )}
      {values && values.length > 0 && <EnumValues values={values} descriptions={enumDescriptions} />}
      {children}
    </div>
  );
}
