/**
 * Page chrome shared by the changelog index and entry pages.
 *
 * The changelog is a blog instance, so the docs plugin gives its routes no
 * sidebar. Fern shows the product (Platform) sidebar on them, so this renders
 * the same docs layout the guide pages use, with the sidebar that
 * `yarn migrate:content` resolves into changelog/_entries/sidebar.json.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {HtmlClassNameProvider, ThemeClassNames} from '@docusaurus/theme-common';
import {DocsSidebarProvider} from '@docusaurus/plugin-content-docs/client';
import type {PropSidebar} from '@docusaurus/plugin-content-docs';
import Layout from '@theme/Layout';
import DocRootLayout from '@theme/DocRoot/Layout';
import MDXContent from '@theme/MDXContent';
import sidebar from '@site/changelog/_entries/sidebar.json';
import './changelog.css';

export default function ChangelogShell({className, children}: {className: string; children: ReactNode}): ReactNode {
  return (
    <Layout>
      <HtmlClassNameProvider className={clsx(ThemeClassNames.page.docsDocPage, 'plugin-docs', className)}>
        <DocsSidebarProvider name={sidebar.name} items={sidebar.items as unknown as PropSidebar}>
          <DocRootLayout>
            {/* MDXContent supplies the MDX components (the Fern set) to every entry body rendered here. */}
            <MDXContent>
              <div className="sw-changelog">{children}</div>
            </MDXContent>
          </DocRootLayout>
        </DocsSidebarProvider>
      </HtmlClassNameProvider>
    </Layout>
  );
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-11-30" -> "Nov 30, 2026" (short) or "November 30, 2026" (long), without time-zone drift. */
export function formatDay(iso: string, style: 'short' | 'long' = 'short'): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${(style === 'short' ? MONTHS_SHORT : MONTHS_LONG)[m - 1]} ${d}, ${y}`;
}

export function ChangelogHeading({backHref}: {backHref?: string}): ReactNode {
  const title = <h1 className="sw-changelog-heading">Changelog</h1>;
  return (
    <header className="sw-changelog-header">
      {backHref ? (
        <a className="sw-changelog-back" href={backHref}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
          {title}
        </a>
      ) : (
        title
      )}
    </header>
  );
}
