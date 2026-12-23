/**
 * Builds the Fern-style llms.txt indexes and Markdown-export preambles.
 *
 * Pure functions over data the docs and blog plugins already loaded (nav.json,
 * the processed sidebars, doc and blog metadata). The plugin in llms-plugin.ts
 * calls them from postBuild and writes the results into the build folder.
 *
 * Shape matched against the live Fern output (December 2026), for example
 * https://signalwire.com/docs/platform/llms.txt and .../swml/llms.txt:
 *
 *   > <agents.page-directive>
 *
 *   # <Product>
 *
 *   ## Versions          (versioned products only)
 *   ## Docs              guide pages, in nav order, `- [Title](<url>.md): <description>`
 *   ## API Docs          API reference pages
 *
 *   then, when the product root URL is itself a page, Fern's note plus that
 *   page's Markdown export.
 *
 * Large products and sections (more than COLLAPSE_THRESHOLD pages) list section
 * indexes instead of every page, as Fern does for the Browser SDK, Server SDKs
 * and APIs. Those section indexes are the only ones written. A section's index
 * sits at the URL of the section's own page, else at its nav slug path.
 *
 * migration/live-llms-indexes.txt holds the paths Fern served before the move;
 * scripts/platform/check-build.mjs checks them. Differences: migration/notes/platform.md.
 */

import {specsFor, type SpecFile} from './spec-files';

export const SITE_ORIGIN = 'https://signalwire.com';

/** Above this many pages an index lists section indexes instead of pages. */
export const COLLAPSE_THRESHOLD = 200;

/**
 * Above this many lines a collapsed index stops splitting nested sections. Fern's largest has 123
 * (Server SDKs, two levels deep); every level would need 230.
 */
export const MAX_COLLAPSED_LINES = 150;

/** Fern's own wording, printed above the landing page content. */
export const LANDING_NOTE =
  '> **Note:** This page contains both a page directory (above) and the landing page content (below). ' +
  'The page directory is generated for agent use and does not appear on the landing page.';

// ---------------------------------------------------------------------------
// Input shapes (structural subsets of what Docusaurus and nav.json provide)
// ---------------------------------------------------------------------------

export interface NavVariantLike {
  id: string;
  displayName?: string;
  sidebarId: string;
}
export interface NavTabLike {
  id: string;
  displayName?: string;
  sidebarId?: string;
  variants?: NavVariantLike[];
}
export interface NavVersionLike {
  id: string;
  displayName: string;
  slug: string;
  default: boolean;
  tabs?: NavTabLike[];
  sidebarId?: string;
}
export interface NavProductLike {
  id: string;
  displayName: string;
  slug: string;
  versions?: NavVersionLike[];
  tabs?: NavTabLike[];
  sidebarId?: string;
}
export interface NavLike {
  products: NavProductLike[];
}

export interface SidebarItemLike {
  type: string;
  id?: string;
  label?: string;
  href?: string;
  items?: SidebarItemLike[];
  link?: {type: string; id?: string; permalink?: string};
  customProps?: Record<string, unknown>;
}

export interface DocLike {
  id: string;
  title: string;
  permalink: string;
  unlisted?: boolean;
  frontMatter: Record<string, unknown>;
}

export interface ChangelogLike {
  /** Blog base permalink, e.g. /docs/platform/changelog */
  permalink: string;
  title: string;
  description?: string;
  posts: {permalink: string; date: string | Date; unlisted?: boolean}[];
}

export interface PageEntry {
  permalink: string;
  title: string;
  description?: string;
  isApi: boolean;
}

/** One line of a list: a page or a plain link. */
type ListLine =
  | {kind: 'page'; page: PageEntry}
  | {kind: 'link'; title: string; url: string; note?: string};

export interface GeneratedFile {
  /** URL path under the site, starting with /docs, e.g. /docs/platform/llms.txt */
  urlPath: string;
  content: string;
}

// ---------------------------------------------------------------------------
// URL helpers
// ---------------------------------------------------------------------------

