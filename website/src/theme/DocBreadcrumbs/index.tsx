/**
 * Swizzled (eject) from @docusaurus/theme-classic DocBreadcrumbs.
 *
 * Fern breadcrumbs: the sections and folders above the page, joined by
 * chevrons, without a home link and without the current page. The full
 * trail still goes into the BreadcrumbList structured data.
 *
 * This site-level component also replaces the wrapper that
 * @signalwire/docusaurus-theme-llms-txt puts around DocBreadcrumbs (its copy
 * button): the page actions live in the page header instead
 * (src/theme/SignalWire/PageActions.tsx).
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {useLocation} from '@docusaurus/router';
import {useSidebarBreadcrumbs} from '@docusaurus/plugin-content-docs/client';
import DocBreadcrumbsStructuredData from '@theme/DocBreadcrumbs/StructuredData';
import {ChevronRight} from '@site/src/theme/SignalWire/icons';

const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

export default function DocBreadcrumbs(): ReactNode {
  const breadcrumbs = useSidebarBreadcrumbs();
  const {pathname} = useLocation();
  if (!breadcrumbs) return null;
  const ancestors = breadcrumbs.filter(
    (item) => item.type === 'category' && !(item.href && norm(item.href) === norm(pathname)),
  );
  return (
    <>
      <DocBreadcrumbsStructuredData breadcrumbs={breadcrumbs} />
      {ancestors.length > 0 && (
        <nav className="theme-doc-breadcrumbs fern-breadcrumb" aria-label="Breadcrumbs">
          <ol className="sw-breadcrumbs">
            {ancestors.map((item, i) => (
              <li className="sw-breadcrumbs__item" key={i}>
                {i > 0 && <ChevronRight className="sw-breadcrumbs__arrow" />}
                {item.href ? (
                  <Link className="sw-breadcrumbs__link" to={item.href}>
                    {item.label}
                  </Link>
                ) : (
                  <span className="sw-breadcrumbs__text">{item.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
    </>
  );
}
