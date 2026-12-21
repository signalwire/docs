/**
 * Swizzled (eject) from @docusaurus/theme-classic DocSidebarItem/Category.
 *
 * Two Fern renderings of a category:
 * - every top-level category (level 1: Fern `section:`, `folder:` or `api:`
 *   package) is a heading over its items, with a chevron only when the yml
 *   makes it collapsible;
 * - nested categories are rows with a chevron, their items nested behind a
 *   hairline.
 * Expansion behavior is unchanged from the original component.
 */
import React, {type ComponentProps, type ReactNode, useEffect, useMemo} from 'react';
import clsx from 'clsx';
import {ThemeClassNames, useThemeConfig, usePrevious, Collapsible, useCollapsible} from '@docusaurus/theme-common';
import {isSamePath} from '@docusaurus/theme-common/internal';
import {
  isActiveSidebarItem,
  findFirstSidebarItemLink,
  useDocSidebarItemsExpandedState,
  useVisibleSidebarItems,
} from '@docusaurus/plugin-content-docs/client';
import Link from '@docusaurus/Link';
import {translate} from '@docusaurus/Translate';
import useIsBrowser from '@docusaurus/useIsBrowser';
import DocSidebarItems from '@theme/DocSidebarItems';
import DocSidebarItemLink from '@theme/DocSidebarItem/Link';
import type {Props} from '@theme/DocSidebarItem/Category';
import type {PropSidebarItemCategory, PropSidebarItemLink} from '@docusaurus/plugin-content-docs';
import type {SidebarItemCustomProps} from '@site/src/lib/nav/types';
import SidebarLabel from '@site/src/theme/SignalWire/SidebarLabel';
import {ChevronRight} from '@site/src/theme/SignalWire/icons';

function useAutoExpandActiveCategory({
  isActive,
  collapsed,
  updateCollapsed,
  activePath,
}: {
  isActive: boolean;
  collapsed: boolean;
  updateCollapsed: (b: boolean) => void;
  activePath: string;
}) {
  const wasActive = usePrevious(isActive);
  const previousActivePath = usePrevious(activePath);
  useEffect(() => {
    const justBecameActive = isActive && !wasActive;
    const stillActiveButPathChanged = isActive && wasActive && activePath !== previousActivePath;
    if ((justBecameActive || stillActiveButPathChanged) && collapsed) {
      updateCollapsed(false);
    }
  }, [isActive, wasActive, collapsed, updateCollapsed, activePath, previousActivePath]);
}

function useCategoryHrefWithSSRFallback(item: Props['item']): string | undefined {
  const isBrowser = useIsBrowser();
  return useMemo(() => {
    if (item.href && !item.linkUnlisted) {
      return item.href;
    }
    if (isBrowser || !item.collapsible) {
      return undefined;
    }
    return findFirstSidebarItemLink(item);
  }, [item, isBrowser]);
}

function ToggleButton({
  collapsed,
  label,
  onClick,
}: {
  collapsed: boolean;
  label: string;
  onClick: ComponentProps<'button'>['onClick'];
}) {
  return (
    <button
      aria-label={
        collapsed
          ? translate(
              {
                id: 'theme.DocSidebarItem.expandCategoryAriaLabel',
                message: "Expand sidebar category '{label}'",
                description: 'The ARIA label to expand the sidebar category',
              },
              {label},
            )
          : translate(
              {
                id: 'theme.DocSidebarItem.collapseCategoryAriaLabel',
                message: "Collapse sidebar category '{label}'",
                description: 'The ARIA label to collapse the sidebar category',
              },
              {label},
            )
      }
      aria-expanded={!collapsed}
      type="button"
      className="sw-sidebar-folder__toggle"
      onClick={onClick}>
      <ChevronRight className="sw-sidebar-folder__chevron" />
    </button>
  );
}

export default function DocSidebarItemCategory(props: Props): ReactNode {
  const visibleChildren = useVisibleSidebarItems(props.item.items, props.activePath);
  if (visibleChildren.length === 0) {
    return <DocSidebarItemCategoryEmpty {...props} />;
  }
  return <DocSidebarItemCategoryCollapsible {...props} />;
}

function isCategoryWithHref(
  category: PropSidebarItemCategory,
): category is PropSidebarItemCategory & {href: string} {
  return typeof category.href === 'string';
}

function DocSidebarItemCategoryEmpty({item, ...props}: Props): ReactNode {
  if (!isCategoryWithHref(item)) {
    return null;
  }
  const {type, collapsed, collapsible, items, linkUnlisted, ...forwardableProps} = item;
  const linkItem: PropSidebarItemLink = {type: 'link', ...forwardableProps};
  return <DocSidebarItemLink item={linkItem} {...props} />;
}

