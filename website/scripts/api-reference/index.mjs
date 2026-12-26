#!/usr/bin/env node
/**
 * yarn gen:api: writes the API reference from fern/apis/**.
 *
 *   docs/api-reference/<api>/**         a page per endpoint, webhook or Relay method, at its live `slug`
 *   generated/api-sidebars/<api>.json   the sidebar items of each Fern `api:` node
 *   api-docs/**                         the OpenAPI specs the pages are made from (lib/openapi-gen.mjs)
 *
 * See migration/notes/api-reference.md for how Fern URLs are derived.
 */
import fs from 'node:fs';
import {API_SPECS, findApiNodes} from './lib/fern-nav.mjs';
import {asyncapiPackages, openapiPackages} from './lib/ir.mjs';
import {resolveLayout, toSidebarItems} from './lib/layout.mjs';
import {runPlugin, writeSpecs} from './lib/openapi-gen.mjs';
import {writeRelayPages} from './lib/asyncapi-gen.mjs';
import {fromRepo, fromSite, readYaml, rmrf, writeJson} from './lib/util.mjs';

for (const dir of ['docs/api-reference', 'generated/api-sidebars', 'api-docs']) rmrf(fromSite(dir));

const urls = [];
const restPages = [];
for (const apiNode of findApiNodes()) {
  const {apiName} = apiNode;
  const {kind, spec: specFile} = API_SPECS[apiName] ?? {};
  if (!kind) throw new Error(`Unknown api-name "${apiName}" in ${apiNode.navFile}`);
  const openapi = kind === 'openapi';
  const spec = readYaml(fromRepo(specFile));
  const {tree, pages, warnings} = resolveLayout(openapi ? openapiPackages(spec) : asyncapiPackages(spec), apiNode);
  for (const warning of warnings) console.warn(`[gen:api] note: ${warning}`);

  const docIds = (openapi ? writeSpecs : writeRelayPages)({apiNode, spec, specFile, pages});
  if (openapi) restPages.push(...docIds.values());
  urls.push(...pages.map((page) => page.url));
  const items = toSidebarItems(tree, {
    apiName,
    docIdFor: (node) => docIds.get(node.endpoint.uid),
    topLevelCollapsible: Boolean(apiNode.variant),
  });
  writeJson(fromSite(`generated/api-sidebars/${apiName}.json`), items);
  console.log(`[gen:api] ${apiName}: ${pages.length} pages under /docs${apiNode.baseUrl}`);
}

const duplicates = urls.filter((url, i) => urls.indexOf(url) !== i);
if (duplicates.length) throw new Error(`[gen:api] two pages at ${duplicates.join(', ')}`);

runPlugin();
const missing = restPages.filter((docId) => !fs.existsSync(fromSite(`docs/${docId}.api.mdx`)));
if (missing.length) throw new Error(`[gen:api] openapi-docs did not write ${missing.join(', ')}`);
