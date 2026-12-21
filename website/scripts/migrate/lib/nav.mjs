/**
 * Fern navigation -> page URLs, Docusaurus sidebars and nav.json.
 *
 * Reimplements how Fern resolves URLs from fern/docs.yml and
 * fern/products/**.yml (see website/migration/notes/content.md, "URL resolution"):
 *
 *   base     = /docs + product slug ("" for the "/" product)
 *              + version slug (only for non-default versions; Fern's first
 *                version is the default and is served unversioned)
 *   page URL = base + frontmatter `slug`, when the page has one. A frontmatter
 *              slug is absolute within its product/version: it replaces every
 *              tab/section/folder segment (the comment on the Platform tab in
 *              fern/products/platform/platform.yml describes this).
 *            = otherwise base + tab segment + variant segment + section/folder
 *              segments + (nav `slug` or slugified nav title). Each segment is
 *              the node's `slug`, or its slugified title, and is dropped when
 *              the node has `skip-slug: true`.
 *
 * Folder expansion (Fern `folder:`) follows what the live site renders:
 *   - entries are the folder's .mdx files and subdirectories; a subdirectory's
 *     index.mdx is that subfolder's landing page (category link);
 *   - entries with a frontmatter `position` come first, ascending; everything
 *     else follows, ordered by frontmatter `title` (not the sidebar label),
 *     case-insensitively; position ties break the same way;
 *   - labels come from frontmatter (`sidebar-title`, then `title`) because
 *     docs.yml sets `folder-title-source: frontmatter`; a subdirectory without
 *     index.mdx is titled from its name.
 *   - an explicit nav `page:` label is used unless the page sets `sidebar-title`,
 *     which wins (what the live site shows, e.g. "Click-to-Call", "Users").
 *   - a top-level folder or section (directly in a tab/variant layout) renders
 *     as a fixed heading unless the yml gives `collapsed:`; nested ones are
 *     collapsible and start collapsed unless the yml says `collapsed: false`.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  FERN_DIR,
  OUT,
  compareTitles,
  dirTitle,
  joinUrl,
  readFrontmatter,
  readYaml,
  repoRel,
  slugify,
  urlToDocId,
} from './util.mjs';

const isMdx = (name) => name.endsWith('.mdx') || name.endsWith('.md');

/** Normalise a Fern icon reference: FA strings verbatim, file paths -> site path under /assets. */
export function normaliseIcon(icon, baseDir) {
  if (!icon) return undefined;
  if (/^(\.{0,2}\/|assets\/)/.test(icon) || /\.(svg|png|jpe?g|webp)$/i.test(icon)) {
    const abs = path.resolve(baseDir, icon);
    const rel = path.relative(FERN_DIR, abs).split(path.sep).join('/');
    return '/' + rel; // e.g. /assets/icons/swml.svg (served from static/assets, relative to baseUrl)
  }
  return icon;
}

function pageTitle(fm, file) {
  return String(fm['sidebar-title'] ?? fm.title ?? dirTitle(path.basename(file).replace(/\.mdx?$/, '')));
}

/** Fern orders folder entries by the frontmatter `title`, not the sidebar label. */
function sortTitle(fm, file) {
  return String(fm.title ?? fm['sidebar-title'] ?? dirTitle(path.basename(file).replace(/\.mdx?$/, '')));
}

function cleanCustomProps(props) {
  const out = {};
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) out[k] = v;
  return Object.keys(out).length ? out : undefined;
}

export class NavResolver {
  constructor({log, liveUrls}) {
    this.log = log;
    this.liveUrls = liveUrls;
    this.docsYml = readYaml(path.join(FERN_DIR, 'docs.yml'));
    /** source abs path -> page record */
    this.pages = new Map();
    /** url -> source abs path */
    this.urlOwners = new Map();
    /** sidebar id -> items */
    this.sidebars = {};
    /** sidebar id -> location */
    this.sidebarLocations = {};
    /** api nodes met while walking: {apiName, title, href, sidebarId, spliced} */
    this.apiNodes = [];
    this.changelogNodes = [];
    this.products = [];
    /** URL of a product/version/tab root that is not a page -> where Fern sends it (first page) */
    this.rootHrefs = {};
  }

