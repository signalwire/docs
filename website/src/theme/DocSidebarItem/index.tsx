/**
 * Swizzled (eject) from @docusaurus/theme-classic DocSidebarItem.
 *
 * Fern `hidden: true` pages stay in the sidebar data (content keeps them so
 * the page still resolves its sidebar, breadcrumbs and header tab) but are
 * not displayed: customProps.hidden renders nothing.
 */
import React, {type ReactNode} from 'react';
import DocSidebarItemCategory from '@theme/DocSidebarItem/Category';
import DocSidebarItemLink from '@theme/DocSidebarItem/Link';
import DocSidebarItemHtml from '@theme/DocSidebarItem/Html';
import type {Props} from '@theme/DocSidebarItem';

export default function DocSidebarItem({item, ...props}: Props): ReactNode {
  if ((item as {customProps?: {hidden?: boolean}}).customProps?.hidden) return null;
  switch (item.type) {
    case 'category':
      return <DocSidebarItemCategory item={item} {...props} />;
    case 'html':
      return <DocSidebarItemHtml item={item} {...props} />;
    case 'link':
    default:
      return <DocSidebarItemLink item={item} {...props} />;
  }
}
