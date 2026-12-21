/**
 * Search: docusaurus-theme-search-typesense, env-gated exactly like the legacy
 * Docusaurus site (~/projects/docs-legacy/website/config/typesense.ts).
 *
 * The theme (and its header search box) is only added when all of these are set:
 *   TYPESENSE_HOST, TYPESENSE_API_SEARCH_KEY (a search-only key), TYPESENSE_COLLECTION_NAME,
 *   and TYPESENSE_PORT (or the legacy TYPESENSE_EXPORTS)
 * Optional: TYPESENSE_PROTOCOL (default https).
 *
 * Without them the build has no search box and no search page, which keeps
 * local and CI builds independent of a search cluster. The index is filled by
 * the DocSearch scraper with website/deploy/search/typesense-scraper.json.
 * The final provider (Typesense, Algolia DocSearch, a local index) is still
 * open: see migration/notes/platform.md.
 */
import type {PluginConfig} from '@docusaurus/types';

export const TYPESENSE_THEME = 'docusaurus-theme-search-typesense';

const env = (name: string): string | undefined => process.env[name]?.trim() || undefined;

/** Same condition as the legacy site. */
export function isTypesenseEnabled(): boolean {
  return Boolean(
    env('TYPESENSE_HOST') &&
      env('TYPESENSE_API_SEARCH_KEY') &&
      env('TYPESENSE_COLLECTION_NAME') &&
      (env('TYPESENSE_PORT') || env('TYPESENSE_EXPORTS')),
  );
}

export function typesenseThemes(): PluginConfig[] {
  return isTypesenseEnabled() ? [TYPESENSE_THEME] : [];
}

/** themeConfig.typesense, or nothing when search is off. */
export function typesenseThemeConfig(): Record<string, unknown> {
  if (!isTypesenseEnabled()) return {};
  const protocol = env('TYPESENSE_PROTOCOL') === 'http' ? 'http' : 'https';
  return {
    typesense: {
      typesenseCollectionName: env('TYPESENSE_COLLECTION_NAME'),
      typesenseServerConfig: {
        nodes: [
          {
            host: env('TYPESENSE_HOST'),
            protocol,
            port: Number(env('TYPESENSE_PORT') ?? env('TYPESENSE_EXPORTS')),
          },
        ],
        apiKey: env('TYPESENSE_API_SEARCH_KEY'),
      },
      // Same hybrid (keyword + vector) query as the legacy site.
      typesenseSearchParameters: {
        query_by:
          'hierarchy.lvl0,hierarchy.lvl1,hierarchy.lvl2,hierarchy.lvl3,hierarchy.lvl4,hierarchy.lvl5,hierarchy.lvl6,content,embedding',
        vector_query: 'embedding:([], k: 5, distance_threshold: 1.0, alpha: 0.2)',
      },
      contextualSearch: true,
      // Lives at /docs/search. No live Fern URL uses that path.
      searchPagePath: '/search',
    },
  };
}