  run() {
    for (const product of this.docsYml.products) this.walkProduct(product);
    return this;
  }

  // ---------------------------------------------------------------- products

  walkProduct(p) {
    const productSlug = p.slug === '/' ? '' : String(p.slug).replace(/^\/|\/$/g, '');
    const id = productSlug === '' ? 'home' : productSlug;
    const product = {
      id,
      displayName: p['display-name'],
      slug: productSlug,
      icon: normaliseIcon(p.icon, FERN_DIR),
      subtitle: p.subtitle,
      href: undefined,
      hidden: id === 'home' ? true : undefined,
    };
    if (p.versions?.length) {
      product.versions = p.versions.map((v, i) => {
        const isDefault = i === 0;
        const versionSlug = String(v.slug ?? slugify(v['display-name']));
        const base = isDefault ? [productSlug] : [productSlug, versionSlug];
        const ctx = {
          productId: id,
          versionId: versionSlug,
          sidebarPrefix: isDefault ? id : `${id}-${versionSlug}`,
          base,
          ymlPath: path.join(FERN_DIR, v.path),
        };
        const version = {
          id: versionSlug,
          displayName: v['display-name'],
          slug: joinUrl(base),
          availability: v.availability,
          default: isDefault,
          href: undefined,
        };
        Object.assign(version, this.walkYml(ctx));
        version.href = firstHref(version);
        return version;
      });
      product.href = product.versions[0].href;
    } else {
      const ctx = {
        productId: id,
        versionId: undefined,
        sidebarPrefix: id,
        base: [productSlug],
        ymlPath: path.join(FERN_DIR, p.path),
      };
      Object.assign(product, this.walkYml(ctx));
      product.href = firstHref(product, {preferOwnTabs: true}) ?? joinUrl(productSlug);
    }
    this.products.push(product);
  }

  /** Walk one product/version yml. Returns {tabs} or {sidebarId}. */
  walkYml(ctx) {
    const yml = readYaml(ctx.ymlPath);
    const ymlDir = path.dirname(ctx.ymlPath);
    ctx.ymlDir = ymlDir;
    const nav = yml.navigation ?? [];
    const usesTabs = yml.tabs && nav.some((n) => n && typeof n === 'object' && 'tab' in n);
    if (!usesTabs) {
      const sidebarId = ctx.sidebarPrefix;
      this.sidebarLocations[sidebarId] = {product: ctx.productId, version: ctx.versionId};
      this.sidebars[sidebarId] = this.walkItems(nav, {...ctx, sidebarId, segments: [...ctx.base], slugSegments: [...ctx.base], depth: 0});
      return {sidebarId};
    }
    const tabs = [];
    for (const entry of nav) {
      const key = entry.tab;
      const def = yml.tabs[key] ?? {};
      const tab = {
        id: key,
        displayName: def['display-name'] ?? key,
        icon: normaliseIcon(def.icon, ymlDir),
        href: undefined,
      };
      if (def['skip-slug']) tab.skipSlug = true;
      const tabSegments = def['skip-slug'] ? [...ctx.base] : [...ctx.base, def.slug ?? slugify(tab.displayName)];
      // Same path with every slug kept, skip-slug or not: Fern names section llms.txt indexes after it.
      const tabSlugSegments = [...ctx.base, def.slug ?? slugify(tab.displayName)];
      if (def.href || (!entry.layout && !entry.variants)) {
        // Link-only tab (Fern `href`), e.g. Home's Platform tab or v4's Click-to-Call.
        tab.href = def.href;
        tab.isLink = true;
        if (!def.href) this.log.warn('nav', `tab "${key}" in ${repoRel(ctx.ymlPath)} has no layout and no href`);
        tabs.push(tab);
        continue;
      }
      if (entry.variants) {
        tab.variants = entry.variants.map((v, i) => {
          const vid = slugify(v.title);
          const sidebarId = `${ctx.sidebarPrefix}-${key}-${vid}`;
          this.sidebarLocations[sidebarId] = {product: ctx.productId, version: ctx.versionId, tab: key, variant: vid};
          const segments = v['skip-slug'] ? tabSegments : [...tabSegments, v.slug ?? vid];
          const slugSegments = [...tabSlugSegments, v.slug ?? vid];
          this.sidebars[sidebarId] = this.walkItems(v.layout ?? [], {...ctx, sidebarId, segments, slugSegments, depth: 0});
          return {
            id: vid,
            displayName: v.title,
            icon: normaliseIcon(v.icon, ymlDir),
            default: false,
            _explicitDefault: v.default === true,
            _index: i,
            href: firstItemHref(this.sidebars[sidebarId]),
            sidebarId,
          };
        });
        const def0 = tab.variants.find((v) => v._explicitDefault) ?? tab.variants[0];
        for (const v of tab.variants) {
          v.default = v === def0;
          delete v._explicitDefault;
          delete v._index;
        }
        tab.href = def0.href;
      } else {
        const sidebarId = `${ctx.sidebarPrefix}-${key}`;
        this.sidebarLocations[sidebarId] = {product: ctx.productId, version: ctx.versionId, tab: key};
        this.sidebars[sidebarId] = this.walkItems(entry.layout, {...ctx, sidebarId, segments: tabSegments, slugSegments: tabSlugSegments, depth: 0});
        tab.sidebarId = sidebarId;
        tab.href = firstItemHref(this.sidebars[sidebarId]);
      }
      if (!def['skip-slug'] && tab.href) this.rootHrefs[joinUrl(tabSegments)] ??= tab.href;
      tabs.push(tab);
    }
    // Strip undefined keys from location records.
    for (const loc of Object.values(this.sidebarLocations)) for (const k of Object.keys(loc)) if (loc[k] === undefined) delete loc[k];
    return {tabs};
  }

