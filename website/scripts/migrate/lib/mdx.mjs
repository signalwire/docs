/**
 * Fern MDX body -> Docusaurus MDX body.
 *
 * The body is parsed only to find offsets, and every change is a splice into the original text, so
 * everything else stays byte for byte the same:
 *
 * - `<Markdown src="/snippets/x.mdx" />` becomes the component of that partial, imported by pages.mjs.
 * - HTML elements get React's attribute names, and a style object for a `style` string.
 * - `/assets/...` in a JSX attribute gets the /docs base path, which Docusaurus adds to Markdown images only.
 * - The free text of a code fence is its title.
 * - `{query}` with no such variable is a placeholder in prose, so it is escaped.
 * - `## Title [#id]` gets the Docusaurus form of a heading id.
 * - A link to a URL without a page of its own goes to the page it ends up on (links.mjs).
 */
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkGfm from 'remark-gfm';
import {visit, SKIP} from 'unist-util-visit';

/** HTML elements that may only hold phrasing content. */
const PHRASING_HTML = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption', 'summary', 'label', 'strong', 'em']);

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkGfm);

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

const isJsx = (node) => node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';

/** `common/_status-callback-advisory.mdx` -> `StatusCallbackAdvisory` */
const componentName = (src) => {
  const words = src.split('/').at(-1).replace(/\.mdx?$/, '').split(/[-_]+/).filter(Boolean);
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
};

/**
 * @param {string} body  Fern MDX without its front matter
 * @param {{file: string, resolveLink: (url: string) => string | null}} options  `file` is for messages
 * @returns {{body: string, snippets: {name: string, src: string}[]}}
 */
export function convertBody(body, {file, resolveLink}) {
  const tree = parser.parse(body);
  /** @type {{start: number, end: number, text: string}[]} */
  const edits = [];
  const snippets = [];
  const defined = new Set();

  visit(tree, (node) => {
    if (node.type === 'mdxjsEsm') {
      // Keep page-level ESM where it is; record names it defines.
      for (const m of node.value.matchAll(/\b(?:import|export)\s+(?:const|let|function)?\s*\{?([^}=;]*)\}?/g)) {
        for (const name of m[1].split(/[\s,]+/)) if (/^[A-Za-z_$][\w$]*$/.test(name)) defined.add(name);
      }
    }
  });

  visit(tree, (node) => {
    if (isJsx(node) && node.name === 'Markdown') {
      const src = node.attributes.find((a) => a.name === 'src').value.replace('/snippets/', '');
      const name = componentName(src);
      if (!snippets.some((s) => s.name === name)) snippets.push({name, src});
      edits.push({start: node.position.start.offset, end: node.position.end.offset, text: `<${name} />`});
      return SKIP;
    }

    if (isJsx(node)) {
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
        }
        if (intrinsic && attr.name === 'style' && typeof attr.value === 'string') {
          valueText = '=' + styleStringToObject(attr.value);
          changed = true;
        }
        if (typeof attr.value === 'string' && attr.name === 'href') {
          const to = resolveLink(attr.value);
          if (to) {
            valueText = '=' + JSON.stringify(to);
            changed = true;
          }
        }
        if (typeof attr.value === 'string' && /^\/assets\//.test(attr.value)) {
          valueText = '=' + JSON.stringify('/docs' + attr.value);
          changed = true;
        }
        if (changed) edits.push({start: aStart, end: aEnd, text: name + valueText});
      }
      return;
    }

    if ((node.type === 'link' || node.type === 'definition') && node.url.startsWith('/docs')) {
      const to = resolveLink(node.url);
      if (to && node.position) {
        const start = node.position.start.offset;
        const end = node.position.end.offset;
        const raw = body.slice(start, end);
        const at = node.type === 'link' ? raw.lastIndexOf('](' + node.url) : raw.indexOf(node.url);
        if (at !== -1) {
          const off = node.type === 'link' ? at + 2 : at;
          edits.push({start: start + off, end: start + off + node.url.length, text: to});
        } else throw new Error(`${file}: could not locate link target ${node.url}`);
      }
      return;
    }

    if (node.type === 'heading' && node.position) {
      const start = node.position.start.offset;
      const end = node.position.end.offset;
      const raw = body.slice(start, end);
      const m = /\[#([A-Za-z0-9_-]+)\]\s*$/.exec(raw);
      if (m) {
        edits.push({start: start + m.index, end: start + m.index + m[0].trimEnd().length, text: `{/* #${m[1]} */}`});
      }
      return;
    }

    if (node.type === 'code' && node.meta) {
      const conv = convertCodeMeta(node.meta);
      if (conv !== node.meta) {
        const start = node.position.start.offset;
        const firstLineEnd = body.indexOf('\n', start);
        const line = body.slice(start, firstLineEnd === -1 ? undefined : firstLineEnd);
        const at = line.lastIndexOf(node.meta);
        if (at !== -1) {
          edits.push({start: start + at, end: start + at + node.meta.length, text: conv});
        } else throw new Error(`${file}: could not locate code meta "${node.meta}"`);
      }
      return;
    }

    if ((node.type === 'mdxTextExpression' || node.type === 'mdxFlowExpression') && IDENT.test(node.value) && !defined.has(node.value.trim())) {
      const start = node.position.start.offset;
      const end = node.position.end.offset;
      edits.push({start, end, text: '\\{' + node.value + '\\}'});
    }
  });

  edits.sort((a, b) => b.start - a.start);
  let out = body;
  let lastStart = Infinity;
  for (const e of edits) {
    if (e.end > lastStart) throw new Error(`${file}: overlapping edits at ${e.start}`);
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    lastStart = e.start;
  }
  return {body: out, snippets};
}
