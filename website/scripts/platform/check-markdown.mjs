#!/usr/bin/env node
/**
 * Checks every Markdown export in a finished build (no network). All findings are errors:
 *
 *   envelope   the preamble comes first, then exactly one `# Title`
 *   residue    no JSX, `import`, comments, `[object Object]`, or API explorer labels outside code
 *   fences     balanced; as many mermaid diagrams as the MDX source
 *   tables     every row has the header's cells, and no column is empty
 *   links      internal links resolve to a built file, and page links end in .md
 *   API pages  the method and URL, and the sections the operation needs
 *   types      on Relay pages, a named type is defined, and a type under "## Types" is used
 *   paths      no field path repeats its own names (`a[].b[].a[].b[].c`)
 *   size       nothing over 100 KB that isn't in LARGE
 *   golden     40 pages keep the fields, types, flags and headings of Fern's exports
 *              (migration/fixtures/markdown/golden.json)
 *
 * Usage (from website/):
 *   node scripts/platform/check-markdown.mjs [--build build]
 *   node scripts/platform/check-markdown.mjs --write-golden <folder of Fern exports>
 *
 * Exit codes: 0 clean, 1 errors, 2 usage error.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GOLDEN_FILE = path.join(SITE_DIR, 'migration/fixtures/markdown/golden.json');
const MAX_BYTES = 100_000;

/** Exports that may pass MAX_BYTES, and why. */
const LARGE = {
  'apis/rest/calls/call-commands': '42 commands on one endpoint',
  'apis/relay/server/calling/calling-ai': 'the whole AI agent configuration',
};