/** /docs/ -> /docs, /docs/x/ -> /docs/x */
export const stripTrailingSlash = (p: string): string => (p.length > 1 ? p.replace(/\/+$/, '') : p);

/** Public URL of a page's Markdown export (Fern serves the homepage at /docs.md). */
export const mdUrl = (permalink: string): string => `${SITE_ORIGIN}${stripTrailingSlash(permalink)}.md`;

/** Public URL of an llms.txt under a URL path. */
export const llmsUrl = (urlPath: string): string => `${SITE_ORIGIN}${stripTrailingSlash(urlPath)}/llms.txt`;

// ---------------------------------------------------------------------------
// Doc catalogue
// ---------------------------------------------------------------------------

export class DocCatalogue {
  private byId = new Map<string, DocLike>();
  private byPermalink = new Map<string, DocLike>();

  constructor(docs: DocLike[]) {
    for (const d of docs) {
      this.byId.set(d.id, d);
      this.byPermalink.set(stripTrailingSlash(d.permalink), d);
    }
  }

  get(id: string): DocLike | undefined {
    return this.byId.get(id);
  }

  getByPermalink(permalink: string): DocLike | undefined {
    return this.byPermalink.get(stripTrailingSlash(permalink));
  }

  all(): DocLike[] {
    return [...this.byId.values()];
  }

  /** Pages left out of indexes: unlisted, noindex, draft. Hidden is decided by the sidebar item. */
  static isIndexable(doc: DocLike): boolean {
    const fm = doc.frontMatter;
    return !doc.unlisted && fm.noindex !== true && fm.draft !== true && fm.unlisted !== true;
  }

