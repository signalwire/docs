/**
 * What the product switcher becomes in the mobile menu: the current product's header tabs, its
 * versions, then every product, in the groups the desktop switcher uses.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {FernIcon} from '@site/src/components/fern/Icon';
import {useNavLocation} from '@site/src/lib/nav/useNav';
import {useHeaderTabs} from './HeaderTabs';
import {ProductFooter, ProductGroups} from './ProductSwitcher';
import {VersionList} from './VersionDropdown';

export default function MobileMenu({close}: {close?: () => void}): ReactNode {
  const {version} = useNavLocation();
  const tabs = useHeaderTabs();
  return (
    <li className="sw-mobile-menu">
      {tabs.length > 0 && (
        <ul className="sw-mobile-menu__tabs">
          {tabs.map(({label, icon, href, active}) => (
            <li key={label}>
              <Link
                to={href}
                className="sw-mobile-tab"
                data-state={active ? 'active' : 'inactive'}
                aria-current={active ? 'page' : undefined}
                onClick={close}>
                <span className="sw-mobile-tab__icon">
                  <FernIcon icon={icon} />
                </span>
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {version && (
        <div className="sw-mobile-menu__section">
          <div className="sw-mobile-menu__label">Version</div>
          <VersionList onSelect={close} />
        </div>
      )}

      <ProductGroups block="sw-mobile-menu" close={close} />
      <ProductFooter close={close} />
    </li>
  );
}
