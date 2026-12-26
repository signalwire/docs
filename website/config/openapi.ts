/**
 * API reference (config/api-specs.mjs).
 *
 * - docusaurus-plugin-openapi-docs only adds the `gen-api-docs` command, which `yarn gen:api`
 *   (scripts/api-reference) runs: one entry per folder of pages, whose spec is the file at the same
 *   path in api-docs/pages.
 * - docusaurus-theme-openapi-docs renders the pages. Its ApiItem is the docs plugins'
 *   docItemComponent (config/docs.ts); ours (src/theme/ApiItem) hands every other doc to @theme/DocItem.
 * - Relay (AsyncAPI) pages are plain MDX written by the same script.
 */
import fs from 'node:fs';
import type {PluginConfig} from '@docusaurus/types';
import {createApiPageMD} from '../scripts/api-reference/api-page';
import {APIS} from './api-specs.mjs';
import {fromSite} from './paths';

const SPECS = 'api-docs/pages';

const foldersOf = (docs: string): string[] => {
  const dir = fromSite(SPECS, docs);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, {recursive: true, encoding: 'utf8'}).flatMap((file) => (file.endsWith('.json') ? [file.slice(0, -5)] : []));
};

/** One per docs instance with REST pages. */
export const openapiPlugins: PluginConfig[] = [...new Set(APIS.filter(({kind}) => kind === 'openapi').map(({docs}) => docs))].map((docs) => [
  'docusaurus-plugin-openapi-docs',
  {
    id: `openapi-${docs}`,
    docsPluginId: docs,
    config: Object.fromEntries(
      foldersOf(docs).map((folder) => [
        folder,
        {
          specPath: `${SPECS}/${docs}/${folder}.json`,
          outputDir: `docs/${docs}/${folder}`,
          template: 'scripts/api-reference/templates/api.mustache',
          markdownGenerators: {createApiPageMD},
          showInfoPage: false,
          // src/lib/llms-txt/markdown writes the Markdown of every page.
          markdownExport: false,
          // Schemas go to JSON files next to each page: MDX takes a minute to parse the largest
          // inline. It is the documented default, but the command skips defaults.
          externalJsonProps: true,
        },
      ]),
    ),
  },
]);

/** Theme settings of the reference pages: themeConfig.api and themeConfig.languageTabs. */
export const openapiThemeConfig = {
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
};
