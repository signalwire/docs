/**
 * Fern's union layout: the variants of a oneOf / anyOf / discriminator one
 * under another, split by "OR" dividers, instead of the openapi theme's tabs.
 * Each variant is a property row (its name and type), with its description,
 * and its fields behind Fern's "+ Show N properties" toggle on a guide line.
 *
 * Presentation only: the variants arrive as the theme's <TabItem> children,
 * already built by its Schema component (labels, descriptions, nested
 * SchemaNodes). A variant's fields mount when it is opened, as the tabs mount
 * a panel when it is selected, and opening one reports its index through the
 * tabs' `onChange` (the Try-it body follows the chosen variant).
 *
 * A discriminator's variants each lead with the discriminator field as a
 * literal of their own value (`command "dial"`), as Fern shows them; the theme
 * strips it from the variants and shows it once above them.
 *
 * Used by the SchemaTabs and DiscriminatorTabs wrappers inside request and
 * response schemas only (InSchemaList); elsewhere the theme's tabs stay.
 */
import React, {createContext, isValidElement, useContext, useState, type ReactElement, type ReactNode} from 'react';
import {getSchemaName} from 'docusaurus-theme-openapi-docs/lib/markdown/schema';
import {FieldAnchorScope, useFieldAnchor} from '@theme/utils/fieldAnchors';
import {FieldName} from '@theme/utils/schemaParents';
import PropertyRow from './PropertyRow';
import type {DiscriminatorInfo} from './discriminators';

/** Set below RequestSchema / ResponseSchema (src/theme wrappers). `mounted` keeps closed variants in the HTML. */
export const InSchemaList = createContext<boolean | 'mounted'>(false);

type TabItemElement = ReactElement<{label?: ReactNode; value?: string; children?: ReactNode}>;

/** The first `schema` prop in an element tree, a few levels down. */
function findSchema(node: ReactNode, depth = 0): any {
  if (depth > 4) return undefined;
  for (const child of React.Children.toArray(node)) {
    if (!isValidElement(child)) continue;
    const props = child.props as {schema?: unknown; children?: ReactNode};
    if (props.schema && typeof props.schema === 'object') return props.schema;
    const found = findSchema(props.children, depth + 1);
    if (found) return found;
  }
  return undefined;
}

/** The variant's own fields plus those it takes from allOf members. */
function fieldCount(schema: any): number | undefined {
  const names = new Set<string>();
  const collect = (s: any, depth: number) => {
    if (!s || typeof s !== 'object' || depth > 4) return;
    const target = s.items ?? s;
    Object.keys(target.properties ?? {}).forEach((name) => names.add(name));
    (target.allOf ?? []).forEach((member: any) => collect(member, depth + 1));
  };
  collect(schema, 0);
  return names.size > 0 ? names.size : undefined;
}

function isNested(schema: any): boolean {
  if (!schema || typeof schema !== 'object') return false;
  const target = schema.items ?? schema;
  return Boolean(target.properties || target.oneOf || target.anyOf || target.allOf || target.additionalProperties);
}

/** The theme puts a variant's description first, in a `margin-left` div. */
function splitDescription(children: ReactNode): [ReactNode, ReactNode[]] {
  const items = React.Children.toArray(children);
  const first = items[0];
  if (isValidElement(first) && first.type === 'div' && (first.props as {style?: {marginLeft?: unknown}}).style?.marginLeft) {
    return [(first.props as {children?: ReactNode}).children, items.slice(1)];
  }
  return [null, items];
}

export function NestingToggle({
  open,
  onToggle,
  showLabel,
  hideLabel,
}: {
  open: boolean;
  onToggle: () => void;
  showLabel: string;
  hideLabel: string;
}): ReactNode {
  return (
    <button type="button" className="fern-nesting-trigger" aria-expanded={open} onClick={onToggle}>
      <span className="fern-nesting-toggle" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14" />
          {!open && <path d="M12 5v14" />}
        </svg>
      </span>
      <span>{open ? hideLabel : showLabel}</span>
    </button>
  );
}

