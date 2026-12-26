/**
 * Fern's navigation (fern/docs.yml, fern/products/**.yml) as pages with URLs and sidebar trees.
 *
 *   base     = product slug ("" for the "/" product) + version slug (the first version has none)
 *   page URL = base + the page's front matter `slug`, which replaces every other segment, or else
 *              base + tab + variant + section/folder segments + the slugified nav title. A segment is
 *              the node's `slug` or slugified title; `skip-slug: true` drops it.
 *
 * Folders (`folder:`) list pages with a `position` first, then the rest by front matter `title`. A
 * subfolder's index.mdx is its landing page. A page's label is its `sidebar-title`, else the nav's
 * `page:`, else its `title`. A section or folder directly in a tab is a fixed heading, unless the yml
 * has `collapsed:`. Deeper ones start collapsed.
 */
import fs from 'node:fs';
import path from 'node:path';
import {compareTitles, dirTitle, joinUrl, readFrontmatter, readYaml, repoRel, slugify} from './util.mjs';
import {apiTree} from './api-layout.mjs';

const VARIANT_SIDEBARS = {'server-sdks': (_tab, variant) => variant, apis: (tab, variant) => `${tab}-${variant}`};
/** Sidebars share one namespace in the default docs instance. */
const TAB_SIDEBARS = {swml: (tab) => `swml-${tab}`, 'compatibility-api': (tab) => (tab === 'cxml' ? 'cxml' : 'compatibility-rest')};

const stem = (file) => path.basename(file).replace(/\.mdx?$/, '');

function pageLabel(file) {
  const fm = readFrontmatter(file);
  return String(fm['sidebar-title'] ?? fm.title ?? dirTitle(stem(file)));
}

export class FernNav {
  constructor(fernDir) {
    this.fernDir = fernDir;
    /** source file -> {source, url, label, title, sidebar, hidden} */
    this.pages = new Map();
    this.urls = new Map();
    /** {name, version, items} */
    this.sidebars = [];
    this.apis = [];
    /** URL of a product, version or tab without a page -> the page Fern sends it to */
    this.roots = {};
    this.products = readYaml(path.join(fernDir, 'docs.yml')).products.map((p) => this.product(p));
    for (const url of Object.keys(this.roots)) if (this.urls.has(url)) delete this.roots[url];
  }

