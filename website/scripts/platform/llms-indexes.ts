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
 * Large products (more than COLLAPSE_THRESHOLD pages) list one section index
 * per sidebar category instead of every page, as Fern does for the Browser SDK,
 * Server SDKs and APIs. See migration/notes/platform.md for the known gaps.
 */

export const SITE_ORIGIN = 'https://signalwire.com';

/** Above this many pages a product index lists section indexes instead of pages. */
export const COLLAPSE_THRESHOLD = 200;

/** Fern's own wording, printed above the landing page content. */
export const LANDING_NOTE =
  '> **Note:** This page contains both a page directory (above) and the landing page content (below). ' +
  'The page directory is generated for agent use and does not appear on the landing page.';

// ---------------------------------------------------------------------------
// Input shapes (structural subsets of what Docusaurus and nav.json provide)
// ---------------------------------------------------------------------------

export interface NavVariantLike {
  id: string;
  sidebarId: string;
}
export interface NavTabLike {
  id: string;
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

/** One line of a Docs list: a page, a plain link, or a section index. */
type ListLine =
  | {kind: 'page'; page: PageEntry}
  | {kind: 'link'; title: string; url: string; note?: string; isApi?: boolean};

export interface SectionIndex {
  label: string;
  /** URL path of the section, without the trailing /llms.txt (starts with /docs). */
  path: string;
  /** Fern's own path for the section (nav slugs, skip-slug ignored), when content supplies it. */
  navPath?: string;
  pages: PageEntry[];
  isApi: boolean;
}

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

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function commonPathPrefix(paths: string[]): string {
  if (paths.length === 0) return '';
  const split = paths.map((p) => stripTrailingSlash(p).split('/'));
  const first = split[0]!;
  let n = first.length;
  for (const parts of split.slice(1)) {
    let i = 0;
    while (i < n && i < parts.length && parts[i] === first[i]) i++;
    n = i;
  }
  // A single page's own path is not its section: drop the last segment.
  if (paths.length === 1) n = Math.min(n, first.length - 1);
  return first.slice(0, n).join('/') || '/docs';
}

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
// Sidebar walk
// ---------------------------------------------------------------------------

interface WalkResult {
  /** Every indexable page in nav order, deduplicated. */
  pages: PageEntry[];
  /** Docs-list lines for the flat layout (pages and changelog links), in nav order. */
  flatLines: ListLine[];
  /** Pages directly under the sidebar root (outside any category) plus changelog links. */
  topLines: ListLine[];
  /** Categories that directly hold pages, in pre-order. */
  sections: SectionIndex[];
}

interface WalkContext {
  catalogue: DocCatalogue;
  changelogs: ChangelogLike[];
  seen: Set<string>;
  sectionPaths: Set<string>;
}

const isApiDoc = (docId: string): boolean => docId.startsWith('api-reference/');

function walkSidebars(sidebars: SidebarItemLike[][], ctx: WalkContext): WalkResult {
  const result: WalkResult = {pages: [], flatLines: [], topLines: [], sections: []};

  const addDoc = (docId: string | undefined, hidden: boolean, inApi: boolean): PageEntry | undefined => {
    if (!docId || hidden) return undefined;
    const doc = ctx.catalogue.get(docId);
    if (!doc || !DocCatalogue.isIndexable(doc)) return undefined;
    const key = stripTrailingSlash(doc.permalink);
    if (ctx.seen.has(key)) return undefined;
    ctx.seen.add(key);
    const entry = DocCatalogue.entry(doc, inApi || isApiDoc(doc.id));
    result.pages.push(entry);
    result.flatLines.push({kind: 'page', page: entry});
    return entry;
  };

  const changelogLines = (item: SidebarItemLike): ListLine[] => {
    const href = stripTrailingSlash(item.href ?? '');
    const log = ctx.changelogs.find((c) => stripTrailingSlash(c.permalink) === href);
    if (!log) return [];
    const lines: ListLine[] = [
      {kind: 'page', page: {permalink: log.permalink, title: log.title, description: log.description, isApi: false}},
      {kind: 'link', title: `${log.title} (all entries)`, url: llmsUrl(log.permalink)},
    ];
    result.flatLines.push(...lines);
    return lines;
  };

  const visit = (items: SidebarItemLike[], section: SectionIndex | undefined, inApi: boolean): void => {
    for (const item of items) {
      const props = item.customProps ?? {};
      const hidden = props.hidden === true;
      if (item.type === 'doc' || item.type === 'ref') {
        const entry = addDoc(item.id, hidden, inApi);
        if (entry) {
          if (section) section.pages.push(entry);
          else result.topLines.push({kind: 'page', page: entry});
        }
      } else if (item.type === 'link') {
        if (props.fernKind === 'changelog' || /\/changelog$/.test(stripTrailingSlash(item.href ?? ''))) {
          const lines = changelogLines(item);
          if (!section) result.topLines.push(...lines);
          else if (lines[0]?.kind === 'page') section.pages.push(lines[0].page);
        }
      } else if (item.type === 'category') {
        if (hidden) continue;
        const catApi = inApi || props.fernKind === 'api';
        const child: SectionIndex = {label: item.label ?? 'Section', path: '', pages: [], isApi: catApi};
        // Fern names a section's index after the section's nav slug path (content writes it to
        // customProps.fernPath); the derivation below is the fallback for items without it.
        if (typeof props.fernPath === 'string' && props.fernPath) child.navPath = stripTrailingSlash(props.fernPath);
        // Pre-order: the section appears before its nested sections.
        result.sections.push(child);
        if (item.link?.type === 'doc') {
          const entry = addDoc(item.link.id, false, catApi);
          if (entry) child.pages.push(entry);
        }
        visit(item.items ?? [], child, catApi);
      }
    }
  };

  for (const sidebar of sidebars) visit(sidebar, undefined, false);

  // Keep sections that directly hold pages, and give each a unique URL path:
  // - the category's own page, when it sits at the common prefix of its pages;
  // - else that common prefix, when no other section shares it;
  // - else the prefix plus the slugified label. (Fern uses the section's nav
  //   slug, which the sidebars don't carry; see migration/notes/platform.md.)
  result.sections = result.sections.filter((s) => s.pages.length > 0);
  const prefixes = result.sections.map((s) => commonPathPrefix(s.pages.map((p) => p.permalink)));
  const prefixCount = new Map<string, number>();
  for (const p of prefixes) prefixCount.set(p, (prefixCount.get(p) ?? 0) + 1);
  result.sections.forEach((s, i) => {
    const prefix = prefixes[i]!;
    const first = s.pages[0];
    const ownPage = first !== undefined && stripTrailingSlash(first.permalink) === prefix;
    const labelSlug = slugify(s.label);
    const lastSegment = prefix.split('/').pop() ?? '';
    let base: string;
    if (s.navPath && !ctx.sectionPaths.has(s.navPath)) base = s.navPath;
    else if (ownPage || prefixCount.get(prefix) === 1) base = prefix;
    else if (!labelSlug || lastSegment.replace(/-/g, '') === labelSlug.replace(/-/g, '')) base = prefix;
    else base = `${prefix}/${labelSlug}`;
    let candidate = base;
    for (let n = 2; ctx.sectionPaths.has(candidate); n++) candidate = `${base}-${n}`;
    ctx.sectionPaths.add(candidate);
    s.path = candidate;
    s.isApi = s.isApi || s.pages.every((p) => p.isApi);
  });
  return result;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const pageLine = (p: PageEntry): string =>
  `- [${p.title}](${mdUrl(p.permalink)})${p.description ? `: ${p.description.replace(/\s*\n\s*/g, ' ')}` : ''}`;

const renderLine = (l: ListLine): string =>
  l.kind === 'page' ? pageLine(l.page) : `- [${l.title}](${l.url})${l.note ? `: ${l.note}` : ''}`;

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

function sectionIndexLine(s: SectionIndex): string {
  const what = s.isApi ? plural(s.pages.length, 'API reference page') : plural(s.pages.length, 'page');
  return `- [${s.label}](${llmsUrl(s.path)}): section index (llms.txt) listing ${what}`;
}

function renderBlock(heading: string, lines: string[]): string {
  return lines.length ? `## ${heading}\n\n${lines.join('\n')}\n` : '';
}

const header = (directive: string, title: string): string => `> ${directive}\n\n# ${title}\n`;

export interface ScopeIndexInput {
  title: string;
  directive: string;
  /** URL path whose page (if any) is the landing page, e.g. /docs/swml */
  rootPath: string;
  walk: WalkResult;
  /** Extra block rendered right after the title (Versions). */
  preamble?: string;
  /** Markdown export of the landing page, appended after Fern's note. */
  landingMarkdown?: string;
}

function renderScopeIndex(input: ScopeIndexInput): {content: string; sections: SectionIndex[]} {
  const {walk, rootPath} = input;
  const notRoot = (p: PageEntry): boolean => stripTrailingSlash(p.permalink) !== stripTrailingSlash(rootPath);
  const parts: string[] = [header(input.directive, input.title)];
  if (input.preamble) parts.push(input.preamble);
  let sections: SectionIndex[] = [];

  if (walk.pages.length <= COLLAPSE_THRESHOLD) {
    const docs = walk.flatLines.filter((l) => !(l.kind === 'page' && (l.page.isApi || !notRoot(l.page))));
    const api = walk.flatLines.filter((l) => l.kind === 'page' && l.page.isApi);
    parts.push(renderBlock('Docs', docs.map(renderLine)));
    parts.push(renderBlock('API Docs', api.map(renderLine)));
  } else {
    sections = walk.sections;
    const top = walk.topLines.filter((l) => !(l.kind === 'page' && !notRoot(l.page)));
    parts.push(renderBlock('Docs', [...top.map(renderLine), ...sections.map(sectionIndexLine)]));
  }

  let content = parts.filter(Boolean).join('\n');
  if (input.landingMarkdown) {
    content += `\n\n${LANDING_NOTE}\n\n${input.landingMarkdown.trim()}\n`;
  }
  return {content: content.replace(/\n{3,}/g, '\n\n\n'), sections};
}

function renderSectionIndex(directive: string, s: SectionIndex): GeneratedFile {
  const content = `${header(directive, s.label)}\n${renderBlock(s.isApi ? 'API Docs' : 'Docs', s.pages.map(pageLine))}`;
  return {urlPath: `${s.path}/llms.txt`, content};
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

function scopeSidebarIds(scope: {tabs?: NavTabLike[]; sidebarId?: string}): string[] {
  if (scope.sidebarId) return [scope.sidebarId];
  const ids: string[] = [];
  for (const tab of scope.tabs ?? []) {
    if (tab.sidebarId) ids.push(tab.sidebarId);
    for (const v of tab.variants ?? []) ids.push(v.sidebarId);
  }
  return ids;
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
 * per version, one per section of collapsed products, one per changelog.
 */
export function buildLlmsIndexes(input: BuildIndexesInput): BuildIndexesResult {
  const catalogue = new DocCatalogue(input.docs);
  const files: GeneratedFile[] = [];
  const warnings: string[] = [];
  // Paths whose llms.txt is already taken: the root, products, versions, changelogs.
  const sectionPaths = new Set<string>(['/docs']);
  for (const product of input.nav.products) {
    if (!product.slug) continue;
    sectionPaths.add(`/docs/${product.slug}`);
    for (const v of product.versions ?? []) sectionPaths.add(`/docs/${product.slug}/${v.id}`);
  }
  for (const log of input.changelogs) sectionPaths.add(stripTrailingSlash(log.permalink));

  const walkScope = (sidebarIds: string[]): WalkResult => {
    const missing = sidebarIds.filter((id) => !input.sidebars[id]);
    if (missing.length) warnings.push(`sidebars not found: ${missing.join(', ')}`);
    return walkSidebars(
      sidebarIds.filter((id) => input.sidebars[id]).map((id) => input.sidebars[id]!),
      {catalogue, changelogs: input.changelogs, seen: new Set(), sectionPaths},
    );
  };

  const landing = (rootPath: string): string | undefined => {
    const doc = catalogue.getByPermalink(rootPath);
    if (!doc || !DocCatalogue.isIndexable(doc)) return undefined;
    const md = input.readMarkdown(doc.permalink);
    // Drop the "This page is for ..." preamble: Fern's landing block keeps only the page directive onward.
    return md?.replace(/^(?:> This page is for[^\n]*\n(?:>[^\n]*\n)*\n)/, '');
  };

  const emit = (urlPath: string, scope: ScopeIndexInput): void => {
    const {content, sections} = renderScopeIndex(scope);
    files.push({urlPath, content});
    for (const s of sections) files.push(renderSectionIndex(input.directive, s));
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
        const walk = walkScope(scopeSidebarIds(v));
        const scope: ScopeIndexInput = {
          title: v.displayName,
          directive: input.directive,
          rootPath: v.slug,
          walk,
          landingMarkdown: landing(v.slug),
        };
        // Fern serves every version under its own segment, the default one included.
        emit(`${productPath}/${v.id}/llms.txt`, scope);
        if (v === def) {
          // Product index: the versions list, then the default version's pages. Reuse the same
          // walk result (a second walk would allocate new section paths).
          const {content} = renderScopeIndex({
            ...scope,
            title: product.displayName,
            preamble: renderBlock('Versions', versionLines),
            rootPath: productPath,
            landingMarkdown: landing(productPath),
          });
          files.push({urlPath: `${productPath}/llms.txt`, content});
        }
      }
      continue;
    }

    emit(`${productPath}/llms.txt`, {
      title: product.displayName,
      directive: input.directive,
      rootPath: productPath,
      walk: walkScope(scopeSidebarIds(product)),
      landingMarkdown: landing(productPath),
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

/**
 * Fern's layout for an export: preamble, `# Title`, `> description`, body.
 * Adds the preamble and, when the page has a frontmatter description and the
 * export lacks it, the description blockquote under the first H1.
 */
export function decorateMarkdown(markdown: string, preamble: string, description?: string): string {
  const body = markdown.replace(/^\uFEFF/, '');
  if (body.startsWith(preamble)) return body; // already decorated (cached rebuild)
  const lines = body.trimStart().split('\n');
  if (description) {
    const h1 = lines.findIndex((l) => l.startsWith('# '));
    if (h1 !== -1) {
      let next = h1 + 1;
      while (next < lines.length && lines[next]!.trim() === '') next++;
      if (!lines[next]?.startsWith('>')) {
        const desc = description.replace(/\s*\n\s*/g, ' ').trim();
        lines.splice(h1 + 1, next - (h1 + 1), '', `> ${desc}`, '');
      }
    }
  }
  return `${preamble}${lines.join('\n')}`;
}
