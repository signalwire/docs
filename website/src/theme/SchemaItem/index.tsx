/**
 * Swizzled (eject, presentation only) from docusaurus-theme-openapi-docs
 * SchemaItem (owner: api-reference).
 *
 * A leaf schema property renders as a Fern property row
 * (src/components/api/PropertyRow): key and meta on one line, then the
 * description, allowed values as badges and the remaining constraints. Fern
 * shows no per-field examples, so those are left out. Everything read from
 * the schema still comes from the theme: the anchor id (useFieldAnchor), the
 * key with its parent prefix (FieldName), the constraint text
 * (useQualifierMessage). Collapsible nodes (objects, arrays of objects) are
 * laid out by the theme's Schema component and pass through unchanged.
 */
import React, {type ReactNode} from 'react';
import {useFieldAnchor} from '@theme/utils/fieldAnchors';
import {useQualifierMessage} from '@theme/utils/qualifierMessage';
import {FieldName} from '@theme/utils/schemaParents';
import PropertyRow from '@site/src/components/api/PropertyRow';

export interface Props {
  children?: ReactNode;
  collapsible?: boolean;
  name?: string;
  qualifierMessage?: string | undefined;
  required?: boolean | string[];
  schemaName?: string | string[];
  schema?: any;
  discriminator?: boolean;
  anchorId?: string;
}

export default function SchemaItem(props: Props): ReactNode {
  const {children, collapsible, name, qualifierMessage, required, schemaName, schema} = props;
  const ownAnchorId = useFieldAnchor(collapsible ? undefined : name);
  const anchorId = props.anchorId ?? ownAnchorId;
  const buildQualifierMessage = useQualifierMessage();

  if (collapsible) {
    return (
      <div className="openapi-schema__list-item" id={anchorId}>
        {children}
      </div>
    );
  }

  const deprecated = Boolean(schema?.deprecated);
  const nullable = Boolean(schema?.nullable || (Array.isArray(schema?.type) && schema.type.includes('null')));
  const isRequired = Array.isArray(required) ? required.includes(name ?? '') : Boolean(required);
  const enumDescriptions = schema?.['x-enumDescriptions']
    ? (Object.entries(schema['x-enumDescriptions']) as [string, string][])
    : undefined;

  return (
    <PropertyRow
      anchorId={anchorId}
      name={<FieldName name={name} anchorId={anchorId} deprecated={deprecated} />}
      type={Array.isArray(schemaName) ? schemaName.join(' | ') : schemaName}
      required={isRequired}
      nullable={nullable}
      deprecated={deprecated}
      defaultValue={schema?.default}
      constValue={schema?.const}
      description={schema?.description}
      schema={schema}
      enumDescriptions={enumDescriptions}
      qualifierMessage={qualifierMessage ?? (schema ? buildQualifierMessage(schema) : undefined)}>
      {children}
    </PropertyRow>
  );
}
