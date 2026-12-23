/**
 * Page, snippet and changelog conversion.
 */
import fs from 'node:fs';
import path from 'node:path';
import {FERN_DIR, OUT, readText, repoRel, splitFrontmatter, urlToSlug} from './util.mjs';
import {convertBody, extractImports} from './mdx.mjs';
import {mapFrontmatter, orderKeys, stringifyFrontmatter} from './frontmatter.mjs';

export class Converter {
  constructor({log, out, links}) {
    this.log = log;
    this.out = out;
    this.links = links;
    this.counts = {};
    /** snippet abs path -> {body, imports} (converted) */
    this.snippetCache = new Map();
    this.snippetStack = [];
    this.snippetUsers = new Map();
  }

  count = (kind) => {
    this.counts[kind] = (this.counts[kind] ?? 0) + 1;
  };

  warn = (kind, message) => this.log.warn(kind, message);

  resolveLink = (url, from) => (this.links ? this.links.resolve(url, from) : null);

  bodyOpts(file) {
    return {resolveSnippet: this.resolveSnippet, resolveLink: this.resolveLink, file, warn: this.warn, count: this.count};
  }

  /** Resolve a Fern snippet path ("/snippets/x.mdx") to its converted body. */
  resolveSnippet = (src, from) => {
    const abs = path.join(FERN_DIR, src.replace(/^\/+/, ''));
    if (!abs.startsWith(path.join(FERN_DIR, 'snippets') + path.sep) || !fs.existsSync(abs)) return null;
    if (!this.snippetUsers.has(abs)) this.snippetUsers.set(abs, new Set());
    this.snippetUsers.get(abs).add(from);
    if (this.snippetCache.has(abs)) return this.snippetCache.get(abs);
    if (this.snippetStack.includes(abs)) {
      this.warn('snippet', `snippet include cycle at ${repoRel(abs)}`);
      return null;
    }
    this.snippetStack.push(abs);
    const {body: raw} = splitFrontmatter(readText(abs));
    const {body: noImports, imports: own} = extractImports(raw);
    const conv = convertBody(noImports, this.bodyOpts(repoRel(abs)));
    this.snippetStack.pop();
    const res = {body: conv.body, imports: [...own, ...conv.imports]};
    this.snippetCache.set(abs, res);
    return res;
  };

  /** Convert one MDX file to Docusaurus text. */
  convertFile(abs, {slug, extraData = {}, omitKeys = []} = {}) {
    const source = repoRel(abs);
    const {data: fm, body} = splitFrontmatter(readText(abs));
    const {data, head} = mapFrontmatter(fm, {slug, source, warn: this.warn});
    for (const k of omitKeys) delete data[k];
    const ordered = orderKeys({...data, ...extraData});
    const conv = convertBody(body, this.bodyOpts(source));
    return assemble(ordered, head, conv);
  }

  /** Write every converted snippet to website/snippets (a mirror of fern/snippets, per MIGRATION.md). */
  writeSnippetMirror() {
    const root = path.join(FERN_DIR, 'snippets');
    for (const entry of fs.readdirSync(root, {recursive: true, withFileTypes: true})) {
      if (!entry.isFile()) continue;
      const abs = path.join(entry.parentPath ?? entry.path, entry.name);
      const rel = path.relative(root, abs);
      const dest = path.join(OUT.snippets, rel);
      if (/\.mdx?$/.test(entry.name)) {
        const res = this.resolveSnippet('/snippets/' + rel.split(path.sep).join('/'), '(mirror)');
        this.snippetUsers.get(abs)?.delete('(mirror)');
        const imports = res.imports.length ? res.imports.join('\n') + '\n\n' : '';
        const note = `GENERATED from ${repoRel(abs)} by yarn migrate:content. Do not edit.`;
        const header = entry.name.endsWith('.md') ? `<!-- ${note} -->` : `{/* ${note} */}`;
        this.out.write(dest, `${header}\n\n${imports}${res.body.replace(/^\n+/, '')}`);
      } else this.out.copy(dest, abs);
    }
  }
}

function assemble(data, head, conv) {
  let body = conv.body.replace(/^\s*\n/, '');
  // Keep the page's own leading import lines first, then hoisted snippet imports, then <head>.
  const own = /^(?:import\s[^\n]*\n)+\n*/.exec(body);
  const ownImports = own ? own[0].trimEnd() : '';
  if (own) body = body.slice(own[0].length);
  const hoisted = [...new Set(conv.imports)].filter((imp) => !ownImports.includes(imp) && !body.includes(imp));
  const lead = [];
  const imports = [ownImports, ...hoisted].filter(Boolean).join('\n');
  if (imports) lead.push(imports);
  if (head.length) lead.push(`<head>\n${head.map((h) => '  ' + h).join('\n')}\n</head>`);
  return stringifyFrontmatter(data) + '\n' + (lead.length ? lead.join('\n\n') + '\n\n' : '') + body;
}

// ------------------------------------------------------------------ changelog

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Fern changelog folder -> Docusaurus blog content. Entry `YYYY-MM-DD.mdx` is served at
 * <changelog url>/YYYY/M/D (no zero padding) with the title "Month D, YYYY", as on the live site.
 * overview.mdx becomes `_overview.mdx`, a partial the changelog list page renders as its intro.
 */
