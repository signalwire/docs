/**
 * Applies a Fern `api:` node's `layout:` to the package model and computes the
 * live URL of every page, then turns the result into Docusaurus sidebar items.
 *
 * Fern layout semantics reproduced here (checked against the live sidebar and
 * sitemap):
 * - `- calls` places a package: a group titled from the package name, slug
 *   kebabCase(name), holding the package's endpoints.
 * - `- subpackage_<pkg>.<operationId>` places one endpoint; it is then left out
 *   of its package everywhere else.
 * - `- section: T` adds a group, slug `slug:` or kebabCase(T), none with
 *   `skip-slug: true`. Its `contents` come first, then the endpoints of each
 *   `referenced-packages` entry, inlined (no package group).
 * - `- calls: [ ... ]` places a package with extra layout: the listed items
 *   first, then the package's remaining endpoints.
 * - `alphabetized: true` sorts the endpoints a package contributes by label;
 *   explicit item lists keep their yml order.
 * - Packages the layout never mentions are appended at the end, each as its own
 *   group (sorted by title when alphabetized, else in spec order).
 */
import {compareLabels, kebabCase, urlJoin} from './util.mjs';

const ENDPOINT_REF = /^subpackage_([^.]+)\.(.+)$/;

/**
 * @returns {{tree: object[], pages: Array<{url: string, endpoint: object, pkg: object, breadcrumbs: string[]}>, warnings: string[]}}
 */
