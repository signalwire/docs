/**
 * TEMPORARY Foundation stub. Owner: components agent, who ports
 * fern/components/{voice-widget,skeleton,sigmond-card} here.
 *
 * Fern pages import from "@/components/index"; config/components.ts aliases
 * "@/components" to this folder so those imports resolve unchanged. Each stub
 * renders nothing, so no unported UI reaches a page.
 */
import type {CSSProperties} from 'react';

export function VoiceWidget(_props: Record<string, unknown>): null {
  return null;
}

export function SigmondWidget(_props: {token?: string}): null {
  return null;
}

export function Skeleton(_props: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  className?: string;
  style?: CSSProperties;
}): null {
  return null;
}

export function SkeletonText(_props: {lines?: number; gap?: number; widths?: (number | string)[]}): null {
  return null;
}
