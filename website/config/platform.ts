/**
 * Area: platform. Owner: platform agent (see website/MIGRATION.md).
 *
 * Everything Fern gave for free that isn't content, components, style,
 * redirects or API pages:
 *
 * - llms.txt + Markdown export: @signalwire/docusaurus-plugin-llms-txt (wrapped
 *   by scripts/platform/llms-plugin.ts for Fern parity) + its theme. Exports are
 *   written from the MDX source and the specs by scripts/platform/markdown/.
 * - Search: docusaurus-theme-search-typesense (scripts/platform/typesense.ts).
 * - Analytics: Google Tag Manager, fern/docs.yml `analytics.gtm.container-id`.
 * - Scripts: fern/js/signup-attribution.js as a client module.
 * - Sitemap (/docs/sitemap.xml with lastmod), robots.txt, site-wide head tags.
 *
 * Notes, gaps and the cutover checklist: website/migration/notes/platform.md.
 */
import type {PluginConfig, PluginModule} from '@docusaurus/types';
import type {PluginOptions as LlmsTxtPluginOptions} from '@signalwire/docusaurus-plugin-llms-txt/public';
import type {AreaConfig} from './types';
import {IS_FULL_BUILD, fromSite} from './paths';
import signalwireLlmsTxt, {type SignalWireLlmsOptions} from '../scripts/platform/llms-plugin';
import {readFernPlatformSettings} from '../scripts/platform/fern-settings';
import {sitemapOptions} from '../scripts/platform/sitemap';
import {TYPESENSE_THEME, typesense} from '../scripts/platform/typesense';

/** fern/docs.yml: analytics.gtm.container-id ("Corpweb container: marketing GA4, Ads, Clarity, HubSpot"). */
export const GTM_CONTAINER_ID = 'GTM-567VSN6';

/** Routes that get no Markdown export (Docusaurus-only pages Fern never had). */
const NO_EXPORT_ROUTES = ['/docs/search', '/docs/**/tags', '/docs/**/tags/**', '/docs/**/page/+([0-9])'];

const llmsTxtPluginOptions: LlmsTxtPluginOptions = {
  logLevel: 1,
  // A page that fails to convert is skipped with a warning, never a broken build.
  onRouteError: 'warn',
  onSectionError: 'warn',
  runOnPostBuild: true,
  markdown: {
    enableFiles: true,
    // Links inside exports point at other exports (/docs/x.md), not at HTML pages.
    relativePaths: true,
    includeDocs: true,
    includeVersionedDocs: true,
    // The changelog is a blog instance; Fern serves .md for its entries too.
    includeBlog: true,
    includePages: false,
    includeGeneratedIndex: false,
    excludeRoutes: NO_EXPORT_ROUTES,
    // A component without a Markdown rule (scripts/platform/markdown/components.ts) would be
    // converted from the built HTML instead: worse text, so a full build stops there.
    onSourceFallback: IS_FULL_BUILD ? 'throw' : 'warn',
  },
  // The plugin's own llms.txt is replaced by fern/llms.txt in postBuild, and the
  // per-product indexes come from scripts/platform/llms-indexes.ts.
  llmsTxt: {
    enableLlmsFullTxt: false,
    includeDocs: true,
    includeBlog: false,
    includePages: false,
    includeGeneratedIndex: false,
    excludeRoutes: NO_EXPORT_ROUTES,
  },
  // Fern page actions (docs.yml `page-actions`): cursor, vscode and ask-ai are off,
  // which leaves Copy page, View as Markdown, ChatGPT and Claude. The `custom`
  // MCP entries are not supported by the theme's menu: they're exposed in
  // customFields.platform.pageActions for style's toolbar.
  ui: {
    copyPageContent: {
      buttonLabel: 'Copy page',
      contentStrategy: 'prefer-markdown',
      display: {docs: true, excludeRoutes: NO_EXPORT_ROUTES},
      actions: {
        viewMarkdown: true,
        ai: {chatGPT: true, claude: true},
      },
    },
  },
};

const fern = readFernPlatformSettings();

const llmsOptions: SignalWireLlmsOptions = {
  plugin: llmsTxtPluginOptions,
  // Fern's /docs/robots.txt without its /docs/api/fern-docs/ rules (Fern internals).
  robotsTxt: 'User-Agent: *\nAllow: /\n\nSitemap: https://signalwire.com/docs/sitemap.xml\n',
};

const platform: AreaConfig = {
  presetOverrides: {
    sitemap: sitemapOptions,
    googleTagManager: {containerId: GTM_CONTAINER_ID},
  },
  themes: ['@signalwire/docusaurus-theme-llms-txt', TYPESENSE_THEME],
  plugins: [[signalwireLlmsTxt as PluginModule, llmsOptions] satisfies PluginConfig],
  themeConfig: {
    typesense,
  },
  scripts: [],
  clientModules: [fromSite('src/clientModules/signupAttribution.ts')],
  headTags: [
    // Fern advertises the root index on every page.
    {tagName: 'link', attributes: {rel: 'alternate', type: 'text/plain', href: '/docs/llms.txt'}},
  ],
  customFields: {
    platform: {
      /** Extra page-actions entries from fern/docs.yml (title, subtitle, Font Awesome icon, url). */
      pageActions: fern.customPageActions,
      /** Same line Fern prints at the top of every Markdown export. */
      pageDirective: fern.pageDirective,
    },
  },
};

export default platform;
