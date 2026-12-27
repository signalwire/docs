#!/usr/bin/env node
/**
 * yarn gen:api: writes the API reference from the specs in config/api-specs.mjs.
 *
 *   docs/<docs>/<dir>/<folder>/**            a page per endpoint, webhook or Relay method
 *   api-docs/specs/<api>.json                each OpenAPI spec, for the guides and the Markdown exports
 *   api-docs/pages/<docs>/<dir>/<folder>.json  the operations of one folder (lib/openapi-gen.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import {APIS, folderOf, specFile} from '../../config/api-specs.mjs';
import {asyncapiPackages, openapiPackages} from './lib/ir.mjs';
import {runPlugin, writeSpecs} from './lib/openapi-gen.mjs';
import {writeRelayPages} from './lib/asyncapi-gen.mjs';
import {compareLabels, fromSite, readYaml, rmrf, writeJson} from './lib/util.mjs';

/** The API's pages: `id` is the doc id, `url` the path after /docs. */
export function pagesOf(api, spec) {
  const packages = (api.kind === 'openapi' ? openapiPackages : asyncapiPackages)(spec);
  const pages = [...packages.values()].flatMap(({endpoints}) =>
    endpoints.map((endpoint, i) => {
      const folder = folderOf(api, endpoint.source.tag ?? endpoint.source.channel, endpoint.kind === 'webhook');
      const id = `${api.dir}/${folder}/${endpoint.slug}`;
      const availability = endpoint.availability ?? (endpoint.deprecated ? 'deprecated' : api.availability?.[folder]);
      return {endpoint, folder, id, url: `/${api.docs === 'default' ? '' : `${api.docs}/`}${id}`, position: api.specOrder ? i + 1 : undefined, availability};
    }),
  );
  // Pages are listed by title. In a folder of several tags, tag by tag: its own, then as in `folders`.
  const order = Object.keys(api.folders);
  for (const inFolder of api.kind === 'openapi' ? Map.groupBy(pages, ({folder}) => folder).values() : []) {
    const tags = [...Map.groupBy(inFolder, ({endpoint}) => endpoint.source.tag).values()];
    if (tags.length === 1) continue;
    tags.sort(([a], [b]) => order.indexOf(a.endpoint.source.tag) - order.indexOf(b.endpoint.source.tag));
    const listed = tags.flatMap((tag) => tag.sort((a, b) => compareLabels(a.endpoint.label, b.endpoint.label)));
    listed.forEach((page, i) => (page.position = i + 1));
  }
  return pages;
}

function main() {
  rmrf(fromSite('api-docs'));
  for (const api of APIS) {
    const root = fromSite('docs', api.docs, api.dir);
    for (const entry of fs.existsSync(root) ? fs.readdirSync(root, {withFileTypes: true}) : []) {
      if (entry.isDirectory()) rmrf(path.join(root, entry.name));
    }
  }

  const openapiPages = [];
  const urls = new Set();
  for (const api of APIS) {
    const spec = readYaml(specFile(api));
    const pages = pagesOf(api, spec);
    for (const {url} of pages) {
      if (urls.has(url)) throw new Error(`[gen:api] two pages at ${url}`);
      urls.add(url);
    }
    if (api.kind === 'openapi') {
      writeSpecs(api, spec, pages);
      openapiPages.push(...pages.map(({id}) => `docs/${api.docs}/${id}.api.mdx`));
    } else writeRelayPages(api, spec, pages);
    const order = Object.values(api.folders);
    for (const {folder, endpoint} of pages.filter((page) => page.folder.includes('/'))) {
      const own = endpoint.kind === 'webhook' ? 'Webhooks' : endpoint.source.tag.split(': ').at(-1);
      const category = {label: api.labels?.[folder] ?? own, position: order.indexOf(folder)};
      writeJson(fromSite('docs', api.docs, api.dir, folder, '_category_.json'), category);
    }
    console.log(`[gen:api] ${api.name}: ${pages.length} pages`);
  }

  runPlugin(new Set(APIS.filter(({kind}) => kind === 'openapi').map(({docs}) => docs)));
  const missing = openapiPages.filter((file) => !fs.existsSync(fromSite(file)));
  if (missing.length) throw new Error(`[gen:api] openapi-docs did not write ${missing.join(', ')}`);
}

if (import.meta.filename === process.argv[1]) main();
