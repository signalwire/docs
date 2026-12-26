/**
 * A Fern `api:` entry as a sidebar tree. In its `layout:`
 *
 * - `- calls` is a package: a folder with its endpoints. `- calls: [...]` puts the listed items first.
 * - `- subpackage_<pkg>.<operationId>` is one endpoint, which its package then leaves out.
 * - `- section: T` has its `contents`, then the endpoints of its `referenced-packages`.
 * - `alphabetized: true` sorts the endpoints of a package by label. Listed items keep their order.
 * - Packages the layout doesn't mention follow, a folder each.
 *
 * The site takes the folder of a page from config/api-specs.mjs instead, so every URL is checked
 * against that table.
 */
import {APIS, folderOf, specFile} from '../../../config/api-specs.mjs';
import {asyncapiPackages, openapiPackages} from '../../api-reference/lib/ir.mjs';
import {compareLabels, kebabCase, readYaml} from '../../api-reference/lib/util.mjs';
import {joinUrl} from './util.mjs';

const ENDPOINT = /^subpackage_([^.]+)\.(.+)$/;

export function apiTree(entry, baseUrl, {collapsibleTop}) {
  const api = APIS.find(({name}) => name === entry['api-name']);
  const packages = (api.kind === 'openapi' ? openapiPackages : asyncapiPackages)(readYaml(specFile(api)));
  const pages = [];
  const placed = new Set(JSON.stringify(entry.layout).match(/subpackage_[^"]+/g));
  const used = new Set();

  const page = ({name}, endpoint, segments) => {
    const url = joinUrl(segments, endpoint.slug);
    const folder = folderOf(api, endpoint.source.tag ?? endpoint.source.channel, endpoint.kind === 'webhook');
    const native = joinUrl(api.docs === 'default' ? '' : api.docs, api.dir, folder, endpoint.slug);
    if (url !== native) throw new Error(`${api.name}: Fern has ${name} at ${url}, config/api-specs.mjs at ${native}`);
    pages.push({url});
    return {type: 'doc', url, label: endpoint.label};
  };

  const endpoints = (name, segments) => {
    // The Relay layouts name channels that their spec doesn't have.
    const pkg = packages.get(name) ?? {endpoints: []};
    used.add(name);
    const rest = pkg.endpoints.filter(({key}) => !placed.has(`subpackage_${name}.${key}`));
    if (entry.alphabetized) rest.sort((a, b) => compareLabels(a.label, b.label));
    return rest.map((endpoint) => page(pkg, endpoint, segments));
  };

  const packageFolder = (name, segments, listed = []) => {
    const inside = [...segments, kebabCase(name)];
    return {type: 'category', label: packages.get(name).displayName, collapsible: true, collapsed: true, items: [...items(listed, inside, 1), ...endpoints(name, inside)]};
  };

  const section = (item, segments, depth) => {
    const inside = item['skip-slug'] ? segments : [...segments, item.slug ?? kebabCase(item.section)];
    const content = [
      ...items(item.contents, inside, depth + 1),
      ...(item['referenced-packages'] ?? []).flatMap((name) => endpoints(name, inside)),
    ];
    const heading = depth === 0 && !collapsibleTop;
    const category = {type: 'category', label: item.section, collapsible: !heading, collapsed: !heading, availability: item.availability, items: content};
    return item.hidden ? [] : [category];
  };

  const items = (list, segments, depth) =>
    list.flatMap((item) => {
      if (item.section) return section(item, segments, depth);
      if (typeof item === 'object') return Object.entries(item).map(([name, listed]) => packageFolder(name, segments, listed));
      const [, name, key] = ENDPOINT.exec(item) ?? [];
      return key ? [page(packages.get(name), packages.get(name).endpoints.find((e) => e.key === key), segments)] : [packageFolder(item, segments)];
    });

  const tree = items(entry.layout, [baseUrl.replace('/docs', '')], 0);
  const others = [...packages.values()].filter((p) => !used.has(p.name) && p.endpoints.some((e) => !placed.has(`subpackage_${p.name}.${e.key}`)));
  if (entry.alphabetized) others.sort((a, b) => compareLabels(a.displayName, b.displayName));
  return {api, pages, items: [...tree, ...others.map(({name}) => packageFolder(name, [baseUrl.replace('/docs', '')]))]};
}
