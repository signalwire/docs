#!/usr/bin/env node
/**
 * MDX compile check: the Docusaurus-side replacement for `fern docs md check`.
 *
 * Compiles every .md/.mdx page with MDX 3 (the compiler Docusaurus uses) plus
 * GFM and frontmatter, without running a site build, and reports each file
 * that fails with its line and column. It also checks that every
 * `<Markdown src="/snippets/...">` points at a snippet that exists.
 *
 * What it does not do: render components or resolve imports. A full
 * `docusaurus build` (yarn build:strict) is the final word; this check is the
 * fast loop that runs over every page in seconds.
 *
 * Usage (from website/):
 *   node scripts/platform/check-mdx.mjs                    # docs, changelog and snippets
 *   node scripts/platform/check-mdx.mjs docs/platform      # one folder or file
 *   node scripts/platform/check-mdx.mjs --format detect    # .md as CommonMark, like markdown.format: 'detect'
 *   node scripts/platform/check-mdx.mjs --json report.json
 *
 * Defaults follow the build: DOCS_PATH (else docs), changelog/, and
 * SNIPPETS_PATH (else snippets). Folders that don't exist are skipped.
 * Exit codes: 0 clean, 1 compile errors or missing snippets, 2 usage error.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compile} from '@mdx-js/mdx';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const opts = {targets: [], format: 'mdx', json: null};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else if (a === '--format') opts.format = argv[++i];
    else if (a === '--json') opts.json = argv[++i];
    else if (a.startsWith('--')) {
      console.error(`Unknown option ${a}`);
      process.exit(2);
    } else opts.targets.push(a);
  }
  if (!['mdx', 'detect'].includes(opts.format)) {
    console.error('--format must be mdx or detect');
    process.exit(2);
  }
  return opts;
}

function walk(target, out) {
  if (!fs.existsSync(target)) return out;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    if (/\.mdx?$/.test(target)) out.push(target);
    return out;
  }
  for (const entry of fs.readdirSync(target, {withFileTypes: true})) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    walk(path.join(target, entry.name), out);
  }
  return out;
}

const SNIPPET_RE = /<Markdown\s+[^>]*src=["']([^"']+)["']/g;

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const docsPath = path.resolve(SITE_DIR, process.env.DOCS_PATH || 'docs');
  const snippetsDir = path.resolve(SITE_DIR, process.env.SNIPPETS_PATH || 'snippets');
  const targets = opts.targets.length
    ? opts.targets.map((t) => path.resolve(process.cwd(), t))
    : [docsPath, path.resolve(SITE_DIR, 'changelog'), snippetsDir];

  const files = targets.flatMap((t) => walk(t, []));
  if (files.length === 0) {
    console.error(`No .md/.mdx files under: ${targets.map((t) => path.relative(SITE_DIR, t)).join(', ')}`);
    process.exit(2);
  }

  const failures = [];
  const missingSnippets = [];
  const started = Date.now();
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const format = opts.format === 'detect' && file.endsWith('.md') ? 'md' : 'mdx';
    try {
      await compile({value: source, path: file}, {format, remarkPlugins: [remarkFrontmatter, remarkGfm]});
    } catch (err) {
      failures.push({
        file: path.relative(SITE_DIR, file),
        line: err.line ?? err.place?.line ?? err.position?.start?.line ?? null,
        column: err.column ?? err.place?.column ?? err.position?.start?.column ?? null,
        message: String(err.reason ?? err.message).split('\n')[0],
      });
    }
    for (const m of source.matchAll(SNIPPET_RE)) {
      const src = m[1];
      if (!src.startsWith('/snippets/')) continue;
      const target = path.join(snippetsDir, src.slice('/snippets/'.length));
      if (!fs.existsSync(target)) missingSnippets.push({file: path.relative(SITE_DIR, file), src});
    }
  }

  for (const f of failures) console.log(`error  ${f.file}:${f.line ?? '?'}:${f.column ?? '?'}  ${f.message}`);
  for (const s of missingSnippets) console.log(`error  ${s.file}  <Markdown src="${s.src}"> not found under ${path.relative(SITE_DIR, snippetsDir)}/`);
  console.log(
    `\nChecked ${files.length} files in ${((Date.now() - started) / 1000).toFixed(1)}s: ` +
      `${failures.length} compile errors, ${missingSnippets.length} missing snippets.`,
  );
  if (opts.json) fs.writeFileSync(opts.json, JSON.stringify({files: files.length, failures, missingSnippets}, null, 2));
  process.exit(failures.length || missingSnippets.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