  // ------------------------------------------------------------------- items

  walkItems(items, ctx) {
    const out = [];
    for (const item of items ?? []) {
      const res = this.walkItem(item, ctx);
      if (Array.isArray(res)) out.push(...res);
      else if (res) out.push(res);
    }
    return out;
  }

  walkItem(item, ctx) {
    if (typeof item !== 'object' || item === null) {
      this.log.warn('nav', `unsupported nav entry ${JSON.stringify(item)} in ${repoRel(ctx.ymlPath)}`);
      return null;
    }
    if ('page' in item) return this.pageItem(item, ctx);
    if ('link' in item) return this.linkItem(item, ctx);
    if ('section' in item) return this.sectionItem(item, ctx);
    if ('folder' in item) return this.folderItem(item, ctx);
    if ('changelog' in item) return this.changelogItem(item, ctx);
    if ('api' in item) return this.apiItem(item, ctx);
    this.log.warn('nav', `unknown nav node ${JSON.stringify(Object.keys(item))} in ${repoRel(ctx.ymlPath)}`);
    return null;
  }

  /** Register a page and return its sidebar item (doc on first sight, link afterwards). */
  registerPage(abs, {label, navSlug, segments, ctx, icon, hidden, availability}) {
    if (!fs.existsSync(abs)) {
      this.log.warn('missing-page', `nav references missing file ${repoRel(abs)}`);
      return null;
    }
    const fm = readFrontmatter(abs);
    let url;
    if (fm.slug !== undefined && fm.slug !== null && String(fm.slug).trim() !== '') {
      url = joinUrl(ctx.base, String(fm.slug).trim());
    } else {
      url = joinUrl(segments, navSlug ?? slugify(label ?? pageTitle(fm, abs)));
    }
    // Live Fern: a frontmatter `sidebar-title` beats the nav entry's `page:` label,
    // which beats the frontmatter `title`.
    const finalLabel = fm['sidebar-title'] != null ? String(fm['sidebar-title']) : (label ?? pageTitle(fm, abs));
    const isHidden = hidden === true || fm.hidden === true;
    const avail = availability ?? fm.availability;
    const customProps = cleanCustomProps({
      icon: icon ? normaliseIcon(icon, ctx.ymlDir) : undefined,
      availability: avail,
      hidden: isHidden || undefined,
      fernKind: 'page',
    });

    const existing = this.pages.get(abs);
    if (existing) {
      if (existing.url !== url) {
        this.log.warn('duplicate-page', `${repoRel(abs)} is listed twice with different URLs (${existing.url}, ${url}); keeping the first`);
      }
      // Fern lists the page twice: the first sidebar keeps the doc, later ones link to it.
      return {type: 'link', label: finalLabel, href: existing.url, ...(customProps ? {customProps: {...customProps, fernKind: 'link'}} : {})};
    }
    const owner = this.urlOwners.get(url);
    if (owner && owner !== abs) {
      this.log.warn('url-clash', `${repoRel(abs)} resolves to ${url}, already produced by ${repoRel(owner)}; skipped`);
      return null;
    }
    this.urlOwners.set(url, abs);
    const docId = urlToDocId(url);
    this.pages.set(abs, {
      source: abs,
      url,
      docId,
      sidebarId: ctx.sidebarId,
      productId: ctx.productId,
      label: finalLabel,
      hidden: isHidden,
      availability: avail,
    });
    const doc = {type: 'doc', id: docId, label: finalLabel};
    if (customProps) doc.customProps = customProps;
    return doc;
  }

