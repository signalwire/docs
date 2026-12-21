/**
 * OpenAPI pages through upstream docusaurus-plugin-openapi-docs.
 *
 * 1. prepareSpec(): copy the Fern spec to api-docs/specs/<api>.json, stamping
 *    every operation and webhook with `x-sw-slug` (its live URL without /docs)
 *    and `x-sw-source`. The page template (templates/api.mustache) writes them
 *    to `slug` and `fern_source` frontmatter.
 * 2. runPluginCli(): `docusaurus gen-api-docs <api> --plugin-id openapi`, which
 *    writes flat `<kebab(operationId)>.api.mdx` files (plus externalised JSON
 *    props) to api-docs/openapi-out/<api>/.
 * 3. placePages(): move each page and its JSON props to
 *    docs/api-reference/<api>/<live URL path below the API base>.api.mdx. The
 *    `id` frontmatter equals the last URL segment, so the doc id is
 *    api-reference/<api>/<url path>. Info and tag pages are dropped: Fern has no
 *    API landing or tag pages (the overview pages are ordinary MDX owned by
 *    content).
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {camelCase, fromSite, kebabCase, writeJson} from './util.mjs';

const require = createRequire(import.meta.url);

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

export const STAGING_SPECS = fromSite('api-docs/specs');
export const STAGING_OUT = fromSite('api-docs/openapi-out');

/**
 * Stamp each operation with its live URL and write the processed spec.
 * openapi-docs names pages after kebab(operationId) in one flat folder, so an
 * operationId used twice (the REST spec has two `create_token`s, in PubSub
 * Tokens and Project Tokens) gets a package suffix in the processed spec. Its
 * page is renamed back to the live slug in placePages().
 * @returns {Map<string, string>} endpoint uid -> openapi-docs page id
 */
export function prepareSpec({apiName, spec, specFile, pages}) {
  const byUid = new Map(pages.map((p) => [p.endpoint.uid, p]));
  const processed = structuredClone(spec);
  const ops = [];
  for (const [p, item] of Object.entries(processed.paths ?? {})) {
    for (const m of HTTP_METHODS) if (item[m]) ops.push([item[m], `${m.toUpperCase()} ${p}`]);
  }
  for (const [name, item] of Object.entries(processed.webhooks ?? {})) {
    for (const m of HTTP_METHODS) if (item[m]) ops.push([item[m], `webhook ${name}`]);
  }
  const idCount = new Map();
  for (const [op] of ops) idCount.set(kebabCase(op.operationId), (idCount.get(kebabCase(op.operationId)) ?? 0) + 1);
  const pageIds = new Map();
  for (const [op, where] of ops) {
    const uid = `${camelCase(op.tags[0])}.${op.operationId}`;
    const page = byUid.get(uid);
    if (!page) throw new Error(`${apiName}: no live URL for ${where} (${uid})`);
    op['x-sw-slug'] = page.url;
    op['x-sw-source'] = specFile;
    if (idCount.get(kebabCase(op.operationId)) > 1) op.operationId = `${op.operationId}__${camelCase(op.tags[0])}`;
    const pageId = kebabCase(op.operationId);
    if ([...pageIds.values()].includes(pageId)) throw new Error(`${apiName}: page id ${pageId} is still not unique`);
    pageIds.set(uid, pageId);
  }
  pruneUnreachableComponents(processed);
  writeJson(path.join(STAGING_SPECS, `${apiName}.json`), processed);
  return pageIds;
}

/**
 * Drop components no operation or webhook reaches. The REST spec imports the
 * whole SWML model (1144 schemas, with a 47-schema recursive cycle), and
 * openapi-docs dereferences every component before rendering. Unused recursive
 * SWML schemas alone blow past V8's maximum string length. Pages only show
 * what operations reference, so pruning changes no rendered output.
 */
function pruneUnreachableComponents(spec) {
  const refsIn = (node, out) => {
    if (Array.isArray(node)) for (const n of node) refsIn(n, out);
    else if (node && typeof node === 'object') {
      if (typeof node.$ref === 'string') out.push(node.$ref);
      for (const v of Object.values(node)) refsIn(v, out);
    }
    return out;
  };
  const seen = new Set();
  const todo = refsIn([spec.paths ?? {}, spec.webhooks ?? {}], []);
  while (todo.length) {
    const ref = todo.pop();
    if (seen.has(ref) || !ref.startsWith('#/components/')) continue;
    seen.add(ref);
    const target = ref
      .slice(2)
      .split('/')
      .map((p) => decodeURIComponent(p).replace(/~1/g, '/').replace(/~0/g, '~'))
      .reduce((n, k) => n?.[k], spec);
    if (target) refsIn(target, todo);
  }
  for (const [section, entries] of Object.entries(spec.components ?? {})) {
    if (section === 'securitySchemes') continue;
    for (const name of Object.keys(entries)) {
      const ref = `#/components/${section}/${name.replace(/~/g, '~0').replace(/\//g, '~1')}`;
      if (!seen.has(ref)) delete entries[name];
    }
  }
}

