/**
 * SignalWire docs: Docusaurus config (owned by Foundation).
 *
 * Do not add area-specific settings here. Each area owns one module under
 * ./config/ and this file only composes them; see ./config/compose.ts for the
 * merge rules and website/MIGRATION.md for who owns what.
 */
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

import {composeAreas} from './config/compose';
import {IS_FULL_BUILD} from './config/paths';
import content from './config/content';
import components from './config/components';
import style from './config/style';
import redirects from './config/redirects';
import apiReference from './config/api-reference';
import platform from './config/platform';

const areas = composeAreas({
  content,
  components,
  style,
  redirects,
  'api-reference': apiReference,
  platform,
});

const config: Config = {
  title: 'SignalWire Docs',
  tagline: 'Build voice, video, messaging, and AI applications with SignalWire',
  favicon: 'favicon.png',

  url: 'https://signalwire.com',
  baseUrl: '/docs/',
  // Live URLs have no trailing slash (/docs/platform/getting-started), so pages
  // are emitted as <path>.html; /docs itself is build/index.html.
  trailingSlash: false,

  // Full builds fail on a broken link, Markdown link or image. Fixture and
  // placeholder builds stay at 'warn': their nav links to pages they don't have.
  // Anchors stay at 'warn': the remaining broken anchors are broken on the live
  // Fern site too (source fixes in fern/; see migration/STATUS.md).
  onBrokenLinks: IS_FULL_BUILD ? 'throw' : 'warn',
  onBrokenAnchors: 'warn',

  future: {
    v4: true,
    // @docusaurus/faster: Rspack, SWC, Lightning CSS, SSG worker threads.
    faster: true,
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
    // i18n/en/code.json only relabels theme strings (the Try-it panel's
    // send button). Docs, sidebars and navbar aren't translated, and with
    // the folder present Docusaurus would otherwise translate them all.
    localeConfigs: {en: {translate: false}},
  },

  staticDirectories: ['static', ...areas.staticDirectories],

  markdown: {
    mermaid: true,
    ...areas.markdown,
    hooks: {
      // See onBrokenLinks above.
      onBrokenMarkdownLinks: IS_FULL_BUILD ? 'throw' : 'warn',
      onBrokenMarkdownImages: IS_FULL_BUILD ? 'throw' : 'warn',
      ...((areas.markdown.hooks as object | undefined) ?? {}),
    },
  },

  presets: [
    [
      'classic',
      {
        ...areas.presetOptions,
        // The default blog is off. The changelog is its own blog plugin instance (content).
        blog: false,
      } satisfies Preset.Options,
    ],
  ],

  themes: ['@docusaurus/theme-mermaid', ...areas.themes],
  plugins: areas.plugins,

  themeConfig: areas.themeConfig satisfies Preset.ThemeConfig,

  stylesheets: areas.stylesheets,
  scripts: areas.scripts,
  clientModules: areas.clientModules,
  headTags: areas.headTags,
  customFields: areas.customFields,
};

export default config;
