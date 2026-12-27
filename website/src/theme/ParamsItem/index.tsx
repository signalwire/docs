/**
 * Swizzled (eject, presentation only) from docusaurus-theme-openapi-docs
 * ParamsItem (owner: api-reference).
 *
 * A path, query, header or cookie parameter renders as a Fern property row
 * (src/components/api/PropertyRow), like a body field. The type name, anchor
 * id and constraint text come from the theme (getSchemaName, useFieldAnchor,
 * useQualifierMessage). Fern shows no per-parameter examples.
 */
import React, {type ReactNode} from 'react';
import {FieldAnchorLink, useFieldAnchor} from '@theme/utils/fieldAnchors';
import {useQualifierMessage} from '@theme/utils/qualifierMessage';
import {getSchemaName} from 'docusaurus-theme-openapi-docs/lib/markdown/schema';
import PropertyRow from '@site/src/components/api/PropertyRow';

export interface Props {
  className?: string;
  param: {
    description?: string;
    name: string;
    required?: boolean;
    deprecated?: boolean;
    schema?: any;
    enumDescriptions?: [string, string][];
  };
}

export default function ParamsItem({param}: Props): ReactNode {
  const {description, name, required, deprecated, enumDescriptions} = param;
  const anchorId = useFieldAnchor(name);
  const buildQualifierMessage = useQualifierMessage();
  const schema = param.schema ? {...param.schema, type: param.schema.type ?? 'any'} : {type: 'any'};
  const defaultValue = schema.items ? schema.items.default : schema.default;

  return (
    <PropertyRow
      anchorId={anchorId}
      name={
        <>
          <strong className="openapi-schema__property">{name}</strong>
          <FieldAnchorLink id={anchorId} name={name} />
        </>
      }
      type={getSchemaName(schema)}
      required={required}
      deprecated={deprecated}
      defaultValue={defaultValue}
      constValue={schema.const}
      description={description}
      schema={schema}
      enumDescriptions={enumDescriptions}
      qualifierMessage={buildQualifierMessage(schema)}
    />
  );
}
