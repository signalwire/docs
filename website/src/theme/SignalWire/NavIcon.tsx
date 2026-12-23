/**
 * Renders a Fern icon reference: a Font Awesome name ("fa-regular fa-code")
 * as an inline SVG, or a site path to an image ("/img/icons/swml.svg") as an
 * <img> (CSS inverts those in dark mode, as Fern does). Unknown FA names
 * render nothing; the build lists them (see migration/notes/style.md).
 */
import React, {type ReactNode} from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {isPathIcon, useFaIcon} from './useFaIcon';
import {parseIcon} from '@site/src/components/fern/icons/parse';
import {useIconRegistry} from '@site/src/components/fern/Icon';

export interface NavIconProps {
  icon?: string;
  className?: string;
  /** Accessible label; icons are decorative by default. */
  title?: string;
}

function PathIcon({src, className, title}: {src: string; className?: string; title?: string}) {
  // Fern-relative paths ("./assets/icons/x.svg") are normalized by content to
  // site paths; anything still relative is resolved against the site root.
  const normalized = src.startsWith('http') || src.startsWith('/') ? src : `/${src.replace(/^(\.\.?\/)+/, '')}`;
  const url = useBaseUrl(normalized);
  return <img src={url} className={className} alt={title ?? ''} aria-hidden={title ? undefined : true} loading="lazy" />;
}

function FaIcon({icon, className, title}: {icon: string; className?: string; title?: string}) {
  const own = useFaIcon(icon);
  // Pro-only names the free packs lack (fa-planet-ringed, …) fall back to the components
  // area's registry, which maps them to Free stand-ins (migration/notes/components.md).
  const registry = useIconRegistry();
  const parsed = own ? undefined : parseIcon(icon);
  const fallback = parsed && parsed.kind !== 'file' ? registry.icons[parsed.key] : undefined;
  const resolved = own ?? (fallback ? {w: fallback.w, h: fallback.h, d: Array.isArray(fallback.d) ? fallback.d : [fallback.d]} : undefined);
  if (!resolved) return null;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${resolved.w} ${resolved.h}`}
      fill="currentColor"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      data-icon={icon}>
      {resolved.d.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

export default function NavIcon({icon, className, title}: NavIconProps): ReactNode {
  if (!icon) return null;
  return isPathIcon(icon) ? (
    <PathIcon src={icon} className={className} title={title} />
  ) : (
    <FaIcon icon={icon} className={className} title={title} />
  );
}
