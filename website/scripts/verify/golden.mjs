/**
 * Compares 40 Markdown exports with golden.json: their fields, types, flags and headings as Fern
 * served them in December 2026.
 */
import fs from 'node:fs';
import path from 'node:path';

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

/** Headings Fern generates around spec content, which our exports word differently. */
const FERN_HEADINGS = /^(?:schema.*|request|response(?: \d+)?|payload|asyncapi specification|sdk code|\d{3}.*|errors|types|examples)$/;

/** Where our export says something else on purpose. */
const GOLDEN_EXCEPTIONS = {
  // Fern names the union of two enums; we list its values.
  'apis/rest/calls/call-commands': [/^field\|type\|@\|required/],
};

/** `readLines` is markdown.mjs's; `operations` has the REST pages. */
export function checkGolden(build, operations, readLines, report) {
  const {pages} = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'golden.json'), 'utf8'));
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
