/**
 * Fern availability and HTTP method badges.
 *
 * Labels and colors follow Fern: the badge shows the short label and the
 * title attribute the long one.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import type {Availability} from '@site/src/lib/nav/types';

const AVAILABILITY: Record<Availability, {short: string; long: string; color: string}> = {
  stable: {short: 'Stable', long: 'Stable', color: 'green'},
  'generally-available': {short: 'GA', long: 'Generally Available', color: 'accent'},
  beta: {short: 'Beta', long: 'Beta', color: 'blue'},
  'pre-release': {short: 'Pre-release', long: 'Pre-release', color: 'amber'},
  'in-development': {short: 'Dev', long: 'In Development', color: 'gray'},
  deprecated: {short: 'Deprecated', long: 'Deprecated', color: 'red'},
};

export function availabilityLabel(availability: string | undefined): string | undefined {
  return availability ? AVAILABILITY[availability as Availability]?.long : undefined;
}

export function AvailabilityBadge({
  availability,
  large,
  className,
}: {
  availability?: string;
  large?: boolean;
  className?: string;
}): ReactNode {
  const spec = availability ? AVAILABILITY[availability as Availability] : undefined;
  if (!spec) return null;
  return (
    <span
      className={clsx('sw-badge', spec.color !== 'gray' && `sw-badge--${spec.color}`, large && 'sw-badge--large', className)}
      title={spec.long}
      data-availability={availability}>
      {large ? spec.long : spec.short}
    </span>
  );
}

const METHODS: Record<string, {label: string; color: string}> = {
  get: {label: 'GET', color: 'green'},
  post: {label: 'POST', color: 'blue'},
  put: {label: 'PUT', color: 'amber'},
  patch: {label: 'PATCH', color: 'orange'},
  delete: {label: 'DEL', color: 'red'},
};

export function MethodBadge({method, className}: {method?: string; className?: string}): ReactNode {
  if (!method) return null;
  const spec = METHODS[method.toLowerCase()] ?? {label: method.toUpperCase(), color: 'gray'};
  return (
    <span
      className={clsx('sw-badge', 'sw-badge--method', spec.color !== 'gray' && `sw-badge--${spec.color}`, className)}
      data-method={method.toLowerCase()}>
      {spec.label}
    </span>
  );
}
