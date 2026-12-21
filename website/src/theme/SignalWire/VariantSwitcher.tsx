/**
 * Tab variant selector at the top of the sidebar (Fern
 * `.fern-variant-selector`): Server SDKs reference Python / TypeScript, APIs
 * Relay Server / Client. A dense selection item with chevrons-up-down that
 * opens the variant list.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {useDocsSidebar} from '@docusaurus/plugin-content-docs/client';
import {locateSidebar} from '@site/src/lib/nav/useNav';
import NavIcon from './NavIcon';
import {Check, ChevronsUpDown} from './icons';
import {useDropdown} from './useDropdown';
import {useNavData} from './nav';

/** Reads the sidebar from DocsSidebarProvider; pass `sidebarName` where that context is absent (mobile panel). */
export function useSidebarName(): string | undefined {
  return useDocsSidebar()?.name;
}

export default function VariantSwitcher({
  sidebarName,
  onSelect,
}: {
  sidebarName: string | undefined;
  onSelect?: () => void;
}): ReactNode {
  const nav = useNavData();
  const {tab, variant} = locateSidebar(nav, sidebarName);
  const {open, toggle, close, rootRef, triggerRef} = useDropdown();
  const variants = tab?.variants ?? [];
  if (variants.length < 2 || !variant) return null;
  return (
    <div className="sw-variant-switcher" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="sw-selection-item sw-selection-item--dense"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggle}>
        <span className="sw-selection-item__icon">
          <NavIcon icon={variant.icon} />
        </span>
        <span className="sw-selection-item__text">
          <span className="sw-selection-item__title">{variant.displayName}</span>
        </span>
        <ChevronsUpDown className="sw-selection-item__end" />
      </button>
      <div className="sw-dropdown-menu" hidden={!open}>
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
                <NavIcon icon={v.icon} />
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