  pageItem(item, ctx) {
    const abs = path.resolve(ctx.ymlDir, item.path);
    return this.registerPage(abs, {
      label: item.page,
      navSlug: item.slug,
      segments: ctx.segments,
      ctx,
      icon: item.icon,
      hidden: item.hidden,
      availability: item.availability,
    });
  }

  linkItem(item, ctx) {
    const customProps = cleanCustomProps({icon: normaliseIcon(item.icon, ctx.ymlDir), fernKind: 'link'});
    return {type: 'link', label: item.link, href: item.href, ...(customProps ? {customProps} : {})};
  }

  /** Fixed heading vs collapsible, per the rule in the file header. */
  categoryBehaviour(item, depth) {
    if (item.collapsed !== undefined && item.collapsed !== null) {
      return {collapsible: true, collapsed: item.collapsed === true};
    }
    if (item.collapsible === false) return {collapsible: false, collapsed: false};
    return depth === 0 ? {collapsible: false, collapsed: false} : {collapsible: true, collapsed: true};
  }

  sectionItem(item, ctx) {
    const segments = item['skip-slug'] ? ctx.segments : [...ctx.segments, item.slug ?? slugify(item.section)];
    const slugSegments = [...(ctx.slugSegments ?? ctx.segments), item.slug ?? slugify(item.section)];
    const sub = {...ctx, segments, slugSegments, depth: ctx.depth + 1};
    let link;
    if (item.path) {
      const res = this.registerPage(path.resolve(ctx.ymlDir, item.path), {label: item.section, segments: ctx.segments, ctx});
      if (res?.type === 'doc') link = {type: 'doc', id: res.id};
      else if (res) this.log.warn('nav', `section "${item.section}" landing page is already listed elsewhere`);
    }
    const cat = {
      type: 'category',
      label: item.section,
      ...this.categoryBehaviour(item, ctx.depth),
      items: this.walkItems(item.contents, sub),
      customProps: cleanCustomProps({
        icon: normaliseIcon(item.icon, ctx.ymlDir),
        availability: item.availability,
        hidden: item.hidden === true || undefined,
        fernKind: 'section',
        fernPath: joinUrl(slugSegments),
      }),
    };
    if (link) cat.link = link;
    return cat;
  }

  folderItem(item, ctx) {
    const dir = path.resolve(ctx.ymlDir, item.folder);
    if (!fs.existsSync(dir)) {
      this.log.warn('missing-folder', `nav references missing folder ${repoRel(dir)}`);
      return null;
    }
    const indexFile = path.join(dir, 'index.mdx');
    const indexFm = fs.existsSync(indexFile) ? readFrontmatter(indexFile) : null;
    const title = item.title ?? (indexFm ? pageTitle(indexFm, indexFile) : dirTitle(path.basename(dir)));
    const segments = item['skip-slug'] ? ctx.segments : [...ctx.segments, item.slug ?? slugify(title)];
    const slugSegments = [...(ctx.slugSegments ?? ctx.segments), item.slug ?? slugify(title)];
    const behaviour = this.categoryBehaviour(item, ctx.depth);
    return this.expandFolder(dir, {
      ...ctx,
      segments,
      slugSegments,
      depth: ctx.depth + 1,
    }, {title, behaviour, icon: item.icon, hidden: item.hidden, availability: item.availability});
  }

