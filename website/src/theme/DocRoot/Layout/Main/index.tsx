/**
 * Swizzled (eject) from @docusaurus/theme-classic DocRoot/Layout/Main.
 *
 * Drops Infima's container/padding: DocItem/Layout lays out Fern's guide
 * column (640px article centered in the main area) and the 288px TOC.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {useDocsSidebar} from '@docusaurus/plugin-content-docs/client';
import type {Props} from '@theme/DocRoot/Layout/Main';

export default function DocRootLayoutMain({hiddenSidebarContainer, children}: Props): ReactNode {
  const sidebar = useDocsSidebar();
  return (
    <main
      className={clsx(
        'sw-doc-main-container',
        (hiddenSidebarContainer || !sidebar) && 'sw-doc-main-container--full',
      )}>
      <div className="sw-doc-layout">{children}</div>
    </main>
  );
}