/**
 * The discriminator field of one variant, as Fern shows it: the key, the
 * variant's value as a literal type (`"dial"`) and Required, nothing else.
 */
function DiscriminatorRow({info, value}: {info: DiscriminatorInfo; value: string}): ReactNode {
  const anchorId = useFieldAnchor(info.name);
  const property = info.property(value);
  const pinned = property?.const ?? (property?.enum?.length === 1 ? property.enum[0] : value);
  return (
    <PropertyRow
      anchorId={anchorId}
      name={<FieldName name={info.name} anchorId={anchorId} />}
      type={JSON.stringify(pinned)}
      required
    />
  );
}

function DiscriminatorField({info, value}: {info: DiscriminatorInfo; value: string}): ReactNode {
  return (
    <FieldAnchorScope name={value}>
      <DiscriminatorRow info={info} value={value} />
    </FieldAnchorScope>
  );
}

function Variant({
  item,
  onOpen,
  discriminator,
}: {
  item: TabItemElement;
  onOpen: () => void;
  discriminator?: DiscriminatorInfo;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const mounted = useContext(InSchemaList) === 'mounted';
  const {label, children} = item.props;
  const schema = findSchema(children);
  const [description, rest] = splitDescription(children);
  const value = typeof label === 'string' ? label : String(item.props.label ?? '');
  // With every variant in the page, a variant's name keeps the ids of its fields apart.
  const segment = value.replace(/\s+/g, '-');
  const anchorId = useFieldAnchor(segment);

  // A primitive variant is a single row already: show it as it is.
  if (!discriminator && !isNested(schema)) {
    return (
      <div className="sw-api-variant sw-api-variant--inline">
        {description && <div className="fern-api-property-description fern-prose">{description}</div>}
        {rest}
      </div>
    );
  }

  const own = fieldCount(schema);
  const count = discriminator ? (own ?? 0) + 1 : own;
  const showLabel = count === undefined ? 'Show details' : count === 1 ? 'Show 1 property' : `Show ${count} properties`;
  const hideLabel = count === undefined ? 'Hide details' : count === 1 ? 'Hide 1 property' : `Hide ${count} properties`;
  return (
    <div className="fern-api-property sw-api-variant" id={mounted ? anchorId : undefined}>
      <div className="fern-api-property-header">
        <span className="fern-api-property-key">{label}</span>
        <span className="fern-api-property-meta">
          <span className="fern-api-property-type">{schema ? getSchemaName(schema) : 'object'}</span>
        </span>
      </div>
      {description && <div className="fern-api-property-description fern-prose">{description}</div>}
      <div className="fern-nesting-group">
        <NestingToggle
          open={open}
          onToggle={() => {
            if (!open) onOpen();
            setOpen(!open);
          }}
          showLabel={showLabel}
          hideLabel={hideLabel}
        />
        {(open || mounted) && (
          <div className="fern-collapsible" hidden={!open}>
            {discriminator && <DiscriminatorField info={discriminator} value={value} />}
            {mounted && !discriminator ? <FieldAnchorScope name={segment}>{rest}</FieldAnchorScope> : rest}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Variants({
  children,
  onChange,
  discriminator,
}: {
  children?: ReactNode;
  onChange?: (index: number) => void;
  discriminator?: DiscriminatorInfo;
}): ReactNode {
  const items = React.Children.toArray(children).filter(isValidElement) as TabItemElement[];
  return (
    <div className={discriminator ? 'sw-api-variants sw-api-variants--discriminator' : 'sw-api-variants'}>
      {items.map((item, index) => (
        <React.Fragment key={item.props.value ?? index}>
          {index > 0 && (
            <div className="sw-api-variants__or" role="separator">
              <span>OR</span>
            </div>
          )}
          <Variant item={item} onOpen={() => onChange?.(index)} discriminator={discriminator} />
        </React.Fragment>
      ))}
    </div>
  );
}
