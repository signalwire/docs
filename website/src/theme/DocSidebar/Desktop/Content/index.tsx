/**
 * Swizzled (eject) from @docusaurus/theme-classic DocSidebar/Desktop/Content.
 *
 * Adds Fern's tab variant selector above the sidebar items. The announcement
 * bar handling of the original is dropped: the site has no announcement bar.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {translate} from '@docusaurus/Translate';
import DocSidebarItems from '@theme/DocSidebarItems';
import type {Props} from '@theme/DocSidebar/Desktop/Content';
import VariantSwitcher, {useSidebarName} from '@site/src/theme/SignalWire/VariantSwitcher';

export default function DocSidebarDesktopContent({path, sidebar, className}: Props): ReactNode {
  const sidebarName = useSidebarName();
  return (
    <nav
      aria-label={translate({
        id: 'theme.docs.sidebar.navAriaLabel',
        message: 'Docs sidebar',
        description: 'The ARIA label for the sidebar navigation',
      })}
      className={clsx('menu thin-scrollbar', 'sw-sidebar-menu', className)}>
      <VariantSwitcher sidebarName={sidebarName} />
      <ul className={clsx(ThemeClassNames.docs.docSidebarMenu, 'menu__list')}>
        <DocSidebarItems items={sidebar} activePath={path} level={1} />
      </ul>
    </nav>
  );
}
