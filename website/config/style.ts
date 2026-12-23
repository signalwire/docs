/**
 * Area: style. Owner: style agent (see website/MIGRATION.md).
 *
 * The Fern look and feel: stylesheets (src/css), the navbar links from
 * fern/docs.yml `navbar-links`, color mode, Prism themes that follow Fern's
 * Shiki themes, and the `signalwire-style-icons` plugin that
 * resolves Fern's Font Awesome icon names at build time.
 *
 * Notes and selector assumptions: website/migration/notes/style.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {LoadContext, Plugin} from '@docusaurus/types';
import type {PrismTheme} from 'prism-react-renderer';
import type {AreaConfig} from './types';
import {resolveNavPath, resolveSidebarPath} from './content';
import {DOCS_PATH, SNIPPETS_DIR, exists, fromSite} from './paths';
import {PAGE_ACTION_ICONS} from '../src/theme/SignalWire/pageActionsConfig';
import {readFernPlatformSettings} from '../scripts/platform/fern-settings';

// ---------------------------------------------------------------------------
// Stylesheets, in cascade order. Infima and the theme CSS sit in cascade
// layers (future.v4), so every unlayered rule here wins over them.
// ---------------------------------------------------------------------------
const CSS_ORDER = [
  'fonts', // @font-face (Lexend, Instrument Sans, JetBrains Mono + metric fallbacks)
  'tokens', // Fern/brand color tokens and the Infima variable mapping
  'base', // html/body, headings, scrollbars, ported fern/styles.css utilities
  'layout', // sidebar | 640px article | TOC columns
  'navbar', // header row, selectors, header tabs, mobile panel
  'sidebar', // sidebar sections, folders, links, variant switcher
  'content', // prose, tables, page header, badges, toolbar, TOC, prev/next
  'code', // code blocks and tabs
  'fern-components', // Fern component class names (callouts, cards, steps, ...)
  'landing', // the homepage (`.lp-*`), ported from fern/styles.css
  'custom', // last-resort overrides
];

// ---------------------------------------------------------------------------
// Prism: Fern renders code with Shiki "min-light" and "material-theme-darker"
// (comments #8a8a8a italic). These are the same token colors in Prism terms.
// The block background comes from CSS (--grayscale-surface), so both themes
// leave it to the stylesheet.
// ---------------------------------------------------------------------------
const swMinLight: PrismTheme = {
  plain: {color: '#24292e', backgroundColor: 'var(--grayscale-surface)'},
  styles: [
    {types: ['comment', 'prolog', 'doctype', 'cdata'], style: {color: '#c2c3c5'}},
    {types: ['punctuation'], style: {color: '#212121'}},
    {types: ['keyword', 'atrule', 'important', 'selector', 'operator'], style: {color: '#d32f2f'}},
    {types: ['string', 'char', 'attr-value', 'regex', 'inserted', 'url'], style: {color: '#22863a'}},
    {types: ['function', 'class-name', 'builtin'], style: {color: '#6f42c1'}},
    {types: ['number', 'boolean', 'constant', 'symbol', 'variable'], style: {color: '#1976d2'}},
    {types: ['tag', 'property', 'attr-name', 'key'], style: {color: '#1976d2'}},
    {types: ['deleted'], style: {color: '#d32f2f'}},
    {types: ['italic'], style: {fontStyle: 'italic'}},
    {types: ['bold'], style: {fontWeight: 'bold'}},
  ],
};

const swMaterialDarker: PrismTheme = {
  plain: {color: '#eeffff', backgroundColor: 'var(--grayscale-surface)'},
  styles: [
    {types: ['comment', 'prolog', 'doctype', 'cdata'], style: {color: '#8a8a8a', fontStyle: 'italic'}},
    {types: ['punctuation', 'operator'], style: {color: '#89ddff'}},
    {types: ['keyword', 'atrule', 'important', 'selector'], style: {color: '#c792ea'}},
    {types: ['string', 'char', 'attr-value', 'regex', 'inserted', 'url'], style: {color: '#c3e88d'}},
    {types: ['function', 'builtin'], style: {color: '#82aaff'}},
    {types: ['number', 'boolean', 'constant', 'symbol'], style: {color: '#f78c6c'}},
    {types: ['tag', 'property', 'key', 'deleted'], style: {color: '#f07178'}},
    {types: ['attr-name'], style: {color: '#c792ea'}},
    {types: ['class-name'], style: {color: '#ffcb6b'}},
    {types: ['variable'], style: {color: '#eeffff'}},
    {types: ['italic'], style: {fontStyle: 'italic'}},
    {types: ['bold'], style: {fontWeight: 'bold'}},
  ],
};

// ---------------------------------------------------------------------------
// Icons. Fern names Font Awesome Pro icons ("fa-regular fa-planet-ringed").
// The site ships the free packs only, so this plugin resolves every icon name
// the site uses at build time and publishes the SVG paths as global data
// (usePluginData('signalwire-style-icons'), read by
// src/theme/SignalWire/useFaIcon.ts). An icon is looked up in the requested
// style first, then in the other free styles under the same name or alias;
// such substitutions and icons missing from every free pack are reported as
// build warnings and listed in website/migration/notes/style.md.
// ---------------------------------------------------------------------------
export const ICONS_PLUGIN_NAME = 'signalwire-style-icons';

type FaIconDefinition = {
  prefix: string;
  iconName: string;
  icon: [number, number, (string | number)[], string, string | string[]];
};

export interface ResolvedIcon {
  w: number;
  h: number;
  d: string[];
  /** Free style the icon came from. */
  style: 'regular' | 'solid' | 'brands';
  /** Style Fern asked for. */
  requestedStyle: string;
  /** True when the icon came from a different style than requested. */
  substituted: boolean;
}

