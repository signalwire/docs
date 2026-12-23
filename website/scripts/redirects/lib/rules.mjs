/**
 * Fern redirect rules: parsing, classification and matching.
 *
 * Fern semantics (fern/redirects.yml header, verified against the live site):
 *   - rules are tried top to bottom and the FIRST match wins;
 *   - a source is a path pattern: literal segments, `:name` (exactly one
 *     segment) and `:name*` (zero or more segments, so `/a/:slug*` also matches
 *     `/a`);
 *   - a trailing slash on the request is ignored (`/x/` matches `/x`);
 *   - the query string is carried over to the destination;
 *   - matched rules answer 308 (Permanent Redirect).
 *   - the destination can reuse the named params; unknown params stay literal.
 */
import fs from 'node:fs';
import YAML from 'yaml';

/** @typedef {'exact' | 'param' | 'wildcard'} SourceKind */

/**
 * @typedef {object} Rule
 * @property {number} index        position in fern/redirects.yml (0-based); derived rules carry their parent's
 * @property {number} line         1-based line of the `- source:` entry (0 for implicit rules)
 * @property {string} source
 * @property {string} destination
 * @property {SourceKind} kind
 * @property {boolean} external    destination is an absolute http(s) URL
 * @property {'fern' | 'implicit'} origin
 * @property {string} [note]
 * @property {number} [status]     HTTP status Fern answers with (308 for redirects.yml)
 * @property {string[]} [comment]  the comment above the rule's group in fern/redirects.yml
 * @property {number} [group]      line the group starts on: rules up to the next comment share one
 */

const PARAM_RE = /^:([A-Za-z_][A-Za-z0-9_]*)(\*)?$/;

/** Split a pattern into tokens: {lit} | {param, star}. */
export function tokenize(pattern) {
  return pattern
    .split('/')
    .filter((s, i) => i > 0 || s !== '')
    .map((seg) => {
      const m = PARAM_RE.exec(seg);
      if (!m) return {lit: seg};
      return {param: m[1], star: Boolean(m[2])};
    });
}

export function classify(source) {
  const toks = tokenize(source);
  if (toks.some((t) => t.star)) return 'wildcard';
  if (toks.some((t) => t.param)) return 'param';
  return 'exact';
}

export const isExternal = (dest) => /^https?:\/\//i.test(dest);

/** Strip one trailing slash (but keep "/"). */
export const normalizePath = (p) => (p.length > 1 && p.endsWith('/') ? p.replace(/\/+$/, '') || '/' : p);

/**
 * Compile a Fern source pattern to a JS RegExp with named groups. The regex is
 * anchored, ignores a trailing slash, and is case-sensitive (the live site
 * 404s on `/docs/PLATFORM/...`).
 */
export function sourceToRegExp(source) {
  const toks = tokenize(source);
  let re = '^';
  for (const t of toks) {
    if (t.lit !== undefined) re += '/' + escapeRe(t.lit);
    else if (t.star) re += `(?:/(?<${t.param}>.+?))?`;
    else re += `/(?<${t.param}>[^/]+)`;
  }
  re += '/?$';
  return new RegExp(re);
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Match `path` (no query) against a rule; returns the params or null. */
export function matchRule(rule, path) {
  if (!rule._re) rule._re = sourceToRegExp(rule.source);
  const m = rule._re.exec(path);
  if (!m) return null;
  return m.groups ? {...m.groups} : {};
}

/** Substitute params into a destination pattern. */
export function substitute(destination, params) {
  if (isExternal(destination)) return destination;
  const toks = tokenize(destination);
  const out = [];
  for (const t of toks) {
    if (t.lit !== undefined) out.push(t.lit);
    else if (t.param in params) {
      const v = params[t.param];
      if (v !== undefined && v !== '') out.push(v);
    } else out.push(`:${t.param}${t.star ? '*' : ''}`);
  }
  return '/' + out.join('/');
}

/**
 * Parse fern/redirects.yml, keeping order and the source line of each entry.
 * @returns {{rules: Rule[], problems: string[]}}
 */
export function parseFernRedirects(file) {
  const text = fs.readFileSync(file, 'utf8');
  const doc = YAML.parseDocument(text, {keepSourceTokens: true});
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1);
  const lineOf = (offset) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  // A comment block directly above an entry opens a group; the map keeps both.
  const lines = text.split('\n');
  const commentAbove = (line) => {
    const out = [];
    for (let i = line - 2; i >= 0 && /^\s*#/.test(lines[i]); i--) out.unshift(lines[i].replace(/^\s*# ?/, ''));
    return out;
  };
  let comment = [];
  let group = 0;
  const problems = [];
  const seq = doc.get('redirects', true);
  if (!seq || !Array.isArray(seq.items)) throw new Error(`${file}: no top-level "redirects:" list`);
  const rules = seq.items.map((item, index) => {
    const source = String(item.get('source') ?? '');
    const destination = String(item.get('destination') ?? '');
    const permanent = item.get('permanent');
    const line = item.range ? lineOf(item.range[0]) : 0;
    const above = commentAbove(line);
    if (above.length) [comment, group] = [above, line];
    if (!source.startsWith('/')) problems.push(`line ${line}: source "${source}" is not an absolute path`);
    if (!destination) problems.push(`line ${line}: source "${source}" has no destination`);
    return {
      index,
      line,
      source,
      destination,
      kind: classify(source),
      external: isExternal(destination),
      origin: 'fern',
      // Fern answers 308 unless `permanent: false` (307).
      status: permanent === false ? 307 : 308,
      comment,
      group,
    };
  });
  return {rules, problems};
}