export function convertChangelog({converter, out, node, log}) {
  const entries = [];
  const feed = [];
  let overview = null;
  for (const name of fs.readdirSync(node.dir).sort()) {
    const abs = path.join(node.dir, name);
    if (name === 'overview.mdx') {
      overview = abs;
      continue;
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})\.mdx?$/.exec(name);
    if (!m) {
      log.warn('changelog', `skipping ${repoRel(abs)}: not a YYYY-MM-DD.mdx entry`);
      continue;
    }
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const postSlug = `/${y}/${mo}/${d}`;
    const url = `${node.url}${postSlug}`;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    const converted = converter.convertFile(abs, {
      slug: postSlug,
      extraData: {title: `${MONTHS[mo - 1]} ${d}, ${y}`, date},
    });
    const {text, sections, tags} = splitChangelogSections(converted, date);
    out.write(path.join(OUT.changelog, name.replace(/\.md$/, '.mdx')), text);
    entries.push({source: abs, url});
    sections.forEach((s, i) => {
      const file = `${date}-${i}.mdx`;
      out.write(
        path.join(OUT.changelog, '_entries', file),
        `{/* GENERATED from ${repoRel(abs)} by yarn migrate:content. Preview of one entry on the changelog index. */}\n\n` +
          (s.imports.length ? s.imports.join('\n') + '\n\n' : '') +
          s.body,
      );
      feed.push({date, file, title: s.title, href: i === 0 ? url : `${url}#${s.id}`, tags, text: s.text});
    });
  }
  // Newest date first; entries within a date keep their order in the file.
  feed.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  out.write(path.join(OUT.changelog, '_entries', 'index.js'), changelogFeedModule(feed));
  let overviewData = null;
  if (overview) {
    const {data, body} = splitFrontmatter(readText(overview));
    overviewData = data;
    const conv = convertBody(body, converter.bodyOpts(repoRel(overview)));
    const imports = [...new Set(conv.imports)];
    out.write(
      path.join(OUT.changelog, '_overview.mdx'),
      `{/* GENERATED from ${repoRel(overview)} by yarn migrate:content. Intro of the changelog list page. */}\n\n` +
        (imports.length ? imports.join('\n') + '\n\n' : '') +
        conv.body.replace(/^\s*\n/, ''),
    );
  }
  return {entries, overview, overviewData};
}

/**
 * Fern's heading anchor (github-slugger rules): lowercase, drop punctuation other
 * than '-' and '_', each whitespace character becomes '-'. So "Usage & Billing"
 * is "usage--billing" and "`<Say>`" is "say", as on the live site.
 */
function fernHeadingSlug(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Markdown inline text as plain text: code ticks, links, emphasis and tags removed. */
function plainText(md) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * One changelog date file holds one entry per `##` heading. Fern gives each
 * heading the id `<YYYY-MM-DD>-<slug>` and lists every heading as its own card
 * on the index. Returns the post text with those ids pinned (Docusaurus'
 * MDX heading-id comment after the title), plus each
 * section (title, id, body, imports it may need) for the index previews.
 */
function splitChangelogSections(converted, date) {
  const fm = /^---\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n/.exec(converted);
  const head = fm ? fm[0] : '';
  const {data} = splitFrontmatter(converted);
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];
  const lines = converted.slice(head.length).split('\n');
  const imports = lines.filter((l) => /^import\s/.test(l));
  const sections = [];
  let fence = null;
  let current = null;
  const out = lines.map((line) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1];
      else if (line.trim().startsWith(fence)) fence = null;
    }
    const h = !fence && /^##\s+(.+?)\s*$/.exec(line);
    if (h && !/\{\/\*\s*#[^*]+\*\/\}$/.test(h[1])) {
      const title = plainText(h[1]);
      const id = `${date}-${fernHeadingSlug(title)}`;
      current = {title, id, lines: []};
      sections.push(current);
      return `## ${h[1]} {/* #${id} */}`;
    }
    if (current && !/^import\s/.test(line)) current.lines.push(line);
    return line;
  });
  return {
    text: head + out.join('\n'),
    tags,
    sections: sections.map((s) => {
      const body = s.lines.join('\n').trim() + '\n';
      return {title: s.title, id: s.id, body, imports, text: plainText(body.replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, ''))};
    }),
  };
}

/** ES module the changelog index imports: every entry, newest first, with its preview component. */
function changelogFeedModule(feed) {
  const imports = feed.map((e, i) => `import Preview${i} from './${e.file}';`).join('\n');
  const items = feed
    .map(
      (e, i) =>
        `  {date: ${JSON.stringify(e.date)}, title: ${JSON.stringify(e.title)}, href: ${JSON.stringify(e.href)}, tags: ${JSON.stringify(e.tags)}, text: ${JSON.stringify(e.text)}, Preview: Preview${i}},`,
    )
    .join('\n');
  return `// GENERATED by yarn migrate:content from the Fern changelog. One item per \`##\` entry, newest first.\n${imports}\n\nexport default [\n${items}\n];\n`;
}

export {urlToSlug};
