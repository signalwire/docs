/**
 * Wraps docusaurus-theme-openapi-docs' ApiExplorer/utils/endpoint
 * (owner: api-reference). Only `renderPath` changes: inside the Try-it drawer
 * it renders the full, live request URL (src/components/api/DrawerUrl), as
 * Fern's explorer does; everywhere else it is the theme's.
 */
import React from 'react';
import * as original from '@theme-original/ApiExplorer/utils/endpoint';
import EndpointTitle from '@site/src/components/api/DrawerUrl';

export const colorForMethod = original.colorForMethod;
export const statusTone = original.statusTone;

export function renderPath(path: string): React.JSX.Element[] {
  return [<EndpointTitle key="title" path={path} fallback={original.renderPath(path)} />];
}
