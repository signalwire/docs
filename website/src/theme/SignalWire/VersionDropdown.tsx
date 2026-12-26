/**
 * Version selector in the navbar for versioned products (Browser SDK v4 / v3 / v2): the current
 * version's name with a chevron, opening a list with each version's availability badge.
 * Selecting a version goes to its first page.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import type {NavVersion} from '@site/src/lib/nav/types';
import {useNavLocation} from '@site/src/lib/nav/useNav';
import {AvailabilityBadge} from './Badges';
import {Check, ChevronDown} from './icons';
import {useDropdown} from './useDropdown';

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

export default function VersionDropdown(): ReactNode {
  const {product, version} = useNavLocation();
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  const versions = product?.versions ?? [];
  if (versions.length < 2 || !version) return null;
  return (
    <div className="sw-selector sw-version-selector" ref={rootRef}>
      <button
        className="sw-selector__trigger sw-selector__trigger--version"
        aria-label={`Version: ${version.displayName}`}
        {...triggerProps}>
        <span>{version.displayName}</span>
        <ChevronDown className="sw-selector__chevron" />
      </button>
      <div className="sw-dropdown-menu sw-version-menu" {...panelProps}>
        <VersionList versions={versions} currentId={version.id} onSelect={close} />
      </div>
    </div>
  );
}
