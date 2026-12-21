/**
 * Area: components. Owner: components agent (see website/MIGRATION.md).
 *
 * Plugins and MDX plugins the component layer needs (for example a spec-data
 * plugin that loads OpenAPI/AsyncAPI data for EndpointSchemaSnippet and
 * friends, or a remark plugin that resolves <Markdown src>).
 *
 * Foundation stub: only the webpack alias Fern pages rely on.
 */
import type {Plugin} from '@docusaurus/types';
import type {AreaConfig} from './types';
import {fromSite} from './paths';

/**
 * Fern MDX imports custom components as `import { VoiceWidget } from "@/components/index"`.
 * Map `@/components` to website/src/components/custom so those imports work unchanged.
 */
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

const components: AreaConfig = {
  plugins: [fernComponentAliasPlugin],
  mdxPlugins: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
};

export default components;
