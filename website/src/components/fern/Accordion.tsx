/**
 * <Accordion title defaultOpen id> and <AccordionGroup>. The id defaults to the slug of the title,
 * and a link to it, or to something inside, opens the item. Closed content stays in the HTML for
 * search.
 */
import React, {useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import Lucide from './icons/lucide';
import InlineMarkdown from './utils/InlineMarkdown';
import {slugify} from './utils/slug';
import {useAnchor} from './utils/useAnchor';
import {useHashTarget} from './utils/useHashTarget';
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
  const auto = usePageId('accordion', id ? undefined : slugify(title) || undefined);
  const anchor = id ?? auto;
  useAnchor(anchor);
  const [open, setOpen] = useState(defaultOpen === true || defaultOpen === 'true');
  const ref = useRef<HTMLDetailsElement>(null);

  useHashTarget((_id, element) => {
    if (!ref.current?.contains(element)) return null;
    setOpen(true);
    return element;
  });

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
