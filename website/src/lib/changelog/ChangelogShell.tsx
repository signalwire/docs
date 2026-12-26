/**
 * Page chrome shared by the changelog index and entry pages.
 *
 * The changelog is a blog instance, so the docs plugin gives its routes no sidebar. This renders
 * them in the docs layout with the Platform sidebar, which `yarn migrate:content` resolves into
 * changelog/_entries/sidebar.json.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {HtmlClassNameProvider, ThemeClassNames} from '@docusaurus/theme-common';
import {DocsSidebarProvider} from '@docusaurus/plugin-content-docs/client';
import type {PropSidebar} from '@docusaurus/plugin-content-docs';
import type {PropBlogPostMetadata} from '@docusaurus/plugin-content-blog';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import DocRootLayout from '@theme/DocRoot/Layout';
import MDXContent from '@theme/MDXContent';
import sidebar from '@site/changelog/_entries/sidebar.json';
import {ChevronLeft} from '@site/src/theme/SignalWire/icons';
import './changelog.css';

export default function ChangelogShell({className, children}: {className: string; children: ReactNode}): ReactNode {
  return (
    <Layout>
      <HtmlClassNameProvider className={clsx(ThemeClassNames.page.docsDocPage, 'plugin-docs', className)}>
        <DocsSidebarProvider name={sidebar.name} items={sidebar.items as unknown as PropSidebar}>
          <DocRootLayout>
            {/* Supplies the MDX components to every entry body rendered here. */}
            <MDXContent>
              <div className="sw-changelog">{children}</div>
            </MDXContent>
          </DocRootLayout>
        </DocsSidebarProvider>
      </HtmlClassNameProvider>
    </Layout>
  );
}

/** "2026-11-30" -> "Nov 30, 2026" (short) or "November 30, 2026" (long). */
export function formatDay(iso: string, month: 'short' | 'long' = 'short'): string {
  return new Date(iso).toLocaleDateString('en-US', {year: 'numeric', month, day: 'numeric', timeZone: 'UTC'});
}

export function entryTags(metadata: PropBlogPostMetadata): string[] {
  return metadata.tags.map((tag) => tag.label);
}

export function ChangelogHeading({backHref}: {backHref?: string}): ReactNode {
  const title = <h1 className="sw-changelog-heading">Changelog</h1>;
  return (
    <header className="sw-changelog-header">
      {backHref ? (
        <Link className="sw-changelog-back" to={backHref}>
          <ChevronLeft />
          {title}
        </Link>
      ) : (
        title
      )}
    </header>
  );
}
