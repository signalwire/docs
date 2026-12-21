/**
 * Build-time Font Awesome registry for Fern icon strings (Node only).
 *
 * Collects every icon string the site uses (MDX `icon=` props in the docs and snippets, nav.json,
 * sidebar customProps, and while fern/ exists, the Fern ymls and MDX), resolves each one to SVG
 * path data, and publishes the table as global data (`usePluginData('signalwire-fern-icons')`).
 * Only the icons actually used ship to the browser.
 *
 * Fern renders Font Awesome **Pro** icons. Resolution order for `regular foo`:
 *   1. a Pro package for that style, if installed (`@fortawesome/pro-regular-svg-icons`): exact;
 *   2. the Free package for that style (`free-regular-svg-icons`): exact;
 *   3. the SUBSTITUTES table below (Pro-only names, chosen by hand): substituted;
 *   4. the same name in Free solid: solid-fallback (right glyph, heavier weight);
 *   otherwise: missing (the component renders an empty box and warns in development).
 * Installing the Pro packages (needs a Font Awesome Pro npm token) makes every icon exact with
 * no code change. The build logs a summary; migration/notes/components.md has the full table.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import type {LoadContext, Plugin} from '@docusaurus/types';
import {parseIcon, type FaStyle} from './parse';

export type IconStatus = 'exact' | 'substituted' | 'solid-fallback' | 'missing';

export interface IconEntry {
  /** viewBox width and height */
  w: number;
  h: number;
  /** path data; two entries for duotone (secondary, primary) */
  d: string | string[];
  /** what was rendered, e.g. "far:comment-dots" */
  as: string;
  status: IconStatus;
}

export interface IconRegistry {
  icons: Record<string, IconEntry>;
  missing: string[];
}

/**
 * Pro-only names used by SignalWire content, mapped to the closest Free icon. Every entry is a
 * visible change from the live site and is listed in migration/notes/components.md.
 */
export const SUBSTITUTES: Record<string, {style: FaStyle; name: string}> = {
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

const PREFIX: Record<string, string> = {
  solid: 'fas',
  regular: 'far',
  light: 'fal',
  thin: 'fat',
  duotone: 'fad',
  brands: 'fab',
  'sharp-solid': 'fass',
  'sharp-regular': 'fasr',
};

type IconDef = {iconName: string; icon: [number, number, unknown[], string, string | string[]]};
type Pack = Map<string, IconDef>;

const requireFromSite = createRequire(path.resolve(__dirname, '../../../../package.json'));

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

function entry(def: IconDef, style: FaStyle, status: IconStatus): IconEntry {
  const [w, h, , , d] = def.icon;
  return {w, h, d, as: `${PREFIX[style] ?? style}:${def.iconName}`, status};
}

export function resolveFaIcon(style: FaStyle, name: string): IconEntry | null {
  const pro = pack('pro', style)?.get(name);
  if (pro) return entry(pro, style, 'exact');
  const free = pack('free', style)?.get(name);
  if (free) return entry(free, style, 'exact');
  const sub = SUBSTITUTES[name];
  if (sub) {
    const def = pack('pro', sub.style)?.get(sub.name) ?? pack('free', sub.style)?.get(sub.name);
    if (def) return entry(def, sub.style, 'substituted');
  }
  const solid = pack('free', 'solid')?.get(name);
  if (solid) return entry(solid, 'solid', style === 'solid' ? 'exact' : 'solid-fallback');
  return null;
}

// --- collecting icon strings ---------------------------------------------------------------

const ATTR_RE = /\bicon=(?:"([^"]+)"|'([^']+)'|\{\s*["'`]([^"'`]+)["'`]\s*\})/g;
const YML_RE = /^\s*-?\s*icon:\s*["']?([^"'\n#]+?)["']?\s*$/gm;

function walkFiles(dir: string, exts: string[], out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
    if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(p);
  }
  return out;
}

function collectFromJson(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) value.forEach((v) => collectFromJson(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'icon' && typeof v === 'string') out.add(v);
      else collectFromJson(v, out);
    }
  }
}

export interface IconPluginOptions {
  /** Folders scanned for MDX `icon=` props. */
  mdxDirs: string[];
  /** JSON / CommonJS files whose `icon` keys are collected (nav.json, sidebars.js). */
  dataFiles: string[];
  /** Folders (or single yml files) scanned for yml `icon:` keys (fern/ while it exists). */
  ymlDirs: string[];
  /** Icons the components themselves use. */
  extra?: string[];
}

export function collectIconStrings(opts: IconPluginOptions): Set<string> {
  const found = new Set<string>(opts.extra ?? []);
  for (const dir of opts.mdxDirs) {
    for (const file of walkFiles(dir, ['.md', '.mdx'])) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(ATTR_RE)) found.add(m[1] ?? m[2] ?? m[3]);
    }
  }
  for (const file of opts.dataFiles) {
    if (!fs.existsSync(file)) continue;
    try {
      const data = file.endsWith('.json') ? JSON.parse(fs.readFileSync(file, 'utf8')) : requireFromSite(file);
      collectFromJson(data, found);
    } catch {
      // A malformed generated file is the content area's to report.
    }
  }
  for (const dir of opts.ymlDirs) {
    const files = dir.endsWith('.yml') || dir.endsWith('.yaml') ? (fs.existsSync(dir) ? [dir] : []) : walkFiles(dir, ['.yml', '.yaml']);
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(YML_RE)) found.add(m[1].trim());
    }
  }
  return found;
}

export function buildRegistry(strings: Iterable<string>): IconRegistry {
  const icons: Record<string, IconEntry> = {};
  const missing: string[] = [];
  for (const raw of strings) {
    const parsed = parseIcon(raw);
    if (!parsed || parsed.kind !== 'fa' || icons[parsed.key]) continue;
    const resolved = resolveFaIcon(parsed.style, parsed.name);
    if (resolved) icons[parsed.key] = resolved;
    else missing.push(parsed.key);
  }
  return {icons, missing: missing.sort()};
}

export default function fernIconsPlugin(_context: LoadContext, options: IconPluginOptions): Plugin<IconRegistry> {
  return {
    name: 'signalwire-fern-icons',
    async loadContent() {
      const registry = buildRegistry(collectIconStrings(options));
      const counts: Record<string, number> = {};
      for (const e of Object.values(registry.icons)) counts[e.status] = (counts[e.status] ?? 0) + 1;
      const summary = Object.entries(counts)
        .map(([k, v]) => `${v} ${k}`)
        .join(', ');
      console.info(`[fern-icons] ${Object.keys(registry.icons).length} icons (${summary || 'none'})`);
      if (registry.missing.length) {
        console.warn(`[fern-icons] no Free equivalent for: ${registry.missing.join(', ')}`);
      }
      return registry;
    },
    async contentLoaded({content, actions}) {
      actions.setGlobalData(content);
    },
  };
}
