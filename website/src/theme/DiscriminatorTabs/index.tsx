/**
 * Wraps docusaurus-theme-openapi-docs' DiscriminatorTabs (owner:
 * api-reference): inside request and response schemas the variants of a
 * discriminator stack as Fern's union layout (src/components/api/Variants),
 * one per mapping value, instead of tabs. Each variant shows the
 * discriminator itself with its value (`command: "dial"`), as Fern does,
 * rather than the theme's single parent row (src/components/api/discriminators).
 */
import React, {isValidElement, useContext, type ReactElement, type ReactNode} from 'react';
import OriginalDiscriminatorTabs from '@theme-original/DiscriminatorTabs';
import Variants, {InSchemaList} from '@site/src/components/api/Variants';
import {useDiscriminator} from '@site/src/components/api/discriminators';

type Props = {className?: string; children?: ReactNode; [key: string]: unknown};

export default function DiscriminatorTabs(props: Props): ReactNode {
  const inSchemaList = useContext(InSchemaList);
  const labels = React.Children.toArray(props.children)
    .filter(isValidElement)
    .map((child) => String((child as ReactElement<{label?: unknown}>).props.label ?? ''));
  const discriminator = useDiscriminator(labels);
  if (inSchemaList) return <Variants discriminator={discriminator}>{props.children}</Variants>;
  return <OriginalDiscriminatorTabs {...props} />;
}
