/**
 * spec-data: build-time access to the Fern OpenAPI specs for the spec-driven MDX components.
 *
 * The data reaches pages through the shared remark plugin (src/components/fern/remark), which
 * calls expand.ts for every <EndpointSchemaSnippet>, <EndpointRequestSnippet>,
 * <EndpointResponseSnippet>, <WebhookPayloadSnippet> and <Schema> and writes the result into the
 * page as MDX. So each page carries only the endpoints it uses; no spec JSON ships to the client.
 *
 * This Docusaurus plugin only makes `docusaurus start` rebuild pages when a spec changes, and
 * fails fast at startup if a spec doesn't parse.
 */
import type {LoadContext, Plugin} from '@docusaurus/types';
import {loadSpecIndex, specFilePaths} from './specIndex';

export {loadSpecIndex} from './specIndex';
export * from './expand';

export default function specDataPlugin(_context: LoadContext): Plugin<void> {
  return {
    name: 'signalwire-spec-data',
    getPathsToWatch: () => specFilePaths(),
    async loadContent() {
      const index = loadSpecIndex();
      const endpoints = index.apis.reduce((n, a) => n + Object.keys(a.doc.paths ?? {}).length, 0);
      console.info(`[spec-data] loaded ${index.apis.map((a) => a.name).join(', ')} (${endpoints} paths)`);
    },
  };
}
