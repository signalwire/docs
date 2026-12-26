/**
 * Product switcher in the navbar: the current product's name with a chevron, opening the grouped
 * product menu.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import type {NavProduct} from '@site/src/lib/nav/types';
import {FernIcon} from '@site/src/components/fern/Icon';
import {useNavLocation} from '@site/src/lib/nav/useNav';
import {ChevronDown} from './icons';
import {useDropdown} from './useDropdown';
import {PRODUCT_FOOTER_LINK, PRODUCT_GROUPS, type ProductGroup} from './productGroups';

export function groupProducts(products: NavProduct[]): {
  groups: (ProductGroup & {products: NavProduct[]})[];
  footer?: NavProduct;
} {
  const visible = products.filter((p) => !p.hidden);
  const footer = visible.find((p) => p.id === PRODUCT_FOOTER_LINK.productId);
  const groups = PRODUCT_GROUPS.map((group) => ({
    ...group,
    products: group.productIds.flatMap((id) => visible.find((p) => p.id === id) ?? []),
  }));
  const placed = new Set(groups.flatMap((group) => group.products).concat(footer ?? []));
  groups[groups.length - 1].products.push(...visible.filter((p) => !placed.has(p)));
  return {groups: groups.filter((group) => group.products.length > 0), footer};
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
        <FernIcon icon={product.icon} />
      </span>
      <span className="sw-selection-item__text">
        <span className="sw-selection-item__title">{product.displayName}</span>
        {product.subtitle && <span className="sw-selection-item__subtitle">{product.subtitle}</span>}
      </span>
    </Link>
  );
}

export default function ProductSwitcher(): ReactNode {
  const {nav, product} = useNavLocation();
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  const {groups, footer} = groupProducts(nav.products);
  return (
    <div className="sw-selector sw-product-switcher" ref={rootRef}>
      <button className="sw-selector__trigger" {...triggerProps}>
        <span>{product?.displayName ?? 'Products'}</span>
        <ChevronDown className="sw-selector__chevron" />
      </button>
      <div className="sw-dropdown-menu sw-product-menu" {...panelProps}>
        <div className="sw-product-menu__grid" style={{['--sw-product-columns' as string]: groups.length}}>
          {groups.map((group) => (
            <div className="sw-product-menu__group" key={group.label}>
              <div className={clsx('sw-product-menu__label', group.primary && 'sw-product-menu__label--primary')}>
                {group.label}
              </div>
              {group.products.map((p) => (
                <ProductItem key={p.id} product={p} current={p.id === product?.id} onClick={close} />
              ))}
            </div>
          ))}
        </div>
        {footer && (
          <div className="sw-product-menu__footer">
            <Link to={footer.href} onClick={close}>
              {PRODUCT_FOOTER_LINK.text}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