export function resolveLayout(packages, apiNode) {
  const alphabetized = Boolean(apiNode.node.alphabetized);
  const warnings = [];
  const pages = [];
  const usedPackages = new Set();

  // Endpoints placed one by one are removed from their package's own list.
  const placed = new Set();
  (function scan(items) {
    for (const item of items ?? []) {
      if (typeof item === 'string') {
        const m = item.match(ENDPOINT_REF);
        if (m) placed.add(`${m[1]}.${m[2]}`);
      } else if (item && typeof item === 'object') {
        if (item.section !== undefined) scan(item.contents);
        else for (const v of Object.values(item)) if (Array.isArray(v)) scan(v);
      }
    }
  })(apiNode.node.layout);

  const remaining = (pkg) => {
    const eps = pkg.endpoints.filter((e) => !placed.has(`${pkg.name}.${e.key}`));
    return alphabetized ? [...eps].sort((a, b) => compareLabels(a.label, b.label)) : eps;
  };

  const pageNode = (pkg, endpoint, prefix, crumbs) => {
    const url = urlJoin(apiNode.baseUrl, prefix, endpoint.slug);
    pages.push({url, endpoint, pkg, breadcrumbs: crumbs});
    return {type: 'page', url, endpoint, pkg};
  };

  const lookup = (name, where) => {
    const pkg = packages.get(name);
    if (!pkg) warnings.push(`${apiNode.apiName}: layout references unknown package "${name}" (${where})`);
    return pkg;
  };

  const packageNode = (pkg, prefix, crumbs, extraItems) => {
    usedPackages.add(pkg.name);
    const pkgPrefix = urlJoin(prefix, kebabCase(pkg.name));
    const title = pkg.displayName;
    const children = [
      ...(extraItems ? walk(extraItems, pkgPrefix, [...crumbs, title]) : []),
      ...remaining(pkg).map((e) => pageNode(pkg, e, pkgPrefix, [...crumbs, title])),
    ];
    return {type: 'package', title, pkg, children};
  };

  function walk(items, prefix, crumbs) {
    const out = [];
    for (const item of items ?? []) {
      if (typeof item === 'string') {
        const m = item.match(ENDPOINT_REF);
        if (m) {
          const pkg = lookup(m[1], item);
          const endpoint = pkg?.endpoints.find((e) => e.key === m[2]);
          if (!endpoint) {
            warnings.push(`${apiNode.apiName}: layout references unknown endpoint "${item}"`);
            continue;
          }
          out.push(pageNode(pkg, endpoint, prefix, crumbs));
        } else {
          const pkg = lookup(item, 'package');
          if (pkg) out.push(packageNode(pkg, prefix, crumbs));
        }
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      if (item.section !== undefined) {
        const title = item.section;
        const seg = item['skip-slug'] ? '' : item.slug ?? kebabCase(title);
        const secPrefix = urlJoin(prefix, seg);
        const secCrumbs = [...crumbs, title];
        const children = walk(item.contents, secPrefix, secCrumbs);
        for (const name of item['referenced-packages'] ?? []) {
          const pkg = lookup(name, `section "${title}"`);
          if (!pkg) continue;
          usedPackages.add(pkg.name);
          children.push(...remaining(pkg).map((e) => pageNode(pkg, e, secPrefix, secCrumbs)));
        }
        out.push({
          type: 'section',
          title,
          hidden: Boolean(item.hidden),
          availability: item.availability,
          collapsed: item.collapsed,
          children,
        });
        continue;
      }
      const keys = Object.keys(item);
      if (keys.length === 1 && Array.isArray(item[keys[0]])) {
        const pkg = lookup(keys[0], 'package with layout');
        if (pkg) out.push(packageNode(pkg, prefix, crumbs, item[keys[0]]));
        continue;
      }
      warnings.push(`${apiNode.apiName}: unsupported layout item ${JSON.stringify(item).slice(0, 120)}`);
    }
    return out;
  }

  const tree = walk(apiNode.node.layout, '', []);

  // Fern shows a section's `availability` on every page under it, unless the
  // endpoint sets its own (x-fern-availability, or `deprecated`).
  const pageAvailability = new Map();
  (function inherit(nodes, inherited) {
    for (const node of nodes) {
      if (node.type === 'page') {
        const own = node.endpoint.availability ?? (node.endpoint.deprecated ? 'deprecated' : undefined);
        if (own ?? inherited) pageAvailability.set(node.url, own ?? inherited);
      } else {
        inherit(node.children, node.availability ?? inherited);
      }
    }
  })(tree);
  for (const page of pages) page.availability = pageAvailability.get(page.url);

  let leftovers = [...packages.values()].filter((p) => !usedPackages.has(p.name) && remaining(p).length > 0);
  if (alphabetized) leftovers = leftovers.sort((a, b) => compareLabels(a.displayName, b.displayName));
  for (const pkg of leftovers) tree.push(packageNode(pkg, '', []));

  return {tree, pages, warnings};
}

/**
 * Docusaurus sidebar items for a resolved layout (format: MIGRATION.md
 * "API reference splice"). Top-level sections are headings (non-collapsible)
 * like Fern renders them, except inside tab variants (Relay), where Fern makes
 * every group collapsible.
 */
export function toSidebarItems(tree, {docIdFor, apiName, topLevelCollapsible}) {
  const conv = (node, depth) => {
    if (node.type === 'page') {
      const customProps = {fernKind: 'page', method: node.endpoint.method};
      if (node.endpoint.kind === 'webhook') customProps.apiKind = 'webhook';
      if (node.endpoint.kind === 'channel') customProps.apiKind = 'channel';
      if (node.endpoint.deprecated) customProps.availability = 'deprecated';
      return {type: 'doc', id: docIdFor(node), label: node.endpoint.label, customProps};
    }
    const items = node.children.map((c) => conv(c, depth + 1));
    const heading = node.type === 'section' && depth === 0 && !topLevelCollapsible;
    const customProps = {fernKind: node.type === 'section' ? 'section' : 'folder', apiName};
    if (node.hidden) customProps.hidden = true;
    if (node.availability) customProps.availability = node.availability;
    const collapsed = heading ? false : node.collapsed === undefined ? true : Boolean(node.collapsed);
    return {
      type: 'category',
      label: node.title,
      collapsible: !heading,
      collapsed,
      items,
      customProps,
    };
  };
  return tree.map((n) => conv(n, 0));
}
