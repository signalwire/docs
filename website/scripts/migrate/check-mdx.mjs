#!/usr/bin/env node
/**
 * yarn migrate:check — fast MDX 3 compile check of the generated content
 * (website/docs, website/changelog, website/snippets), without a full build.
 *
 * Compiles every file with @mdx-js/mdx using the same syntax extensions
 * Docusaurus enables (GFM, directives, frontmatter), then scans the tree for
 * things that compile but break at render time:
 *   - string `style` attributes on intrinsic elements (React throws during SSG)
 *   - HTML attribute names React rejects (class, for, ...)
 *   - expressions that are a bare identifier nothing defines (ReferenceError)
 *   - JSX components that are neither imported nor provided by
 *     src/theme/MDXComponents.tsx (MDX throws "Expected component X to be defined")
 *
 * Usage: node scripts/migrate/check-mdx.mjs [--json out.json] [paths...]
 */
import fs from 'node:fs';
import path from 'node:path';
import {compile} from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import remarkFrontmatter from 'remark-frontmatter';
import {visit} from 'unist-util-visit';
import {SITE_DIR} from './lib/util.mjs';

const argv = process.argv.slice(2);
let jsonOut = null;
const roots = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--json') jsonOut = argv[++i];
  else roots.push(path.resolve(argv[i]));
}
if (!roots.length) roots.push(...['docs', 'changelog', 'snippets'].map((d) => path.join(SITE_DIR, d)));

/** Component names MDXComponents provides (parsed from the file, so the check follows the components area). */
function providedComponents() {
  const names = new Set();
  const file = path.join(SITE_DIR, 'src/theme/MDXComponents.tsx');
  if (!fs.existsSync(file)) return names;
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/['"]([A-Z][A-Za-z0-9]*)['"]/g)) names.add(m[1]);
  for (const m of src.matchAll(/^\s*([A-Z][A-Za-z0-9]*)\s*[,:]/gm)) names.add(m[1]);
  return names;
}
const provided = providedComponents();
// Docusaurus's own MDXComponents
for (const n of ['Head', 'Details', 'Admonition', 'Mermaid', 'CodeBlock', 'Tabs', 'TabItem']) provided.add(n);

const BAD_ATTRS = new Set(['class', 'for', 'tabindex', 'frameborder', 'allowfullscreen', 'srcset', 'crossorigin', 'readonly', 'maxlength', 'colspan', 'rowspan']);

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  const st = fs.statSync(dir);
  if (st.isFile()) {
    yield dir;
    return;
  }
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(abs);
    else if (/\.mdx?$/.test(e.name)) yield abs;
  }
}

const problems = [];
const componentUse = new Map();
let n = 0;
const t0 = Date.now();
for (const root of roots) {
  for (const file of walk(root)) {
    n++;
    const rel = path.relative(SITE_DIR, file);
    const src = fs.readFileSync(file, 'utf8');
    let tree;
    try {
      await compile(src, {
        format: file.endsWith('.md') ? 'md' : 'mdx',
        remarkPlugins: [remarkFrontmatter, remarkGfm, remarkDirective, () => (t) => void (tree = t)],
      });
    } catch (err) {
      problems.push({file: rel, kind: 'compile', message: `${err.line ?? '?'}:${err.column ?? '?'} ${err.reason ?? err.message}`});
      continue;
    }
    const imported = new Set();
    visit(tree, 'mdxjsEsm', (node) => {
      for (const m of node.value.matchAll(/import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from/g)) {
        if (m[1]) imported.add(m[1]);
        for (const name of (m[2] ?? '').split(',')) {
          const local = name.split(/\s+as\s+/).pop().trim();
          if (local) imported.add(local);
        }
      }
    });
    visit(tree, (node) => {
      if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
        const name = node.name;
        if (name && /^[A-Z]/.test(name)) {
          const base = name.split('.')[0];
          if (!componentUse.has(name)) componentUse.set(name, new Set());
          componentUse.get(name).add(rel);
          if (!imported.has(base) && !provided.has(base)) problems.push({file: rel, kind: 'unknown-component', message: `<${name}> is neither imported nor in MDXComponents`});
        } else if (name) {
          for (const a of node.attributes) {
            if (a.type !== 'mdxJsxAttribute') continue;
            if (a.name === 'style' && typeof a.value === 'string') problems.push({file: rel, kind: 'style-string', message: `<${name} style="${a.value}">`});
            if (BAD_ATTRS.has(a.name)) problems.push({file: rel, kind: 'html-attr', message: `<${name} ${a.name}=...>`});
          }
        }
      }
      if ((node.type === 'mdxTextExpression' || node.type === 'mdxFlowExpression') && /^\s*[A-Za-z_$][\w$]*\s*$/.test(node.value) && !imported.has(node.value.trim())) {
        problems.push({file: rel, kind: 'undefined-identifier', message: `{${node.value.trim()}}`});
      }
    });
  }
}

const byKind = {};
for (const p of problems) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;
console.log(`[migrate:check] ${n} files in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${problems.length} problems ${JSON.stringify(byKind)}`);
for (const p of problems.slice(0, 60)) console.log(`  - [${p.kind}] ${p.file}: ${p.message}`);
const components = Object.fromEntries([...componentUse].sort().map(([k, v]) => [k, v.size]));
console.log(`[migrate:check] JSX components used (name: files): ${JSON.stringify(components)}`);
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({files: n, problems, components}, null, 2) + '\n');
process.exit(problems.some((p) => p.kind === 'compile') ? 1 : 0);
