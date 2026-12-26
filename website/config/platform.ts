/**
 * Area: platform. Owner: platform agent (see website/MIGRATION.md).
 *
 * Everything that isn't content, components, style or API pages:
 *
 * - llms.txt + Markdown export: @signalwire/docusaurus-plugin-llms-txt, wrapped
 *   by scripts/platform/llms-plugin.ts. Exports are written from the MDX source
 *   and the specs by scripts/platform/markdown/.
 * - The raw API specs and their catalog (scripts/platform/spec-files.ts).
 * - Search: docusaurus-theme-search-typesense (scripts/platform/typesense.ts).
 * - Analytics: Google Tag Manager, fern/docs.yml `analytics.gtm.container-id`.
 * - Scripts: fern/js/signup-attribution.js as a client module.
 * - Sitemap (/docs/sitemap.xml with lastmod), site-wide head tags.
 *
 * Notes, gaps and the cutover checklist: website/migration/notes/platform.md.
 */
import type {PluginConfig} from '@docusaurus/types';
import type {PluginOptions as LlmsTxtPluginOptions} from '@signalwire/docusaurus-plugin-llms-txt/public';
import type {AreaConfig} from './types';
import {IS_FULL_BUILD, fromSite} from './paths';
import signalwireLlmsTxt from '../scripts/platform/llms-plugin';
import {readFernPlatformSettings} from '../scripts/platform/fern-settings';
import {sitemapOptions} from '../scripts/platform/sitemap';
import specFilesPlugin from '../scripts/platform/spec-files';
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
  // llms-plugin.ts replaces this file with fern/llms.txt.
  llmsTxt: {
    enableLlmsFullTxt: false,
    includeDocs: true,
    includeBlog: false,
    includePages: false,
    includeGeneratedIndex: false,
    excludeRoutes: NO_EXPORT_ROUTES,
  },
};

const fern = readFernPlatformSettings();

const platform: AreaConfig = {
  presetOverrides: {
    sitemap: sitemapOptions,
    googleTagManager: {containerId: GTM_CONTAINER_ID},
  },
  themes: [TYPESENSE_THEME],
  plugins: [[signalwireLlmsTxt, llmsTxtPluginOptions] as PluginConfig, specFilesPlugin],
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
    },
  },
};

export default platform;
