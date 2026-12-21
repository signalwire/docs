/**
 * Fern callouts: <Note>, <Warning>, <Info>, <Tip>, <Check>, <Error>, <Success>, and the generic
 * <Callout intent="...">. Props: `title` (inline Markdown), `icon` (Fern icon string replacing
 * the intent's default Lucide icon).
 *
 * Markup mirrors Fern's so fern/brand-overrides.css keeps working unchanged:
 *   <div class="fern-callout" data-intent="warning">
 *     <div class="fern-callout-icon">…svg…</div>
 *     <div class="fern-callout-content"><div class="fern-callout-title">…</div>…body…</div>
 *   </div>
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {FernIcon} from './Icon';
import Lucide from './icons/lucide';
import InlineMarkdown from './utils/InlineMarkdown';
import styles from './styles.module.css';

export type Intent = 'note' | 'info' | 'warning' | 'tip' | 'check' | 'error' | 'success' | 'launch';

const DEFAULT_ICON: Record<Intent, string> = {
  note: 'pin',
  info: 'info',
  tip: 'star',
  warning: 'bell',
  error: 'circle-alert',
  check: 'circle-check',
  success: 'circle-check',
  launch: 'star',
};

export interface CalloutProps {
  intent?: Intent | string;
  title?: ReactNode;
  icon?: string | ReactNode;
  className?: string;
  children?: ReactNode;
}

export function Callout({intent = 'note', title, icon, className, children}: CalloutProps) {
  const key = (DEFAULT_ICON[intent as Intent] ? intent : 'note') as Intent;
  const iconNode =
    typeof icon === 'string' && icon ? (
      <span className="callout-icon">
        <FernIcon icon={icon} />
      </span>
    ) : icon ? (
      icon
    ) : (
      <Lucide name={DEFAULT_ICON[key]} />
    );
  return (
    <div className={clsx('fern-callout', styles.callout, styles[`intent_${key}`], className)} data-intent={key} role="note">
      <div className={clsx('fern-callout-icon', styles.calloutIcon)}>{iconNode}</div>
      <div className={clsx('fern-callout-content', styles.calloutContent)}>
        {title ? (
          <div className={clsx('fern-callout-title', styles.calloutTitle)}>
            <InlineMarkdown text={title} />
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

type Props = Omit<CalloutProps, 'intent'>;
export const Note = (p: Props) => <Callout {...p} intent="note" />;
export const Info = (p: Props) => <Callout {...p} intent="info" />;
export const Warning = (p: Props) => <Callout {...p} intent="warning" />;
export const Tip = (p: Props) => <Callout {...p} intent="tip" />;
export const Check = (p: Props) => <Callout {...p} intent="check" />;
export const ErrorCallout = (p: Props) => <Callout {...p} intent="error" />;
export const Success = (p: Props) => <Callout {...p} intent="success" />;
