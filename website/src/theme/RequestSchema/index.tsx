/**
 * Wraps docusaurus-theme-openapi-docs' RequestSchema (owner: api-reference) to mark
 * its subtree as a schema list, where unions render as Fern's stacked
 * variants (src/components/api/Variants) rather than tabs, and index its
 * discriminators so each variant can show its own value
 * (src/components/api/discriminators).
 */
import React, {type ReactNode} from 'react';
import OriginalRequestSchema from '@theme-original/RequestSchema';
import {InSchemaList} from '@site/src/components/api/Variants';
import {DiscriminatorIndex} from '@site/src/components/api/discriminators';

export default function RequestSchema(props: Record<string, unknown>): ReactNode {
  return (
    <InSchemaList.Provider value>
      <DiscriminatorIndex body={props.body}>
        <OriginalRequestSchema {...(props as object)} />
      </DiscriminatorIndex>
    </InSchemaList.Provider>
  );
}
