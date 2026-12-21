/**
 * Swizzled (eject) from @docusaurus/theme-classic Navbar/MobileSidebar/PrimaryMenu.
 *
 * Fern's mobile menu: the product list (same groups as the desktop
 * switcher), the version list for versioned products, the current product's
 * header tabs, then the navbar links.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {useThemeConfig} from '@docusaurus/theme-common';
import {useNavbarMobileSidebar} from '@docusaurus/theme-common/internal';
import NavbarItem, {type Props as NavbarItemConfig} from '@theme/NavbarItem';
import NavIcon from '@site/src/theme/SignalWire/NavIcon';
import {groupProducts, ProductItem} from '@site/src/theme/SignalWire/ProductSwitcher';
import {VersionList} from '@site/src/theme/SignalWire/VersionDropdown';
import {useHeaderTabs} from '@site/src/theme/SignalWire/HeaderTabs';
import {useNavLocation} from '@site/src/theme/SignalWire/nav';
import {PRODUCT_FOOTER_LINK} from '@site/src/theme/SignalWire/productGroups';

function useNavbarItems() {
  return useThemeConfig().navbar.items as NavbarItemConfig[];
}

export default function NavbarMobilePrimaryMenu(): ReactNode {
  const mobileSidebar = useNavbarMobileSidebar();
  const items = useNavbarItems().filter((item) => item.type !== 'search');
  const {nav, product, version} = useNavLocation();
  const {tabs, activeId} = useHeaderTabs();
  const {groups, footer} = groupProducts(nav.products);
  const close = () => mobileSidebar.toggle();
  const versions = product?.versions ?? [];

  return (
    <div className="sw-mobile-menu">
      {tabs.length > 0 && (
        <div className="sw-mobile-menu__section">
          <ul className="sw-mobile-menu__tabs">
            {tabs.map((tab) => {
              const active = tab.id === activeId && !tab.isLink;
              return (
                <li key={tab.id}>
                  <Link
                    to={tab.href}
                    className="sw-mobile-tab"
                    data-state={active ? 'active' : 'inactive'}
                    aria-current={active ? 'page' : undefined}
                    onClick={close}>
                    <span className="sw-mobile-tab__icon">
                      <NavIcon icon={tab.icon} />
                    </span>
                    <span>{tab.displayName}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {versions.length > 1 && version && (
        <div className="sw-mobile-menu__section sw-version-menu">
          <div className="sw-mobile-menu__label">Version</div>
          <VersionList versions={versions} currentId={version.id} onSelect={close} />
        </div>
      )}

      {groups.map((group) => (
        <div className="sw-mobile-menu__section" key={group.label || 'products'}>
          {group.label && (
            <div className={clsx('sw-mobile-menu__label', group.primary && 'sw-mobile-menu__label--primary')}>
              {group.label}
            </div>
          )}
          {group.products.map((p) => (
            <ProductItem key={p.id} product={p} current={p.id === product?.id} onClick={close} />
          ))}
        </div>
      ))}
      {footer && (
        <div className="sw-product-menu__footer">
          <Link to={footer.href} onClick={close}>
            {PRODUCT_FOOTER_LINK.text}
          </Link>
        </div>
      )}

      <ul className="menu__list sw-mobile-menu__links">
        {items.map((item, i) => (
          <NavbarItem mobile {...item} onClick={close} key={i} />
        ))}
      </ul>
    </div>
  );
}
