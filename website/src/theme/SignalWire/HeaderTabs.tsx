/**
 * Header tabs of the current product (and version): a second header row on desktop. The mobile
 * menu lists the same tabs (MobileMenu.tsx).
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import type {NavTab} from '@site/src/lib/nav/types';
import {FernIcon} from '@site/src/components/fern/Icon';
import {productTabs, useNavLocation} from '@site/src/lib/nav/useNav';

export function useHeaderTabs(): {tabs: NavTab[]; activeId?: string} {
  const {product, version, tab} = useNavLocation();
  return {tabs: productTabs(product, version), activeId: tab?.id};
}

export default function HeaderTabs(): ReactNode {
  const {tabs, activeId} = useHeaderTabs();
  if (tabs.length === 0) return null;
  return (
    <div className="sw-header-tabs">
      <nav className="sw-header-tabs__list" aria-label="Product sections">
        {tabs.map((tab) => {
          const active = tab.id === activeId && !tab.isLink;
          return (
            <Link
              key={tab.id}
              to={tab.href}
              className="sw-header-tab"
              data-state={active ? 'active' : 'inactive'}
              aria-current={active ? 'page' : undefined}>
              <FernIcon icon={tab.icon} />
              <span>{tab.displayName}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