  /** Fern lists a description only when the page sets one: `description`, else `subtitle`. */
  static description(frontMatter: Record<string, unknown>): string | undefined {
    for (const key of ['description', 'subtitle']) {
      const v = frontMatter[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return undefined;
  }

  static entry(doc: DocLike, isApi: boolean): PageEntry {
    return {permalink: doc.permalink, title: doc.title, description: DocCatalogue.description(doc.frontMatter), isApi};
  }
}

// ---------------------------------------------------------------------------
// Section tree
// ---------------------------------------------------------------------------

/** A list entry in nav order: a page, a plain link, or a section with its own index. */
type Entry = ListLine | {kind: 'section'; section: Section};

/**
 * A nav section with an llms.txt of its own.
 *
 * `own` is the page a folder section links to. Fern lists that page in the
 * parent, and puts its full text at the top of the section's index. `landing` is
 * a page inside the section that sits at the section's URL. Fern keeps it out of
 * the list and appends its text below, as it does for a product.
 */
interface Section {
  label: string;
  /** URL path of the index, without the trailing /llms.txt (starts with /docs). */
  path: string;
  own?: PageEntry;
  landing?: PageEntry;
  entries: Entry[];
}

/**
 * Where Fern's section slug differs from the one content writes to
 * customProps.fernPath. Only sections without a page of their own use fernPath.
 */
const FERN_PATH_FIXES: [RegExp, string][] = [
  // Fern slugifies the variant title "TypeScript" to "type-script". Its pages set "typescript" themselves.
  [/^(\/docs\/server-sdks\/reference)\/typescript\//, '$1/type-script/'],
  // Fern drops "&" from a slug instead of spelling it out.
  [/\/build-voice-and-video-apps$/, '/build-voice-video-apps'],
  // Fern names this folder section after the folder, not after its nav title "REST Client".
  [/^(\/docs\/server-sdks\/reference\/.+)\/rest-client$/, '$1/rest'],
];

const isApiDoc = (docId: string): boolean => docId.startsWith('api-reference/');

const parentPath = (permalink: string): string => stripTrailingSlash(permalink).split('/').slice(0, -1).join('/');

/** Every page and link below a list, in nav order. */
const flatten = (entries: Entry[]): ListLine[] =>
  entries.flatMap((e) => (e.kind === 'section' ? flatten(e.section.entries) : [e]));

const pagesOf = (entries: Entry[]): PageEntry[] => flatten(entries).flatMap((l) => (l.kind === 'page' ? [l.page] : []));

const isPage = (l: ListLine): boolean => l.kind === 'page';

interface TreeContext {
  catalogue: DocCatalogue;
  changelogs: ChangelogLike[];
  /** Index path of a page or section URL: adds the version segment Fern keeps for the default version. */
  indexPath: (urlPath: string) => string;
  /** Pages already listed in this scope. */
  seen: Set<string>;
  /** Index paths already taken on the whole site. */
  paths: Set<string>;
  warnings: string[];
}

/** The entries of one sidebar. `sidebarPath` is the URL its API sections live under. */
function buildEntries(items: SidebarItemLike[], sidebarPath: string, ctx: TreeContext): Entry[] {
  // Pages of hidden sections. Fern leaves such a section out of the sidebar and gives it no
  // index, but still lists its pages, directly under the sidebar. A page hidden by itself is left out.
  const hiddenSection: Entry[] = [];

  const page = (docId: string | undefined, inApi: boolean): Entry[] => {
    const doc = docId ? ctx.catalogue.get(docId) : undefined;
    if (!doc || !DocCatalogue.isIndexable(doc)) return [];
    const key = stripTrailingSlash(doc.permalink);
    if (ctx.seen.has(key)) return [];
    ctx.seen.add(key);
    return [{kind: 'page', page: DocCatalogue.entry(doc, inApi || isApiDoc(doc.id))}];
  };

  const changelog = (item: SidebarItemLike): Entry[] => {
    const href = stripTrailingSlash(item.href ?? '');
    const log = ctx.changelogs.find((c) => stripTrailingSlash(c.permalink) === href);
    if (!log) return [];
    return [
      {kind: 'page', page: {permalink: log.permalink, title: log.title, description: log.description, isApi: false}},
      {kind: 'link', title: `${log.title} (all entries)`, url: llmsUrl(log.permalink)},
    ];
  };

  const claim = (path: string): string => {
    let free = path;
    for (let n = 2; ctx.paths.has(free); n++) free = `${path}-${n}`;
    if (free !== path) ctx.warnings.push(`two sections want ${path}/llms.txt; the second one is at ${free}/llms.txt`);
    ctx.paths.add(free);
    return free;
  };

  const category = (item: SidebarItemLike, parentDir: string, inApi: boolean): Entry[] => {
    const props = item.customProps ?? {};
    const api = inApi || props.fernKind === 'api';
    const own = item.link?.type === 'doc' ? page(item.link.id, api)[0] : undefined;
    const ownPage = own?.kind === 'page' ? own.page : undefined;
    const label = item.label ?? 'Section';

    // The section's own page names its index, else the nav slug path.
    let url = ownPage && stripTrailingSlash(ownPage.permalink);
    if (!url && typeof props.fernPath === 'string' && props.fernPath) {
      url = FERN_PATH_FIXES.reduce((p, [from, to]) => p.replace(from, to), stripTrailingSlash(props.fernPath));
    }
    if (url) {
      const entries = visit(item.items ?? [], parentDir, api);
      if (!entries.length) return own ? [own] : [];
      const landing = ownPage
        ? undefined
        : pagesOf(entries).find((p) => stripTrailingSlash(p.permalink) === url);
      const section: Section = {label, path: claim(ctx.indexPath(url)), own: ownPage, landing, entries};
      return [...(own ? [own] : []), {kind: 'section', section}];
    }

    // API sections carry no slug: the folder their pages share is the section. One whose pages all
    // sit deeper, or in its parent's folder, only groups the sidebar and has no index.
    const dirs = collectPermalinks(item.items ?? []).map(parentPath);
    const dir = dirs.length ? commonPath(dirs) : parentDir;
    const real = dir !== parentDir && dir.startsWith(`${sidebarPath}/`) && dirs.includes(dir);
    const entries = visit(item.items ?? [], real ? dir : parentDir, api);
    if (!real || !entries.length) return [...(own ? [own] : []), ...entries];
    return [
      ...(own ? [own] : []),
      {kind: 'section', section: {label, path: claim(ctx.indexPath(dir)), own: ownPage, entries}},
    ];
  };

  const collectPermalinks = (list: SidebarItemLike[]): string[] =>
    list.flatMap((i) => {
      if (i.customProps?.hidden === true) return [];
      if (i.type === 'category') return collectPermalinks(i.items ?? []);
      const doc = i.id ? ctx.catalogue.get(i.id) : undefined;
      return doc ? [stripTrailingSlash(doc.permalink)] : [];
    });

  const visit = (list: SidebarItemLike[], parentDir: string, inApi: boolean): Entry[] =>
    list.flatMap((item): Entry[] => {
      const props = item.customProps ?? {};
      if (item.type === 'category') {
        if (props.hidden !== true) return category(item, parentDir, inApi);
        hiddenSection.push(...flatten(visit(item.items ?? [], parentDir, inApi)));
        return [];
      }
      if (props.hidden === true) return [];
      if (item.type === 'doc' || item.type === 'ref') return page(item.id, inApi);
      if (props.fernKind === 'changelog' || /\/changelog$/.test(stripTrailingSlash(item.href ?? ''))) return changelog(item);
      return [];
    });

  const entries = visit(items, sidebarPath, false);
  return [...entries, ...hiddenSection];
}

function commonPath(paths: string[]): string {
  const split = paths.map((p) => p.split('/'));
  const first = split[0]!;
  let n = first.length;
  for (const parts of split) {
    let i = 0;
    while (i < n && parts[i] === first[i]) i++;
    n = i;
  }
  return first.slice(0, n).join('/');
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const pageLine = (p: PageEntry): string =>
  `- [${p.title}](${mdUrl(p.permalink)})${p.description ? `: ${p.description.replace(/\s*\n\s*/g, ' ')}` : ''}`;

const renderLine = (l: ListLine): string =>
  l.kind === 'page' ? pageLine(l.page) : `- [${l.title}](${l.url})${l.note ? `: ${l.note}` : ''}`;

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

function renderBlock(heading: string, lines: string[]): string {
  return lines.length ? `## ${heading}\n\n${lines.join('\n')}\n` : '';
}

const header = (directive: string, title: string): string => `> ${directive}\n\n# ${title}\n`;

/** A line of a collapsed index. */
type CollapsedLine = {kind: 'line'; line: ListLine} | {kind: 'section'; section: Section; pages: PageEntry[]};

/**
 * The lines of a collapsed index: the list's own pages, and one line per section, each counting
 * the pages that no other line covers. A section comes where its first own page would.
 * Sections deeper than `maxDepth` are counted in the one above.
 */
function collapse(entries: Entry[], maxDepth: number): CollapsedLine[] {
  const out: CollapsedLine[] = [];
  const visit = (list: Entry[], depth: number, owner: (CollapsedLine & {kind: 'section'}) | undefined): void => {
    for (const e of list) {
      if (e.kind === 'section') {
        const line = depth < maxDepth ? {kind: 'section' as const, section: e.section, pages: []} : owner;
        visit(e.section.entries, depth + 1, line);
      } else if (owner) {
        if (!owner.pages.length) out.push(owner);
        if (e.kind === 'page') owner.pages.push(e.page);
      } else out.push({kind: 'line', line: e});
    }
  };
  visit(entries, 0, undefined);
  return out;
}

export interface ScopeIndexInput {
  title: string;
  directive: string;
  /** URL path of the page to leave out of the list, because its text is in the index. */
  landingPath?: string;
  entries: Entry[];
  /** Extra block rendered right after the title (Versions). */
  preamble?: string;
  /** Markdown export of the page at the index's URL. */
  markdown?: string;
  /** Where that text goes: above the list, in place of the title, or below Fern's note. */
  markdownPosition?: 'top' | 'bottom';
  /** Raw specs behind the listed API pages, linked after the lists. */
  specs?: SpecFile[];
}

/** One index, and the sections it links to. */
function renderScopeIndex(input: ScopeIndexInput): {content: string; sections: Section[]} {
  const listed = (l: ListLine): boolean =>
    !(l.kind === 'page' && input.landingPath && stripTrailingSlash(l.page.permalink) === input.landingPath);
  const isApi = (l: ListLine): boolean => l.kind === 'page' && l.page.isApi;
  const flat = flatten(input.entries).filter(listed);
  const lists: string[] = [];
  let sections: Section[] = [];

  if (flat.filter(isPage).length <= COLLAPSE_THRESHOLD) {
    lists.push(renderBlock('Docs', flat.filter((l) => !isApi(l)).map(renderLine)));
    lists.push(renderBlock('API Docs', flat.filter(isApi).map(renderLine)));
  } else {
    // As fine as fits: large Server SDKs sections stay whole in the product index and split in their own.
    let depth = 10;
    let lines = collapse(input.entries, depth);
    while (depth > 1 && lines.length > MAX_COLLAPSED_LINES) lines = collapse(input.entries, --depth);
    const pages = lines.flatMap((l) => (l.kind === 'line' && listed(l.line) ? [l.line] : []));
    const apiSection = (l: CollapsedLine): boolean => l.kind === 'section' && l.pages.every((p) => p.isApi);
    const docsLines = lines.filter((l) => (l.kind === 'line' ? listed(l.line) && !isApi(l.line) : true));
    const render = (l: CollapsedLine): string => {
      if (l.kind === 'line') return renderLine(l.line);
      const what = plural(l.pages.length, apiSection(l) ? 'API reference page' : 'page');
      return `- [${l.section.label}](${llmsUrl(l.section.path)}): section index (llms.txt) listing ${what}`;
    };
    lists.push(
      renderBlock('Docs', [...docsLines.filter((l) => !apiSection(l)), ...docsLines.filter(apiSection)].map(render)),
    );
    lists.push(renderBlock('API Docs', pages.filter(isApi).map(renderLine)));
    sections = lines.flatMap((l) => (l.kind === 'section' ? [l.section] : []));
  }

  for (const kind of ['AsyncAPI', 'OpenAPI'] as const) {
    const specs = (input.specs ?? []).filter((s) => s.kind === kind);
    lists.push(
      renderBlock(
        `${kind} Specification`,
        specs.flatMap(({title, urlPath}) =>
          ['json', 'yaml'].map(
            (ext) =>
              `- [${title}, ${ext.toUpperCase()}](${SITE_ORIGIN}${urlPath}.${ext}): the whole ${kind} definition ` +
              '(large; for one operation, open its page instead)',
          ),
        ),
      ),
    );
  }

  const list = lists.filter(Boolean).join('\n');
  const text = input.markdown?.trim();
  if (text && input.markdownPosition === 'top') return {content: `${text}\n\n${list}`, sections};
  let content = [header(input.directive, input.title), input.preamble, list].filter(Boolean).join('\n');
  if (text) content += `\n\n${LANDING_NOTE}\n\n${text}\n`;
  return {content, sections};
}

function formatChangelogDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
}

export function renderChangelogIndex(directive: string, log: ChangelogLike): GeneratedFile {
  const lines = [
    pageLine({permalink: log.permalink, title: log.title, description: log.description, isApi: false}),
    ...log.posts
      .filter((p) => !p.unlisted)
      .map((p) => pageLine({permalink: p.permalink, title: formatChangelogDate(p.date), isApi: false})),
  ];
  const desc = log.description ? `> ${log.description}\n\n` : '';
  return {
    urlPath: `${stripTrailingSlash(log.permalink)}/llms.txt`,
    content: `${header(directive, log.title)}\n${desc}${renderBlock('Entries', lines)}`,
  };
}

// ---------------------------------------------------------------------------
// Products and versions
// ---------------------------------------------------------------------------

/** A scope's sidebars, each with the title and URL path of its tab or variant. */
function scopeSidebars(
  scope: {displayName: string; tabs?: NavTabLike[]; sidebarId?: string},
  basePath: string,
): {id: string; label: string; path: string}[] {
  if (scope.sidebarId) return [{id: scope.sidebarId, label: scope.displayName, path: basePath}];
  return (scope.tabs ?? []).flatMap((tab) => {
    const path = `${basePath}/${tab.id}`;
    return [
      ...(tab.sidebarId ? [{id: tab.sidebarId, label: tab.displayName ?? tab.id, path}] : []),
      ...(tab.variants ?? []).map((v) => ({id: v.sidebarId, label: v.displayName ?? v.id, path: `${path}/${v.id}`})),
    ];
  });
}

export interface BuildIndexesInput {
  nav: NavLike;
  sidebars: Record<string, SidebarItemLike[]>;
  docs: DocLike[];
  changelogs: ChangelogLike[];
  directive: string;
  /** Reads the generated Markdown export of a page (permalink), if one exists. */
  readMarkdown: (permalink: string) => string | undefined;
}

export interface BuildIndexesResult {
  files: GeneratedFile[];
  warnings: string[];
}

/**
 * Every llms.txt the site serves besides the root one: one per product, one
 * per version, one per section that a collapsed index links to, one per changelog.
 */
export function buildLlmsIndexes(input: BuildIndexesInput): BuildIndexesResult {
  const catalogue = new DocCatalogue(input.docs);
  const files: GeneratedFile[] = [];
  const warnings: string[] = [];
  // Paths whose llms.txt is already taken: the root, products, versions, changelogs.
  const paths = new Set<string>(['/docs']);
  for (const product of input.nav.products) {
    if (!product.slug) continue;
    paths.add(`/docs/${product.slug}`);
    for (const v of product.versions ?? []) paths.add(`/docs/${product.slug}/${v.id}`);
  }
  for (const log of input.changelogs) paths.add(stripTrailingSlash(log.permalink));

  const scopeEntries = (
    scope: {displayName: string; tabs?: NavTabLike[]; sidebarId?: string},
    basePath: string,
    indexPath: (urlPath: string) => string = (p) => p,
  ): Entry[] => {
    const ctx: TreeContext = {catalogue, changelogs: input.changelogs, indexPath, seen: new Set(), paths, warnings};
    return scopeSidebars(scope, basePath).flatMap(({id, label, path}): Entry[] => {
      const items = input.sidebars[id];
      if (!items) {
        warnings.push(`sidebar not found: ${id}`);
        return [];
      }
      const entries = buildEntries(items, path, ctx);
      // An API tab with pages outside its sections is a section itself (/docs/apis/rest/llms.txt).
      const loose = entries.some((e) => e.kind === 'page' && e.page.isApi);
      if (!loose || paths.has(indexPath(path))) return entries;
      paths.add(indexPath(path));
      return [{kind: 'section', section: {label, path: indexPath(path), entries}}];
    });
  };

  /** A page's export, without the "This page is for ..." lines: Fern keeps the page directive onward. */
  const exportText = (permalink: string): string | undefined => {
    const doc = catalogue.getByPermalink(permalink);
    if (!doc || !DocCatalogue.isIndexable(doc)) return undefined;
    return input.readMarkdown(doc.permalink)?.replace(/^(?:> This page is for[^\n]*\n(?:>[^\n]*\n)*\n)/, '');
  };

  const written = new Set<string>();
  const emit = (path: string, scope: Omit<ScopeIndexInput, 'directive'>): void => {
    if (written.has(path)) return;
    written.add(path);
    const {content, sections} = renderScopeIndex({...scope, directive: input.directive, specs: specsFor(path)});
    files.push({urlPath: `${path}/llms.txt`, content});
    for (const {label, path: sectionPath, own, landing, entries} of sections) {
      const at = own ?? landing;
      emit(sectionPath, {
        title: label,
        entries,
        landingPath: at && stripTrailingSlash(at.permalink),
        markdown: at && exportText(at.permalink),
        markdownPosition: own ? 'top' : 'bottom',
      });
    }
  };

  for (const product of input.nav.products) {
    // Home's index is the hand-maintained root llms.txt.
    if (product.slug === '') continue;
    const productPath = `/docs/${product.slug}`;

    if (product.versions?.length) {
      const versions = product.versions;
      const def = versions.find((v) => v.default) ?? versions[0]!;
      const versionLines = versions.map(
        (v) =>
          `- [${v.displayName}](${llmsUrl(`${productPath}/${v.id}`)})${v === def ? ': default version, its pages are listed below' : ''}`,
      );
      for (const v of versions) {
        // Fern serves every version's indexes under its own segment, the default one included.
        // The default version's pages live without it, so its section paths need it added.
        const base = stripTrailingSlash(v.slug);
        const versionPath = `${productPath}/${v.id}`;
        const entries = scopeEntries(v, base, (p) =>
          p.startsWith(`${base}/`) ? `${versionPath}${p.slice(base.length)}` : p,
        );
        emit(versionPath, {title: v.displayName, entries, landingPath: base, markdown: exportText(base)});
        if (v === def) {
          // Product index: the versions list, then the default version's pages.
          emit(productPath, {
            title: product.displayName,
            preamble: renderBlock('Versions', versionLines),
            entries,
            landingPath: productPath,
            markdown: exportText(productPath),
          });
        }
      }
      continue;
    }

    emit(productPath, {
      title: product.displayName,
      entries: scopeEntries(product, productPath),
      landingPath: productPath,
      markdown: exportText(productPath),
    });
  }

  for (const log of input.changelogs) files.push(renderChangelogIndex(input.directive, log));
  return {files, warnings};
}

// ---------------------------------------------------------------------------
// Markdown export preamble ("This page is for ...")
// ---------------------------------------------------------------------------

export interface PageContext {
  product: NavProductLike;
  version?: NavVersionLike;
}

/** Product (and version) a URL belongs to: longest matching product slug, Home as the fallback. */
export function locatePage(nav: NavLike, permalink: string): PageContext | undefined {
  const p = stripTrailingSlash(permalink);
  let best: NavProductLike | undefined;
  for (const product of nav.products) {
    const base = product.slug ? `/docs/${product.slug}` : '/docs';
    if (p === base || p.startsWith(`${base}/`)) {
      if (!best || (product.slug ?? '').length > (best.slug ?? '').length) best = product;
    }
  }
  if (!best) return undefined;
  if (!best.versions?.length) return {product: best};
  const nonDefault = best.versions.filter((v) => !v.default);
  const version =
    nonDefault.find((v) => p === v.slug || p.startsWith(`${v.slug}/`)) ?? best.versions.find((v) => v.default);
  return {product: best, version};
}

/** The lines Fern prints above every Markdown export. */
export function markdownPreamble(nav: NavLike, permalink: string, directive: string): string {
  const ctx = locatePage(nav, permalink);
  const lines: string[] = [];
  if (ctx?.version && ctx.product.versions) {
    const label = (v: NavVersionLike): string => `${v.displayName}${v.default ? ' (default)' : ''}`;
    lines.push(`> This page is for ${ctx.product.displayName}, version ${label(ctx.version)}.`);
    lines.push('> For other versions, use one of these documentation indexes:');
    for (const v of ctx.product.versions) {
      lines.push(`> - ${label(v)}: ${llmsUrl(`/docs/${ctx.product.slug}/${v.id}`)}`);
    }
  } else if (ctx) {
    lines.push(`> This page is for ${ctx.product.displayName}.`);
  }
  const directiveLine = `> ${directive}`;
  return lines.length ? `${lines.join('\n')}\n\n${directiveLine}\n\n` : `${directiveLine}\n\n`;
}
