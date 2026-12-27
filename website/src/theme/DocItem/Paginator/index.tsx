/**
 * Swizzled (eject): Fern's in-page footer navigation (`.fern-footer-nav`), a compact "Previous" link
 * and a "Next" card with the next page's title.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import {ChevronLeft, ChevronRight} from '@site/src/theme/SignalWire/icons';

export default function DocItemPaginator(): ReactNode {
  const {previous, next} = useDoc().metadata;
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
