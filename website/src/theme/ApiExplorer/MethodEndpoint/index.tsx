/**
 * Wraps docusaurus-theme-openapi-docs' MethodEndpoint (owner: api-reference).
 *
 * An endpoint's own method + path render once, in Fern's URL bar in the page
 * header (src/components/api/EndpointUrl), so the copy openapi-docs writes at
 * the top of the MDX body is dropped. Webhook pages get no bar at all, as on
 * Fern. Callback endpoints (`context="callback"`) still render through the
 * theme.
 */
import React, {type ReactNode} from 'react';
import OriginalMethodEndpoint from '@theme-original/ApiExplorer/MethodEndpoint';

type Props = {method: string; path: string; context?: 'endpoint' | 'callback'};

export default function MethodEndpoint(props: Props): ReactNode {
  if ((props.context ?? 'endpoint') === 'endpoint') return null;
  return <OriginalMethodEndpoint {...props} />;
}
