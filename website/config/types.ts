/**
 * Shared contract for the per-area config modules (owned by Foundation).
 *
 * Every area module under website/config/ default-exports an `AreaConfig`.
 * website/docusaurus.config.ts composes them with `composeAreas()` from
 * ./compose.ts. The merge rules are documented there and in MIGRATION.md.
 * Changing this file is an integration change: ask the integrator.
 */
import type {Config, PluginConfig} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

/** Fixed composition order. Array fields are concatenated in this order. */
export const AREA_ORDER = [
  'content',
  'components',
  'style',
  'redirects',
  'api-reference',
  'platform',
] as const;

export type AreaName = (typeof AREA_ORDER)[number];

type RemarkOrRehypePlugin = unknown;

/**
 * MDX plugins shared by every content plugin instance (preset docs + pages and
 * any extra plugin-content-docs/blog/pages instance an area declares). The
 * composer appends these after the instance's own plugin lists.
 */
export interface SharedMdxPlugins {
  remarkPlugins?: RemarkOrRehypePlugin[];
  rehypePlugins?: RemarkOrRehypePlugin[];
  beforeDefaultRemarkPlugins?: RemarkOrRehypePlugin[];
  beforeDefaultRehypePlugins?: RemarkOrRehypePlugin[];
}

/**
 * Overrides for @docusaurus/preset-classic options. Deep-merged across areas
 * (objects recurse, arrays concatenate, a scalar set differently by two areas
 * throws). Ownership of each key is listed in MIGRATION.md.
 */
export type PresetOverrides = Partial<Preset.Options>;

export interface AreaConfig {
  /** Docusaurus plugins (concatenated in AREA_ORDER). */
  plugins?: PluginConfig[];
  /** Docusaurus themes (concatenated in AREA_ORDER; later themes win on component clashes). */
  themes?: PluginConfig[];
  /** preset-classic options, deep-merged. */
  presetOverrides?: PresetOverrides;
  /** themeConfig fragments, deep-merged. */
  themeConfig?: Partial<Preset.ThemeConfig> & Record<string, unknown>;
  /** Site-level <link rel="stylesheet"> entries (concatenated). */
  stylesheets?: NonNullable<Config['stylesheets']>;
  /** Site-level <script> entries (concatenated). */
  scripts?: NonNullable<Config['scripts']>;
  /** Client modules (concatenated). */
  clientModules?: string[];
  /** Extra <head> tags (concatenated). */
  headTags?: NonNullable<Config['headTags']>;
  /** `markdown` config fragment, deep-merged. */
  markdown?: Partial<NonNullable<Config['markdown']>>;
  /** Remark/rehype plugins applied to every content plugin instance. */
  mdxPlugins?: SharedMdxPlugins;
  /** Extra static directories, relative to website/ (appended after 'static'). */
  staticDirectories?: string[];
  /** `customFields` fragment, deep-merged. Read with useDocusaurusContext(). */
  customFields?: Record<string, unknown>;
}

export type AreaModules = Record<AreaName, AreaConfig>;
