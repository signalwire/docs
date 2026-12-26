/**
 * REST pages, written by docusaurus-plugin-openapi-docs.
 *
 * A spec is completed (live URL, availability, descriptions) and written twice:
 *   api-docs/specs/<api>.json                   the whole API, for the guides and the Markdown exports
 *   api-docs/api-reference/<api>/<folder>.json  the operations of docs/api-reference/<api>/<folder>
 * The plugin names a page after its operationId and writes all pages of a spec to one folder, so a
 * spec per folder gives every page its place. config/openapi.ts has the plugin's options.
 */
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {shareTypeDescriptions, simplifyTypes} from './descriptions.mjs';
import {fromSite, writeJson} from './util.mjs';

const require = createRequire(import.meta.url);

/** The path item an endpoint belongs to: `paths['/api/x']` or `webhooks.name`. */
const locate = ({path: url, webhook}) => (webhook ? ['webhooks', webhook] : ['paths', url]);

/** The spec with only these pages' operations and the components they use. */
function specFor(spec, pages) {
  const part = {...spec, paths: {}, webhooks: {}};
  for (const {endpoint} of pages) {
    const [section, key] = locate(endpoint.source);
    const {parameters, [endpoint.method]: operation} = spec[section][key];
    part[section][key] = {...part[section][key], parameters, [endpoint.method]: operation};
  }
  return {...part, components: usedComponents(part)};
}

/**
 * The plugin dereferences every component before it renders. The REST spec has the whole SWML model,
 * and its unused recursive schemas alone go past V8's maximum string length.
 */
function usedComponents({components, paths, webhooks}) {
  const used = {securitySchemes: components.securitySchemes};
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.$ref === 'string') {
      const [section, name] = node.$ref.replace('#/components/', '').split('/');
      if (!used[section]?.[name]) {
        (used[section] ??= {})[name] = components[section][name];
        visit(components[section][name]);
      }
    }
    Object.values(node).forEach(visit);
  };
  visit([paths, webhooks]);
  return used;
}

/**
 * The specs of one API.
 * @returns {{docIds: Map<string, string>, files: Record<string, object>}} endpoint uid -> doc id, and
 *   the specs by file
 */
export function apiSpecs({apiNode, spec, specFile, pages}) {
  const {apiName, baseUrl} = apiNode;
  const full = structuredClone(spec);
  const docIds = new Map();
  const folders = new Map();
  for (const page of pages) {
    const {uid, source, method, description} = page.endpoint;
    const [section, key] = locate(source);
    Object.assign(full[section][key][method], {
      'x-sw-slug': page.url,
      'x-sw-source': specFile,
      'x-sw-availability': page.availability,
      // Quoted for the page's front matter: the plugin's own quoting breaks on `""`.
      'x-sw-description': JSON.stringify(description),
    });
    const docId = path.posix.join('api-reference', apiName, path.posix.relative(baseUrl, page.url));
    docIds.set(uid, docId);
    const folder = path.posix.dirname(docId);
    folders.set(folder, [...(folders.get(folder) ?? []), page]);
  }
  full.components = usedComponents(full);
  shareTypeDescriptions(full);
  const files = {[`api-docs/specs/${apiName}.json`]: full};
  const drawn = structuredClone(full);
  simplifyTypes(drawn);
  for (const [folder, folderPages] of folders) files[`api-docs/${folder}.json`] = specFor(drawn, folderPages);
  return {docIds, files};
}

export function writeSpecs(api) {
  const {docIds, files} = apiSpecs(api);
  for (const [file, spec] of Object.entries(files)) writeJson(fromSite(file), spec);
  return docIds;
}

/** Runs the plugin for every folder. It logs a page it cannot write and goes on, so callers check the files. */
export function runPlugin() {
  const cli = path.join(path.dirname(require.resolve('@docusaurus/core/package.json')), 'bin/docusaurus.mjs');
  const {status, stdout, stderr} = spawnSync(process.execPath, [cli, 'gen-api-docs', 'all', '--plugin-id', 'openapi'], {
    cwd: fromSite(),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (status !== 0) throw new Error(`gen-api-docs exited with ${status}\n${stdout}${stderr}`);
  process.stderr.write(stderr);
}
