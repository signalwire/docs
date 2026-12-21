/**
 * Swizzled (eject) from @docusaurus/theme-classic DocItem/Layout.
 *
 * Fern guide layout: a 640px article (page header, content, footer) centered
 * in the main column, prev/next under it, and the right-hand TOC in a 288px
 * column that CSS shows from 1280px up. Fern has no mobile TOC, so none is
 * rendered.
 *
 * Front matter `layout: custom` (the homepage) gets no sidebar, no TOC, no
 * page header and full width: <html> gets `sw-layout-custom`
 * (src/css/layout.css) and the content renders bare (DocItem/Content).
 */
import React, {type ReactNode} from 'react';
import {HtmlClassNameProvider} from '@docusaurus/theme-common';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import DocItemPaginator from '@theme/DocItem/Paginator';
import DocVersionBanner from '@theme/DocVersionBanner';
import DocItemFooter from '@theme/DocItem/Footer';
import DocItemTOCDesktop from '@theme/DocItem/TOC/Desktop';
import DocItemContent from '@theme/DocItem/Content';
import ContentVisibility from '@theme/ContentVisibility';
import type {Props} from '@theme/DocItem/Layout';

export function useIsCustomLayout(): boolean {
  const {frontMatter} = useDoc();
  return (frontMatter as {layout?: string}).layout === 'custom';
}

export default function DocItemLayout({children}: Props): ReactNode {
  const {metadata, frontMatter, toc} = useDoc();
  const custom = useIsCustomLayout();

  if (custom) {
    return (
      <HtmlClassNameProvider className="sw-layout-custom">
        <div className="sw-doc-custom">
          <ContentVisibility metadata={metadata} />
          <DocItemContent>{children}</DocItemContent>
        </div>
      </HtmlClassNameProvider>
    );
  }

  const showToc = !frontMatter.hide_table_of_contents && toc.length > 0;
  return (
    <>
      <div className="sw-doc-guide">
        <div className="sw-doc-article">
          <ContentVisibility metadata={metadata} />
          <DocVersionBanner />
          <article>
            <DocItemContent>{children}</DocItemContent>
            <DocItemFooter />
          </article>
        </div>
        <DocItemPaginator />
      </div>
      {showToc && (
        <aside className="sw-doc-toc">
          <DocItemTOCDesktop />
        </aside>
      )}
    </>
  );
}
