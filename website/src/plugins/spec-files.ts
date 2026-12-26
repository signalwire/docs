/**
 * The raw API specs, published at
 * /docs/openapi/signalwire-rest-api.json and so on, and linked from the llms.txt indexes of the
 * pages they cover.
 *
 * provisioning/nginx redirects /docs/openapi.json and /docs/asyncapi.json to the main spec of each kind.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import type {Plugin} from '@docusaurus/types';
import {parse} from 'yaml';
import {fromRepo} from '../../config/paths';
import {API_SPECS} from '../../scripts/api-reference/lib/fern-nav.mjs';

export interface SpecFile {
  kind: 'OpenAPI' | 'AsyncAPI';
  title: string;
  /** Source, relative to the repo root. */
  source: string;
  /** Published path without the extension. */
  urlPath: string;
  /** Index scopes that link to it: each path, and everything below it when `deep`. */
  scopes: {path: string; deep?: boolean}[];
}

export const SPEC_FILES: SpecFile[] = [
  {
    kind: 'AsyncAPI',
    title: 'SignalWire Relay server',
    source: API_SPECS['relay-server'].spec,
    urlPath: '/docs/asyncapi/signalwire-relay-server',
    scopes: [{path: '/docs/apis'}, {path: '/docs/apis/relay'}, {path: '/docs/apis/relay/server', deep: true}],
  },
  {
    kind: 'AsyncAPI',
    title: 'SignalWire Relay client',
    source: API_SPECS['relay-client'].spec,
    urlPath: '/docs/asyncapi/signalwire-relay-client',
    scopes: [{path: '/docs/apis'}, {path: '/docs/apis/relay'}, {path: '/docs/apis/relay/client', deep: true}],
  },
  {
    kind: 'OpenAPI',
    title: 'SignalWire REST API',
    source: API_SPECS['signalwire-rest'].spec,
    urlPath: '/docs/openapi/signalwire-rest-api',
    scopes: [{path: '/docs/apis'}, {path: '/docs/apis/rest', deep: true}],
  },
  {
    kind: 'OpenAPI',
    title: 'Compatibility REST API',
    source: API_SPECS.compatibility.spec,
    urlPath: '/docs/openapi/compatibility-rest-api',
    scopes: [{path: '/docs/compatibility-api'}, {path: '/docs/compatibility-api/rest', deep: true}],
  },
];

/** The specs that describe the pages an index at `urlPath` lists. */
export const specsFor = (urlPath: string): SpecFile[] =>
  SPEC_FILES.filter((s) => s.scopes.some((c) => urlPath === c.path || (c.deep && urlPath.startsWith(`${c.path}/`))));

/** RFC 9727 catalog of the REST APIs, served at /docs/.well-known/api-catalog. */
const apiCatalog = (origin: string) => ({
  linkset: SPEC_FILES.filter((s) => s.kind === 'OpenAPI').map(({urlPath, scopes}) => {
    const reference = `${origin}${scopes.find((c) => c.deep)!.path}`;
    return {
      anchor: reference,
      'service-desc': [{href: `${origin}${urlPath}.yaml`, type: 'application/yaml'}],
      'service-doc': [{href: reference, type: 'text/html'}],
    };
  }),
});

/** Writes every spec as YAML (the file as it is) and JSON, and the catalog that lists them. */
export default function specFilesPlugin(): Plugin {
  return {
    name: 'signalwire-spec-files',
    async postBuild({outDir, siteConfig}) {
      const write = async (urlPath: string, content: string): Promise<void> => {
        const target = path.join(outDir, urlPath.slice(siteConfig.baseUrl.length));
        await fs.mkdir(path.dirname(target), {recursive: true});
        await fs.writeFile(target, content);
      };
      for (const {source, urlPath} of SPEC_FILES) {
        const yaml = await fs.readFile(fromRepo(source), 'utf8');
        await write(`${urlPath}.yaml`, yaml);
        await write(`${urlPath}.json`, JSON.stringify(parse(yaml, {maxAliasCount: -1})));
      }
      await write('/docs/.well-known/api-catalog', JSON.stringify(apiCatalog(siteConfig.url)));
    },
  };
}
