/**
 * Swizzled (wrap): an "On this page" title above the headings, and under them a "Scroll to top"
 * button once the page has scrolled, in place of Docusaurus' floating one.
 */
import React, {type ReactNode, useState} from 'react';
// No public equivalent in theme-common; Docusaurus' own BackToTopButton uses it too.
import {useScrollPosition} from '@docusaurus/theme-common/internal';
import TOC from '@theme-original/TOC';
import type {Props} from '@theme/TOC';
import {ArrowUp} from '@site/src/theme/SignalWire/icons';

function ScrollToTop(): ReactNode {
  const [visible, setVisible] = useState(false);
  useScrollPosition(({scrollY}) => setVisible(scrollY > 300), []);
  return (
    <button
      type="button"
      className="sw-toc__top"
      data-visible={visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}>
      <ArrowUp />
      <span>Scroll to top</span>
    </button>
  );
}

export default function TOCWithTitle(props: Props): ReactNode {
  return (
    <div className="sw-toc">
      <div className="sw-toc__title" id="sw-toc-title">
        On this page
      </div>
      <nav aria-labelledby="sw-toc-title">
        <TOC {...props} />
      </nav>
      <ScrollToTop />
    </div>
  );
}
