/**
 * Area: api-reference. Owner: api-reference agent (see website/MIGRATION.md).
 *
 * docusaurus-plugin-openapi-docs / docusaurus-theme-openapi-docs and any other
 * API reference plugins and themes (OpenRPC, AsyncAPI).
 *
 * Output contract (MIGRATION.md "API reference splice"): generated API MDX goes
 * into the main docs instance under <docs>/api-reference/** (openapi-docs
 * `docsPluginId: 'classic'`), and sidebar items for each Fern `api:` node go to
 * website/generated/api-sidebars/<api-name>.json for content to inline.
 *
 * Foundation stub: nothing configured.
 */
import type {AreaConfig} from './types';

const apiReference: AreaConfig = {
  plugins: [],
  themes: [],
};

export default apiReference;
