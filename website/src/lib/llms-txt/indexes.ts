/**
 * Builds the Fern-style llms.txt indexes and Markdown-export preambles.
 *
 * Pure functions over config/nav.ts and what the docs and blog plugins loaded. index.ts writes the
 * results into the build folder.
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
 * sits at the URL of the section's own page, else at its labels: product, tab, section.
 *
 * migration/live-llms-indexes.txt holds the paths Fern served before the move;
 * scripts/verify/build.mjs checks them.
 */

import {apiOfPage} from '../../../config/api-specs.mjs';
import {specsFor, type SpecFile} from '../../plugins/spec-files';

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
// Input
// ---------------------------------------------------------------------------

/** A tab or variant of a product. */
export interface SidebarLike {
  /** Sidebar id, as in a doc's `sidebar`. */
  name: string;
  /** Of its tab and variant, or none for a product without tabs. */
  labels: string[];
  items: SidebarItemLike[];
  docs: DocLike[];
}

export interface VersionLike {
  label: string;
  /** URL of the version. The default one is at that of its product. */
  path: string;
  sidebars: SidebarLike[];
}

export interface ProductLike {
  label: string;
  /** /docs/platform */
  path: string;
  /** One, or the versions of a versioned product, the default one first. */
  versions: VersionLike[];
}

export interface SidebarItemLike {
  type: string;
  id?: string;
  label?: string;
  href?: string;
  items?: SidebarItemLike[];
  link?: {type: string; id?: string};
}

export interface DocLike {
  id: string;
  title: string;
  permalink: string;
  source: string;
  /** The sidebar the page shows. */
  sidebar?: string;
  unlisted?: boolean;
  frontMatter: Record<string, unknown>;
}

