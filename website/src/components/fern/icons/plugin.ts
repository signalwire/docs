/**
 * Build-time Font Awesome sprite for Fern icon strings (Node only).
 *
 * Collects every icon the pages, sidebars and config/nav.ts name, resolves each one to SVG path
 * data, and writes one `<symbol>` per icon to a sprite that src/components/fern/Icon.tsx imports. The bundler emits it once under a content hash, so pages carry only `<use>` references.
 *
 * Fern renders Font Awesome **Pro** icons. Resolution order for `regular foo`:
 *   1. a Pro package for that style, if installed (`@fortawesome/pro-regular-svg-icons`): exact;
 *   2. the Free package for that style (`free-regular-svg-icons`): exact;
 *   3. the SUBSTITUTES table below (Pro-only names, chosen by hand);
 *   4. the same name in Free solid (right glyph, heavier weight);
 *   otherwise the build warns and the icon renders as an empty box.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import type {LoadContext, Plugin} from '@docusaurus/types';
import {parseIcon, type FaStyle} from './parse';

/**
 * Pro-only names used by SignalWire content, mapped to the closest Free icon. Every entry is a
 * visible change from Font Awesome Pro.
 */
const SUBSTITUTES: Record<string, {style: FaStyle; name: string}> = {
  'planet-ringed': {style: 'solid', name: 'earth-americas'},
  'waveform-lines': {style: 'solid', name: 'wave-square'},
  'rectangle-api': {style: 'solid', name: 'code'},
  'scroll-old': {style: 'solid', name: 'scroll'},
  browser: {style: 'regular', name: 'window-maximize'},
  'message-dots': {style: 'regular', name: 'comment-dots'},
  'message-lines': {style: 'regular', name: 'message'},
  messages: {style: 'regular', name: 'comments'},
  'comment-smile': {style: 'regular', name: 'face-smile'},
  books: {style: 'solid', name: 'book'},
  'brackets-curly': {style: 'solid', name: 'code'},
  'bullseye-arrow': {style: 'solid', name: 'bullseye'},
  'camera-web': {style: 'solid', name: 'video'},
  'phone-arrow-down-left': {style: 'solid', name: 'phone'},
  'phone-arrow-right': {style: 'solid', name: 'phone'},
  'phone-arrow-up-right': {style: 'solid', name: 'phone'},
  sparkles: {style: 'solid', name: 'wand-magic-sparkles'},
  'user-headset': {style: 'solid', name: 'headset'},
  webhook: {style: 'solid', name: 'link'},
};

type IconDef = {iconName: string; icon: [number, number, unknown[], string, string | string[]]};
type Pack = Map<string, IconDef>;

const requireFromSite = createRequire(__filename);

function loadPack(pkg: string): Pack | null {
  let mod: Record<string, unknown>;
  try {
    mod = requireFromSite(pkg);
  } catch {
    return null;
  }
  const pack: Pack = new Map();
  for (const value of Object.values(mod)) {
    const def = value as IconDef;
    if (!def || typeof def !== 'object' || !def.iconName || !Array.isArray(def.icon)) continue;
    pack.set(def.iconName, def);
    for (const alias of def.icon[2] ?? []) if (typeof alias === 'string') pack.set(alias, def);
  }
  return pack;
}

const packCache = new Map<string, Pack | null>();
function pack(kind: 'pro' | 'free', style: FaStyle): Pack | null {
  const id = `${kind}:${style}`;
  if (!packCache.has(id)) {
    const pkg =
      kind === 'pro'
        ? `@fortawesome/${style.startsWith('sharp-') ? style : 'pro-' + style}-svg-icons`
        : `@fortawesome/free-${style}-svg-icons`;
    packCache.set(id, ['solid', 'regular', 'brands'].includes(style) || kind === 'pro' ? loadPack(pkg) : null);
  }
  return packCache.get(id)!;
}

function resolveFaIcon(style: FaStyle, name: string): IconDef | undefined {
  const sub = SUBSTITUTES[name];
  return (
    pack('pro', style)?.get(name) ??
    pack('free', style)?.get(name) ??
    (sub && (pack('pro', sub.style)?.get(sub.name) ?? pack('free', sub.style)?.get(sub.name))) ??
    pack('free', 'solid')?.get(name)
  );
}

// --- collecting icon strings ---------------------------------------------------------------

/** `icon="…"` and `icon={'…'}` in MDX, `icon: '…'` in TypeScript and JSON, and front matter without quotes. */
const ICON_RE = /\bicon["']?\s*[:=]\s*\{?\s*(["'`])(.+?)\1|^icon:\s*([^"'\s].*)$/gm;

export interface IconPluginOptions {
  /** Files, and folders of files, that name icons. */
  paths: string[];
  /** Icons the components themselves use. */
  extra: string[];
}

function collectIconStrings({paths, extra}: IconPluginOptions): Set<string> {
  const files = paths.flatMap((p) =>
    fs.statSync(p).isDirectory()
      ? fs.readdirSync(p, {recursive: true, encoding: 'utf8'}).flatMap((file) => (/\.(mdx|json|ts)$/.test(file) ? [path.join(p, file)] : []))
      : [p],
  );
  const named = files.flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(ICON_RE)].map((m) => (m[2] ?? m[3])!.trim()));
  return new Set([...extra, ...named]);
}

/** The sprite, plus the icons no installed pack has. */
export function buildSprite(strings: Iterable<string>): {svg: string; missing: string[]} {
  const symbols = new Map<string, string>();
  const missing: string[] = [];
  for (const raw of strings) {
    const parsed = parseIcon(raw);
    if (parsed?.kind !== 'fa' || symbols.has(parsed.id)) continue;
    const def = resolveFaIcon(parsed.style, parsed.name);
    if (!def) {
      missing.push(raw);
      continue;
    }
    const [w, h, , , d] = def.icon;
    // Duotone icons are two paths: the secondary one, faded, then the primary.
    const paths = Array.isArray(d) ? `<path opacity=".4" d="${d[0]}"/><path d="${d[1]}"/>` : `<path d="${d}"/>`;
    symbols.set(parsed.id, `<symbol id="${parsed.id}" viewBox="0 0 ${w} ${h}">${paths}</symbol>`);
  }
  return {svg: `<svg xmlns="http://www.w3.org/2000/svg">${[...symbols.values()].sort().join('')}</svg>`, missing: missing.sort()};
}

export default function fernIconsPlugin(_context: LoadContext, options: IconPluginOptions): Plugin<string> {
  return {
    name: 'signalwire-fern-icons',
    async loadContent() {
      const {svg, missing} = buildSprite(collectIconStrings(options));
      if (missing.length) console.warn(`[fern-icons] not in Font Awesome Free, drawn as an empty box: ${missing.join(', ')}`);
      return svg;
    },
    async contentLoaded({content, actions}) {
      await actions.createData('icons.sprite', content);
    },
    // `.sprite`, because Docusaurus turns every `.svg` import from a component into a React component.
    configureWebpack: () => ({
      module: {rules: [{test: /\.sprite$/, type: 'asset/resource', generator: {filename: 'assets/images/[name]-[contenthash:8].svg'}}]},
    }),
  };
}
