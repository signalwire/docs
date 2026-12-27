/**
 * Version selector in the navbar for versioned products (Browser SDK v4 / v3 / v2): the current
 * version's name with a chevron, opening a list with each version's availability badge.
 * Selecting a version goes to its first page.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {useNavLinks, useNavLocation} from '@site/src/lib/nav/useNav';
import {AvailabilityBadge} from './Badges';
import {Check, ChevronDown} from './icons';
import {useDropdown} from './useDropdown';

export function VersionList({onSelect}: {onSelect?: () => void}): ReactNode {
  const {product, versions, version: active} = useNavLocation();
  const {toProduct} = useNavLinks();
  return versions.map((version) => {
    const current = version.name === active?.name;
    return (
      <Link
        key={version.name}
        to={toProduct(product, version)}
        className="sw-version-menu__item"
        aria-current={current ? 'true' : undefined}
        onClick={onSelect}>
        <span className="sw-version-menu__name">{version.label}</span>
        <AvailabilityBadge availability={product.versions![version.name]?.availability} />
        {current ? <Check className="sw-version-menu__check" /> : <span className="sw-version-menu__check" />}
      </Link>
    );
  });
}

export default function VersionDropdown(): ReactNode {
  const {version} = useNavLocation();
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  if (!version) return null;
  return (
    <div className="sw-selector sw-version-selector" ref={rootRef}>
      <button className="sw-selector__trigger sw-selector__trigger--version" aria-label={`Version: ${version.label}`} {...triggerProps}>
        <span>{version.label}</span>
        <ChevronDown className="sw-selector__chevron" />
      </button>
      <div className="sw-dropdown-menu sw-version-menu" {...panelProps}>
        <VersionList onSelect={close} />
      </div>
    </div>
  );
}
