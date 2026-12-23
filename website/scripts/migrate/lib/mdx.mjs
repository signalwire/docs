/**
 * Fern MDX body -> Docusaurus MDX body.
 *
 * Edits are positional: the body is parsed with remark-mdx (+ GFM) only to find
 * offsets, and every change is a splice into the original text, so everything
 * we don't need to touch stays byte-for-byte identical (no re-serialisation).
 *
 * Rules (each is listed in website/migration/notes/content.md):
 *  1. <Markdown src="/snippets/x.mdx" /> is replaced by the converted snippet
 *     body, inlined at the same indentation (recursively). Snippet ESM imports
 *     are hoisted to the top of the page and de-duplicated.
 *  2. Intrinsic (lowercase) JSX elements: HTML attribute names become React
 *     prop names (class -> className, for -> htmlFor, tabindex -> tabIndex ...),
 *     and string `style` attributes become style objects. React throws on a
 *     string style during SSG; Fern's renderer accepted it.
 *  3. JSX string attributes that point at Fern assets ("/assets/...") get the
 *     /docs base path, because raw JSX attributes are not rewritten by
 *     Docusaurus (markdown images are, and keep their /assets/... form).
 *  4. Code fences: Fern's bare-word titles (```ts Browser {1}) become
 *     title="Browser"; {line highlights}, title="...", and other key=value
 *     options (maxLines, startLine, wordWrap) are kept in the metastring.
 *  5. Expressions that are a bare undefined identifier ({query}, ${VAR}) are
 *     escaped to literal text. They are prose placeholders; MDX would throw a
 *     ReferenceError at render time.
 *  7. Fern custom heading ids ("## Title [#id]") become the Docusaurus comment form ({/ * #id * /, without the spaces}).
 *  6. Internal /docs links (markdown links, reference definitions, JSX `href`)
 *     that point at a URL Fern answers without a page of its own (default
 *     version alias, a fern/redirects.yml rule, a product/tab root) are
 *     rewritten to the page Fern ends up on (see links.mjs).
 */
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkGfm from 'remark-gfm';
import {visit, SKIP} from 'unist-util-visit';

/** HTML elements that may only hold phrasing content. */
const PHRASING_HTML = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption', 'summary', 'label', 'strong', 'em']);

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkGfm);

export function parseMdx(body) {
  return parser.parse(body);
}

/** HTML attribute -> React prop, for intrinsic elements. */
const ATTR_RENAMES = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  maxlength: 'maxLength',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  frameborder: 'frameBorder',
  allowfullscreen: 'allowFullScreen',
  autoplay: 'autoPlay',
  playsinline: 'playsInline',
  srcset: 'srcSet',
  crossorigin: 'crossOrigin',
  referrerpolicy: 'referrerPolicy',
  autocomplete: 'autoComplete',
  enterkeyhint: 'enterKeyHint',
  contenteditable: 'contentEditable',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'xlink:href': 'xlinkHref',
  'xmlns:xlink': 'xmlnsXlink',
};

/** "width: 100%; aspect-ratio: 16/9" -> {{width: '100%', aspectRatio: '16/9'}} */
export function styleStringToObject(style) {
  const props = [];
  for (const decl of style.split(';')) {
    const i = decl.indexOf(':');
    if (i === -1) continue;
    const prop = decl.slice(0, i).trim();
    const value = decl.slice(i + 1).trim();
    if (!prop) continue;
    const key = prop.startsWith('--') ? JSON.stringify(prop) : prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const safeKey = /^[A-Za-z_$][\w$]*$/.test(key) || key.startsWith('"') ? key : JSON.stringify(key);
    props.push(`${safeKey}: ${JSON.stringify(value)}`);
  }
  return `{{${props.join(', ')}}}`;
}

/**
 * Convert a Fern code-fence metastring to Docusaurus.
 * Fern treats the free text of the meta (outside {..} and key=value) as the title.
 */
export function convertCodeMeta(meta) {
  if (!meta) return meta;
  const tokens = [];
  const re = /(\{[^}]*\})|([A-Za-z][\w-]*=(?:"[^"]*"|'[^']*'|\{[^}]*\}|\S+))|("[^"]*")|(\S+)/g;
  let m;
  const words = [];
  while ((m = re.exec(meta))) {
    if (m[1] || m[2]) tokens.push(m[0]);
    else words.push(m[3] ? m[3].slice(1, -1) : m[4]);
  }
  const hasTitle = tokens.some((t) => /^title=/.test(t));
  if (words.length && !hasTitle) tokens.unshift(`title=${JSON.stringify(words.join(' '))}`);
  else if (words.length) tokens.push(...words); // keep unknown words if a title= exists
  return tokens.join(' ');
}

