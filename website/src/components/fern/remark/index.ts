/**
 * remark-fern: the build-time half of the Fern component layer. Registered for every content
 * plugin instance through `mdxPlugins.beforeDefaultRemarkPlugins` in config/components.ts, so it
 * runs before Docusaurus assigns heading ids and builds the TOC.
 *
 * Passes, in order:
 *  1. <Markdown src="/snippets/x.mdx" /> is replaced by the snippet's content (recursively), the
 *     way Fern includes snippets. Snippet imports are hoisted to the page. Headings and components
 *     inside snippets then behave exactly as if written in the page.
 *  2. A block component (or block HTML element such as <div>) written on one line inside a
 *     paragraph (`<Note>…</Note>` alone on a line parses as inline JSX) is lifted out of the <p>,
 *     avoiding invalid <p><div> nesting and the hydration errors it causes.
 *  3. Spec components (<EndpointSchemaSnippet> …) are filled in from the OpenAPI specs
 *     (src/plugins/spec-data).
 *  4. Code fences: Fern meta (`ts Browser {1-3}`, `filename="x"`, `highlight={2}`) becomes
 *     Docusaurus meta (`title="Browser" {1-3}`); <CodeBlocks>/<CodeBlock> get `title` and
 *     `language` props (see CodeBlocks.tsx).
 *  5. <ParamField toc> gets a real heading as its first child so it appears in the TOC.
 */
import fs from 'node:fs';
import path from 'node:path';
import {slugify, Slugger} from '../utils/slug';
import {
  expandEndpointRequest,
  expandEndpointResponse,
  expandEndpointSchema,
  expandSchema,
  expandWebhookPayload,
  loadSpecIndex,
  type ExpandContext,
  type ExpandResult,
} from '../../../plugins/spec-data';

// Loose mdast/MDX node shape; this plugin only reads and writes plain objects.
type Node = {
  type: string;
  name?: string | null;
  value?: unknown;
  lang?: string | null;
  meta?: string | null;
  depth?: number;
  attributes?: Attr[];
  children?: Node[];
  data?: Record<string, unknown>;
  position?: unknown;
};
type Attr = {type: string; name?: string; value?: unknown};

export interface FernRemarkOptions {
  /** Folder that `<Markdown src="/snippets/…">` resolves against. */
  snippetsDir: string;
  /** Set false to skip spec expansion (tests). */
  specs?: boolean;
}

const BLOCK_COMPONENTS = new Set([
  'Accordion', 'AccordionGroup', 'Callout', 'Card', 'CardGroup', 'Cards', 'Check', 'CodeBlock', 'CodeBlocks',
  'EndpointRequestSnippet', 'EndpointResponseSnippet', 'EndpointSchemaSnippet', 'Error', 'Frame', 'Indent',
  'Info', 'Markdown', 'Note', 'ParamField', 'Schema', 'Step', 'Steps', 'Success', 'Tab', 'Tabs', 'Tip',
  'Warning', 'WebhookPayloadSnippet',
]);

/** Raw HTML block elements that are equally invalid inside a <p>. */
const BLOCK_HTML = new Set([
  'address', 'article', 'aside', 'blockquote', 'details', 'dialog', 'div', 'dl', 'fieldset', 'figure', 'footer',
  'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul',
]);

const isJsx = (n: Node): boolean => n.type === 'mdxJsxFlowElement' || n.type === 'mdxJsxTextElement';

// --- attribute helpers ------------------------------------------------------------------------

