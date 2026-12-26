/**
 * Product switcher in the navbar: the current product's name with a chevron, opening the products of
 * config/nav.ts in columns.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {PRODUCTS} from '@site/config/nav';
import type {NavProduct} from '@site/src/lib/nav/types';
import {FernIcon} from '@site/src/components/fern/Icon';
import {useNavLinks, useNavLocation} from '@site/src/lib/nav/useNav';
import {ChevronDown} from './icons';
import {useDropdown} from './useDropdown';

const GROUPS = [...new Set(PRODUCTS.flatMap((p) => p.menu ?? []))].map((label) => ({
  label,
  products: PRODUCTS.filter((p) => p.menu === label),
}));

const FOOTER = PRODUCTS.filter((p) => p.menuFooter);

function ProductItem({product, onClick}: {product: NavProduct; onClick?: () => void}): ReactNode {
  const {toProduct} = useNavLinks();
  const current = useNavLocation().product === product;
  return (
    <Link to={toProduct(product)} className="sw-selection-item" aria-current={current ? 'true' : undefined} onClick={onClick}>
      <span className="sw-selection-item__icon">
        <FernIcon icon={product.icon} />
      </span>
      <span className="sw-selection-item__text">
        <span className="sw-selection-item__title">{product.label}</span>
        {product.subtitle && <span className="sw-selection-item__subtitle">{product.subtitle}</span>}
      </span>
    </Link>
  );
}

/** Every product, by group. `block` is the class of a group and its label. */
export function ProductGroups({block, close}: {block: string; close?: () => void}): ReactNode {
  return GROUPS.map(({label, products}, i) => (
    <div className={block === 'sw-mobile-menu' ? `${block}__section` : `${block}__group`} key={label}>
      <div className={clsx(`${block}__label`, i === 0 && `${block}__label--primary`)}>{label}</div>
      {products.map((product) => (
        <ProductItem key={product.path} product={product} onClick={close} />
      ))}
    </div>
  ));
}

export function ProductFooter({close}: {close?: () => void}): ReactNode {
  const {toProduct} = useNavLinks();
  return FOOTER.map((product) => (
    <div className="sw-product-menu__footer" key={product.path}>
      <Link to={toProduct(product)} onClick={close}>
        {product.menuFooter}
      </Link>
    </div>
  ));
}

export default function ProductSwitcher(): ReactNode {
  const {product} = useNavLocation();
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  return (
    <div className="sw-selector sw-product-switcher" ref={rootRef}>
      <button className="sw-selector__trigger" {...triggerProps}>
        <span>{product.label}</span>
        <ChevronDown className="sw-selector__chevron" />
      </button>
      <div className="sw-dropdown-menu sw-product-menu" {...panelProps}>
        <div className="sw-product-menu__grid" style={{['--sw-product-columns' as string]: GROUPS.length}}>
          <ProductGroups block="sw-product-menu" close={close} />
        </div>
        <ProductFooter close={close} />
      </div>
    </div>
  );
}
