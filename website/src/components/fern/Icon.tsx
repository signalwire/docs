/**
 * Fern <Icon icon="regular arrow-right" size="3" color="var(--status-success)" />, plus the
 * icon renderer the other components (Card, callouts, Tabs) and the theme's navigation use.
 *
 * A Font Awesome name draws a symbol of the build-time sprite (icons/plugin.ts). A string
 * pointing at a file (`/assets/icons/swml.svg`) renders an <img class="fern-file-icon">.
 * `size` is in Fern's 4px units (size="4" = 16px).
 */
import React, {type CSSProperties} from 'react';
import clsx from 'clsx';
import useBaseUrl from '@docusaurus/useBaseUrl';
import sprite from '@generated/signalwire-fern-icons/default/icons.sprite';
import {parseIcon} from './icons/parse';
import styles from './styles.module.css';

export interface FernIconProps {
  /** Fern icon string ("fa-regular fa-rocket", "regular rocket", "key", "/assets/icons/x.svg") */
  icon?: string;
  /** Fern size in 4px units, e.g. "4" = 16px. Default: inherit (1em). */
  size?: string | number;
  color?: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

function px(size: string | number | undefined): string | undefined {
  if (size === undefined || size === '') return undefined;
  const n = Number(size);
  return Number.isFinite(n) ? `${n * 4}px` : String(size);
}

export function FernIcon({icon, size, color, className, style, title}: FernIconProps) {
  const parsed = parseIcon(icon);
  const fileSrc = useBaseUrl(parsed?.kind === 'file' ? parsed.src : '/');
  if (!parsed) return null;
  const dim = px(size);
  const boxStyle: CSSProperties = {...(dim ? {width: dim, height: dim} : null), ...(color ? {color} : null), ...style};

  if (parsed.kind === 'file') {
    return <img src={fileSrc} alt={title ?? ''} loading="lazy" className={clsx('fern-file-icon', styles.fileIcon, className)} style={boxStyle} />;
  }
  return (
    <svg
      data-icon={parsed.id}
      className={clsx('fern-icon', styles.icon, className)}
      style={boxStyle}
      fill="currentColor"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}>
      <use href={`${sprite}#${parsed.id}`} />
    </svg>
  );
}

/** Fern MDX <Icon>. Inline by default, like Fern. */
export default function Icon(props: FernIconProps) {
  return <FernIcon {...props} className={clsx('fern-mdx-icon', props.className)} />;
}
