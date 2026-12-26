import type {PluginConfig} from '@docusaurus/types';
import type {PluginOptions} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {writeLlmsFiles} from '../src/plugins/llms-txt';
import {markdownRules} from '../src/plugins/llms-txt/markdown';

const options = {
  logLevel: 1,
  onRouteError: 'throw',
  markdown: {
    ...markdownRules,
    unknownComponents: 'throw',
    // The changelog.
    includeBlog: true,
    includeGeneratedIndex: false,
    excludeRoutes: ['/docs/search', '/docs/**/tags', '/docs/**/tags/**', '/docs/**/page/+([0-9])'],
    // Padding a column to its widest cell only costs tokens.
    remarkGfm: {tablePipeAlign: false},
  },
  llmsTxt: false,
  afterExport: writeLlmsFiles,
} satisfies PluginOptions;

export const llmsTxtPlugin: PluginConfig = ['@signalwire/docusaurus-plugin-llms-txt', options];
