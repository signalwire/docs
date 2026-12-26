/**
 * What the product switcher becomes in the mobile menu: the current product's header tabs, its
 * versions, then every product, in the groups the desktop switcher uses.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {FernIcon} from '@site/src/components/fern/Icon';
import {useNavLocation} from '@site/src/lib/nav/useNav';
import {useHeaderTabs} from './HeaderTabs';
import {groupProducts, ProductItem} from './ProductSwitcher';
import {PRODUCT_FOOTER_LINK} from './productGroups';
import {VersionList} from './VersionDropdown';

export default function MobileMenu({close}: {close?: () => void}): ReactNode {
  const {nav, product, version} = useNavLocation();
  const {tabs, activeId} = useHeaderTabs();
  const {groups, footer} = groupProducts(nav.products);
  const versions = product?.versions ?? [];

  return (
    <li className="sw-mobile-menu">
      {tabs.length > 0 && (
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
                    <FernIcon icon={tab.icon} />
                  </span>
                  <span>{tab.displayName}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {versions.length > 1 && version && (
        <div className="sw-mobile-menu__section">
          <div className="sw-mobile-menu__label">Version</div>
          <VersionList versions={versions} currentId={version.id} onSelect={close} />
        </div>
      )}

      {groups.map((group) => (
        <div className="sw-mobile-menu__section" key={group.label}>
          <div className={clsx('sw-mobile-menu__label', group.primary && 'sw-mobile-menu__label--primary')}>
            {group.label}
          </div>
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
    </li>
  );
}
