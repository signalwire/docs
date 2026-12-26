/**
 * API reference.
 *
 * - docusaurus-plugin-openapi-docs only adds the `gen-api-docs` command, which `yarn gen:api`
 *   (scripts/api-reference) runs: one entry per folder of docs/api-reference, whose spec is the file
 *   of the same name in api-docs/api-reference.
 * - docusaurus-theme-openapi-docs renders the pages. Its ApiItem is the docs plugin's
 *   docItemComponent; ours (src/theme/ApiItem) hands every other doc to @theme/DocItem.
 * - Relay (AsyncAPI) pages are plain MDX written by the same script.
 */
import fs from 'node:fs';
import type {Plugin, PluginConfig} from '@docusaurus/types';
import {createApiPageMD} from '../scripts/api-reference/api-page';
import {exists, fromSite} from './paths';
import type {AreaConfig} from './types';

const SPECS = 'api-docs/api-reference';

const specs = exists(fromSite(SPECS))
  ? fs.readdirSync(fromSite(SPECS), {recursive: true, encoding: 'utf8'}).filter((file) => file.endsWith('.json'))
  : [];

const openapiPlugin: PluginConfig = [
  'docusaurus-plugin-openapi-docs',
  {
    id: 'openapi',
    docsPluginId: 'classic',
    config: Object.fromEntries(
      specs.map((file) => {
        const folder = file.replace(/\.json$/, '');
        return [
          folder,
          {
            specPath: `${SPECS}/${file}`,
            outputDir: `docs/api-reference/${folder}`,
            template: 'scripts/api-reference/templates/api.mustache',
            markdownGenerators: {createApiPageMD},
            showInfoPage: false,
            // scripts/platform/markdown writes the Markdown of every page.
            markdownExport: false,
            // Schemas go to JSON files next to each page: MDX takes a minute to parse the largest
            // inline. It is the documented default, but the command skips defaults.
            externalJsonProps: true,
          },
        ];
      }),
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
      // The theme's "modern" layout matches Fern's reference pages: the right
      // panel holds the request sample and response examples, and the request
      // form moves into a "Try it" drawer.
      layout: 'modern',
    },
    // Fern's request-sample languages, in Fern's order, each with the client
    // library Fern's snippets use. One variant each, so no library picker.
    languageTabs: [
      {highlight: 'bash', language: 'curl', logoClass: 'curl', variant: 'cURL', variants: ['cURL']},
      {highlight: 'python', language: 'python', logoClass: 'python', variant: 'Requests', variants: ['Requests']},
      {highlight: 'javascript', language: 'javascript', logoClass: 'javascript', variant: 'Fetch', variants: ['Fetch']},
      {highlight: 'go', language: 'go', logoClass: 'go', variant: 'Native', variants: ['Native']},
      {highlight: 'ruby', language: 'ruby', logoClass: 'ruby', variant: 'Net::HTTP', variants: ['Net::HTTP']},
      {highlight: 'java', language: 'java', logoClass: 'java', variant: 'Unirest', variants: ['Unirest']},
      {highlight: 'php', language: 'php', logoClass: 'php', variant: 'Guzzle', variants: ['Guzzle']},
      {highlight: 'csharp', language: 'csharp', logoClass: 'csharp', variant: 'RestSharp', variants: ['RestSharp']},
      {highlight: 'swift', language: 'swift', logoClass: 'swift', variant: 'URLSession', variants: ['URLSession']},
    ],
  },
};

export default apiReference;
