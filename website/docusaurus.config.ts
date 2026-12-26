import type {Config, PluginModule, PluginOptions} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {withLlmsTags} from '@signalwire/docusaurus-plugin-llms-txt';

import {changelogPlugins} from './config/changelog';
import {readFernPlatformSettings} from './config/fern-settings';
import {llmsTxtPlugin} from './config/llms-txt';
import {navbar} from './config/navbar';
import {openapiPlugin, openapiThemeConfig} from './config/openapi';
import {DOCS_PATH, IS_FIXTURE_BUILD, IS_FULL_BUILD, NAV_PATH, SIDEBAR_PATH, SNIPPETS_DIR, fromRepo, fromSite} from './config/paths';
import {prism} from './config/prism';
import {typesense} from './config/search';
import {sitemapOptions, sourceVcs} from './config/sitemap';
import {customCss} from './config/stylesheets';
import fernIcons, {type IconPluginOptions} from './src/components/fern/icons/plugin';
import navData from './src/plugins/nav-data';
import specData from './src/plugins/spec-data';
import specFiles from './src/plugins/spec-files';
import webpack from './src/plugins/webpack';
import {PAGE_ACTION_ICONS} from './src/theme/SignalWire/pageActionsConfig';

/** A plugin function with typed options, as Docusaurus's own loosely typed pair. */
const plugin = <Options>(
  module: (context: never, options: Options) => unknown,
  options: Options,
): [PluginModule, PluginOptions] => [module as unknown as PluginModule, options as unknown as PluginOptions];

// Broken links, anchors and images stop a full build. The fixtures and the placeholder link to
// pages they don't have.
const onBroken = IS_FULL_BUILD ? 'throw' : 'warn';

const config: Config = {
  title: 'SignalWire Docs',
  tagline: 'Build voice, video, messaging, and AI applications with SignalWire',
  favicon: 'favicon.png',

  url: 'https://signalwire.com',
  baseUrl: '/docs/',
  // Live URLs have no trailing slash (/docs/platform/getting-started), so pages
  // are emitted as <path>.html; /docs itself is build/index.html.
  trailingSlash: false,

  onBrokenLinks: onBroken,
  onBrokenAnchors: onBroken,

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

  staticDirectories: ['static', ...(IS_FIXTURE_BUILD ? ['migration/fixtures/static'] : [])],

  // <llms-only> and <llms-ignore> in MDX: content for the Markdown exports or for the page only.
  markdown: withLlmsTags({
    format: 'mdx',
    mermaid: true,
    hooks: {onBrokenMarkdownLinks: onBroken, onBrokenMarkdownImages: onBroken},
  }),

  presets: [
    [
      'classic',
      {
        docs: {
          path: DOCS_PATH,
          // Every doc carries an absolute `slug` (URL path minus the /docs base).
          routeBasePath: '/',
          sidebarPath: SIDEBAR_PATH,
          // File names mirror live URLs; never strip "01-"-style prefixes from them.
          numberPrefixParser: false,
          // Required by docusaurus-theme-openapi-docs. src/theme/ApiItem renders every other doc
          // with @theme/DocItem.
          docItemComponent: '@theme/ApiItem',
        },
        // The changelog is a blog plugin instance of its own (config/changelog.ts).
        blog: false,
        theme: {customCss},
        sitemap: sitemapOptions,
        // Also in fern/docs.yml: analytics.gtm.container-id.
        googleTagManager: {containerId: 'GTM-567VSN6'},
      } satisfies Preset.Options,
    ],
  ],

  themes: ['@docusaurus/theme-mermaid', 'docusaurus-theme-openapi-docs', 'docusaurus-theme-search-typesense'],

  plugins: [
    webpack,
    plugin(navData, {path: NAV_PATH}),
    plugin<IconPluginOptions>(fernIcons, {
      mdxDirs: [fromSite(DOCS_PATH), SNIPPETS_DIR, fromRepo('fern/products'), fromRepo('fern/snippets')],
      dataFiles: [NAV_PATH, SIDEBAR_PATH],
      ymlDirs: [fromRepo('fern/docs.yml'), fromRepo('fern/products')],
      extra: PAGE_ACTION_ICONS,
    }),
    plugin(specData, {dirs: [fromSite(DOCS_PATH), SNIPPETS_DIR]}),
    specFiles,
    openapiPlugin,
    ...changelogPlugins(),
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

  customFields: {
    // Extra entries of the page-actions menu (title, subtitle, Font Awesome icon, url).
    platform: {pageActions: readFernPlatformSettings().customPageActions},
  },
};

export default config;
