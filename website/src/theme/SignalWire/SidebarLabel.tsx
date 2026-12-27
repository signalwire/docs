/**
 * Inner markup of a sidebar row: icon (customProps.icon), label, then the
 * HTTP method badge (customProps.method) or availability badge
 * (customProps.availability). Shared by DocSidebarItem/Link and /Category.
 */
import React, {type ReactNode} from 'react';
import type {SidebarItemCustomProps} from '@site/src/lib/nav/types';
import {FernIcon} from '@site/src/components/fern/Icon';
import {AvailabilityBadge, MethodBadge} from './Badges';

export default function SidebarLabel({
  label,
  customProps,
}: {
  label: string;
  customProps?: SidebarItemCustomProps;
}): ReactNode {
  return (
    <>
      {customProps?.icon && (
        <span className="sw-sidebar-link__icon">
          <FernIcon icon={customProps.icon} />
        </span>
      )}
      <span className="sw-sidebar-link__title">{label}</span>
      {customProps?.method && <MethodBadge method={customProps.method} className="sw-sidebar-link__badge" />}
      {customProps?.availability && (
        <AvailabilityBadge availability={customProps.availability} className="sw-sidebar-link__badge" />
      )}
    </>
  );
}