  /** Build a category for a directory (top-level folder node or nested subdirectory). */
  expandFolder(dir, ctx, {title, behaviour, icon, hidden, availability}) {
    const entries = [];
    const indexFile = path.join(dir, 'index.mdx');
    const hasIndex = fs.existsSync(indexFile);
    for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
      if (e.name.startsWith('.')) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        const sub = path.join(abs, 'index.mdx');
        const fm = fs.existsSync(sub) ? readFrontmatter(sub) : null;
        entries.push({kind: 'dir', abs, title: fm ? pageTitle(fm, sub) : dirTitle(e.name), sort: fm ? sortTitle(fm, sub) : dirTitle(e.name), position: fm?.position});
      } else if (e.isFile() && isMdx(e.name) && e.name !== 'index.mdx') {
        const fm = readFrontmatter(abs);
        entries.push({kind: 'page', abs, title: pageTitle(fm, abs), sort: sortTitle(fm, abs), position: fm.position});
      }
    }
    entries.sort((a, b) => {
      const pa = typeof a.position === 'number' ? a.position : null;
      const pb = typeof b.position === 'number' ? b.position : null;
      if (pa !== null && pb !== null && pa !== pb) return pa - pb;
      if (pa !== null && pb === null) return -1;
      if (pa === null && pb !== null) return 1;
      return compareTitles(a.sort, b.sort) || compareTitles(a.abs, b.abs);
    });

    let link;
    if (hasIndex) {
      const res = this.registerPage(indexFile, {segments: ctx.segments, ctx, label: title});
      if (res?.type === 'doc') link = {type: 'doc', id: res.id};
      else if (res?.type === 'link') link = undefined;
    }
    const items = [];
    for (const e of entries) {
      if (e.kind === 'page') {
        const res = this.registerPage(e.abs, {segments: ctx.segments, ctx, label: e.title});
        if (res) items.push(res);
      } else {
        const segs = [...ctx.segments, slugify(e.title)];
        const slugSegs = [...(ctx.slugSegments ?? ctx.segments), slugify(e.title)];
        const sub = this.expandFolder(e.abs, {...ctx, segments: segs, slugSegments: slugSegs, depth: ctx.depth + 1}, {
          title: e.title,
          behaviour: {collapsible: true, collapsed: true},
        });
        // A directory holding only drafts (.mdx.draft) renders nothing on Fern.
        if (sub.items.length || sub.link) items.push(sub);
      }
    }
    const indexFm = hasIndex ? readFrontmatter(indexFile) : {};
    const cat = {
      type: 'category',
      label: title,
      ...behaviour,
      items,
      customProps: cleanCustomProps({
        icon: normaliseIcon(icon, ctx.ymlDir),
        availability: availability ?? indexFm.availability,
        hidden: hidden === true || indexFm.hidden === true || undefined,
        fernKind: 'folder',
        fernPath: joinUrl(ctx.slugSegments ?? ctx.segments),
      }),
    };
    if (link) cat.link = link;
    return cat;
  }

  changelogItem(item, ctx) {
    const title = item.title ?? 'Changelog';
    const url = joinUrl(ctx.segments, item.slug ?? slugify(title));
    const dir = path.resolve(ctx.ymlDir, item.changelog);
    this.changelogNodes.push({dir, url, title, sidebarId: ctx.sidebarId});
    return {
      type: 'link',
      label: title,
      href: url,
      customProps: cleanCustomProps({icon: normaliseIcon(item.icon, ctx.ymlDir), fernKind: 'changelog'}),
    };
  }

  apiItem(item, ctx) {
    const apiName = item['api-name'];
    const title = item.api;
    const segments = item['skip-slug'] ? ctx.segments : [...ctx.segments, item.slug ?? slugify(title)];
    const prefix = joinUrl(segments);
    const file = path.join(OUT.generated, 'api-sidebars', `${apiName}.json`);
    const node = {apiName, title, prefix, sidebarId: ctx.sidebarId, flattened: item.flattened === true, spliced: false};
    this.apiNodes.push(node);
    if (fs.existsSync(file)) {
      let items;
      try {
        items = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (err) {
        this.log.warn('api-splice', `could not parse ${repoRel(file)}: ${err.message}`);
      }
      if (Array.isArray(items)) {
        node.spliced = true;
        if (item.flattened) return items;
        return {
          type: 'category',
          label: title,
          collapsible: false,
          collapsed: false,
          customProps: {fernKind: 'api', apiName},
          items,
        };
      }
    }
    // No generated API sidebar yet: one link to the API's landing page. The href is
    // filled in by finalize(), once every content page is known: the first live URL
    // under the API's prefix that no content page produces.
    const link = {type: 'link', label: title, href: prefix, customProps: {fernKind: 'api', apiName}};
    node.link = link;
    return link;
  }

  // ------------------------------------------------------------------ output

  navJson() {
    return {
      $comment:
        'GENERATED by `yarn migrate:content` (website/scripts/migrate) from fern/docs.yml and fern/products/**.yml. Do not edit. Schema: website/MIGRATION.md and website/src/lib/nav/types.ts.',
      products: this.products.map(stripUndefined),
      sidebars: this.sidebarLocations,
    };
  }

  sidebarsJs() {
    const body = Object.entries(this.sidebars)
      .map(([id, items]) => `  ${JSON.stringify(id)}: ${JSON.stringify(items.map(stripUndefined), null, 2).replace(/\n/g, '\n  ')}`)
      .join(',\n');
    return (
      '// GENERATED by `yarn migrate:content` (website/scripts/migrate) from the Fern nav ymls. Do not edit.\n' +
      '// Shape: website/MIGRATION.md ("sidebars.js"). Sidebar ids: <product>[-<version>][-<tab>][-<variant>].\n\n' +
      "/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */\n" +
      `module.exports = {\n${body},\n};\n`
    );
  }
}

