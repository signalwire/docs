/** Swizzled (wrap): the tab variant selector sits above the sidebar items. */
import React, {type ReactNode} from 'react';
import {useDocsSidebar} from '@docusaurus/plugin-content-docs/client';
import Content from '@theme-original/DocSidebar/Desktop/Content';
import type {Props} from '@theme/DocSidebar/Desktop/Content';
import VariantSwitcher from '@site/src/theme/SignalWire/VariantSwitcher';

export default function DocSidebarDesktopContent(props: Props): ReactNode {
  return (
    <>
      <VariantSwitcher sidebarName={useDocsSidebar()?.name} />
      <Content {...props} />
    </>
  );
}
