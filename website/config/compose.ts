/**
 * Composes the per-area config modules into one Docusaurus config fragment
 * (owned by Foundation; see MIGRATION.md "Config composition").
 *
 * Merge rules
 * -----------
 * 1. Array fields (plugins, themes, stylesheets, scripts, clientModules,
 *    headTags, staticDirectories) are concatenated in AREA_ORDER:
 *    content, components, style, redirects, api-reference, platform.
 * 2. Object fields (presetOverrides, themeConfig, markdown, customFields) are
 *    deep-merged: plain objects recurse, arrays concatenate in AREA_ORDER, and
 *    a scalar (string/number/boolean/function/null) set by two areas to
 *    different values throws a ConfigConflictError naming both areas and the
 *    key path. Setting the same value twice is allowed.
 * 3. mdxPlugins from every area are concatenated in AREA_ORDER and appended to
 *    the remark/rehype lists of: preset docs, preset blog, preset pages (when
 *    not disabled), and every plugin entry of the form
 *    ['@docusaurus/plugin-content-docs' | '-blog' | '-pages', options].
 *    An instance opts out with `sharedMdxPlugins: false` in its options (the
 *    composer strips that key before Docusaurus validates the options).
 */
import type {PluginConfig} from '@docusaurus/types';
import {AREA_ORDER, type AreaConfig, type AreaModules, type SharedMdxPlugins} from './types';

export class ConfigConflictError extends Error {}

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** Deep merge with conflict detection. `owners` tracks which area set each scalar path. */
function mergeInto(
  target: Plain,
  source: Plain,
  area: string,
  path: string,
  owners: Map<string, string>,
): void {
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    const keyPath = path ? `${path}.${key}` : key;
    const existing = target[key];
    if (existing === undefined) {
      if (isPlain(value)) {
        const fresh: Plain = {};
        mergeInto(fresh, value, area, keyPath, owners);
        target[key] = fresh;
      } else {
        target[key] = Array.isArray(value) ? [...value] : value;
        owners.set(keyPath, area);
      }
      continue;
    }
    if (isPlain(existing) && isPlain(value)) {
      mergeInto(existing, value, area, keyPath, owners);
    } else if (Array.isArray(existing) && Array.isArray(value)) {
      existing.push(...value);
    } else if (existing !== value) {
      throw new ConfigConflictError(
        `Config conflict at "${keyPath}": set by area "${owners.get(keyPath) ?? '?'}" and area "${area}". ` +
          'Each key has one owner (see website/MIGRATION.md).',
      );
    }
  }
}

function deepMergeAreas(modules: AreaModules, field: keyof AreaConfig, prefix: string): Plain {
  const out: Plain = {};
  const owners = new Map<string, string>();
  for (const area of AREA_ORDER) {
    const fragment = modules[area][field];
    if (fragment === undefined) continue;
    if (!isPlain(fragment)) {
      throw new ConfigConflictError(`Area "${area}": "${String(field)}" must be a plain object.`);
    }
    mergeInto(out, fragment, area, prefix, owners);
  }
  return out;
}

function concatAreas<K extends keyof AreaConfig>(modules: AreaModules, field: K): NonNullable<AreaConfig[K]> {
  const out: unknown[] = [];
  for (const area of AREA_ORDER) {
    const value = modules[area][field];
    if (value === undefined) continue;
    if (!Array.isArray(value)) {
      throw new ConfigConflictError(`Area "${area}": "${String(field)}" must be an array.`);
    }
    out.push(...value);
  }
  return out as NonNullable<AreaConfig[K]>;
}

const MDX_KEYS = [
  'remarkPlugins',
  'rehypePlugins',
  'beforeDefaultRemarkPlugins',
  'beforeDefaultRehypePlugins',
] as const satisfies readonly (keyof SharedMdxPlugins)[];

function collectMdxPlugins(modules: AreaModules): Required<SharedMdxPlugins> {
  const out = {
    remarkPlugins: [],
    rehypePlugins: [],
    beforeDefaultRemarkPlugins: [],
    beforeDefaultRehypePlugins: [],
  } as Required<SharedMdxPlugins>;
  for (const area of AREA_ORDER) {
    const m = modules[area].mdxPlugins;
    if (!m) continue;
    for (const key of MDX_KEYS) out[key].push(...(m[key] ?? []));
  }
  return out;
}

/** Returns a copy of `options` with the shared MDX plugins appended, or as-is if opted out. */
function withSharedMdx(options: Plain, shared: Required<SharedMdxPlugins>): Plain {
  const {sharedMdxPlugins, ...rest} = options;
  if (sharedMdxPlugins === false) return rest;
  const out: Plain = {...rest};
  for (const key of MDX_KEYS) {
    if (shared[key].length === 0) continue;
    out[key] = [...((rest[key] as unknown[] | undefined) ?? []), ...shared[key]];
  }
  return out;
}

const CONTENT_PLUGIN = /(^|[/\\])@docusaurus[/\\]plugin-content-(docs|blog|pages)([/\\]|$)|^@docusaurus\/plugin-content-(docs|blog|pages)$/;

function injectIntoPlugins(plugins: PluginConfig[], shared: Required<SharedMdxPlugins>): PluginConfig[] {
  return plugins.map((entry) => {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && CONTENT_PLUGIN.test(entry[0])) {
      return [entry[0], withSharedMdx((entry[1] ?? {}) as Plain, shared)] as PluginConfig;
    }
    return entry;
  });
}

export interface ComposedAreas {
  plugins: PluginConfig[];
  themes: PluginConfig[];
  presetOptions: Plain;
  themeConfig: Plain;
  stylesheets: NonNullable<AreaConfig['stylesheets']>;
  scripts: NonNullable<AreaConfig['scripts']>;
  clientModules: string[];
  headTags: NonNullable<AreaConfig['headTags']>;
  markdown: Plain;
  staticDirectories: string[];
  customFields: Plain;
}

export function composeAreas(modules: AreaModules): ComposedAreas {
  const shared = collectMdxPlugins(modules);
  const presetOptions = deepMergeAreas(modules, 'presetOverrides', 'presetOverrides');
  for (const key of ['docs', 'blog', 'pages'] as const) {
    const value = presetOptions[key];
    if (value === false) continue;
    presetOptions[key] = withSharedMdx(isPlain(value) ? value : {}, shared);
  }
  return {
    plugins: injectIntoPlugins(concatAreas(modules, 'plugins'), shared),
    themes: concatAreas(modules, 'themes'),
    presetOptions,
    themeConfig: deepMergeAreas(modules, 'themeConfig', 'themeConfig'),
    stylesheets: concatAreas(modules, 'stylesheets'),
    scripts: concatAreas(modules, 'scripts'),
    clientModules: concatAreas(modules, 'clientModules'),
    headTags: concatAreas(modules, 'headTags'),
    markdown: deepMergeAreas(modules, 'markdown', 'markdown'),
    staticDirectories: concatAreas(modules, 'staticDirectories'),
    customFields: deepMergeAreas(modules, 'customFields', 'customFields'),
  };
}