function stripUndefined(v) {
  if (Array.isArray(v)) return v.map(stripUndefined);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) if (val !== undefined) out[k] = stripUndefined(val);
    return out;
  }
  return v;
}

/** First navigable href in a sidebar (depth-first; category links count). */
export function firstItemHref(items) {
  for (const it of items ?? []) {
    if (it.type === 'doc') return it.id === 'index' ? '/docs' : `/docs/${it.id}`;
    if (it.type === 'link') return it.href;
    if (it.type === 'category') {
      if (it.link?.type === 'doc') return it.link.id === 'index' ? '/docs' : `/docs/${it.link.id}`;
      const h = firstItemHref(it.items);
      if (h) return h;
    }
  }
  return undefined;
}

/** Landing page of a product/version: first non-link tab's href, else the sidebar's first page. */
function firstHref(node) {
  if (node.tabs) {
    const t = node.tabs.find((t) => !t.isLink) ?? node.tabs[0];
    return t?.href;
  }
  return undefined;
}

// sidebarId-only products get their href patched by the caller via firstItemHref.
NavResolver.prototype.finalize = function finalize() {
  for (const node of this.apiNodes) {
    if (!node.link) continue;
    const landing =
      [...this.liveUrls].filter((u) => u.startsWith(node.prefix + '/') && !this.urlOwners.has(u)).sort()[0] ?? node.prefix;
    node.link.href = landing;
    node.href = landing;
    delete node.link;
    this.log.warn('api-splice', `generated/api-sidebars/${node.apiName}.json not found; emitted a link to ${landing}`);
  }
  for (const p of this.products) {
    if (!p.href && p.sidebarId) p.href = firstItemHref(this.sidebars[p.sidebarId]);
    for (const v of p.versions ?? []) if (!v.href && v.sidebarId) v.href = firstItemHref(this.sidebars[v.sidebarId]);
    if (p.versions && !p.href) p.href = p.versions[0].href;
    for (const v of p.versions ?? []) if (v.href) this.rootHrefs[v.slug] ??= v.href;
    if (p.href) this.rootHrefs[joinUrl(p.slug)] ??= p.href;
  }
  for (const url of Object.keys(this.rootHrefs)) if (this.urlOwners.has(url)) delete this.rootHrefs[url];
  return this;
};