function getAttr(node: Node, name: string): {present: boolean; value: unknown} {
  const a = node.attributes?.find((x) => x.type === 'mdxJsxAttribute' && x.name === name);
  if (!a) return {present: false, value: undefined};
  if (a.value === null || a.value === undefined) return {present: true, value: true};
  if (typeof a.value === 'string') return {present: true, value: a.value};
  const expr = String((a.value as {value?: string}).value ?? '').trim();
  try {
    return {present: true, value: JSON.parse(expr)};
  } catch {
    try {
      // Single-quoted JS literals like ['a', 'b'].
      return {present: true, value: JSON.parse(expr.replace(/'/g, '"'))};
    } catch {
      return {present: true, value: expr};
    }
  }
}

function str(node: Node, name: string): string | undefined {
  const {value} = getAttr(node, name);
  return value === undefined || value === true ? undefined : String(value);
}

function setAttr(node: Node, name: string, value: string | null): void {
  node.attributes = (node.attributes ?? []).filter((a) => !(a.type === 'mdxJsxAttribute' && a.name === name));
  node.attributes.push({type: 'mdxJsxAttribute', name, value});
}

function truthy(node: Node, name: string): boolean {
  const {present, value} = getAttr(node, name);
  return present && value !== false && value !== 'false';
}

// --- generic tree walk (document order, with replacement) --------------------------------------

type Visitor = (node: Node, index: number, parent: Node) => void | {replace: Node[]} | 'skip';

function walk(parent: Node, visitor: Visitor): void {
  const kids = parent.children;
  if (!kids) return;
  for (let i = 0; i < kids.length; i++) {
    const node = kids[i];
    const r = visitor(node, i, parent);
    if (r === 'skip') continue;
    if (r && typeof r === 'object') {
      kids.splice(i, 1, ...r.replace);
      i -= 1; // revisit the inserted nodes
      continue;
    }
    walk(node, visitor);
  }
}

// --- 1. snippets ----------------------------------------------------------------------------

type Parse = (src: string) => Node;

function inlineSnippets(tree: Node, filePath: string, snippetsDir: string, parse: Parse, stack: string[] = []): void {
  const hoisted: Node[] = [];
  const run = (root: Node, from: string, chain: string[]) => {
    walk(root, (node, _i, parent) => {
      const target = isJsx(node) && node.name === 'Markdown' ? node : singleInlineChild(node, 'Markdown');
      if (!target) return;
      const src = str(target, 'src');
      if (!src) return;
      const file = src.startsWith('/snippets/')
        ? path.join(snippetsDir, src.slice('/snippets/'.length))
        : path.resolve(path.dirname(from), src);
      if (chain.includes(file) || chain.length > 8) {
        console.warn(`[fern] ${filePath}: snippet include cycle at ${src}`);
        return;
      }
      if (!fs.existsSync(file)) {
        console.warn(`[fern] ${filePath}: <Markdown src="${src}"> not found at ${path.relative(process.cwd(), file)}`);
        return;
      }
      const sub = parse(fs.readFileSync(file, 'utf8'));
      run(sub, file, [...chain, file]);
      const body: Node[] = [];
      for (const child of sub.children ?? []) {
        if (child.type === 'yaml' || child.type === 'toml') continue;
        if (child.type === 'mdxjsEsm') hoisted.push(child);
        else body.push(child);
      }
      void parent;
      return {replace: body};
    });
  };
  run(tree, filePath, [filePath, ...stack]);
  if (hoisted.length) {
    const seen = new Set((tree.children ?? []).filter((n) => n.type === 'mdxjsEsm').map((n) => String(n.value).trim()));
    const fresh = hoisted.filter((n) => {
      const key = String(n.value).trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    tree.children = [...fresh, ...(tree.children ?? [])];
  }
}

/** A paragraph whose only meaningful child is the inline JSX element `name`. */
function singleInlineChild(node: Node, name: string): Node | null {
  if (node.type !== 'paragraph' || !node.children) return null;
  const meaningful = node.children.filter((c) => !(c.type === 'text' && !String(c.value).trim()));
  if (meaningful.length !== 1) return null;
  const only = meaningful[0];
  return only.type === 'mdxJsxTextElement' && only.name === name ? only : null;
}

// --- 2. block components written inline ------------------------------------------------------

/** HTML elements that may only hold phrasing content: a Markdown paragraph inside them is unwrapped. */
const PHRASING_HTML = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption', 'summary', 'button', 'label', 'a', 'span', 'strong', 'em']);

function liftInlineBlocks(tree: Node): void {
  walk(tree, (node) => {
    // <img src="/assets/…"> is a Fern site path: FernImg resolves it against baseUrl.
    if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name === 'img') {
      const src = getAttr(node, 'src').value;
      if (typeof src === 'string' && src.startsWith('/') && !src.startsWith('//')) node.name = 'FernImg';
    }
    // <p class="x">\n  text\n</p> in MDX wraps the text in a second paragraph: <p><p>text</p></p>.
    if (node.type === 'mdxJsxFlowElement' && node.name && PHRASING_HTML.has(node.name)) {
      const kids = node.children ?? [];
      if (kids.length === 1 && kids[0].type === 'paragraph') node.children = kids[0].children;
    }
    const parts = splitParagraph(node);
    if (parts) return {replace: parts};
  });
}

const isBlockElement = (n: Node): boolean =>
  n.type === 'mdxJsxTextElement' && !!n.name && (BLOCK_COMPONENTS.has(n.name) || BLOCK_HTML.has(n.name));

/**
 * A paragraph holding block components (a callout on the line after text, Cards with no blank
 * lines between them) would put a <div> inside a <p>. Split it: each block element becomes a flow
 * element, and the phrasing runs around them stay paragraphs (dropped when only whitespace).
 */
function splitParagraph(node: Node): Node[] | null {
  if (node.type !== 'paragraph' || !node.children?.some(isBlockElement)) return null;
  const out: Node[] = [];
  let run: Node[] = [];
  const flush = () => {
    if (run.length && run.at(-1)!.type === 'text') run.at(-1)!.value = String(run.at(-1)!.value).trimEnd();
    if (run.length && run[0].type === 'text') run[0].value = String(run[0].value).trimStart();
    const kept = run.filter((c) => !(c.type === 'text' && !String(c.value)));
    if (kept.length) out.push({type: 'paragraph', children: kept});
    run = [];
  };
  for (const child of node.children) {
    if (isBlockElement(child)) {
      flush();
      child.type = 'mdxJsxFlowElement';
      out.push(child);
    } else {
      run.push(child);
    }
  }
  flush();
  return out;
}

// --- 3. spec components ---------------------------------------------------------------------

function expandSpecs(tree: Node, ctx: ExpandContext, filePath: string): void {
  walk(tree, (node) => {
    if (!isJsx(node) || !node.name) return;
    let result: ExpandResult | null | undefined;
    let what = '';
    try {
      switch (node.name) {
        case 'EndpointSchemaSnippet':
          what = `endpoint "${str(node, 'endpoint')}"`;
          result = expandEndpointSchema(ctx, str(node, 'endpoint') ?? '', str(node, 'selector'), str(node, 'api'));
          break;
        case 'EndpointRequestSnippet':
          what = `endpoint "${str(node, 'endpoint')}"`;
          result = expandEndpointRequest(ctx, str(node, 'endpoint') ?? '', str(node, 'example'), str(node, 'api'));
          break;
        case 'EndpointResponseSnippet':
          what = `endpoint "${str(node, 'endpoint')}"`;
          result = expandEndpointResponse(ctx, str(node, 'endpoint') ?? '', str(node, 'example'), str(node, 'highlight'), str(node, 'api'));
          break;
        case 'WebhookPayloadSnippet':
          what = `webhook "${str(node, 'webhook')}"`;
          result = expandWebhookPayload(ctx, str(node, 'webhook') ?? '', str(node, 'api'));
          break;
        case 'Schema': {
          what = `schema "${str(node, 'type')}"`;
          const list = (n: string) => {
            const v = getAttr(node, n).value;
            return Array.isArray(v) ? v.map(String) : undefined;
          };
          result = expandSchema(ctx, str(node, 'type') ?? '', {
            api: str(node, 'api'),
            exclude: list('exclude'),
            include: list('include'),
            description: truthy(node, 'showDescription') || truthy(node, 'description'),
          });
          break;
        }
        default:
          return;
      }
    } catch (e) {
      console.warn(`[fern] ${filePath}: failed to expand <${node.name}> ${what}: ${(e as Error).message}`);
      result = null;
    }
    if (!result) {
      console.warn(`[fern] ${filePath}: <${node.name}> ${what} not found in the OpenAPI specs`);
      setAttr(node, 'status', 'missing');
      node.children = [];
      return 'skip';
    }
    for (const [k, v] of Object.entries(result.attributes)) if (v !== undefined) setAttr(node, k, v);
    node.type = 'mdxJsxFlowElement';
    node.children = result.children as Node[];
    // Generated ParamFields are not TOC entries, and their contents need no further passes
    // beyond code-meta normalization, which handles them on its own walk.
    return 'skip';
  });
}

// --- 4. code fences -------------------------------------------------------------------------

interface Meta {
  title?: string;
  parts: string[];
}

const TOKEN = /(\w+)=("[^"]*"|'[^']*'|\{[^}]*\}|\S+)|\{[\d,\s-]+\}|\S+/g;
const FLAGS = new Set(['wordWrap', 'collapse', 'showLineNumbers', 'npm2yarn', 'live', 'noInline']);

export function parseFenceMeta(meta: string | null | undefined): Meta {
  const out: Meta = {parts: []};
  if (!meta) return out;
  const words: string[] = [];
  for (const m of meta.matchAll(TOKEN)) {
    const [tok, key, raw] = m;
    if (key) {
      const value = raw.replace(/^["'{]|["'}]$/g, '');
      if (key === 'title' || key === 'filename') out.title = value;
      else if (key === 'highlight') out.parts.push(`{${value}}`);
      else out.parts.push(tok);
    } else if (/^\{[\d,\s-]+\}$/.test(tok)) out.parts.push(tok.replace(/\s+/g, ''));
    else if (FLAGS.has(tok) && tok !== 'npm2yarn') out.parts.push(tok);
    else words.push(tok);
  }
  // Fern treats free text after the language as the title (```ts Browser).
  if (!out.title && words.length) out.title = words.join(' ');
  return out;
}

export function serializeFenceMeta(meta: Meta): string | null {
  const parts = [...meta.parts];
  if (meta.title) {
    const q = meta.title.includes('"') ? "'" : '"';
    parts.unshift(`title=${q}${meta.title}${q}`);
  }
  return parts.length ? parts.join(' ') : null;
}

function firstCode(node: Node): Node | null {
  for (const c of node.children ?? []) if (c.type === 'code') return c;
  return null;
}

function normalizeCode(tree: Node): void {
  // Fern meta → Docusaurus meta on every fence.
  walk(tree, (node) => {
    if (node.type === 'code') node.meta = serializeFenceMeta(parseFenceMeta(node.meta));
  });

  walk(tree, (node) => {
    if (!isJsx(node)) return;
    if (node.name === 'CodeBlocks') {
      node.children = (node.children ?? []).map((child) => {
        if (child.type === 'code') {
          const meta = parseFenceMeta(child.meta);
          const title = meta.title;
          child.meta = serializeFenceMeta({...meta, title: undefined});
          const wrapper: Node = {type: 'mdxJsxFlowElement', name: 'CodeBlock', attributes: [], children: [child]};
          if (title) setAttr(wrapper, 'title', title);
          if (child.lang) setAttr(wrapper, 'language', child.lang);
          return wrapper;
        }
        if (isJsx(child) && child.name === 'CodeBlock') {
          const fence = firstCode(child);
          if (fence) {
            const meta = parseFenceMeta(fence.meta);
            if (!str(child, 'title') && meta.title) setAttr(child, 'title', meta.title);
            if (!str(child, 'language') && fence.lang) setAttr(child, 'language', fence.lang);
            fence.meta = serializeFenceMeta({...meta, title: undefined});
          }
          return child;
        }
        return child;
      });
      return 'skip';
    }
    if (node.name === 'CodeBlock') {
      const fence = firstCode(node);
      if (!fence) return;
      const meta = parseFenceMeta(fence.meta);
      const title = str(node, 'title') ?? str(node, 'filename');
      if (title && !meta.title) fence.meta = serializeFenceMeta({...meta, title});
      if (!str(node, 'language') && fence.lang) setAttr(node, 'language', fence.lang);
      return 'skip';
    }
  });
}

// --- 5. ParamField TOC entries --------------------------------------------------------------

function paramFieldToc(tree: Node): void {
  // Fern nests a field under the heading before it. Fields before the first heading sit at the
  // page's top TOC level (the shallowest heading), not above it, so headings never end up
  // nested under a field.
  let minDepth = 6;
  walk(tree, (node) => {
    if (node.type === 'heading' && (node.depth ?? 6) >= 2) minDepth = Math.min(minDepth, node.depth ?? 6);
  });
  if (minDepth === 6) minDepth = 2;
  let lastDepth = minDepth - 1;
  const slugger = new Slugger();
  walk(tree, (node) => {
    if (node.type === 'heading' && !node.data?.fernParamKey) {
      lastDepth = node.depth ?? lastDepth;
      return;
    }
    if (!isJsx(node) || node.name !== 'ParamField' || !truthy(node, 'toc')) return;
    const name = str(node, 'path') ?? str(node, 'query') ?? str(node, 'body') ?? str(node, 'header') ?? str(node, 'param');
    if (!name) return;
    const depth = Math.min(6, Math.max(2, lastDepth + 1));
    const heading: Node = {
      type: 'heading',
      depth,
      children: [{type: 'text', value: name}],
      data: {
        fernParamKey: true,
        // Docusaurus keeps an existing id (de-duplicated against the page's other headings).
        hProperties: {id: slugger.slug(name), 'data-fern-param-key': ''},
      },
    };
    node.type = 'mdxJsxFlowElement';
    node.children = [heading, ...(node.children ?? [])];
  });
}

// --- 6. accordion ids -------------------------------------------------------------------------

/** Fern dedupes accordion ids on a page: a second "Properties" accordion is `properties-1`. */
function accordionIds(tree: Node): void {
  const slugger = new Slugger();
  walk(tree, (node) => {
    if (!isJsx(node) || node.name !== 'Accordion' || getAttr(node, 'id').present) return;
    const title = str(node, 'title');
    if (title) setAttr(node, 'id', slugger.slug(title));
  });
}

// --- plugin ---------------------------------------------------------------------------------

export default function remarkFern(options: FernRemarkOptions) {
  let parse: Parse | null = null;
  let ctx: ExpandContext | null = null;

  async function setup(): Promise<void> {
    if (parse && ctx) return;
    const [{unified}, {default: remarkParse}, {default: remarkMdx}, {default: remarkGfm}, {default: remarkFrontmatter}] = await Promise.all([
      import('unified'),
      import('remark-parse'),
      import('remark-mdx'),
      import('remark-gfm'),
      import('remark-frontmatter'),
    ]);
    const mdx = unified().use(remarkParse).use(remarkFrontmatter, ['yaml']).use(remarkGfm).use(remarkMdx);
    const md = unified().use(remarkParse).use(remarkGfm);
    parse = (src) => mdx.parse(src) as unknown as Node;
    ctx = {
      index: loadSpecIndex(),
      slugify,
      warn: (m) => console.warn(`[spec-data] ${m}`),
      // Spec descriptions are CommonMark: raw HTML in them (`<project_id>`) is shown as text,
      // since MDX would drop or reject it.
      parseMarkdown: (text) => {
        const root = md.parse(text) as unknown as Node;
        walk(root, (n) => {
          if (n.type === 'html') {
            n.type = 'text';
          }
        });
        return (root.children ?? []) as never;
      },
    };
  }

  return async (tree: Node, file: {path?: string; history?: string[]}) => {
    await setup();
    const filePath = file.path ?? file.history?.[0] ?? '<unknown>';
    inlineSnippets(tree, filePath, options.snippetsDir, parse!);
    liftInlineBlocks(tree);
    if (options.specs !== false) expandSpecs(tree, ctx!, filePath);
    normalizeCode(tree);
    paramFieldToc(tree);
    accordionIds(tree);
  };
}
