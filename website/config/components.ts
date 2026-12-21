/**
 * Area: components. Owner: components agent (see website/MIGRATION.md and
 * website/src/components/fern/README.md).
 *
 * - `@/components` alias: Fern MDX imports custom components as
 *   `import { VoiceWidget } from "@/components/index"`; this maps them to src/components/custom.
 * - signalwire-fern-icons: build-time Font Awesome registry for Fern icon strings.
 * - signalwire-spec-data: watches the Fern OpenAPI specs the spec components read.
 * - remark-fern (beforeDefaultRemarkPlugins, so it runs before Docusaurus builds heading ids and
 *   the TOC): inlines <Markdown src> snippets, fills in spec components, normalizes Fern code
 *   fence meta and CodeBlocks, and adds <ParamField toc> entries to the TOC.
 */
import type {Plugin, PluginModule, PluginOptions} from '@docusaurus/types';
import type {AreaConfig} from './types';
import {DOCS_PATH, IS_FIXTURE_BUILD, SNIPPETS_DIR, fromRepo, fromSite} from './paths';
import fernIconsPlugin, {type IconPluginOptions} from '../src/components/fern/icons/plugin';
import specDataPlugin from '../src/plugins/spec-data';
import remarkFern from '../src/components/fern/remark';
import remarkLlmsTags from '../src/components/fern/remark/llmsTags';

function fernComponentAliasPlugin(): Plugin {
  return {
    name: 'signalwire-fern-component-alias',
    configureWebpack() {
      return {
        resolve: {
          alias: {'@/components': fromSite('src/components/custom')},
        },
      };
    },
  };
}

const iconOptions: IconPluginOptions = {
  mdxDirs: [fromSite(DOCS_PATH), SNIPPETS_DIR, fromRepo('fern/products'), fromRepo('fern/snippets')],
  dataFiles: IS_FIXTURE_BUILD
    ? [fromSite('migration/fixtures/generated/nav.sample.json'), fromSite('migration/fixtures/generated/sidebars.sample.js')]
    : [fromSite('generated/nav.json'), fromSite('generated/sidebars.js')],
  ymlDirs: [fromRepo('fern/docs.yml'), fromRepo('fern/products')],
};

const components: AreaConfig = {
  // PluginConfig types content as unknown; these plugins type their own content.
  plugins: [fernComponentAliasPlugin, [fernIconsPlugin as PluginModule, iconOptions as unknown as PluginOptions], specDataPlugin as PluginModule],
  mdxPlugins: {
    beforeDefaultRemarkPlugins: [[remarkFern, {snippetsDir: SNIPPETS_DIR}], remarkLlmsTags],
    remarkPlugins: [],
    rehypePlugins: [],
  },
};

export default components;