const IDENT = /^\s*[A-Za-z_$][\w$]*\s*$/;

/**
 * @param {string} body  Fern MDX body (frontmatter removed)
 * @param {object} opts
 * @param {(src: string, from: string) => {body: string, imports: string[]}|null} opts.resolveSnippet
 * @param {string} opts.file  repo-relative path, for messages
 * @param {(kind: string, msg: string) => void} opts.warn
 * @param {(kind: string) => void} [opts.count]
 * @returns {{body: string, imports: string[]}}
 */
export function convertBody(body, opts) {
  const {resolveSnippet, file, warn, count = () => {}} = opts;
  const tree = parseMdx(body);
  /** @type {{start: number, end: number, text: string}[]} */
  const edits = [];
  const imports = [];
  const defined = new Set();

  visit(tree, (node) => {
    if (node.type === 'mdxjsEsm') {
      // Keep page-level ESM where it is; record names it defines.
      for (const m of node.value.matchAll(/\b(?:import|export)\s+(?:const|let|function)?\s*\{?([^}=;]*)\}?/g)) {
        for (const name of m[1].split(/[\s,]+/)) if (/^[A-Za-z_$][\w$]*$/.test(name)) defined.add(name);
      }
    }
  });

  visit(tree, (node, index, parent) => {
    // 1. Snippet includes
    if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name === 'Markdown') {
      const srcAttr = node.attributes.find((a) => a.type === 'mdxJsxAttribute' && a.name === 'src');
      const others = node.attributes.filter((a) => a !== srcAttr);
      if (!srcAttr || typeof srcAttr.value !== 'string') {
        warn('snippet', `${file}: <Markdown> without a literal src; left as-is`);
        return SKIP;
      }
      if (others.length) warn('snippet', `${file}: <Markdown src="${srcAttr.value}"> has extra props (${others.map((a) => a.name).join(', ')}); Fern ignores them, dropped`);
      const snip = resolveSnippet(srcAttr.value, file);
      if (!snip) {
        warn('snippet', `${file}: snippet ${srcAttr.value} not found; left as <Markdown>`);
        return SKIP;
      }
      count('snippet-inlined');
      imports.push(...snip.imports);
      const start = node.position.start.offset;
      const end = node.position.end.offset;
      const lineStart = body.lastIndexOf('\n', start - 1) + 1;
      const indent = body.slice(lineStart, start);
      const pureIndent = /^[ \t]*$/.test(indent) ? indent : '';
      const content = snip.body.replace(/^\s*\n|\s+$/g, '');
      if (node.type === 'mdxJsxTextElement') {
        // Inline position (rare): keep on one line when the snippet is one paragraph.
        if (content.includes('\n\n')) warn('snippet', `${file}: multi-paragraph snippet ${srcAttr.value} used inline`);
        edits.push({start, end, text: content.replace(/\n/g, ' ')});
      } else {
        const lines = content.split('\n').map((l, i) => (i === 0 || l === '' ? l : pureIndent + l));
        edits.push({start, end, text: lines.join('\n')});
      }
      return SKIP;
    }

    // 2 + 3. JSX attributes
    if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
      const intrinsic = node.name && /^[a-z]/.test(node.name) && !node.name.includes('.');
      // <p className="x">\n  text\n</p> makes MDX wrap the text in a Markdown paragraph, a <p>
      // inside the <p>. Written on one line, the element is phrasing inside a paragraph instead,
      // which the MDX `p` component (src/theme/MDXComponents) renders without a wrapper.
      const only = node.children?.length === 1 ? node.children[0] : null;
      if (node.type === 'mdxJsxFlowElement' && PHRASING_HTML.has(node.name) && only?.type === 'paragraph' && only.position) {
        const pStart = only.position.start.offset;
        const pEnd = only.position.end.offset;
        const open = body.lastIndexOf('>', pStart - 1) + 1;
        const close = body.indexOf('<', pEnd);
        if (open > 0 && close !== -1 && !body.slice(open, pStart).trim() && !body.slice(pEnd, close).trim()) {
          edits.push({start: open, end: pStart, text: ''}, {start: pEnd, end: close, text: ''});
          count('phrasing-html-joined');
        }
      }
      for (const attr of node.attributes) {
        if (attr.type !== 'mdxJsxAttribute' || !attr.position) continue;
        const aStart = attr.position.start.offset;
        const aEnd = attr.position.end.offset;
        const raw = body.slice(aStart, aEnd);
        let name = attr.name;
        let valueText = raw.slice(attr.name.length); // ="..." or ={...} or ''
        let changed = false;
        if (intrinsic && ATTR_RENAMES[name.toLowerCase()] && name === name.toLowerCase()) {
          name = ATTR_RENAMES[name.toLowerCase()];
          changed = true;
          count(`attr-${attr.name}`);
        }
        if (intrinsic && attr.name === 'style' && typeof attr.value === 'string') {
          valueText = '=' + styleStringToObject(attr.value);
          changed = true;
          count('style-object');
        }
        if (typeof attr.value === 'string' && attr.name === 'href' && opts.resolveLink) {
          const to = opts.resolveLink(attr.value, file);
          if (to) {
            valueText = '=' + JSON.stringify(to);
            changed = true;
            count('link-rewritten');
          }
        }
        if (typeof attr.value === 'string' && /^\/assets\//.test(attr.value)) {
          valueText = '=' + JSON.stringify('/docs' + attr.value);
          changed = true;
          count('asset-attr');
        }
        if (changed) edits.push({start: aStart, end: aEnd, text: name + valueText});
      }
      return;
    }

    // 6. Internal links (markdown links and link reference definitions)
    if ((node.type === 'link' || node.type === 'definition') && opts.resolveLink && typeof node.url === 'string' && node.url.startsWith('/docs')) {
      const to = opts.resolveLink(node.url, file);
      if (to && node.position) {
        const start = node.position.start.offset;
        const end = node.position.end.offset;
        const raw = body.slice(start, end);
        const at = node.type === 'link' ? raw.lastIndexOf('](' + node.url) : raw.indexOf(node.url);
        if (at !== -1) {
          const off = node.type === 'link' ? at + 2 : at;
          edits.push({start: start + off, end: start + off + node.url.length, text: to});
          count('link-rewritten');
        } else warn('link', `${file}: could not locate link target ${node.url}`);
      }
      return;
    }

    // 7. Fern custom heading ids: "## Title [#my-id]" -> "## Title {/* #my-id */}", the
    //    Docusaurus syntax that works without MDX 1 compat (future.v4 turns that off).
    if (node.type === 'heading' && node.position) {
      const start = node.position.start.offset;
      const end = node.position.end.offset;
      const raw = body.slice(start, end);
      const m = /\[#([A-Za-z0-9_-]+)\]\s*$/.exec(raw);
      if (m) {
        edits.push({start: start + m.index, end: start + m.index + m[0].trimEnd().length, text: `{/* #${m[1]} */}`});
        count('heading-id');
      }
      return;
    }

    // 4. Code fence meta
    if (node.type === 'code' && node.meta) {
      const conv = convertCodeMeta(node.meta);
      if (conv !== node.meta) {
        const start = node.position.start.offset;
        const firstLineEnd = body.indexOf('\n', start);
        const line = body.slice(start, firstLineEnd === -1 ? undefined : firstLineEnd);
        const at = line.lastIndexOf(node.meta);
        if (at !== -1) {
          edits.push({start: start + at, end: start + at + node.meta.length, text: conv});
          count('code-meta');
        } else warn('code-meta', `${file}: could not locate code meta "${node.meta}"`);
      }
      return;
    }

    // 5. Bare identifier expressions
    if ((node.type === 'mdxTextExpression' || node.type === 'mdxFlowExpression') && IDENT.test(node.value) && !defined.has(node.value.trim())) {
      const start = node.position.start.offset;
      const end = node.position.end.offset;
      edits.push({start, end, text: '\\{' + node.value + '\\}'});
      count('escaped-expression');
      warn('expression', `${file}: {${node.value.trim()}} is not defined; rendered as literal text`);
    }
  });

  edits.sort((a, b) => b.start - a.start);
  let out = body;
  let lastStart = Infinity;
  for (const e of edits) {
    if (e.end > lastStart) {
      warn('overlap', `${file}: overlapping edits at ${e.start}; skipped one`);
      continue;
    }
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    lastStart = e.start;
  }
  return {body: out, imports};
}

/** Pull top-level `import ... from` statements out of a body (used for snippets). */
export function extractImports(body) {
  const tree = parseMdx(body);
  const ranges = [];
  for (const node of tree.children) {
    if (node.type === 'mdxjsEsm' && /^\s*import\b/.test(node.value)) ranges.push([node.position.start.offset, node.position.end.offset, node.value]);
  }
  let out = body;
  for (const [s, e] of ranges.reverse()) out = out.slice(0, s) + out.slice(e);
  return {body: out, imports: ranges.map((r) => r[2].trim())};
}

export const SNIPPET_PREFIX = '/snippets/';
export const snippetPathFor = (fernDir, src) => path.join(fernDir, src.replace(/^\//, ''));
