/**
 * Swizzled (eject) from @docusaurus/theme-classic Navbar/Content.
 *
 * Fern header row: logo + "SignalWire Docs", product and version selectors,
 * search, then the navbar links (themeConfig.navbar.items, see
 * config/style.ts) and the color mode toggle. Below 997px the links,
 * selectors and tabs move into the mobile panel (Navbar/MobileSidebar).
 */
import React, {type ReactNode} from 'react';
import {useThemeConfig, ErrorCauseBoundary} from '@docusaurus/theme-common';
import {useNavbarMobileSidebar} from '@docusaurus/theme-common/internal';
import NavbarItem, {type Props as NavbarItemConfig} from '@theme/NavbarItem';
import NavbarColorModeToggle from '@theme/Navbar/ColorModeToggle';
import SearchBar from '@theme/SearchBar';
import NavbarMobileSidebarToggle from '@theme/Navbar/MobileSidebar/Toggle';
import NavbarLogo from '@theme/Navbar/Logo';
import ProductSwitcher from '@site/src/theme/SignalWire/ProductSwitcher';
import VersionDropdown from '@site/src/theme/SignalWire/VersionDropdown';

function useNavbarItems() {
  return useThemeConfig().navbar.items as NavbarItemConfig[];
}

function NavbarItems({items}: {items: NavbarItemConfig[]}): ReactNode {
  return (
    <>
      {items.map((item, i) => (
        <ErrorCauseBoundary
          key={i}
          onError={(error) =>
            new Error(
              `A theme navbar item failed to render.
Please double-check the following navbar item (themeConfig.navbar.items) of your Docusaurus config:
${JSON.stringify(item, null, 2)}`,
              {cause: error},
            )
          }>
          <NavbarItem {...item} />
        </ErrorCauseBoundary>
      ))}
    </>
  );
}

export default function NavbarContent(): ReactNode {
  const mobileSidebar = useNavbarMobileSidebar();
  const items = useNavbarItems().filter((item) => item.type !== 'search');
  return (
    <div className="sw-navbar__row">
      <div className="sw-navbar__left">
        <NavbarLogo />
        <div className="sw-navbar__selectors">
          <ProductSwitcher />
          <VersionDropdown />
        </div>
      </div>
      <div className="sw-navbar__search">
        <SearchBar />
      </div>
      <div className="sw-navbar__links navbar__items navbar__items--right">
        <NavbarItems items={items} />
        <NavbarColorModeToggle className="sw-color-toggle" />
      </div>
      <div className="sw-navbar__mobile">
        <NavbarColorModeToggle className="sw-color-toggle" />
        {!mobileSidebar.disabled && <NavbarMobileSidebarToggle />}
      </div>
    </div>
  );
}
