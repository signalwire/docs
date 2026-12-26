/**
 * Swizzled (wrap): `customProps.hidden` pages stay in the sidebar data, so they keep their
 * sidebar, breadcrumbs and header tab, but the sidebar doesn't list them.
 */
import React, {type ReactNode} from 'react';
import DocSidebarItem from '@theme-original/DocSidebarItem';
import type {Props} from '@theme/DocSidebarItem';

export default function VisibleDocSidebarItem(props: Props): ReactNode {
  return props.item.customProps?.hidden ? null : <DocSidebarItem {...props} />;
}
