/**
 * Swizzled (eject) from @docusaurus/theme-classic DocSidebarItem/Link.
 *
 * Fern sidebar link: optional icon (customProps.icon), the label, then an
 * HTTP method badge (customProps.method) or availability badge
 * (customProps.availability), and an arrow for external links.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {isActiveSidebarItem} from '@docusaurus/plugin-content-docs/client';
import Link from '@docusaurus/Link';
import isInternalUrl from '@docusaurus/isInternalUrl';
import type {Props} from '@theme/DocSidebarItem/Link';
import type {SidebarItemCustomProps} from '@site/src/lib/nav/types';
import SidebarLabel from '@site/src/theme/SignalWire/SidebarLabel';
import {ArrowUpRight} from '@site/src/theme/SignalWire/icons';

export default function DocSidebarItemLink({item, onItemClick, activePath, level, index, ...props}: Props): ReactNode {
  const {href, label, className, autoAddBaseUrl} = item;
  const customProps = item.customProps as SidebarItemCustomProps | undefined;
  const isActive = isActiveSidebarItem(item, activePath);
  const isInternalLink = isInternalUrl(href);
  return (
    <li
      className={clsx(
        ThemeClassNames.docs.docSidebarItemLink,
        ThemeClassNames.docs.docSidebarItemLinkLevel(level),
        'menu__list-item',
        className,
      )}
      key={label}>
      <Link
        className={clsx('menu__link', 'sw-sidebar-link', {'menu__link--active': isActive})}
        autoAddBaseUrl={autoAddBaseUrl}
        aria-current={isActive ? 'page' : undefined}
        to={href}
        {...(isInternalLink && {onClick: onItemClick ? () => onItemClick(item) : undefined})}
        {...props}>
        <SidebarLabel label={label} customProps={customProps} />
        {!isInternalLink && <ArrowUpRight className="sw-sidebar-link__external" />}
      </Link>
    </li>
  );
}
