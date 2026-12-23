/**
 * Swizzled (eject) from @docusaurus/theme-classic DocItem/Content.
 *
 * Fern page header, in Fern's order: breadcrumbs, title (with the page's
 * availability badge), subtitle (front matter `subtitle`), the page-actions
 * toolbar, and a separator; OpenAPI pages add Fern's endpoint URL bar under
 * the separator (src/components/api/EndpointUrl). The header sits outside
 * `.theme-doc-markdown`, so the Markdown export and the content styles see
 * only the page body.
 *
 * The title follows Docusaurus' "synthetic title" rule: it renders from front
 * matter unless the MDX body starts with its own `# Heading` (then that
 * heading is the title, after the header). Migrated Fern pages carry their
 * title in front matter.
 *
 * The body is wrapped in <PageIdsProvider> (src/components/fern/utils/pageIds),
 * seeded with the heading ids, so Fern components get page-unique ids as on Fern.
 *
 * `layout: custom` renders the MDX body only, without the `.markdown`
 * wrapper, so the homepage's own `.lp-*` styles are not overridden by prose
 * styles.
 */
import React, {useMemo, type ReactNode} from 'react';
import clsx from 'clsx';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import Heading from '@theme/Heading';
import MDXContent from '@theme/MDXContent';
import DocBreadcrumbs from '@theme/DocBreadcrumbs';
import type {Props} from '@theme/DocItem/Content';
import PageActions from '@site/src/theme/SignalWire/PageActions';
import {AvailabilityBadge} from '@site/src/theme/SignalWire/Badges';
import EndpointUrl, {type ApiFrontMatter} from '@site/src/components/api/EndpointUrl';
import {PageIdsProvider} from '@site/src/components/fern/utils/pageIds';

type SwFrontMatter = ApiFrontMatter & {layout?: string; subtitle?: string; availability?: string; hide_title?: boolean};

function useSyntheticTitle(): string | null {
  const {metadata, frontMatter, contentTitle} = useDoc();
  const shouldRender = !frontMatter.hide_title && typeof contentTitle === 'undefined';
  return shouldRender ? metadata.title : null;
}

export default function DocItemContent({children}: Props): ReactNode {
  const {frontMatter, toc} = useDoc();
  const fm = frontMatter as SwFrontMatter;
  const syntheticTitle = useSyntheticTitle();
  const headingIds = useMemo(() => toc.map((h) => h.id), [toc]);

  if (fm.layout === 'custom') {
    return (
      <div className={clsx(ThemeClassNames.docs.docMarkdown, 'sw-doc-custom__content')}>
        <PageIdsProvider headingIds={headingIds}>
          <MDXContent>{children}</MDXContent>
        </PageIdsProvider>
      </div>
    );
  }

  return (
    <>
      <header className="sw-page-header">
        <DocBreadcrumbs />
        {syntheticTitle && (
          <div className="sw-page-title-row">
            <Heading as="h1" className="sw-page-heading fern-page-heading">
              {syntheticTitle}
            </Heading>
            <AvailabilityBadge availability={fm.availability} large />
          </div>
        )}
        {fm.subtitle && <div className="sw-page-subtitle fern-page-subtitle">{fm.subtitle}</div>}
        <PageActions />
        <div className="sw-page-header__separator" role="separator" />
        {fm.api_method && <EndpointUrl frontMatter={fm} />}
      </header>
      <div className={clsx(ThemeClassNames.docs.docMarkdown, 'markdown')}>
        <PageIdsProvider headingIds={headingIds}>
          <MDXContent>{children}</MDXContent>
        </PageIdsProvider>
      </div>
    </>
  );
}
