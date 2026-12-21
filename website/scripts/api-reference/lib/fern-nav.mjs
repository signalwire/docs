/**
 * Finds every Fern `api:` node in the product nav ymls and works out the URL
 * prefix its pages live under.
 *
 * Fern URL of an API reference page:
 *   /docs/<product slug>/<tab slug>/<variant slug>/<api slug>/<layout path>/<page slug>
 * where the tab slug is `tabs.<id>.slug` (or the kebab-cased display name), the
 * variant slug is the kebab-cased variant title, and the api slug is dropped
 * when the node has `skip-slug: true` (all SignalWire API nodes do).
 */
import path from 'node:path';
import {fromRepo, kebabCase, readYaml, urlJoin} from './util.mjs';

/** Where each Fern API spec lives and what kind it is. */
export const API_SPECS = {
  'signalwire-rest': {kind: 'openapi', spec: 'fern/apis/signalwire-rest/openapi.yaml'},
  compatibility: {kind: 'openapi', spec: 'fern/apis/compatibility/openapi.yaml'},
  'relay-server': {kind: 'asyncapi', spec: 'fern/apis/relay-server/relay-server.yaml'},
  'relay-client': {kind: 'asyncapi', spec: 'fern/apis/relay-client/relay-client.yaml'},
  // fern/apis/calling-rpc (OpenRPC) is defined but no nav node references it,
  // so Fern publishes no pages for it. See migration/notes/api-reference.md.
  'calling-rpc': {kind: 'openrpc', spec: 'fern/apis/calling-rpc/openrpc.yaml'},
};

/**
 * @returns {Array<{apiName, title, product, tab, variant, baseUrl, node, navFile}>}
 *   baseUrl is the live URL prefix without /docs (e.g. "/apis/relay/server").
 */
export function findApiNodes() {
  const docs = readYaml(fromRepo('fern/docs.yml'));
  const found = [];
  for (const product of docs.products ?? []) {
    const productSlug = product.slug === '/' ? '' : product.slug;
    const navFile = fromRepo('fern', product.path);
    const nav = readYaml(navFile);
    const tabs = nav.tabs ?? {};
    const tabSlug = (id) => (id ? tabs[id]?.slug ?? kebabCase(tabs[id]?.['display-name'] ?? id) : '');

    const walk = (items, ctx) => {
      for (const item of items ?? []) {
        if (!item || typeof item !== 'object') continue;
        if (item.api !== undefined) {
          const apiSlug = item['skip-slug'] ? '' : item.slug ?? kebabCase(item.api);
          found.push({
            apiName: item['api-name'],
            title: item.api,
            product: product.slug,
            tab: ctx.tab,
            variant: ctx.variant,
            baseUrl: urlJoin(productSlug, ctx.tabSlug, ctx.variantSlug, ctx.prefix, apiSlug),
            node: item,
            navFile: path.relative(fromRepo(), navFile),
          });
          continue;
        }
        if (item.section !== undefined) {
          const seg = item['skip-slug'] ? '' : item.slug ?? kebabCase(item.section);
          walk(item.contents, {...ctx, prefix: urlJoin(ctx.prefix, seg)});
        }
      }
    };

    for (const entry of nav.navigation ?? []) {
      if (entry.tab !== undefined) {
        const base = {tab: entry.tab, tabSlug: tabSlug(entry.tab), prefix: ''};
        if (entry.variants) {
          for (const variant of entry.variants) {
            walk(variant.layout, {
              ...base,
              variant: variant.title,
              variantSlug: variant['skip-slug'] ? '' : variant.slug ?? kebabCase(variant.title),
            });
          }
        } else {
          walk(entry.layout, {...base, variant: undefined, variantSlug: ''});
        }
      } else {
        walk([entry], {tab: undefined, tabSlug: '', variant: undefined, variantSlug: '', prefix: ''});
      }
    }
  }
  return found;
}
