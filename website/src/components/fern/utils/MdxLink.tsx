/**
 * The MDX `a` element, as Fern renders it.
 *
 * - Every Markdown link gets Fern's `fern-mdx-link` class (brand-overrides.css styles it).
 * - Inside a linked Card (the whole card is an <a>), a nested <a> would be invalid HTML and
 *   break hydration. Fern renders those inner links as `<span role="link" tabindex="0">` that
 *   navigate on click or Enter; this does the same.
 */
import React, {createContext, useContext, type ComponentProps, type KeyboardEvent, type MouseEvent} from 'react';
import clsx from 'clsx';
import {useHistory} from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import OriginalA from '@theme/MDXComponents/A';

/** True while rendering inside an element that is itself a link. */
export const InsideLinkContext = createContext(false);

export function useInsideLink(): boolean {
  return useContext(InsideLinkContext);
}

function isExternal(href: string): boolean {
  return /^([a-z][a-z0-9+.-]*:)?\/\//i.test(href) || /^(mailto|tel):/i.test(href);
}

function NestedLink({href = '', className, children, title}: ComponentProps<'a'>) {
  const history = useHistory();
  const resolved = useBaseUrl(href);
  const go = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (isExternal(href)) {
      window.open(href, '_blank', 'noopener,noreferrer');
    } else if (href.startsWith('#')) {
      window.location.hash = href;
    } else {
      history.push(resolved);
    }
  };
  return (
    <span
      role="link"
      tabIndex={0}
      title={title}
      className={clsx('fern-mdx-link', className)}
      style={{cursor: 'pointer'}}
      onClick={go}
      onKeyDown={(e) => {
        if (e.key === 'Enter') go(e);
      }}>
      {children}
    </span>
  );
}

export default function MdxLink(props: ComponentProps<'a'>) {
  const inside = useInsideLink();
  if (inside) return <NestedLink {...props} />;
  // Anchors with their own class (hash links, footnote refs, raw HTML) keep their classes only.
  const className = props.className ? props.className : 'fern-mdx-link';
  return <OriginalA {...props} className={className} />;
}