export interface ChangelogLike {
  /** /docs/platform/changelog */
  permalink: string;
  title: string;
  description?: string;
  posts: {permalink: string; title: string; unlisted?: boolean}[];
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
// Docs
// ---------------------------------------------------------------------------

/** Pages left out of indexes: unlisted, noindex, draft. */
const isIndexable = ({unlisted, frontMatter: fm}: DocLike): boolean =>
  !unlisted && fm.noindex !== true && fm.draft !== true && fm.unlisted !== true;

/** Fern lists a description only when the page sets one: `description`, else `subtitle`. */
function descriptionOf(frontMatter: Record<string, unknown>): string | undefined {
  const value = [frontMatter.description, frontMatter.subtitle].find((v) => typeof v === 'string' && v.trim());
  return value ? String(value).trim() : undefined;
}

const entryOf = (doc: DocLike): PageEntry => ({
  permalink: doc.permalink,
  title: doc.title,
  description: descriptionOf(doc.frontMatter),
  isApi: Boolean(apiOfPage(doc.source)),
});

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

/** The folder of a section in an index's URL. */
const slugOf = (label: string): string => (label === 'REST Client' ? 'rest' : label.toLowerCase().replace(/[^a-z0-9]+/g, '-'));

/** Fern writes a tab's "TypeScript" as "type-script", but not a section's "CredentialProviders". */
const tabSlugOf = (label: string): string => slugOf(label.replace(/([a-z])([A-Z])/g, '$1-$2'));

const parentPath = (permalink: string): string => stripTrailingSlash(permalink).split('/').slice(0, -1).join('/');

/** Every page and link below a list, in nav order. */
const flatten = (entries: Entry[]): ListLine[] =>
  entries.flatMap((e) => (e.kind === 'section' ? flatten(e.section.entries) : [e]));

const pagesOf = (entries: Entry[]): PageEntry[] => flatten(entries).flatMap((l) => (l.kind === 'page' ? [l.page] : []));

const isPage = (l: ListLine): boolean => l.kind === 'page';

interface TreeContext {
  changelog: ChangelogLike;
  /** Index path of a page or section URL: adds the version segment Fern keeps for the default version. */
  indexPath: (urlPath: string) => string;
  /** Pages already listed in this scope. */
  seen: Set<string>;
  /** Index paths already taken on the whole site. */
  paths: Set<string>;
}

/** The entries of one sidebar, whose sections are below `sidebarPath`. */
function buildEntries({name, items, docs}: SidebarLike, sidebarPath: string, ctx: TreeContext): Entry[] {
  const byId = new Map(docs.map((doc) => [doc.id, doc]));

  const page = (doc: DocLike): PageEntry[] => {
    if (!isIndexable(doc) || ctx.seen.has(doc.permalink)) return [];
    ctx.seen.add(doc.permalink);
    return [entryOf(doc)];
  };
  const listed = (page: PageEntry): Entry => ({kind: 'page', page});

  const changelog = (): Entry[] => {
    const {permalink, title, description} = ctx.changelog;
    return [
      listed({permalink, title, description, isApi: false}),
      {kind: 'link', title: `${title} (all entries)`, url: llmsUrl(permalink)},
    ];
  };

  const claim = (path: string): string => {
    if (ctx.paths.has(path)) throw new Error(`two sections want ${path}/llms.txt`);
    ctx.paths.add(path);
    return path;
  };

  const docsIn = (list: SidebarItemLike[]): DocLike[] =>
    list.flatMap((item) => (item.type === 'category' ? docsIn(item.items!) : (byId.get(item.id!) ?? [])));

  const category = (item: SidebarItemLike, parentDir: string): Entry[] => {
    const label = item.label!;
    const own = item.link?.type === 'doc' ? page(byId.get(item.link.id!)!)[0] : undefined;
    const before = own ? [listed(own)] : [];
    const inside = docsIn(item.items!);

    if (own || !inside.every((doc) => apiOfPage(doc.source))) {
      const url = own ? stripTrailingSlash(own.permalink) : `${parentDir}/${slugOf(label)}`;
      const entries = visit(item.items!, url);
      if (!entries.length) return before;
      const landing = own ? undefined : pagesOf(entries).find((p) => stripTrailingSlash(p.permalink) === url);
      return [...before, {kind: 'section', section: {label, path: claim(ctx.indexPath(url)), own, landing, entries}}];
    }

    // The folder that API pages share is the section. One whose pages all sit deeper, or in its
    // parent's folder, only groups the sidebar and has no index.
    const dirs = inside.map((doc) => parentPath(doc.permalink));
    const dir = commonPath(dirs);
    if (dir === parentDir || !dirs.includes(dir)) return visit(item.items!, parentDir);
    const entries = visit(item.items!, dir);
    return entries.length ? [{kind: 'section', section: {label, path: claim(ctx.indexPath(dir)), entries}}] : [];
  };

  const visit = (list: SidebarItemLike[], parentDir: string): Entry[] =>
    list.flatMap((item): Entry[] => {
      if (item.type === 'category') return category(item, parentDir);
      if (item.type === 'link') return item.href === ctx.changelog.permalink ? changelog() : [];
      return page(byId.get(item.id!)!).map(listed);
    });

  const entries = visit(items, sidebarPath);
  // Pages that show this sidebar without being in it.
  return [...entries, ...docs.filter((doc) => doc.sidebar === name).flatMap(page).map(listed)];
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

export function renderChangelogIndex(directive: string, log: ChangelogLike): GeneratedFile {
  const lines = [
    pageLine({permalink: log.permalink, title: log.title, description: log.description, isApi: false}),
    ...log.posts
      .filter((p) => !p.unlisted)
      .map((p) => pageLine({permalink: p.permalink, title: p.title, isApi: false})),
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

export interface BuildIndexesInput {
  products: ProductLike[];
  changelog: ChangelogLike;
  directive: string;
  /** The Markdown export of a page. */
  readMarkdown: (permalink: string) => string;
}

/**
 * Every llms.txt the site serves besides the root one: one per product, one
 * per version, one per section that a collapsed index links to, and the changelog's.
 */
export function buildLlmsIndexes({products, changelog, directive, readMarkdown}: BuildIndexesInput): GeneratedFile[] {
  const files: GeneratedFile[] = [];
  /** Fern serves the default version's indexes below its own segment too: /docs/browser-sdk/v4/llms.txt. */
  const versionIndex = (product: ProductLike, {label}: VersionLike): string => `${product.path}/${label}`;
  const paths = new Set([changelog.permalink]);
  for (const product of products) {
    paths.add(product.path);
    if (product.versions.length > 1) for (const v of product.versions) paths.add(versionIndex(product, v));
  }

  const scopeEntries = (scope: VersionLike, indexPath: TreeContext['indexPath']): Entry[] => {
    const ctx: TreeContext = {changelog, indexPath, seen: new Set(), paths};
    return scope.sidebars.flatMap((sidebar): Entry[] => {
      const path = [scope.path, ...sidebar.labels.map(tabSlugOf)].join('/');
      const entries = buildEntries(sidebar, path, ctx);
      // An API tab with pages outside its sections is a section itself (/docs/apis/rest/llms.txt).
      const loose = entries.some((e) => e.kind === 'page' && e.page.isApi);
      if (!loose) return entries;
      paths.add(path);
      return [{kind: 'section', section: {label: sidebar.labels.at(-1)!, path, entries}}];
    });
  };

  const docs = new Map(
    products.flatMap(({versions}) => versions.flatMap((v) => v.sidebars.flatMap((s) => s.docs.map((doc) => [stripTrailingSlash(doc.permalink), doc] as const)))),
  );
  /** A page's export, without the "This page is for ..." lines: Fern keeps the page directive onward. */
  const exportText = (permalink: string): string | undefined => {
    const doc = docs.get(stripTrailingSlash(permalink));
    if (!doc || !isIndexable(doc)) return undefined;
    return readMarkdown(doc.permalink).replace(/^(?:> This page is for[^\n]*\n(?:>[^\n]*\n)*\n)/, '');
  };

  const written = new Set<string>();
  const emit = (path: string, scope: Omit<ScopeIndexInput, 'directive'>): void => {
    if (written.has(path)) return;
    written.add(path);
    const {content, sections} = renderScopeIndex({...scope, directive, specs: specsFor(path)});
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

  for (const product of products) {
    const {label, path, versions} = product;
    const landing = {landingPath: path, markdown: exportText(path)};
    if (versions.length === 1) {
      emit(path, {title: label, entries: scopeEntries(versions[0]!, (p) => p), ...landing});
      continue;
    }
    const list = versions.map(
      (v, i) => `- [${v.label}](${llmsUrl(versionIndex(product, v))})${i ? '' : ': default version, its pages are listed below'}`,
    );
    versions.forEach((version, i) => {
      const at = versionIndex(product, version);
      const entries = scopeEntries(version, (p) => at + p.slice(version.path.length));
      emit(at, {title: version.label, entries, landingPath: version.path, markdown: exportText(version.path)});
      if (i === 0) emit(path, {title: label, preamble: renderBlock('Versions', list), entries, ...landing});
    });
  }

  return [...files, renderChangelogIndex(directive, changelog)];
}
