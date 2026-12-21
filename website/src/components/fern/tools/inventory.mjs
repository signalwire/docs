#!/usr/bin/env node
/**
 * Inventory of capitalized JSX tags (and their props) used in the Fern MDX sources.
 *
 *   node src/components/fern/tools/inventory.mjs [--json out.json]
 *
 * Parses every .md/.mdx under fern/products and fern/snippets with remark-mdx, so tags inside
 * code fences and inline code (cXML verbs, <YOUR_TOKEN> placeholders) are not counted. Files that
 * MDX 3 cannot parse are listed separately and scanned with a code-fence-stripping regex instead.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import fg from 'fast-glob';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkGfm from 'remark-gfm';
import remarkFrontmatter from 'remark-frontmatter';
import {visitParents} from 'unist-util-visit-parents';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../..');
const files = await fg(['fern/products/**/*.{md,mdx}', 'fern/snippets/**/*.{md,mdx}'], {cwd: repo});
const processor = unified().use(remarkParse).use(remarkFrontmatter).use(remarkGfm).use(remarkMdx);

/** name -> {count, files:Set, props: Map<prop, {count, kinds:Set, values: Map}>, parents: Map, inline, block} */
const tags = new Map();
const failed = [];
const imports = new Map();

function rec(name) {
  if (!tags.has(name)) tags.set(name, {count: 0, files: new Set(), props: new Map(), parents: new Map(), inline: 0, block: 0});
  return tags.get(name);
}

for (const rel of files) {
  const src = fs.readFileSync(path.join(repo, rel), 'utf8');
  let tree;
  try {
    tree = processor.parse(src);
  } catch (e) {
    failed.push({file: rel, error: String(e.message).split('\n')[0]});
    const stripped = src.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const m of stripped.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)) {
      const t = rec(m[1]);
      t.count++;
      t.files.add(rel);
    }
    continue;
  }
  visitParents(tree, (node, ancestors) => {
    if (node.type === 'mdxjsEsm') {
      for (const m of node.value.matchAll(/import\s+(.+?)\s+from\s+["']([^"']+)["']/g)) {
        const k = `${m[1]} from "${m[2]}"`;
        imports.set(k, (imports.get(k) ?? 0) + 1);
      }
      return;
    }
    if (node.type !== 'mdxJsxFlowElement' && node.type !== 'mdxJsxTextElement') return;
    if (!node.name || !/^[A-Z]/.test(node.name)) return;
    const t = rec(node.name);
    t.count++;
    t.files.add(rel);
    if (node.type === 'mdxJsxTextElement') t.inline++;
    else t.block++;
    const parent = [...ancestors].reverse().find((a) => (a.type === 'mdxJsxFlowElement' || a.type === 'mdxJsxTextElement') && a.name);
    const pn = parent ? parent.name : '(root)';
    t.parents.set(pn, (t.parents.get(pn) ?? 0) + 1);
    for (const attr of node.attributes) {
      const key = attr.type === 'mdxJsxExpressionAttribute' ? '{...spread}' : attr.name;
      if (!t.props.has(key)) t.props.set(key, {count: 0, kinds: new Set(), values: new Map()});
      const p = t.props.get(key);
      p.count++;
      let kind, val;
      if (attr.value == null) { kind = 'boolean'; val = 'true'; }
      else if (typeof attr.value === 'string') { kind = 'string'; val = attr.value; }
      else { kind = 'expression'; val = `{${attr.value.value}}`; }
      p.kinds.add(kind);
      p.values.set(val, (p.values.get(val) ?? 0) + 1);
    }
  });
}

const out = [...tags.entries()]
  .sort((a, b) => b[1].count - a[1].count)
  .map(([name, t]) => ({
    name,
    count: t.count,
    files: t.files.size,
    inline: t.inline,
    block: t.block,
    parents: Object.fromEntries([...t.parents.entries()].sort((a, b) => b[1] - a[1])),
    props: Object.fromEntries(
      [...t.props.entries()].sort((a, b) => b[1].count - a[1].count).map(([k, p]) => [
        k,
        {
          count: p.count,
          kinds: [...p.kinds],
          distinct: p.values.size,
          top: [...p.values.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([v, c]) => `${v.length > 80 ? v.slice(0, 77) + '...' : v} (${c})`),
        },
      ]),
    ),
  }));

const result = {files: files.length, failed, imports: Object.fromEntries(imports), tags: out};
const jsonIdx = process.argv.indexOf('--json');
if (jsonIdx > 0) fs.writeFileSync(process.argv[jsonIdx + 1], JSON.stringify(result, null, 2));
console.log(`${files.length} files, ${failed.length} failed to parse as MDX 3`);
for (const t of out) {
  console.log(`\n${t.name}: ${t.count} uses in ${t.files} files (block ${t.block}, inline ${t.inline}); parents ${JSON.stringify(t.parents)}`);
  for (const [k, p] of Object.entries(t.props)) console.log(`  ${k} [${p.kinds}] x${p.count} distinct=${p.distinct}: ${p.top.slice(0, 8).join(' | ')}`);
}
