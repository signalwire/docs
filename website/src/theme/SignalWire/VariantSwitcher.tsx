/**
 * Tab variant selector at the top of the sidebar: Server SDKs reference Python / TypeScript, APIs
 * Relay Server / Client.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {FernIcon} from '@site/src/components/fern/Icon';
import {locateSidebar, useNavData} from '@site/src/lib/nav/useNav';
import {Check, ChevronsUpDown} from './icons';
import {useDropdown} from './useDropdown';

export default function VariantSwitcher({
  sidebarName,
  onSelect,
}: {
  sidebarName: string | undefined;
  onSelect?: () => void;
}): ReactNode {
  const nav = useNavData();
  const {tab, variant} = locateSidebar(nav, sidebarName);
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  const variants = tab?.variants ?? [];
  if (variants.length < 2 || !variant) return null;
  return (
    <div className="sw-variant-switcher" ref={rootRef}>
      <button className="sw-selection-item sw-selection-item--dense" {...triggerProps}>
        <span className="sw-selection-item__icon">
          <FernIcon icon={variant.icon} />
        </span>
        <span className="sw-selection-item__text">
          <span className="sw-selection-item__title">{variant.displayName}</span>
        </span>
        <ChevronsUpDown className="sw-selection-item__end" />
      </button>
      <div className="sw-dropdown-menu" {...panelProps}>
        {variants.map((v) => {
          const current = v.id === variant.id;
          return (
            <Link
              key={v.id}
              to={v.href}
              className="sw-variant-switcher__item"
              aria-current={current ? 'true' : undefined}
              onClick={() => {
                close();
                onSelect?.();
              }}>
              <span className="sw-variant-switcher__item-icon">
                <FernIcon icon={v.icon} />
              </span>
              <span className="sw-variant-switcher__item-title">{v.displayName}</span>
              {current && <Check className="sw-variant-switcher__check" />}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
