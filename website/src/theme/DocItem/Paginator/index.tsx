/**
 * Swizzled (eject) from @docusaurus/theme-classic DocItem/Paginator.
 *
 * Fern's in-page footer navigation (`.fern-footer-nav`): a compact
 * "Previous" link and a "Next" card with the next page's title.
 *
 * Order comes from the rendered sidebar, so Fern `hidden: true` pages
 * (customProps.hidden) and their subtrees are skipped, as are external
 * links. Links to other docs of this site (Fern nav `link:` entries pointing
 * inside /docs) count as pages. Without a sidebar, Docusaurus' own
 * previous/next metadata is used.
 */
import React, {type ReactNode, useMemo} from 'react';
import Link from '@docusaurus/Link';
import isInternalUrl from '@docusaurus/isInternalUrl';
import {useLocation} from '@docusaurus/router';
import {useDoc, useDocsSidebar} from '@docusaurus/plugin-content-docs/client';
import type {PropSidebarItem} from '@docusaurus/plugin-content-docs';
import {ChevronLeft, ChevronRight} from '@site/src/theme/SignalWire/icons';

interface NavPage {
  title: string;
  permalink: string;
}

const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

function flatten(items: PropSidebarItem[], out: NavPage[] = []): NavPage[] {
  for (const item of items) {
    if ((item as {customProps?: {hidden?: boolean}}).customProps?.hidden) continue;
    if (item.type === 'link') {
      if (isInternalUrl(item.href) && !item.unlisted) out.push({title: item.label, permalink: item.href});
    } else if (item.type === 'category') {
      if (item.href && !item.linkUnlisted) out.push({title: item.label, permalink: item.href});
      flatten(item.items, out);
    }
  }
  return out;
}

function usePrevNext(): {previous?: NavPage; next?: NavPage} {
  const sidebar = useDocsSidebar();
  const {metadata} = useDoc();
  const {pathname} = useLocation();
  return useMemo(() => {
    if (!sidebar) {
      return {previous: metadata.previous, next: metadata.next};
    }
    const seen = new Set<string>();
    const pages = flatten(sidebar.items).filter((p) => {
      const key = norm(p.permalink);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const here = norm(pathname);
    const index = pages.findIndex((p) => norm(p.permalink) === here);
    if (index === -1) return {previous: metadata.previous, next: metadata.next};
    return {previous: pages[index - 1], next: pages[index + 1]};
  }, [sidebar, metadata.previous, metadata.next, pathname]);
}

export default function DocItemPaginator(): ReactNode {
  const {previous, next} = usePrevNext();
  if (!previous && !next) return null;
  return (
    <footer className="sw-layout-footer">
      <nav className="sw-footer-nav fern-footer-nav" aria-label="Docs pages">
        {previous && (
          <Link
            to={previous.permalink}
            className={next ? 'sw-footer-nav__prev' : 'sw-footer-nav__prev sw-footer-nav__prev--card'}
            title={previous.title}>
            <ChevronLeft />
            {next ? (
              <span className="sw-footer-nav__label">Previous</span>
            ) : (
              <>
                <span className="sw-footer-nav__label">
                  <span className="sw-footer-nav__label-text">Previous</span>
                </span>
                <span className="sw-footer-nav__divider" />
                <span className="sw-footer-nav__title">{previous.title}</span>
              </>
            )}
          </Link>
        )}
        {next && (
          <Link to={next.permalink} className="sw-footer-nav__next">
            <span className="sw-footer-nav__title">{next.title}</span>
            <span className="sw-footer-nav__divider" />
            <span className="sw-footer-nav__label">
              <span className="sw-footer-nav__label-text">Next</span>
              <ChevronRight />
            </span>
          </Link>
        )}
      </nav>
    </footer>
  );
}
