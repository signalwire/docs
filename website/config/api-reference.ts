/**
 * Area: api-reference. Owner: api-reference agent (see website/MIGRATION.md).
 *
 * - docusaurus-plugin-openapi-docs (upstream) turns the two OpenAPI specs into
 *   MDX. It only adds the `gen-api-docs` / `clean-api-docs` CLI commands; it does
 *   nothing during `docusaurus build`. `yarn gen:api`
 *   (scripts/api-reference/index.mjs) drives it: it writes processed specs to
 *   api-docs/specs/, runs the CLI into api-docs/openapi-out/, then moves each
 *   page to docs/api-reference/<api-name>/<live URL path>.api.mdx with its live
 *   `slug`.
 * - docusaurus-theme-openapi-docs renders those pages. Its ApiItem becomes the
 *   docs plugin's docItemComponent; our ApiItem swizzle (src/theme/ApiItem)
 *   hands every non-API doc straight to @theme/DocItem, so the rest of the site
 *   renders exactly as style's DocItem would.
 * - Relay (AsyncAPI) pages are plain MDX written by the same script with the
 *   Fern components (ParamField, CodeBlock, ...). They need no plugin.
 *
 * Output contract (MIGRATION.md "API reference splice"): generated API MDX goes
 * into the main docs instance under <docs>/api-reference/**, and sidebar items
 * for each Fern `api:` node go to website/generated/api-sidebars/<api-name>.json
 * for content to inline.
 */
import type {Plugin, PluginConfig} from '@docusaurus/types';
import type {AreaConfig} from './types';

/** Staging dirs written by `yarn gen:api` (gitignored, under website/api-docs/). */
export const OPENAPI_STAGING = {
  specs: 'api-docs/specs',
  out: 'api-docs/openapi-out',
};

/** The OpenAPI specs Fern renders, keyed by Fern `api-name`. */
export const OPENAPI_APIS = ['signalwire-rest', 'compatibility'] as const;

const openapiPlugin: PluginConfig = [
  'docusaurus-plugin-openapi-docs',
  {
    id: 'openapi',
    docsPluginId: 'classic',
    config: Object.fromEntries(
      OPENAPI_APIS.map((apiName) => [
        apiName,
        {
          specPath: `${OPENAPI_STAGING.specs}/${apiName}.json`,
          outputDir: `${OPENAPI_STAGING.out}/${apiName}`,
          template: 'scripts/api-reference/templates/api.mustache',
          sidebarOptions: {groupPathsBy: 'tag'},
          showSchemas: false,
        },
      ]),
    ),
  },
];

/**
 * Docusaurus builds the server (SSG) bundle with `splitChunks: false`, so every
 * route chunk carries its own copy of the modules it imports. Each openapi-docs
 * page imports the theme's schema and explorer components (react-markdown,
 * parse5, postman code generators...), about 2 MB, which made the transient
 * build/__server folder grow by roughly 2 MB per API page (~1 GB for 405
 * pages). Sharing modules used by two or more route chunks keeps it small. The
 * client bundle is untouched.
 */
function sharedServerChunksPlugin(): Plugin {
  return {
    name: 'signalwire-api-reference-server-chunks',
    configureWebpack(_config, isServer) {
      if (!isServer) return {};
      return {
        optimization: {
          splitChunks: {
            chunks: 'async',
            minChunks: 2,
            cacheGroups: {
              default: false,
              defaultVendors: false,
              shared: {chunks: 'async', minChunks: 2, priority: 10, reuseExistingChunk: true},
            },
          },
        },
      };
    },
  };
}

const apiReference: AreaConfig = {
  plugins: [openapiPlugin, sharedServerChunksPlugin],
  themes: ['docusaurus-theme-openapi-docs'],
  presetOverrides: {
    docs: {
      // Required by docusaurus-theme-openapi-docs. src/theme/ApiItem renders
      // non-API docs with @theme/DocItem, so other pages are unaffected.
      docItemComponent: '@theme/ApiItem',
    },
  },
  themeConfig: {
    api: {
      // Fern keeps the playground's credentials for the browser session only.
      authPersistence: 'sessionStorage',
    },
    // Fern's REST pages show a single cURL request sample.
    languageTabs: [
      {
        highlight: 'bash',
        language: 'curl',
        logoClass: 'curl',
      },
    ],
  },
};

export default apiReference;
