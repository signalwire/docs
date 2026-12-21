/**
 * Font Awesome icons resolved at build time by the `signalwire-style-icons`
 * plugin (website/config/style.ts). Components look icons up by the exact
 * string Fern wrote ("fa-regular fa-rocket").
 *
 * Shared with the components area: any `fa-<style> fa-<name>` string in the
 * docs is resolved, so an MDX component can render one with <NavIcon icon=… />
 * or read the path data here.
 */
import useGlobalData from '@docusaurus/useGlobalData';

export const ICONS_PLUGIN_NAME = 'signalwire-style-icons';

export interface ResolvedIcon {
  w: number;
  h: number;
  d: string[];
  style: 'regular' | 'solid' | 'brands';
  requestedStyle: string;
  substituted: boolean;
}

type IconsData = {icons?: Record<string, ResolvedIcon>};

const EMPTY: Record<string, ResolvedIcon> = {};

export function useFaIcons(): Record<string, ResolvedIcon> {
  const all = useGlobalData() as Record<string, Record<string, IconsData> | undefined>;
  return all[ICONS_PLUGIN_NAME]?.default?.icons ?? EMPTY;
}

/** Path data for one icon, or undefined when the free packs do not have it. */
export function useFaIcon(ref: string | undefined): ResolvedIcon | undefined {
  const icons = useFaIcons();
  return ref ? icons[ref.trim()] : undefined;
}

/** True for icon refs that are file paths (rendered as <img>), not FA names. */
export function isPathIcon(ref: string): boolean {
  return /^(\.{0,2}\/|https?:)/.test(ref) || /\.(svg|png|jpe?g|webp)$/i.test(ref);
}
