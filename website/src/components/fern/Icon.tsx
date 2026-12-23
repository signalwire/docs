/**
 * Fern <Icon icon="regular arrow-right" size="3" color="var(--status-success)" />, plus the
 * shared icon renderer the other components (Card, callouts, Accordion) and style's nav use.
 *
 * Fern renders `<svg data-prefix="far" data-icon="arrow-right" class="svg-inline--fa">`; this
 * renders the same markup from the build-time registry (icons/plugin.ts). `size` is in Fern's
 * 4px units (size="4" = 16px). A string pointing at a file (`/assets/icons/swml.svg`) renders an
 * <img class="fern-file-icon">.
 */
import React, {type CSSProperties} from 'react';
import clsx from 'clsx';
import {usePluginData} from '@docusaurus/useGlobalData';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {parseIcon} from './icons/parse';
import type {IconRegistry} from './icons/plugin';
import styles from './styles.module.css';

const EMPTY: IconRegistry = {icons: {}, missing: []};
const warned = new Set<string>();

export function useIconRegistry(): IconRegistry {
  try {
    return (usePluginData('signalwire-fern-icons') as IconRegistry | undefined) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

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
  const registry = useIconRegistry();
  const parsed = parseIcon(icon);
  const fileSrc = useBaseUrl(parsed?.kind === 'file' ? parsed.src : '/');
  if (!parsed) return null;
  const dim = px(size);
  const boxStyle: CSSProperties = {...(dim ? {width: dim, height: dim} : null), ...(color ? {color} : null), ...style};

  if (parsed.kind === 'file') {
    return <img src={fileSrc} alt={title ?? ''} className={clsx('fern-file-icon', styles.fileIcon, className)} style={boxStyle} />;
  }

  const entry = registry.icons[parsed.key];
  if (!entry) {
    if (process.env.NODE_ENV !== 'production' && !warned.has(parsed.key)) {
      warned.add(parsed.key);
      console.warn(`[fern] <Icon>: no SVG for "${icon}" (${parsed.key}). See migration/notes/components.md.`);
    }
    return (
      <span
        className={clsx('fern-icon', 'fern-icon--missing', styles.icon, process.env.NODE_ENV !== 'production' && styles.iconMissingDev, className)}
        style={boxStyle}
        data-icon={icon}
        title={process.env.NODE_ENV !== 'production' ? `Missing icon: ${icon}` : undefined}
        aria-hidden="true"
      />
    );
  }

  const [prefix, name] = entry.as.split(':');
  const paths = Array.isArray(entry.d) ? entry.d : [entry.d];
  return (
    <svg
      data-prefix={prefix}
      data-icon={name}
      data-fern-icon={icon}
      data-icon-status={entry.status === 'exact' ? undefined : entry.status}
      className={clsx('fern-icon', 'svg-inline--fa', `fa-${name}`, styles.icon, className)}
      style={boxStyle}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      viewBox={`0 0 ${entry.w} ${entry.h}`}
      xmlns="http://www.w3.org/2000/svg">
      {paths.map((d, i) => (
        <path key={i} fill="currentColor" d={d} opacity={paths.length > 1 && i === 0 ? 0.4 : undefined} />
      ))}
    </svg>
  );
}

/** Fern MDX <Icon>. Inline by default, like Fern. */
export default function Icon(props: FernIconProps) {
  return <FernIcon {...props} className={clsx('fern-mdx-icon', props.className)} />;
}
