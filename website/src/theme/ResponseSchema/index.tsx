/**
 * Wraps docusaurus-theme-openapi-docs' ResponseSchema (owner: api-reference) to mark
 * its subtree as a schema list, where unions render as Fern's stacked
 * variants (src/components/api/Variants) rather than tabs, and index its
 * discriminators so each variant can show its own value
 * (src/components/api/discriminators).
 */
import React, {type ReactNode} from 'react';
import OriginalResponseSchema from '@theme-original/ResponseSchema';
import {InSchemaList} from '@site/src/components/api/Variants';
import {DiscriminatorIndex} from '@site/src/components/api/discriminators';

export default function ResponseSchema(props: Record<string, unknown>): ReactNode {
  return (
    <InSchemaList.Provider value>
      <DiscriminatorIndex body={props.body}>
        <OriginalResponseSchema {...(props as object)} />
      </DiscriminatorIndex>
    </InSchemaList.Provider>
  );
}
