/**
 * Swizzled (eject): the tab variant selector sits above the sidebar items in the mobile panel.
 * The panel renders inside the navbar, outside DocsSidebarProvider, so the sidebar name travels
 * in the filler props.
 */
import React from 'react';
import clsx from 'clsx';
import {
  NavbarSecondaryMenuFiller,
  type NavbarSecondaryMenuComponent,
  ThemeClassNames,
} from '@docusaurus/theme-common';
// No public equivalent; the original imports it too.
import {useNavbarMobileSidebar} from '@docusaurus/theme-common/internal';
import {useDocsSidebar} from '@docusaurus/plugin-content-docs/client';
import DocSidebarItems from '@theme/DocSidebarItems';
import type {Props} from '@theme/DocSidebar/Mobile';
import VariantSwitcher from '@site/src/theme/SignalWire/VariantSwitcher';

type MobileProps = Props & {sidebarName?: string};

// eslint-disable-next-line react/function-component-definition
const DocSidebarMobileSecondaryMenu: NavbarSecondaryMenuComponent<MobileProps> = ({sidebar, path, sidebarName}) => {
  const mobileSidebar = useNavbarMobileSidebar();
  return (
    <>
      <VariantSwitcher sidebarName={sidebarName} onSelect={() => mobileSidebar.toggle()} />
      <ul className={clsx(ThemeClassNames.docs.docSidebarMenu, 'menu__list')}>
        <DocSidebarItems
          items={sidebar}
          activePath={path}
          onItemClick={(item) => {
            if (item.type === 'category' && item.href) {
              mobileSidebar.toggle();
            }
            if (item.type === 'link') {
              mobileSidebar.toggle();
            }
          }}
          level={1}
        />
      </ul>
    </>
  );
};

function DocSidebarMobile(props: Props) {
  const sidebarName = useDocsSidebar()?.name;
  return <NavbarSecondaryMenuFiller component={DocSidebarMobileSecondaryMenu} props={{...props, sidebarName}} />;
}

export default React.memo(DocSidebarMobile);
