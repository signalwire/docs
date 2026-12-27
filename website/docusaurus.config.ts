import type {Config, PluginModule, PluginOptions} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {withLlmsTags} from '@signalwire/docusaurus-plugin-llms-txt';

import {changelogPlugin} from './config/changelog';
import {docsPlugins} from './config/docs';
import {parseFrontMatter} from './config/front-matter';
import {llmsTxtPlugin} from './config/llms-txt';
import {navbar} from './config/navbar';
import {openapiPlugins, openapiThemeConfig} from './config/openapi';
import {MDX_DIRS, fromSite} from './config/paths';
import {prism} from './config/prism';
import {typesense} from './config/search';
import {sitemapOptions, sourceVcs} from './config/sitemap';
import {customCss} from './config/stylesheets';
import fernIcons, {type IconPluginOptions} from './src/components/fern/icons/plugin';
import changelogSidebar from './src/plugins/changelog-sidebar';
import specData from './src/plugins/spec-data';
import specFiles from './src/plugins/spec-files';
import webpack from './src/plugins/webpack';
import {PAGE_ACTION_ICONS} from './src/theme/SignalWire/pageActionsConfig';

/** A plugin function with typed options, as Docusaurus's own loosely typed pair. */
const plugin = <Options>(
  module: (context: never, options: Options) => unknown,
  options: Options,
): [PluginModule, PluginOptions] => [module as unknown as PluginModule, options as unknown as PluginOptions];

const config: Config = {
  title: 'SignalWire Docs',
  tagline: 'Build voice, video, messaging, and AI applications with SignalWire',
  favicon: 'favicon.png',

  url: 'https://signalwire.com',
  baseUrl: '/docs/',
  // Live URLs have no trailing slash (/docs/platform/getting-started), so pages
  // are emitted as <path>.html; /docs itself is build/index.html.
  trailingSlash: false,

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',

  future: {
    v4: true,
    // @docusaurus/faster: Rspack, SWC, Lightning CSS, SSG worker threads.
    faster: true,
    experimental_vcs: sourceVcs,
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
    // i18n/en/code.json only relabels theme strings (the Try-it panel's
    // send button). Docs, sidebars and navbar aren't translated, and with
    // the folder present Docusaurus would otherwise translate them all.
    localeConfigs: {en: {translate: false}},
  },

  // <llms-only> and <llms-ignore> in MDX: content for the Markdown exports or for the page only.
  markdown: withLlmsTags({
    format: 'mdx',
    mermaid: true,
    parseFrontMatter,
    hooks: {onBrokenMarkdownLinks: 'throw', onBrokenMarkdownImages: 'throw'},
  }),

  presets: [
    [
      'classic',
      {
        // Four docs instances (config/docs.ts) and the changelog, a blog (config/changelog.ts).
        docs: false,
        blog: false,
        theme: {customCss},
        sitemap: sitemapOptions,
        googleTagManager: {containerId: 'GTM-567VSN6'},
      } satisfies Preset.Options,
    ],
  ],

  themes: ['@docusaurus/theme-mermaid', 'docusaurus-theme-openapi-docs', 'docusaurus-theme-search-typesense'],

  plugins: [
    webpack,
    plugin<IconPluginOptions>(fernIcons, {
      paths: [...MDX_DIRS, ...['sidebars', 'browser-sdk_versioned_sidebars', 'config/nav.ts'].map((file) => fromSite(file))],
      extra: PAGE_ACTION_ICONS,
    }),
    plugin(specData, {dirs: MDX_DIRS}),
    specFiles,
    ...docsPlugins,
    ...openapiPlugins,
    changelogPlugin,
    changelogSidebar,
    llmsTxtPlugin,
  ],

  clientModules: [fromSite('src/clientModules/signupAttribution.ts')],

  headTags: [
    // Outside themeConfig.metadata, which keeps only one tag per name.
    {tagName: 'meta', attributes: {name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)'}},
    {tagName: 'meta', attributes: {name: 'theme-color', content: '#0e0e18', media: '(prefers-color-scheme: dark)'}},
    // Every page advertises the root index.
    {tagName: 'link', attributes: {rel: 'alternate', type: 'text/plain', href: '/docs/llms.txt'}},
  ],

  themeConfig: {
    colorMode: {defaultMode: 'light', respectPrefersColorScheme: true},
    navbar,
    prism,
    typesense,
    ...openapiThemeConfig,
  } satisfies Preset.ThemeConfig,
};

export default config;
