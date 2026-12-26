import type {PluginOptions as LlmsTxtPluginOptions} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {IS_FULL_BUILD} from './paths';

/** Routes that get no Markdown export (Docusaurus-only pages Fern never had). */
const NO_EXPORT_ROUTES = ['/docs/search', '/docs/**/tags', '/docs/**/tags/**', '/docs/**/page/+([0-9])'];

export const llmsTxtOptions: LlmsTxtPluginOptions = {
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
    // A component without a Markdown rule (src/plugins/llms-txt/markdown/components.ts) would be
    // converted from the built HTML instead: worse text, so a full build stops there.
    onSourceFallback: IS_FULL_BUILD ? 'throw' : 'warn',
  },
  // The plugin in src/plugins/llms-txt replaces this file with fern/llms.txt.
  llmsTxt: {
    enableLlmsFullTxt: false,
    includeDocs: true,
    includeBlog: false,
    includePages: false,
    includeGeneratedIndex: false,
    excludeRoutes: NO_EXPORT_ROUTES,
  },
};
