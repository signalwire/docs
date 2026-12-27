/**
 * Replaces docusaurus-theme-openapi-docs' ApiItem/Layout (owner: api-reference).
 *
 * The theme's layout is a second copy of DocItem/Layout with its own
 * breadcrumbs, version badge and TOC column, so API pages showed two
 * breadcrumb trails and none of the Fern page header. OpenAPI pages use the
 * site's DocItem/Layout instead (one page header, Fern's order), and
 * `openapi-layout--modern` / `sw-api-page` go on <html>: the theme scopes its
 * modern-layout styles under the first, and src/theme/ApiItem/api-reference.css
 * widens the article and draws Fern's two-column reference layout under the
 * second.
 */
import React, {type ReactNode} from 'react';
import {HtmlClassNameProvider} from '@docusaurus/theme-common';
import DocItemLayout from '@theme/DocItem/Layout';
import type {Props} from '@theme/DocItem/Layout';

export default function ApiItemLayout(props: Props): ReactNode {
  return (
    <HtmlClassNameProvider className="openapi-layout--modern sw-api-page">
      <DocItemLayout {...props} />
    </HtmlClassNameProvider>
  );
}