const FA_STYLE_RE = /^fa-(regular|solid|brands|light|thin|duotone|sharp(?:-[a-z]+)*)$/;
// Short prefixes, and the bare style words Fern also accepts ("brands fa-python").
const SHORT_STYLES: Record<string, string> = {
  fas: 'solid',
  far: 'regular',
  fab: 'brands',
  fal: 'light',
  fat: 'thin',
  fad: 'duotone',
  solid: 'solid',
  regular: 'regular',
  brands: 'brands',
  light: 'light',
  thin: 'thin',
  duotone: 'duotone',
};
const ICON_REF_RE = /\b(?:fa-)?(?:regular|solid|brands|light|thin|duotone|sharp(?:-[a-z]+)*) fa-[a-z0-9-]+/g;

function isPathIcon(ref: string): boolean {
  return /^(\.{0,2}\/|https?:)/.test(ref) || /\.(svg|png|jpe?g|webp)$/i.test(ref);
}

export function parseIconRef(ref: string): {style: string; name: string} | undefined {
  const tokens = ref.trim().split(/\s+/);
  let style = '';
  let name = '';
  for (const token of tokens) {
    const styleMatch = FA_STYLE_RE.exec(token);
    if (styleMatch) style = styleMatch[1];
    else if (SHORT_STYLES[token]) style = SHORT_STYLES[token];
    else if (token.startsWith('fa-')) name = token.slice(3);
  }
  if (!name && tokens.length === 1 && /^[a-z0-9-]+$/.test(tokens[0])) name = tokens[0];
  return name ? {style: style || 'regular', name} : undefined;
}

function indexPack(pack: Record<string, unknown>): Map<string, FaIconDefinition> {
  const byName = new Map<string, FaIconDefinition>();
  const defs = Object.values(pack).filter(
    (v): v is FaIconDefinition => !!v && typeof v === 'object' && 'iconName' in (v as object),
  );
  for (const def of defs) byName.set(def.iconName, def);
  for (const def of defs) {
    for (const alias of def.icon[2]) {
      if (typeof alias === 'string' && !byName.has(alias)) byName.set(alias, def);
    }
  }
  return byName;
}

let packIndex: Record<ResolvedIcon['style'], Map<string, FaIconDefinition>> | undefined;
function getPacks() {
  packIndex ??= {
    regular: indexPack(require('@fortawesome/free-regular-svg-icons')),
    solid: indexPack(require('@fortawesome/free-solid-svg-icons')),
    brands: indexPack(require('@fortawesome/free-brands-svg-icons')),
  };
  return packIndex;
}

export function resolveIcon(ref: string): ResolvedIcon | undefined {
  const parsed = parseIconRef(ref);
  if (!parsed) return undefined;
  const packs = getPacks();
  const requested = parsed.style;
  const order: ResolvedIcon['style'][] =
    requested === 'brands'
      ? ['brands', 'regular', 'solid']
      : requested === 'solid'
        ? ['solid', 'regular', 'brands']
        : ['regular', 'solid', 'brands'];
  for (const style of order) {
    const def = packs[style].get(parsed.name);
    if (!def) continue;
    const [w, h, , , d] = def.icon;
    return {
      w,
      h,
      d: Array.isArray(d) ? d : [d],
      style,
      requestedStyle: requested,
      substituted: style !== requested,
    };
  }
  return undefined;
}

/** Every `icon` string anywhere in a JSON-like tree. */
function collectIconProps(node: unknown, out: Set<string>): void {
  if (Array.isArray(node)) {
    for (const child of node) collectIconProps(child, out);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'icon' && typeof value === 'string') out.add(value);
      else collectIconProps(value, out);
    }
  }
}

