/**
 * Area: components. Owner: components agent (see website/MIGRATION.md and
 * website/src/components/fern/README.md).
 *
 * - `@/components` alias: Fern MDX imports custom components as
 *   `import { VoiceWidget } from "@/components/index"`; this maps them to src/components/custom.
 * - signalwire-fern-icons: build-time Font Awesome sprite for every icon name the site uses.
 * - signalwire-spec-data: a small JSON module for each endpoint, webhook or schema that a page shows
 *   with the spec components (<Schema>, <EndpointSchemaSnippet> …).
 *
 * No remark plugins: Fern components are registered under their Fern names in
 * src/theme/MDXComponents.tsx and do their own work at render time.
 */
import type {Plugin, PluginModule, PluginOptions} from '@docusaurus/types';
import type {AreaConfig} from './types';
import {DOCS_PATH, IS_FIXTURE_BUILD, SNIPPETS_DIR, fromRepo, fromSite} from './paths';
import fernIconsPlugin, {type IconPluginOptions} from '../src/components/fern/icons/plugin';
import {PAGE_ACTION_ICONS} from '../src/theme/SignalWire/pageActionsConfig';
import specDataPlugin from '../src/plugins/spec-data';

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
  extra: PAGE_ACTION_ICONS,
};

const components: AreaConfig = {
  // PluginConfig types content as unknown; these plugins type their own content.
  plugins: [fernComponentAliasPlugin, [fernIconsPlugin as PluginModule, iconOptions as unknown as PluginOptions], [specDataPlugin as PluginModule, {dirs: [fromSite(DOCS_PATH), SNIPPETS_DIR]}]],
};

export default components;