const RESIDUE = [
  [/(?<!\\)<\/?[A-Z][A-Za-z]*(?:\s[^<>]*)?\/?>/, 'JSX'],
  [/<\/?llms-(?:only|ignore)/, 'llms tag'],
  [/^import\s.+from\s+['"]/, 'import'],
  [/\{\/\*|<!--/, 'comment'],
  [/\[object \w+\]/, 'stringified object'],
  [/%7B[A-Za-z_]+%7D/i, 'encoded placeholder'],
  [/\\\[#/, 'heading id'],
  [/\]\(#(?:tag|operation|schema)\//, 'API explorer link'],
  [/\b(?:Show|Hide) \d+ (?:properties|variants)\b|\bTry it\b(?=\s*$)|\bSend (?:API )?Request\s*$/i, 'API explorer label'],
  [/(?:^|[|(:—]\s*)undefined\s*(?:[|),]|$)/, 'undefined value'],
];

// --- reading Markdown ---------------------------------------------------------------------------

/** Lines with fenced code blanked, the fences, and whether the last one is closed. */
function readLines(text) {
  const lines = [];
  const fences = [];
  let open = null;
  for (const line of text.split('\n')) {
    const m = /^((?:\s|>)*(?:[-*+]\s+|\d+[.)]\s+)?)(`{3,}|~{3,})\s*([^`]*)$/.exec(line);
    if (!open && m) {
      open = {mark: m[2], lang: m[3].trim()};
      fences.push(open.lang);
      lines.push('');
    } else if (open) {
      if (m && m[2][0] === open.mark[0] && m[2].length >= open.mark.length && !m[3].trim()) open = null;
      lines.push('');
    } else lines.push(line);
  }
  return {lines, fences, balanced: !open};
}

const withoutCode = (line) => line.replace(/(`+)(?:(?!`).|(?!\1)`+)*?\1(?!`)/g, (m) => '`'.repeat(1) + '_'.repeat(Math.max(m.length - 2, 0)) + '`');

const headingText = (line) =>
  line
    .replace(/^#+\s+/, '')
    .replace(/\s*\\?\[#[^\]]*\]\s*$/, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();

const PRIMITIVES = new Set(['string', 'integer', 'long', 'double', 'float', 'boolean', 'datetime', 'date', 'enum', 'any', 'object', 'file']);

/** Named and inline objects are both `@`: only their names differ between the two exporters. */
function normalType(type) {
  const m = /^((?:list of |map from string to )*)(.*)$/.exec(type.replace(/`/g, ''));
  if (m[2].startsWith('(')) return `${m[1]}@`;
  if (/ or /.test(type)) return '@';
  // Fern writes `any` for a field that is always null.
  if (m[2] === 'null') return `${m[1]}any`;
  return m[1] + (PRIMITIVES.has(m[2]) && m[2] !== 'object' ? m[2] : '@');
}

/** The same for the wording on REST pages: `string<uuid>`, `integer<int32>[]`, `Name (string)`, `any of`. */
function normalOpenApiType(type, facts) {
  const m = /^(?:\(?([\w. ]+) \(([^)]*)\)\)?|(.*?))((?:\[\])*)$/.exec(type);
  const lists = 'list of '.repeat(m[4].length / 2);
  const [, base, format] = /^(\w+)(?:<([^>]*)>)?$/.exec(m[2] ?? m[3]) ?? [];
  if (/^(?:string|integer|number|boolean)$/.test(base) && /(?:possible (?:item )?values|value): /.test(facts)) return `${lists}enum`;
  const known = {string: {'date-time': 'datetime', date: 'date'}, integer: {int64: 'long'}, number: {float: 'float'}}[base];
  return lists + (known?.[format] ?? {string: 'string', integer: 'integer', number: 'double', boolean: 'boolean', any: 'any'}[base] ?? '@');
}

/** A REST page's field: `` - `path.to[].name` (type, required, facts) ``. */
function openApiField(line) {
  const m = /^\s*- `([^`]+)` \(((?:[^(),`]|\([^()]*\)(?:\[\])*)+)(.*)\)$/.exec(line);
  if (!m || /^circular reference/.test(m[2])) return [];
  const [, path, type, facts] = m;
  const name = path.replace(/(?:\[\])+$/, '').split('.').pop();
  const flag = (word) => (new RegExp(`^, (?:required, )?${word}\\b`).test(facts) ? word : '');
  const only = /, possible values: `([^`]+)`(?!, `)/.exec(facts)?.[1];
  return [
    ['field', name, normalOpenApiType(type.trim(), facts), flag('required') || 'optional', flag('deprecated')].join('|'),
    ...(only ? [`tag|${name}|${only}`] : []),
  ];
}

/** `{type: object, additionalProperties: T}`: Fern's "map from string to T", a `<key>` field below its parent here. */
function openApiMap(line, parents) {
  const m = /^\s*- `(.+)\.<key>` \((.+?), additional property/.exec(line);
  const parent = m && parents.get(m[1]);
  return parent ? [parent.replace(/^([^|]*\|[^|]*\|)@/, (_, start) => `${start}map from string to ${normalOpenApiType(m[2], '')}`)] : [];
}

/** Fields of any of the grammars: `` **`path`** `type` — required ``, `` - `name` (type, required) `` and the REST pages'. */
function fieldsOf(lines, isOpenApi = false) {
  const out = new Set();
  const byPath = new Map();
  for (const line of lines) {
    if (isOpenApi) {
      const fields = openApiField(line);
      if (fields.length) byPath.set(/`([^`]+)`/.exec(line)[1], fields[0]);
      [...fields, ...openApiMap(line, byPath)].forEach((f) => out.add(f));
    }
    const param = /^\*\*(`+) ?(.+?) ?\1\*\*(?: (`+)(.+?)\3)?(?: — (.*))?$/.exec(line.trim());
    // Without a type it is a code sample's title.
    if (param && !param[4]) continue;
    if (param) {
      const flags = (param[5] ?? '').split(/,\s*(?=required|default:)/).map((f) => f.trim());
      out.add(['param', param[2], param[4].replace(/ toc=\{true\}/, ''), flags.includes('required') ? 'required' : '', flags.includes('deprecated') || /^deprecated/.test(param[5] ?? '') ? 'deprecated' : ''].join('|'));
      continue;
    }
    const field = /^\s*[-*] `([^`]+)`(?: header)? \((.+?), (required|optional)\b([^)]*)/.exec(line);
    if (field) out.add(['field', field[1], normalType(field[2]), field[3], /\bdeprecated\b/.test(field[4]) ? 'deprecated' : ''].join('|'));
    const tag = /^\s*[-*] `([^`]+)`: `([^`]+)`/.exec(line);
    if (tag) out.add(`tag|${tag[1]}|${tag[2]}`);
  }
  return out;
}

// --- golden pages -------------------------------------------------------------------------------

/** Headings Fern generates around spec content, which our exports word differently. */
const FERN_HEADINGS = /^(?:schema.*|request|response(?: \d+)?|payload|asyncapi specification|sdk code|\d{3}.*|errors|types|examples)$/;

function goldenEntry(page, text) {
  const {lines} = readLines(text);
  const entry = {page, headings: [], fields: [...fieldsOf(lines)].sort()};
  const api = /^Reference: /m.test(text);
  for (const line of lines) {
    if (!/^#{1,6} /.test(line)) continue;
    const heading = headingText(line);
    if (heading && !FERN_HEADINGS.test(heading) && !(api && /^### /.test(line))) entry.headings.push(heading);
  }
  if (/^## AsyncAPI Specification/m.test(text)) {
    // Fern prints the raw spec: keep the property names.
    const names = new Set();
    for (const m of text.matchAll(/^( *)properties:\n((?:\1 {2}.*\n)+)/gm)) {
      for (const p of m[2].matchAll(new RegExp(`^${m[1]}  ([\\w.$]+):`, 'gm'))) names.add(p[1]);
    }
    entry.properties = [...names].sort();
  }
  return entry;
}

function writeGolden(dir) {
  const pages = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8')).pages.map((p) => p.page);
  const file = (page) => (page === 'index' ? path.join(dir, 'docs.md') : path.join(dir, 'docs', `${page}.md`));
  const entries = pages.map((page) => goldenEntry(page, fs.readFileSync(file(page), 'utf8')));
  fs.writeFileSync(
    GOLDEN_FILE,
    `{\n"about": ${JSON.stringify(GOLDEN_ABOUT)},\n"pages": [\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]\n}\n`,
  );
  console.log(`${GOLDEN_FILE}: ${entries.length} pages, ${entries.reduce((n, e) => n + e.fields.length, 0)} fields`);
}

const GOLDEN_ABOUT =
  'Fields and headings of 40 Markdown exports as Fern served them in December 2026. scripts/platform/check-markdown.mjs compares ours with them.';

/** Where our export says something else on purpose. */
const GOLDEN_EXCEPTIONS = {
  // Fern names the union of two enums; we list its values.
  'apis/rest/calls/call-commands': [/^field\|type\|@\|required/],
};

function checkGolden(build, operations, report) {
  const {pages} = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));
  let compared = 0;
  for (const {page, headings, fields, properties = []} of pages) {
    const file = path.join(build, `${page}.md`);
    if (!fs.existsSync(file)) {
      report(page, 'golden page is not in the build');
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    const {lines} = readLines(text);
    const ours = [...fieldsOf(lines, operations.has(page))];
    const have = new Set(ours);
    const except = GOLDEN_EXCEPTIONS[page] ?? [];
    for (const field of fields) {
      compared++;
      if (have.has(field) || except.some((re) => re.test(field))) continue;
      // Nested fields carry their parent's path in ours.
      const [kind, name, ...rest] = field.split('|');
      const tail = `|${rest.join('|')}`;
      if (kind === 'param' && ours.some((f) => f.startsWith('param|') && f.endsWith(`${name.replace(/^[^.[]*(?=[.[])/, '')}${tail}`))) continue;
      report(page, `field differs from Fern's: ${field}`);
    }
    const names = new Set(ours.map((f) => f.split('|')[1]));
    for (const p of properties) {
      compared++;
      if (!names.has(p) && !except.some((re) => re.test(p))) report(page, `property of Fern's export is missing: ${p}`);
    }
    const words = headingText(`# ${lines.join(' ')}`);
    for (const h of headings) if (!FERN_HEADINGS.test(h) && !words.includes(h)) report(page, `heading of Fern's export is missing: ${h}`);
  }
  return {pages: pages.length, compared};
}

// --- checks -------------------------------------------------------------------------------------

function walk(dir, accept, out = []) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith('_')) walk(p, accept, out);
    } else if (accept(e.name)) out.push(p);
  }
  return out;
}

/** Page path (`platform/projects`) -> source text, for every MDX page. */
function readSources() {
  const out = new Map();
  const add = (dir, base) => {
    if (!fs.existsSync(dir)) return;
    for (const file of walk(dir, (n) => /\.mdx?$/.test(n) && !n.startsWith('_'))) {
      const text = fs.readFileSync(file, 'utf8');
      const slug = /^slug: *["']?([^"'\n]+)/m.exec(text)?.[1];
      if (slug) out.set((base + slug.replace(/^\//, '')).replace(/\/$/, '') || 'index', text);
    }
  };
  add(path.join(SITE_DIR, 'docs'), '');
  add(path.join(SITE_DIR, 'changelog'), 'platform/changelog/');
  return out;
}

function readOperations() {
  const out = new Map();
  const dir = path.join(SITE_DIR, 'api-docs/specs');
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const doc = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    for (const kind of ['paths', 'webhooks']) {
      for (const [url, item] of Object.entries(doc[kind] ?? {})) {
        for (const [method, op] of Object.entries(item)) {
          if (op?.['x-sw-slug']) out.set(op['x-sw-slug'].slice(1), {kind, url, method: method.toUpperCase(), op, params: [...(item.parameters ?? []), ...(op.parameters ?? [])]});
        }
      }
    }
  }
  return out;
}

const countMermaid = (text) => (text.replace(/<llms-ignore>[\s\S]*?<\/llms-ignore>/g, '').match(/^\s*(?:>\s*)*`{3,}mermaid\b/gm) ?? []).length;

const cells = (row) =>
  row
    .replace(/(`+)(?:(?!`).|(?!\1)`+)*?\1(?!`)/g, (m) => m.replace(/\|/g, '/'))
    .replace(/\\\|/g, '/')
    .replace(/^\s*(?:>\s*)*\|/, '')
    .replace(/\|\s*$/, '')
    .split('|');

function checkTables(lines, report) {
  for (let i = 1; i < lines.length; i++) {
    if (!/^\s*(?:>\s*)*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(lines[i])) continue;
    const head = cells(lines[i - 1]);
    const rows = [];
    for (let j = i + 1; j < lines.length && /^\s*(?:>\s*)*\|/.test(lines[j]); j++) rows.push(cells(lines[j]));
    // GFM pads short rows, so the exporter must have written all of them.
    for (const row of rows) if (row.length !== head.length) report(`table row has ${row.length} cells, header has ${head.length}: ${row.join('|').slice(0, 80)}`);
    head.forEach((title, c) => {
      if (rows.length > 1 && rows.every((row) => !(row[c] ?? '').trim())) report(`table column "${title.trim()}" is empty`);
    });
  }
}

/** Named types of a Relay page's fields: each is defined under "## Types" or where a field first uses it. */
function checkTypes(lines, report) {
  const used = new Map();
  const defined = new Set();
  const listed = new Set();
  const indent = (line) => /^ */.exec(line)[0].length;
  let inTypes = false;
  lines.forEach((line, i) => {
    if (/^## /.test(line)) inTypes = line === '## Types';
    const heading = inTypes && /^### ([A-Z][\w.]*)$/.exec(line)?.[1];
    if (heading) {
      defined.add(heading);
      listed.add(heading);
    }
    const type = /^\s*- `[^`]+`(?: header)? \((.+?), (?:required|optional)\b/.exec(line)?.[1];
    if (!type) return;
    const next = lines.slice(i + 1).find((l) => l.trim()) ?? '';
    for (const name of type.replace(/`[^`]*`/g, '').match(/\b[A-Z]\w*(?:\.\w+)*/g) ?? []) {
      if (indent(next) > indent(line)) defined.add(name);
      if (!used.has(name)) used.set(name, line.trim().slice(0, 80));
    }
  });
  const elsewhere = lines.some((line) => /describes the `SWML\.Calling` types/.test(line));
  for (const [name, where] of used) {
    if (!defined.has(name) && !(elsewhere && name.startsWith('SWML.'))) report(`type ${name} is not defined: ${where}`);
  }
  const mentions = new Set(lines.filter((line) => !/^#/.test(line)).flatMap((line) => line.match(/\b[A-Z]\w*(?:\.\w+)*/g) ?? []));
  for (const name of listed) if (!mentions.has(name)) report(`nothing refers to the type ${name} under Types`);
}

/** `connect.parallel[].headers[].parallel[].headers[].name`: a nested field that got its parent's path twice. */
function checkPaths(lines, report) {
  for (const line of lines) {
    const field = /^\*\*`([^`]+)`\*\* `/.exec(line.trim())?.[1];
    if (!field) continue;
    const names = field.split('.');
    for (let size = 2; size * 2 <= names.length; size++) {
      for (let from = 0; from + size * 2 <= names.length; from++) {
        const part = (at) => names.slice(at, at + size).join('.');
        if (part(from) === part(from + size)) return report(`field path repeats itself: ${field}`);
      }
    }
  }
}

function checkApiPage(text, operation, report) {
  const {kind, url, method, op, params} = operation;
  const has = (heading) => new RegExp(`^${heading}`, 'm').test(text);
  if (!has('Reference: https://signalwire\\.com/docs/')) report('no Reference line');
  if (kind === 'webhooks') {
    if (!text.includes('SignalWire sends this request to your URL')) report('webhook page does not say who sends the request');
    if (op.requestBody && !has('## Payload\\n\\n[\\s\\S]*?^- `')) report('webhook page has no payload fields');
    return;
  }
  if (!new RegExp(`^${method} https://\\S*\\.signalwire\\.com\\S*${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm').test(text)) report(`no "${method} ...${url}" line`);
  if (!has('```bash\\ncurl ')) report('no cURL example');
  for (const where of new Set(params.map((p) => p.in).filter(Boolean))) {
    if (!has(`## ${where[0].toUpperCase()}${where.slice(1)} parameters$`)) report(`no ${where} parameters`);
  }
  if (op.requestBody && !has('## Request body$')) report('no Request body section');
  const codes = Object.keys(op.responses ?? {});
  for (const code of codes) {
    if (!has(`### ${code}\\b`)) report(`response ${code} is missing`);
  }
  if (codes.length && !has('## Responses$')) report('no Responses section');
  if (Object.entries(op.responses ?? {}).some(([c, r]) => /^2/.test(c) && r.content?.['application/json']) && !text.includes('```json')) report('no response example');
}

function main() {
  let build = path.join(SITE_DIR, 'build');
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--build') build = path.resolve(argv[++i]);
    else if (argv[i] === '--write-golden') return writeGolden(path.resolve(argv[++i]));
    else {
      console.error(`Unknown argument ${argv[i]}`);
      process.exit(2);
    }
  }
  if (!fs.existsSync(build)) {
    console.error(`No build folder at ${build}. Run a build first.`);
    process.exit(2);
  }

  const errors = [];
  const files = walk(build, (n) => n.endsWith('.md')).filter((f) => !path.relative(build, f).startsWith('assets'));
  const sources = readSources();
  const operations = readOperations();
  const onDisk = new Map();
  const exists = (rel) => {
    if (!onDisk.has(rel)) onDisk.set(rel, [path.join(build, rel), path.join(SITE_DIR, 'static', rel)].some((f) => fs.statSync(f, {throwIfNoEntry: false})?.isFile() ?? false));
    return onDisk.get(rel);
  };
  let links = 0;
  let bytes = 0;
  let apiPages = 0;

  for (const file of files) {
    const page = path.relative(build, file).replace(/\.md$/, '');
    const report = (message) => errors.push(`${page}.md: ${message}`);
    const text = fs.readFileSync(file, 'utf8');
    bytes += Buffer.byteLength(text);
    const {lines, fences, balanced} = readLines(text);
    const prose = lines.map(withoutCode);

    if (!/^> (?:This page is for [^\n]+(?:\n>[^\n]*)*\n\n> )?Fetch clean Markdown [^\n]+\n\n# \S/.test(text)) report('does not start with the preamble and the title');
    const titles = lines.filter((l) => /^# /.test(l));
    if (titles.length !== 1) report(`${titles.length} H1 headings`);
    if (!balanced) report('a code fence is not closed');
    if (lines.join('\n').trim().split('\n').length < 5) report('has no body');

    prose.forEach((line) => {
      for (const [re, what] of RESIDUE) if (re.test(line)) report(`${what}: ${line.trim().slice(0, 100)}`);
    });
    checkTables(lines, report);
    if (/^## Types$/m.test(text)) checkTypes(lines, report);
    checkPaths(lines, report);

    const source = sources.get(page);
    if (source && !/^api_method:/m.test(source)) {
      const wanted = countMermaid(source);
      const got = fences.filter((l) => l === 'mermaid').length;
      if (wanted !== got) report(`${got} mermaid diagrams, the source has ${wanted}`);
    }

    for (const m of prose.join('\n').matchAll(/\]\(<?(\/[^)\s>]*|https:\/\/signalwire\.com\/docs[^)\s>]*)>?(?:\s+"[^"]*")?\)/g)) {
      const url = m[1].replace(/^https:\/\/signalwire\.com/, '').split(/[?#]/)[0].replace(/\\(?=[_*()])/g, '');
      if (!/^\/docs(?:[/.]|$)/.test(url)) {
        if (!m[1].startsWith('//')) report(`link outside /docs: ${m[1]}`);
        continue;
      }
      links++;
      const rel = url === '/docs.md' ? 'index.md' : decodeURIComponent(url.slice('/docs/'.length));
      if (url === '/docs' || url === '/docs/' || exists(`${rel}.md`)) report(`page link without .md: ${m[1]}`);
      else if (!exists(rel)) report(`broken link: ${m[1]}`);
    }

    const operation = operations.get(page);
    if (operation) {
      apiPages++;
      checkApiPage(text, operation, report);
    } else if (/^api_kind: websocket$/m.test(source ?? '') && !/^- `jsonrpc` \(/m.test(text)) report('Relay page has no field list');

    if (Buffer.byteLength(text) > MAX_BYTES && !LARGE[page]) report(`${Math.round(Buffer.byteLength(text) / 1000)} KB: too large for one read; shorten it or add it to LARGE`);
  }
  // A build of the fixtures has neither the golden nor the API pages.
  const full = files.length > 1000;
  if (full && operations.size && apiPages !== operations.size) errors.push(`${apiPages} API pages exported, the specs have ${operations.size}`);
  const golden = full ? checkGolden(build, operations, (page, message) => errors.push(`${page}.md: ${message}`)) : {pages: 0, compared: 0};

  for (const e of errors) console.log(`error  ${e}`);
  console.log(
    `\n${files.length} Markdown exports (${(bytes / 1e6).toFixed(1)} MB, ${apiPages} REST and webhook pages, ${links} internal links), ` +
      `${golden.pages} golden pages (${golden.compared} fields): ${errors.length} errors.`,
  );
  process.exitCode = errors.length ? 1 : 0;
}

main();
