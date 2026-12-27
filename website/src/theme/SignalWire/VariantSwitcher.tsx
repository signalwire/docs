/**
 * Tab variant selector at the top of the sidebar: Server SDKs reference Python / TypeScript, APIs
 * Relay Server / Client.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {FernIcon} from '@site/src/components/fern/Icon';
import {useNavLinks, useNavLocation} from '@site/src/lib/nav/useNav';
import {Check, ChevronsUpDown} from './icons';
import {useDropdown} from './useDropdown';

export default function VariantSwitcher({onSelect}: {onSelect?: () => void}): ReactNode {
  const {product, tab, variant} = useNavLocation();
  const {toSidebar} = useNavLinks();
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  if (!tab?.variants || !variant) return null;
  return (
    <div className="sw-variant-switcher" ref={rootRef}>
      <button className="sw-selection-item sw-selection-item--dense" {...triggerProps}>
        <span className="sw-selection-item__icon">
          <FernIcon icon={variant.icon} />
        </span>
        <span className="sw-selection-item__text">
          <span className="sw-selection-item__title">{variant.label}</span>
        </span>
        <ChevronsUpDown className="sw-selection-item__end" />
      </button>
      <div className="sw-dropdown-menu" {...panelProps}>
        {tab.variants.map((v) => {
          const current = v === variant;
          return (
            <Link
              key={v.sidebar}
              to={toSidebar(product, v.sidebar)}
              className="sw-variant-switcher__item"
              aria-current={current ? 'true' : undefined}
              onClick={() => {
                close();
                onSelect?.();
              }}>
              <span className="sw-variant-switcher__item-icon">
                <FernIcon icon={v.icon} />
              </span>
              <span className="sw-variant-switcher__item-title">{v.label}</span>
              {current && <Check className="sw-variant-switcher__check" />}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