export function runPluginCli(apiNames) {
  fs.rmSync(STAGING_OUT, {recursive: true, force: true});
  const cli = path.join(path.dirname(require.resolve('@docusaurus/core/package.json')), 'bin/docusaurus.mjs');
  for (const apiName of apiNames) {
    const res = spawnSync(process.execPath, [cli, 'gen-api-docs', apiName, '--plugin-id', 'openapi'], {
      cwd: fromSite(),
      stdio: ['ignore', 'pipe', 'inherit'],
      encoding: 'utf8',
      env: {...process.env, FORCE_COLOR: '0'},
      maxBuffer: 64 * 1024 * 1024,
    });
    if (res.error) throw res.error;
    if (res.status !== 0) {
      process.stdout.write(res.stdout ?? '');
      throw new Error(`docusaurus gen-api-docs ${apiName} exited with ${res.status}`);
    }
    const created = (res.stdout.match(/Successfully created/g) ?? []).length;
    console.log(`[gen:api] openapi-docs wrote ${created} files for ${apiName}`);
  }
}

/**
 * openapi-docs writes `title`, `sidebar_label` and `description` as
 * double-quoted YAML after swapping `"` for `'`, and its regex misses the
 * second of two adjacent quotes (`""` becomes `'"`), which breaks the
 * frontmatter. Rewrite those three keys as JSON strings (valid YAML) from the
 * spec values, keeping the plugin's quote swap.
 */
function fixFrontMatterStrings(mdx, endpoint) {
  const end = mdx.indexOf('\n---', 4);
  const head = mdx.slice(0, end);
  const swap = (s) => s.replace(/"/g, "'");
  const values = {
    title: swap(endpoint.label),
    sidebar_label: swap(endpoint.label),
    description: swap(endpoint.description),
  };
  const fixed = head.replace(/^(title|sidebar_label|description): .*$/gm, (_, key) => `${key}: ${JSON.stringify(values[key])}`);
  return fixed + mdx.slice(end);
}

/**
 * Move the generated pages for one API into the docs tree.
 * @returns {Map<string, string>} endpoint key -> doc id
 */
export function placePages({apiName, apiNode, pages, pageIds, docsRoot}) {
  const srcDir = path.join(STAGING_OUT, apiName);
  const destRoot = path.join(docsRoot, apiName);
  const docIds = new Map();
  const files = fs.readdirSync(srcDir);
  for (const page of pages) {
    const id = page.endpoint.slug;
    const stagingId = pageIds.get(page.endpoint.uid);
    const src = path.join(srcDir, `${stagingId}.api.mdx`);
    if (!fs.existsSync(src)) throw new Error(`${apiName}: openapi-docs did not write ${path.relative(fromSite(), src)}`);
    const rel = page.url.slice(apiNode.baseUrl.length).replace(/^\//, '');
    const relDir = path.dirname(rel);
    const destDir = path.join(destRoot, relDir);
    fs.mkdirSync(destDir, {recursive: true});
    let mdx = fs.readFileSync(src, 'utf8');
    // Externalised JSON props are imported as "./<id>.<Prop>.json"; they move
    // with the page so the relative imports keep working.
    for (const f of files) {
      if (f.startsWith(`${stagingId}.`) && f.endsWith('.json')) {
        const renamed = id + f.slice(stagingId.length);
        fs.copyFileSync(path.join(srcDir, f), path.join(destDir, renamed));
        mdx = mdx.split(`./${f}`).join(`./${renamed}`);
      }
    }
    if (!new RegExp(`^id: ${stagingId}$`, 'm').test(mdx)) throw new Error(`${apiName}: unexpected id in ${src}`);
    mdx = mdx.replace(new RegExp(`^id: ${stagingId}$`, 'm'), `id: ${id}`);
    mdx = fixFrontMatterStrings(mdx, page.endpoint);
    mdx = mdx.replace(/\n{3,}/g, '\n\n');
    fs.writeFileSync(path.join(destDir, `${id}.api.mdx`), mdx, 'utf8');
    docIds.set(page.endpoint.uid, ['api-reference', apiName, relDir === '.' ? '' : relDir, id].filter(Boolean).join('/'));
  }
  return docIds;
}
