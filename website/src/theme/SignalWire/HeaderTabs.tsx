/**
 * Header tabs of the current product (and version): a second header row on desktop. The mobile
 * menu lists the same tabs (MobileMenu.tsx).
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {FernIcon} from '@site/src/components/fern/Icon';
import {useNavLinks, useNavLocation} from '@site/src/lib/nav/useNav';

export function useHeaderTabs() {
  const {product, version, tabs, tab: active} = useNavLocation();
  const {toTab} = useNavLinks();
  return tabs.map((tab) => ({...tab, href: toTab(product, tab, version), active: tab === active}));
}

export default function HeaderTabs(): ReactNode {
  const tabs = useHeaderTabs();
  if (tabs.length === 0) return null;
  return (
    <div className="sw-header-tabs">
      <nav className="sw-header-tabs__list" aria-label="Product sections">
        {tabs.map(({label, icon, href, active}) => (
          <Link
            key={label}
            to={href}
            className="sw-header-tab"
            data-state={active ? 'active' : 'inactive'}
            aria-current={active ? 'page' : undefined}>
            <FernIcon icon={icon} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