function DocSidebarItemCategoryCollapsible({item, onItemClick, activePath, level, index, ...props}: Props): ReactNode {
  const {items, label, collapsible, className, href} = item;
  const customProps = item.customProps as SidebarItemCustomProps | undefined;
  // Fern draws every top-level group as a section heading, whether the nav yml
  // calls it a `section:`, a `folder:` or an `api:` package. Only nested groups
  // become chevron rows.
  const isSection = level === 1;
  const {
    docs: {
      sidebar: {autoCollapseCategories},
    },
  } = useThemeConfig();
  const hrefWithSSRFallback = useCategoryHrefWithSSRFallback(item);

  const isActive = isActiveSidebarItem(item, activePath);
  const isCurrentPage = isSamePath(href, activePath);

  const {collapsed, setCollapsed} = useCollapsible({
    initialState: () => {
      if (!collapsible) {
        return false;
      }
      return isActive ? false : item.collapsed;
    },
  });

  const {expandedItem, setExpandedItem} = useDocSidebarItemsExpandedState();
  const updateCollapsed = (toCollapsed: boolean = !collapsed) => {
    setExpandedItem(toCollapsed ? null : index);
    setCollapsed(toCollapsed);
  };
  useAutoExpandActiveCategory({isActive, collapsed, updateCollapsed, activePath});
  useEffect(() => {
    if (collapsible && expandedItem != null && expandedItem !== index && autoCollapseCategories) {
      setCollapsed(true);
    }
  }, [collapsible, expandedItem, index, setCollapsed, autoCollapseCategories]);

  const handleItemClick: ComponentProps<'a'>['onClick'] = (e) => {
    onItemClick?.(item);
    if (collapsible) {
      if (href) {
        if (isCurrentPage) {
          e.preventDefault();
          updateCollapsed();
        } else {
          updateCollapsed(false);
        }
      } else {
        e.preventDefault();
        updateCollapsed();
      }
    }
  };

  const children = (
    <Collapsible
      lazy
      as="ul"
      className={clsx('menu__list', 'sw-sidebar-group', !isSection && 'sw-sidebar-group--nested')}
      collapsed={collapsed}>
      <DocSidebarItems
        items={items}
        tabIndex={collapsed ? -1 : 0}
        onItemClick={onItemClick}
        activePath={activePath}
        level={level + 1}
      />
    </Collapsible>
  );

  if (isSection) {
    const heading = <SidebarLabel label={label} customProps={customProps} />;
    return (
      <li
        className={clsx(
          ThemeClassNames.docs.docSidebarItemCategory,
          ThemeClassNames.docs.docSidebarItemCategoryLevel(level),
          'menu__list-item',
          'sw-sidebar-section',
          collapsible && 'sw-sidebar-folder',
          {'menu__list-item--collapsed': collapsed},
          className,
        )}>
        <div className="sw-sidebar-folder__row">
          {href ? (
            <Link
              className="sw-sidebar-heading"
              to={href}
              onClick={handleItemClick}
              aria-current={isCurrentPage ? 'page' : undefined}
              {...props}>
              {heading}
            </Link>
          ) : collapsible ? (
            <a
              className="sw-sidebar-heading"
              href="#"
              role="button"
              aria-expanded={!collapsed}
              onClick={handleItemClick}
              {...props}>
              {heading}
            </a>
          ) : (
            <div className="sw-sidebar-heading">{heading}</div>
          )}
          {collapsible && (
            <ToggleButton
              collapsed={collapsed}
              label={label}
              onClick={(e) => {
                e.preventDefault();
                updateCollapsed();
              }}
            />
          )}
        </div>
        {children}
      </li>
    );
  }

  return (
    <li
      className={clsx(
        ThemeClassNames.docs.docSidebarItemCategory,
        ThemeClassNames.docs.docSidebarItemCategoryLevel(level),
        'menu__list-item',
        'sw-sidebar-folder',
        {'menu__list-item--collapsed': collapsed},
        className,
      )}>
      <div className={clsx('sw-sidebar-folder__row', isCurrentPage && 'sw-sidebar-folder__row--active')}>
        <Link
          className={clsx('menu__link', 'sw-sidebar-link', {'menu__link--active': isCurrentPage})}
          onClick={handleItemClick}
          aria-current={isCurrentPage ? 'page' : undefined}
          role={collapsible && !href ? 'button' : undefined}
          aria-expanded={collapsible && !href ? !collapsed : undefined}
          href={collapsible ? (hrefWithSSRFallback ?? '#') : hrefWithSSRFallback}
          {...props}>
          <SidebarLabel label={label} customProps={customProps} />
        </Link>
        {collapsible && (
          <ToggleButton
            collapsed={collapsed}
            label={label}
            onClick={(e) => {
              e.preventDefault();
              updateCollapsed();
            }}
          />
        )}
      </div>
      {children}
    </li>
  );
}
