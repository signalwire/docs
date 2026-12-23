/**
 * spec-data: hands the Fern OpenAPI specs to the spec components (<EndpointSchemaSnippet>,
 * <EndpointRequestSnippet>, <EndpointResponseSnippet>, <WebhookPayloadSnippet>, <Schema>).
 *
 * It converts nothing in the pages. For each API it writes one JSON module,
 * `@generated/signalwire-spec-data/default/<api>.json`: the parsed spec plus the live URLs of that
 * API's reference pages (for the request snippet's reference link). The components
 * (src/components/fern/spec) load the module on demand, so only pages that use a spec component
 * download it, and the server render waits for it, so the fields are in the page's HTML.
 *
 * Markdown links in descriptions are pointed at their redirect destinations here, the same
 * rewrite remark-redirect-links does for page content.
 *
 * `docusaurus start` reloads when a spec changes.
 */
import type {LoadContext, Plugin} from '@docusaurus/types';
import type {LoadedApi} from '../../lib/spec/types';
import {SPEC_FILES, loadApi, loadLiveUrls, specFilePaths} from './specIndex';
import {rewriteLink} from '../../../scripts/redirects/remark-redirect-links';

/** Rewrites `](/docs/…)` link targets in every `description` string, in place. */
function rewriteDescriptionLinks(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(rewriteDescriptionLinks);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const obj = value as Record<string, unknown>;
  for (const [key, v] of Object.entries(obj)) {
    if (key === 'description' && typeof v === 'string') {
      obj[key] = v.replace(/\]\((\/docs[^)\s]*)/g, (_m, url: string) => `](${rewriteLink(url)}`);
    } else {
      rewriteDescriptionLinks(v);
    }
  }
}

/** What each generated `<api>.json` holds. `null` when the spec file is missing. */
export type SpecData = (LoadedApi & {referenceUrls: string[]}) | null;

type Content = {name: string; data: SpecData}[];

export default function specDataPlugin(_context: LoadContext): Plugin<Content> {
  return {
    name: 'signalwire-spec-data',
    getPathsToWatch: () => specFilePaths(),
    async loadContent() {
      const liveUrls = loadLiveUrls();
      const content = SPEC_FILES.map((spec) => {
        const api = loadApi(spec);
        if (!api) return {name: spec.name, data: null};
        const {info: _info, tags: _tags, ...doc} = api.doc as typeof api.doc & {info?: unknown; tags?: unknown};
        rewriteDescriptionLinks(doc);
        const base = `${spec.referenceBase}/`;
        return {name: spec.name, data: {...api, doc, referenceUrls: liveUrls.filter((u) => u.startsWith(base))}};
      });
      const paths = content.reduce((n, c) => n + Object.keys(c.data?.doc.paths ?? {}).length, 0);
      console.info(`[spec-data] loaded ${content.filter((c) => c.data).map((c) => c.name).join(', ')} (${paths} paths)`);
      return content;
    },
    async contentLoaded({content, actions}) {
      await Promise.all(content.map(({name, data}) => actions.createData(`${name}.json`, JSON.stringify(data))));
    },
  };
}