  icon(icon, dir) {
    if (!icon || !/[./]svg$|^\.{1,2}\//.test(icon)) return icon;
    return '/' + path.relative(this.fernDir, path.resolve(dir, icon)).split(path.sep).join('/');
  }

  product(p) {
    const slug = p.slug === '/' ? '' : p.slug;
    const product = {label: p['display-name'], path: slug, icon: this.icon(p.icon, this.fernDir), subtitle: p.subtitle};
    if (!p.versions) return {...product, ...this.navigation(p.path, {product: slug, base: [slug]})};
    const versions = p.versions.map((v, i) => ({
      name: i ? v.slug : 'current',
      label: v['display-name'],
      slug: v.slug,
      availability: v.availability,
      ...this.navigation(v.path, {product: slug, version: i ? v.slug : undefined, base: i ? [slug, v.slug] : [slug]}),
    }));
    return {...product, versions};
  }

  navigation(ymlPath, scope) {
    const file = path.join(this.fernDir, ymlPath);
    const {navigation, tabs: defs} = readYaml(file);
    const ctx = {...scope, dir: path.dirname(file), depth: 0};
    const sidebar = (name, layout, segments) => {
      const entry = {name, product: scope.product, version: scope.version, items: []};
      this.sidebars.push(entry);
      entry.items = this.items(layout, {...ctx, segments, sidebar: name});
      return {sidebar: name, first: firstUrl(entry.items)};
    };
    const root = joinUrl(scope.base);
    if (!defs) {
      const {sidebar: name, first} = sidebar(scope.product, navigation, scope.base);
      this.roots[root] ??= first;
      return {sidebar: name};
    }
    const tabs = navigation.map(({tab: key, layout, variants}) => {
      const def = defs[key];
      const tab = {label: def['display-name'], icon: this.icon(def.icon, ctx.dir)};
      if (def.href) return {...tab, to: def.href.replace(/^\/docs\/?/, '/')};
      const segments = def['skip-slug'] ? scope.base : [...scope.base, def.slug ?? slugify(tab.label)];
      let first;
      if (variants) {
        const ordered = [...variants].sort((a, b) => Number(b.default ?? false) - Number(a.default ?? false));
        tab.variants = ordered.map((v) => {
          const id = slugify(v.title);
          const built = sidebar(VARIANT_SIDEBARS[scope.product](key, id), v.layout, [...segments, id]);
          first ??= built.first;
          return {label: v.title, icon: this.icon(v.icon, ctx.dir), sidebar: built.sidebar};
        });
      } else {
        const built = sidebar(TAB_SIDEBARS[scope.product]?.(key) ?? key, layout, segments);
        first = built.first;
        tab.sidebar = built.sidebar;
      }
      this.roots[root] ??= first;
      this.roots[joinUrl(segments)] ??= first;
      return tab;
    });
    return {tabs};
  }

  items(list, ctx) {
    return list.flatMap((item) => {
      if (item.page) return this.page(path.resolve(ctx.dir, item.path), {...ctx, label: item.page, icon: item.icon});
      if (item.section) return this.section(item, ctx);
      if (item.folder) return this.folder(path.resolve(ctx.dir, item.folder), item, ctx);
      if (item.changelog) {
        this.changelog = {dir: path.resolve(ctx.dir, item.changelog), url: joinUrl(ctx.segments, slugify(item.title))};
        return {type: 'link', label: item.title, url: this.changelog.url, icon: item.icon};
      }
      if (item.api) return this.api(item, ctx);
      throw new Error(`unknown nav entry ${JSON.stringify(item)} in ${ctx.dir}`);
    });
  }

  page(source, {label = pageLabel(source), base, segments, sidebar, version, icon}) {
    const fm = readFrontmatter(source);
    const url = fm.slug ? joinUrl(base, fm.slug) : joinUrl(segments, slugify(label));
    if (this.urls.has(url) || this.pages.has(source)) throw new Error(`${repoRel(source)}: ${url} is listed twice`);
    const page = {source, url, title: String(fm.title), label: String(fm['sidebar-title'] ?? label), sidebar, version, icon, hidden: fm.hidden === true};
    this.pages.set(source, page);
    this.urls.set(url, page);
    return page.hidden ? [] : [{type: 'doc', url, label: page.label}];
  }

  section(item, ctx) {
    return this.category({
      label: item.section,
      ...collapsing(item, ctx.depth),
      icon: this.icon(item.icon, ctx.dir),
      items: this.items(item.contents, {
        ...ctx,
        depth: ctx.depth + 1,
        segments: item['skip-slug'] ? ctx.segments : [...ctx.segments, item.slug ?? slugify(item.section)],
      }),
    });
  }

  category(category) {
    if (category.items.length) return [{type: 'category', ...category}];
    return category.url ? [{type: 'doc', url: category.url, label: category.label}] : [];
  }

  folder(dir, item, ctx) {
    const index = path.join(dir, 'index.mdx');
    const hasIndex = fs.existsSync(index);
    const label = item.title ?? (hasIndex ? pageLabel(index) : dirTitle(path.basename(dir)));
    const inside = {...ctx, depth: ctx.depth + 1, segments: [...ctx.segments, slugify(label)]};
    const url = hasIndex ? this.page(index, {...inside, label})[0]?.url : undefined;
    const entries = fs
      .readdirSync(dir, {withFileTypes: true})
      .filter((e) => e.isDirectory() || (/\.mdx?$/.test(e.name) && e.name !== 'index.mdx'))
      .map((e) => {
        const file = path.join(dir, e.name);
        const page = e.isDirectory() ? path.join(file, 'index.mdx') : file;
        const fm = fs.existsSync(page) ? readFrontmatter(page) : {title: dirTitle(e.name)};
        return {file, isDir: e.isDirectory(), title: String(fm.title), position: fm.position ?? Infinity};
      })
      .sort((a, b) => (a.position === b.position ? compareTitles(a.title, b.title) || compareTitles(a.file, b.file) : a.position - b.position));
    return this.category({
      label,
      ...collapsing(item, ctx.depth),
      icon: this.icon(item.icon, ctx.dir),
      url,
      items: entries.flatMap(({file, isDir}) => (isDir ? this.folder(file, {}, inside) : this.page(file, {...inside, icon: undefined}))),
    });
  }

  api(item, ctx) {
    const {api, items, pages} = apiTree(item, joinUrl(ctx.segments), {collapsibleTop: ctx.sidebar.startsWith('relay-')});
    this.apis.push({api, pages});
    for (const {url} of pages) this.urls.set(url, {url});
    return item.flattened ? items : [{type: 'category', label: item.api, collapsible: false, collapsed: false, items}];
  }
}

function collapsing({collapsed}, depth) {
  if (collapsed !== undefined) return {collapsible: true, collapsed};
  return depth ? {collapsible: true, collapsed: true} : {collapsible: false, collapsed: false};
}

export function firstUrl(items) {
  for (const item of items) {
    const url = item.url ?? firstUrl(item.items);
    if (url) return url;
  }
  return undefined;
}
