/**
 * Parses a Fern icon string. Shared by the build-time icon registry (Node) and the <Icon>
 * component (browser), so both agree on the lookup key.
 *
 * Fern accepts, and SignalWire's content uses, all of these:
 *   "fa-regular fa-rocket"   "regular rocket"   "fa-solid fa-key"   "brands fa-python"
 *   "fa-brands fa-github"    "key"  (no style: Fern renders it solid)
 *   "/assets/icons/swml.svg" "./assets/icons/swml.svg"  (an image file, not Font Awesome)
 */
export type FaStyle = 'solid' | 'regular' | 'light' | 'thin' | 'duotone' | 'brands' | 'sharp-solid' | 'sharp-regular';

export type ParsedIcon =
  | {kind: 'fa'; style: FaStyle; name: string; key: string}
  | {kind: 'file'; src: string; key: string};

const STYLE_WORDS: Record<string, FaStyle> = {
  solid: 'solid',
  fas: 'solid',
  regular: 'regular',
  far: 'regular',
  light: 'light',
  fal: 'light',
  thin: 'thin',
  fat: 'thin',
  duotone: 'duotone',
  fad: 'duotone',
  brands: 'brands',
  brand: 'brands',
  fab: 'brands',
};

export function isIconFile(icon: string): boolean {
  return /^(\.{0,2}\/|https?:)/.test(icon) || /\.(svg|png|jpe?g|webp|gif)$/i.test(icon);
}

export function parseIcon(raw: string | undefined | null): ParsedIcon | null {
  if (!raw) return null;
  const icon = raw.trim();
  if (!icon) return null;
  if (isIconFile(icon)) {
    // Fern resolves nav-yml relative paths against the yml file; every one of them points into
    // fern/assets, which is served at /assets. Normalize to the site path.
    const src = icon.startsWith('http') ? icon : '/' + icon.replace(/^(\.\.?\/)+/, '').replace(/^\//, '');
    return {kind: 'file', src, key: src};
  }
  const words = icon.split(/\s+/).map((w) => w.replace(/^fa-/, ''));
  let style: FaStyle = 'solid';
  let sharp = false;
  let name = '';
  for (const w of words) {
    if (w === 'sharp') sharp = true;
    else if (STYLE_WORDS[w]) style = STYLE_WORDS[w];
    else if (/^(fw|lg|xs|sm|xl|[0-9]+x|spin|pulse|beat|fade|bounce|flip|shake)$/.test(w)) continue;
    else name = w;
  }
  if (sharp && (style === 'solid' || style === 'regular')) style = `sharp-${style}` as FaStyle;
  if (!name) return null;
  return {kind: 'fa', style, name, key: `${style}:${name}`};
}
