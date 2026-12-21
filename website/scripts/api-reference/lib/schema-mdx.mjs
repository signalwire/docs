/**
 * JSON Schema -> MDX built from the Fern components the components area
 * provides (<ParamField>, <Indent>), plus Fern-style example payloads.
 *
 * Used for spec formats that have no maintained Docusaurus plugin (Relay's
 * AsyncAPI specs). Fern renders these payloads as an expandable property tree;
 * here each property is a ParamField, and the properties of an object, array
 * item or oneOf variant sit in an <Indent> below it.
 */
import {resolvePointer} from './util.mjs';

const MAX_DEPTH = 10;

/** Escape text for MDX: `{`, `}` and `<` are literal outside code spans and fences. */
export function mdxText(text) {
  if (!text) return '';
  const out = [];
  let inFence = false;
  for (const line of String(text).split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    // Split on inline code spans; escape only the prose between them.
    out.push(
      line
        .split(/(`+[^`]*`+)/)
        .map((part, i) => (i % 2 === 1 ? part : part.replace(/[{}<>]/g, (c) => ({'{': '\\{', '}': '\\}', '<': '&lt;', '>': '&gt;'})[c])))
        .join(''),
    );
  }
  return out.join('\n');
}

/** A JSX attribute: plain quotes when safe, else a JS string expression. */
export function jsxAttr(name, value) {
  if (value === true) return `${name}={true}`;
  const s = String(value);
  return /^[^"\\{}\n]*$/.test(s) ? `${name}="${s}"` : `${name}={${JSON.stringify(s)}}`;
}

const refName = (ref) => decodeURIComponent(ref.split('/').pop());

export class SchemaRenderer {
  constructor(doc) {
    this.doc = doc;
  }

  deref(schema) {
    let s = schema;
    const seen = new Set();
    while (s && s.$ref) {
      if (seen.has(s.$ref)) break;
      seen.add(s.$ref);
      const {$ref, ...rest} = s;
      const target = resolvePointer(this.doc, $ref);
      if (!target) throw new Error(`Unresolvable $ref ${$ref}`);
      s = {...target, ...rest, 'x-ref': s['x-ref'] ?? $ref};
    }
    return s ?? {};
  }

  /**
   * Flatten `allOf` into one schema (properties and required lists merged,
   * the outer description wins), the way Fern presents it.
   */
  normalize(schema, refs = []) {
    const s = this.deref(schema);
    if (!s.allOf) return s;
    const {allOf, ...rest} = s;
    const merged = {...rest};
    const parts = allOf.map((p) => this.normalize(p, refs));
    for (const part of parts) {
      for (const [k, v] of Object.entries(part)) {
        if (k === 'properties') merged.properties = {...(merged.properties ?? {}), ...v};
        else if (k === 'required') merged.required = [...new Set([...(merged.required ?? []), ...v])];
        else if (k === 'description' || k === 'title' || k === 'x-ref') merged[k] ??= v;
        else if (!(k in merged)) merged[k] = v;
      }
    }
    return merged;
  }

  variants(s) {
    return s.oneOf ?? s.anyOf ?? null;
  }

  /** Fern-like type label ("string", "integer", "object[]", "map<string, string>", "string or null"). */
  typeLabel(schema, refs = []) {
    const s = this.normalize(schema, refs);
    const vs = this.variants(s);
    if (vs) {
      const labels = [...new Set(vs.map((v) => this.typeLabel(v, refs)))];
      return labels.join(' or ');
    }
    let types = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
    if (!types.length) {
      if (s.properties || s.additionalProperties) types = ['object'];
      else if (s.items) types = ['array'];
      else if (s.const !== undefined) types = [typeof s.const === 'number' ? 'number' : typeof s.const];
      else if (s.enum) types = ['string'];
    }
    const label = (t) => {
      if (t === 'array') {
        const item = s.items ? this.typeLabel(s.items, refs) : 'any';
        return item.includes(' ') ? `list of ${item}` : `${item}[]`;
      }
      if (t === 'object' && !s.properties && s.additionalProperties && typeof s.additionalProperties === 'object') {
        return `map<string, ${this.typeLabel(s.additionalProperties, refs)}>`;
      }
      if (t === 'string' && s.format) return s.format === 'date-time' ? 'datetime' : `string (${s.format})`;
      return t;
    };
    const named = types.filter((t) => t !== 'null').map(label);
    if (!named.length) return types.includes('null') ? 'null' : 'any';
    return types.includes('null') ? `${named.join(' or ')} or null` : named.join(' or ');
  }

  /** Allowed values, default and constraints as a markdown suffix. */
  facts(s) {
    const lines = [];
    const fmt = (v) => '`' + (typeof v === 'string' ? v : JSON.stringify(v)) + '`';
    if (s.const !== undefined) lines.push(`Value: ${fmt(s.const)}`);
    else if (s.enum) lines.push(`Allowed values: ${s.enum.map(fmt).join(', ')}`);
    const range = [];
    if (s.minimum !== undefined) range.push(`minimum ${s.minimum}`);
    if (s.maximum !== undefined) range.push(`maximum ${s.maximum}`);
    if (s.minLength !== undefined) range.push(`min length ${s.minLength}`);
    if (s.maxLength !== undefined) range.push(`max length ${s.maxLength}`);
    if (s.minItems !== undefined) range.push(`min items ${s.minItems}`);
    if (s.maxItems !== undefined) range.push(`max items ${s.maxItems}`);
    if (s.pattern !== undefined) range.push(`pattern ${fmt(s.pattern)}`);
    if (range.length) lines.push(range.join(', ').replace(/^./, (c) => c.toUpperCase()));
    return lines;
  }

  /** Render the properties of an object schema as ParamFields. */
  renderProperties(schema, prefix, refs, depth) {
    const s = this.normalize(schema, refs);
    const required = new Set(s.required ?? []);
    const out = [];
    for (const [name, prop] of Object.entries(s.properties ?? {})) {
      out.push(this.renderField(prop, prefix ? `${prefix}.${name}` : name, required.has(name), refs, depth));
    }
    return out.join('\n\n');
  }

  /** Nested content of a schema (object props, array items, variants), or ''. */
  renderChildren(schema, path, refs, depth) {
    if (depth >= MAX_DEPTH) return '';
    const raw = this.deref(schema);
    const ref = raw['x-ref'];
    if (ref && refs.includes(ref)) return ''; // recursive type: stop here
    const nextRefs = ref ? [...refs, ref] : refs;
    const s = this.normalize(schema, nextRefs);

    const vs = this.variants(s);
    if (vs && !vs.every((v) => this.isScalar(v))) {
      return vs
        .map((v, i) => {
          const vv = this.normalize(v, nextRefs);
          const title = vv.title ?? (this.deref(v)['x-ref'] ? refName(this.deref(v)['x-ref']) : `Option ${i + 1}`);
          const inner = this.renderChildren(v, path, nextRefs, depth + 1);
          const body = [mdxText(vv.description ?? ''), ...this.facts(vv)].filter(Boolean).join('\n\n');
          return [
            `<ParamField ${jsxAttr('path', `${path} (${title})`)} ${jsxAttr('type', this.typeLabel(v, nextRefs))}>`,
            body ? `\n${body}\n` : '',
            '</ParamField>',
            inner ? `\n<Indent>\n\n${inner}\n\n</Indent>` : '',
          ].join('');
        })
        .join('\n\n');
    }
    if (s.properties) return this.renderProperties(s, path, nextRefs, depth + 1);
    const isArray = s.type === 'array' || (Array.isArray(s.type) && s.type.includes('array'));
    if (isArray && s.items) return this.renderChildren(s.items, `${path}[]`, nextRefs, depth + 1);
    if (s.additionalProperties && typeof s.additionalProperties === 'object') {
      return this.renderChildren(s.additionalProperties, `${path}.*`, nextRefs, depth + 1);
    }
    return '';
  }

  isScalar(schema) {
    const s = this.normalize(schema);
    if (s.properties || s.items || this.variants(s) || s.additionalProperties) return false;
    const t = Array.isArray(s.type) ? s.type.filter((x) => x !== 'null') : [s.type];
    return t.every((x) => ['string', 'number', 'integer', 'boolean', 'null', undefined].includes(x));
  }

  renderField(schema, path, required, refs, depth) {
    const s = this.normalize(schema, refs);
    const attrs = [jsxAttr('path', path), jsxAttr('type', this.typeLabel(schema, refs))];
    if (required) attrs.push(jsxAttr('required', true));
    if (s.default !== undefined) attrs.push(jsxAttr('default', typeof s.default === 'string' ? s.default : JSON.stringify(s.default)));
    if (s.deprecated) attrs.push(jsxAttr('deprecated', true));
    const body = [mdxText(s.description ?? ''), ...this.facts(s)].filter(Boolean).join('\n\n');
    const children = this.renderChildren(schema, path, refs, depth);
    return [
      `<ParamField ${attrs.join(' ')}>`,
      body ? `\n${body}\n` : '',
      '</ParamField>',
      children ? `\n\n<Indent>\n\n${children}\n\n</Indent>` : '',
    ].join('');
  }

  /**
   * Example value the way Fern generates one: the schema's own example,
   * const, default or first enum value; otherwise a placeholder (a string
   * property's example is its own name, numbers are 1 / 1.1, booleans true).
   * Objects list their required properties (all properties when none are
   * required).
   */
  example(schema, name = 'string', refs = [], depth = 0) {
    const raw = this.deref(schema);
    const ref = raw['x-ref'];
    if (depth > MAX_DEPTH || (ref && refs.includes(ref))) return {};
    const nextRefs = ref ? [...refs, ref] : refs;
    const s = this.normalize(schema, nextRefs);
    if (Array.isArray(s.examples) && s.examples.length) return s.examples[0];
    if (s.example !== undefined) return s.example;
    if (s.const !== undefined) return s.const;
    if (s.default !== undefined) return s.default;
    if (s.enum?.length) return s.enum[0];
    const vs = this.variants(s);
    if (vs?.length) return this.example(vs[0], name, nextRefs, depth + 1);
    const types = Array.isArray(s.type) ? s.type.filter((t) => t !== 'null') : [s.type];
    const t = types[0] ?? (s.properties ? 'object' : s.items ? 'array' : undefined);
    switch (t) {
      case 'object': {
        const props = Object.entries(s.properties ?? {});
        const req = new Set(s.required ?? []);
        const chosen = req.size ? props.filter(([k]) => req.has(k)) : props;
        const obj = {};
        for (const [k, v] of chosen) obj[k] = this.example(v, k, nextRefs, depth + 1);
        if (!props.length && s.additionalProperties && typeof s.additionalProperties === 'object') {
          obj.key = this.example(s.additionalProperties, 'value', nextRefs, depth + 1);
        }
        return obj;
      }
      case 'array':
        return s.items ? [this.example(s.items, name, nextRefs, depth + 1)] : [];
      case 'integer':
        return 1;
      case 'number':
        return 1.1;
      case 'boolean':
        return true;
      case 'string':
        if (s.format === 'date-time') return '2024-01-15T09:30:00Z';
        if (s.format === 'uuid') return '00000000-0000-0000-0000-000000000000';
        return name;
      default:
        return s.properties ? {} : name;
    }
  }
}
