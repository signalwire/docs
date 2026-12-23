/**
 * Fern <Accordion title defaultOpen id> and <AccordionGroup>.
 *
 * Markup mirrors Fern's:
 *   <details class="fern-accordion-item" id="ai-application">
 *     <summary class="fern-accordion-trigger">chevron <h6 class="fern-accordion-trigger-title">…</h6></summary>
 *     <div class="fern-accordion-content">…</div>
 *   </details>
 * The id is the slug of the title (Fern does the same), and opening the page with that id as
 * the hash opens the item. Closed content stays in the HTML for search.
 */
import React, {useEffect, useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import Lucide from './icons/lucide';
import InlineMarkdown from './utils/InlineMarkdown';
import {slugify} from './utils/slug';
import {useAnchor} from './utils/useAnchor';
import {usePageId} from './utils/pageIds';
import styles from './styles.module.css';

export interface AccordionProps {
  title?: string;
  defaultOpen?: boolean | string;
  id?: string;
  className?: string;
  children?: ReactNode;
}

export function Accordion({title = '', defaultOpen, id, className, children}: AccordionProps) {
  // Fern numbers repeated titles on a page: the second "Properties" accordion is `properties-1`.
  const auto = usePageId('accordion', id ? undefined : slugify(title) || undefined);
  const anchor = id ?? auto;
  useAnchor(anchor);
  const [open, setOpen] = useState(defaultOpen === true || defaultOpen === 'true');
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const openIfTargeted = () => {
      if (anchor && decodeURIComponent(window.location.hash.slice(1)) === anchor) {
        setOpen(true);
        requestAnimationFrame(() => ref.current?.scrollIntoView());
      }
    };
    openIfTargeted();
    window.addEventListener('hashchange', openIfTargeted);
    return () => window.removeEventListener('hashchange', openIfTargeted);
  }, [anchor]);

  return (
    <details
      ref={ref}
      id={anchor}
      open={open}
      data-state={open ? 'open' : 'closed'}
      className={clsx('fern-accordion-item', styles.accordion, className)}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className={clsx('fern-accordion-trigger', styles.accordionTrigger)}>
        <Lucide name="chevron-right" className={clsx('fern-accordion-trigger-arrow', styles.accordionArrow)} />
        <h6 className={clsx('fern-accordion-trigger-title', styles.accordionTitle)}>
          <InlineMarkdown text={title} />
        </h6>
      </summary>
      <div className={clsx('fern-accordion-content', styles.accordionContent)}>{children}</div>
    </details>
  );
}

export function AccordionGroup({className, children}: {className?: string; children?: ReactNode}) {
  return <div className={clsx('fern-accordion-group', styles.accordionGroup, className)}>{children}</div>;
}
