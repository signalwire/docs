/**
 * Product switcher (Fern `.product-dropdown-trigger` + product dropdown):
 * the current product's name with a chevron, opening the grouped product
 * menu. Also exported as a flat list for the mobile menu.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import type {NavProduct} from '@site/src/lib/nav/types';
import NavIcon from './NavIcon';
import {ChevronDown} from './icons';
import {useDropdown} from './useDropdown';
import {useNavLocation} from './nav';
import {PRODUCT_FOOTER_LINK, PRODUCT_GROUPS, type ProductGroup} from './productGroups';

export function groupProducts(products: NavProduct[]): {
  groups: (ProductGroup & {products: NavProduct[]})[];
  footer?: NavProduct;
} {
  const visible = products.filter((p) => !p.hidden);
  const footer = visible.find((p) => p.id === PRODUCT_FOOTER_LINK.productId);
  const placed = new Set<string>(footer ? [footer.id] : []);
  const groups = PRODUCT_GROUPS.map((group) => {
    const members = group.productIds
      .map((id) => visible.find((p) => p.id === id))
      .filter((p): p is NavProduct => !!p);
    members.forEach((p) => placed.add(p.id));
    return {...group, products: members};
  }).filter((g) => g.products.length > 0);
  const rest = visible.filter((p) => !placed.has(p.id));
  if (rest.length) {
    if (groups.length) groups[groups.length - 1].products.push(...rest);
    else groups.push({label: '', productIds: [], products: rest});
  }
  return {groups, footer};
}

export function ProductItem({
  product,
  current,
  onClick,
}: {
  product: NavProduct;
  current: boolean;
  onClick?: () => void;
}): ReactNode {
  return (
    <Link
      to={product.href}
      className="sw-selection-item"
      aria-current={current ? 'true' : undefined}
      onClick={onClick}>
      <span className="sw-selection-item__icon">
        <NavIcon icon={product.icon} />
      </span>
      <span className="sw-selection-item__text">
        <span className="sw-selection-item__title">{product.displayName}</span>
        {product.subtitle && <span className="sw-selection-item__subtitle">{product.subtitle}</span>}
      </span>
    </Link>
  );
}

export function ProductMenuContent({
  products,
  currentId,
  onSelect,
}: {
  products: NavProduct[];
  currentId?: string;
  onSelect?: () => void;
}): ReactNode {
  const {groups, footer} = groupProducts(products);
  return (
    <>
      <div className="sw-product-menu__grid" style={{['--sw-product-columns' as string]: String(Math.max(groups.length, 1))}}>
        {groups.map((group) => (
          <div className="sw-product-menu__group" key={group.label || 'products'}>
            {group.label && (
              <div className={clsx('sw-product-menu__label', group.primary && 'sw-product-menu__label--primary')}>
                {group.label}
              </div>
            )}
            {group.products.map((product) => (
              <ProductItem key={product.id} product={product} current={product.id === currentId} onClick={onSelect} />
            ))}
          </div>
        ))}
      </div>
      {footer && (
        <div className="sw-product-menu__footer">
          <Link to={footer.href} onClick={onSelect}>
            {PRODUCT_FOOTER_LINK.text}
          </Link>
        </div>
      )}
    </>
  );
}

export default function ProductSwitcher(): ReactNode {
  const {nav, product} = useNavLocation();
  const {open, toggle, close, rootRef, triggerRef} = useDropdown();
  const visible = nav.products.filter((p) => !p.hidden);
  if (visible.length === 0) return null;
  return (
    <div className="sw-selector sw-product-switcher" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="sw-selector__trigger"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggle}>
        <span>{product?.displayName ?? 'Products'}</span>
        <ChevronDown className="sw-selector__chevron" />
      </button>
      <div className="sw-dropdown-menu sw-product-menu" hidden={!open}>
        <ProductMenuContent products={nav.products} currentId={product?.id} onSelect={close} />
      </div>
    </div>
  );
}
