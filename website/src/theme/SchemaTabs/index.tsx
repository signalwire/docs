/**
 * Wraps docusaurus-theme-openapi-docs' SchemaTabs (owner: api-reference).
 *
 * Inside request and response schemas a oneOf / anyOf renders as Fern's
 * stacked variants (src/components/api/Variants) instead of tabs. The body
 * examples (`openapi-tabs__schema`) and everything outside those schemas
 * (the Try-it drawer, the response preview) keep the theme's tabs.
 */
import React, {useContext, type ReactNode} from 'react';
import OriginalSchemaTabs from '@theme-original/SchemaTabs';
import Variants, {InSchemaList} from '@site/src/components/api/Variants';

type Props = {className?: string; onChange?: (index: number) => void; children?: ReactNode; [key: string]: unknown};

export default function SchemaTabs(props: Props): ReactNode {
  const inSchemaList = useContext(InSchemaList);
  if (inSchemaList && !props.className?.includes('openapi-tabs__schema')) {
    return <Variants onChange={props.onChange}>{props.children}</Variants>;
  }
  return <OriginalSchemaTabs {...props} />;
}
