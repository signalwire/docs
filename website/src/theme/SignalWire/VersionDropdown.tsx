/**
 * Version selector for versioned products (Browser SDK v4 / v3 / v2): the
 * current version's display name with a chevron, opening a list with each
 * version's availability badge and a check on the current one. Selecting a
 * version goes to that version's first page (nav.json `href`).
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import type {NavProduct, NavVersion} from '@site/src/lib/nav/types';
import {AvailabilityBadge} from './Badges';
import {Check, ChevronDown} from './icons';
import {useDropdown} from './useDropdown';
import {useNavLocation} from './nav';

export function VersionList({
  versions,
  currentId,
  onSelect,
}: {
  versions: NavVersion[];
  currentId?: string;
  onSelect?: () => void;
}): ReactNode {
  return (
    <>
      {versions.map((version) => {
        const current = version.id === currentId;
        return (
          <Link
            key={version.id}
            to={version.href}
            className="sw-version-menu__item"
            aria-current={current ? 'true' : undefined}
            onClick={onSelect}>
            <span className="sw-version-menu__name">{version.displayName}</span>
            <AvailabilityBadge availability={version.availability} />
            {current ? <Check className="sw-version-menu__check" /> : <span className="sw-version-menu__check" />}
          </Link>
        );
      })}
    </>
  );
}

export function useCurrentVersion(): {product?: NavProduct; version?: NavVersion} {
  const {product, version} = useNavLocation();
  return {product, version};
}

export default function VersionDropdown(): ReactNode {
  const {product, version} = useCurrentVersion();
  const {open, toggle, close, rootRef, triggerRef} = useDropdown();
  const versions = product?.versions ?? [];
  if (versions.length < 2 || !version) return null;
  return (
    <div className="sw-selector sw-version-selector" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="sw-selector__trigger sw-selector__trigger--version"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Version: ${version.displayName}`}
        onClick={toggle}>
        <span>{version.displayName}</span>
        <ChevronDown className="sw-selector__chevron" />
      </button>
      <div className="sw-dropdown-menu sw-version-menu" hidden={!open}>
        <VersionList versions={versions} currentId={version.id} onSelect={close} />
      </div>
    </div>
  );
}