function listFiles(dir: string, exts: RegExp, out: string[] = []): string[] {
  if (!exists(dir)) return out;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && !entry.name.startsWith('.')) listFiles(full, exts, out);
    } else if (exts.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function readJsonOrModule(file: string): unknown {
  try {
    if (file.endsWith('.json')) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    delete require.cache[require.resolve(file)];
    return require(file);
  } catch (error) {
    console.warn(`[${ICONS_PLUGIN_NAME}] could not read ${file}: ${(error as Error).message}`);
    return undefined;
  }
}

/**
 * Icon names in use: nav.json, the sidebars (customProps.icon), the generated
 * API sidebars, the page-actions toolbar, and every `fa-<style> fa-<name>`
 * string in the docs and snippets (so MDX components such as Card can use
 * useFaIcon() too).
 */
function collectIconRefs(): Set<string> {
  const refs = new Set<string>(PAGE_ACTION_ICONS);
  // docs.yml page-actions custom entries (platform hands them to the toolbar via customFields).
  for (const action of readFernPlatformSettings().customPageActions) if (action.icon) refs.add(action.icon);
  collectIconProps(readJsonOrModule(resolveNavPath()), refs);
  collectIconProps(readJsonOrModule(resolveSidebarPath()), refs);
  for (const file of listFiles(fromSite('generated/api-sidebars'), /\.json$/)) {
    collectIconProps(readJsonOrModule(file), refs);
  }
  for (const file of [...listFiles(fromSite(DOCS_PATH), /\.mdx?$/), ...listFiles(SNIPPETS_DIR, /\.mdx?$/)]) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(ICON_REF_RE)) refs.add(match[0]);
  }
  return refs;
}

function iconsPlugin(_context: LoadContext): Plugin<unknown> {
  return {
    name: ICONS_PLUGIN_NAME,
    getPathsToWatch: () => [resolveNavPath(), resolveSidebarPath()],
    async loadContent() {
      const icons: Record<string, ResolvedIcon> = {};
      const missing: string[] = [];
      const substituted: string[] = [];
      for (const ref of [...collectIconRefs()].sort()) {
        if (isPathIcon(ref)) continue;
        const resolved = resolveIcon(ref);
        if (!resolved) {
          missing.push(ref);
          continue;
        }
        icons[ref] = resolved;
        if (resolved.substituted) substituted.push(`${ref} -> fa-${resolved.style}`);
      }
      if (missing.length) {
        console.warn(
          `[${ICONS_PLUGIN_NAME}] ${missing.length} icon(s) are not in the Font Awesome free packs and render nothing: ${missing.join(', ')}`,
        );
      }
      if (substituted.length) {
        console.warn(
          `[${ICONS_PLUGIN_NAME}] ${substituted.length} icon(s) render from another free style: ${substituted.join(', ')}`,
        );
      }
      return icons;
    },
    async contentLoaded({content, actions}) {
      actions.setGlobalData({icons: content as Record<string, ResolvedIcon>});
    },
  };
}

const style: AreaConfig = {
  presetOverrides: {
    theme: {
      customCss: CSS_ORDER.map((name) => require.resolve(`../src/css/${name}.css`)),
    },
  },
  themeConfig: {
    colorMode: {
      defaultMode: 'light',
      respectPrefersColorScheme: true,
      disableSwitch: false,
    },
    metadata: [{name: 'theme-color', content: '#ffffff'}],
    navbar: {
      title: 'SignalWire Docs',
      hideOnScroll: false,
      // fern/docs.yml `navbar-links`, same order. Fern sets no target on the
      // first four, so they open in the same tab; the Support links say _blank.
      items: [
        {
          href: 'https://signalwire.com/docs/llms.txt',
          label: 'llms.txt',
          position: 'right',
          target: '_self',
          className: 'sw-navbar-btn',
        },
        {
          to: '/platform/changelog',
          label: 'Changelog',
          position: 'right',
          className: 'sw-navbar-btn',
        },
        {
          href: 'https://signalwire.com/signin',
          label: 'Log in',
          position: 'right',
          target: '_self',
          className: 'sw-navbar-btn',
        },
        {
          // Fern: cta labels this button in the signup attribution payload.
          href: 'https://signalwire.com/signup?cta=docs-navbar',
          label: 'Sign up',
          position: 'right',
          target: '_self',
          className: 'sw-navbar-btn sw-navbar-btn--outlined',
        },
        {
          type: 'dropdown',
          label: 'Support',
          position: 'right',
          className: 'sw-navbar-btn',
          items: [
            {label: 'Create a ticket', href: 'https://signalwire.zohodesk.com/portal/en/newticket', target: '_blank'},
            {label: 'My tickets', href: 'https://signalwire.zohodesk.com/portal/en/myarea', target: '_blank'},
            {label: 'Status', href: 'https://status.signalwire.com/', target: '_blank'},
          ],
        },
      ],
    },
    // Fern's site footer is empty; the in-page prev/next lives in
    // src/theme/DocItem/Paginator. Leaving `footer` unset renders no footer.
    docs: {
      sidebar: {
        hideable: false,
        autoCollapseCategories: false,
      },
    },
    tableOfContents: {
      minHeadingLevel: 2,
      maxHeadingLevel: 3,
    },
    prism: {
      theme: swMinLight,
      darkTheme: swMaterialDarker,
      additionalLanguages: [
        'bash',
        'json',
        'ruby',
        'csharp',
        'java',
        'php',
        'perl',
        'docker',
        'http',
        'makefile',
        'apacheconf',
        'nginx',
        'powershell',
        'ini',
        'toml',
        'groovy',
        'regex',
        'ignore',
        'diff',
        'sql',
      ],
    },
  },
  plugins: [iconsPlugin],
  stylesheets: [],
  // No font preloads: src/css/fonts.css references static/fonts through the
  // bundler, which emits hashed copies; preloading the static path would
  // download each face twice.
  headTags: [],
};

export default style;
