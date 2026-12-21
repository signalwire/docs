/**
 * Swizzled (eject) from @docusaurus/theme-classic TOC.
 *
 * Fern's right-hand TOC (`#fern-toc`): an "On this page" title, the heading
 * list on a 2px track that turns accent beside the active heading, and a
 * "Scroll to top" button once the page has scrolled (Fern's replacement for
 * Docusaurus' floating back-to-top button, which BackToTopButton disables).
 */
import React, {type ReactNode, useState} from 'react';
import clsx from 'clsx';
import {useScrollPosition} from '@docusaurus/theme-common/internal';
import TOCItems from '@theme/TOCItems';
import type {Props} from '@theme/TOC';
import {ArrowUp} from '@site/src/theme/SignalWire/icons';

const LINK_CLASS_NAME = 'table-of-contents__link toc-highlight';
const LINK_ACTIVE_CLASS_NAME = 'table-of-contents__link--active';

function ScrollToTop(): ReactNode {
  const [visible, setVisible] = useState(false);
  useScrollPosition(({scrollY}) => setVisible(scrollY > 300), []);
  return (
    <button
      type="button"
      className="sw-toc__top"
      data-visible={visible ? 'true' : 'false'}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}>
      <ArrowUp />
      <span>Scroll to top</span>
    </button>
  );
}

export default function TOC({className, ...props}: Props): ReactNode {
  return (
    <div className={clsx('sw-toc', 'thin-scrollbar', className)}>
      <div className="sw-toc__title" id="sw-toc-title">
        On this page
      </div>
      <nav aria-labelledby="sw-toc-title">
        <TOCItems {...props} linkClassName={LINK_CLASS_NAME} linkActiveClassName={LINK_ACTIVE_CLASS_NAME} />
      </nav>
      <ScrollToTop />
    </div>
  );
}
