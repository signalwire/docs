/**
 * Schema helpers: $ref resolution, nullable/union flattening, Fern-style type labels, and
 * example synthesis. Pure functions over the parsed OpenAPI document.
 */
import type {JsonSchema, LoadedApi} from './types';

export interface Resolved {
  schema: JsonSchema;
  /** Component name when the schema came from a $ref (used to stop on recursion). */
  refName?: string;
  nullable: boolean;
}

function refTarget(api: LoadedApi, ref: string): {name: string; schema: JsonSchema} | null {
  const m = /^#\/components\/schemas\/(.+)$/.exec(ref);
  if (!m) return null;
  const name = decodeURIComponent(m[1].replace(/~1/g, '/').replace(/~0/g, '~'));
  const schema = api.doc.components?.schemas?.[name];
  return schema ? {name, schema} : null;
}

/** Siblings of a $ref (description, examples, default…) override the target's. */
function deref(api: LoadedApi, s: JsonSchema, depth = 0): {schema: JsonSchema; refName?: string} {
  if (!s?.$ref || depth > 20) return {schema: s ?? {}};
  const t = refTarget(api, s.$ref);
  if (!t) return {schema: s};
  const {$ref: _ref, ...siblings} = s;
  const inner = deref(api, t.schema, depth + 1);
  return {schema: {...inner.schema, ...siblings}, refName: inner.refName ?? t.name};
}

function isNullSchema(s: JsonSchema): boolean {
  return s.type === 'null' || (Array.isArray(s.type) && s.type.length === 1 && s.type[0] === 'null') || s.enum?.length === 1 && s.enum[0] === null;
}

/**
 * Resolve refs, merge allOf, and pull `null` out of type arrays and anyOf/oneOf, so callers see
 * one schema plus a nullable flag. A union with one non-null branch collapses into that branch
 * (keeping the outer description/examples), the way Fern shows `string or null`.
 */
export function resolve(api: LoadedApi, input: JsonSchema | undefined): Resolved {
  const first = deref(api, input ?? {});
  let schema = first.schema;
  let refName = first.refName;
  let nullable = Boolean(schema.nullable);

  if (Array.isArray(schema.type)) {
    const types = schema.type.filter((t) => t !== 'null');
    nullable ||= types.length !== schema.type.length;
    schema = {...schema, type: types.length === 1 ? types[0] : types};
  }

  for (const key of ['anyOf', 'oneOf'] as const) {
    const variants = schema[key];
    if (!variants) continue;
    const nonNull = variants.filter((v) => !isNullSchema(deref(api, v).schema));
    nullable ||= nonNull.length !== variants.length;
    if (nonNull.length === 1) {
      const {[key]: _drop, ...outer} = schema;
      const inner = resolve(api, nonNull[0]);
      schema = {...inner.schema, ...stripUndefined(outer)};
      refName = refName ?? inner.refName;
      nullable ||= inner.nullable;
    } else {
      schema = {...schema, [key]: nonNull};
    }
  }

  if (schema.allOf) {
    const merged: JsonSchema = {...schema, allOf: undefined, properties: {...(schema.properties ?? {})}, required: [...(schema.required ?? [])]};
    for (const part of schema.allOf) {
      const r = resolve(api, part).schema;
      Object.assign(merged.properties!, r.properties ?? {});
      merged.required!.push(...(r.required ?? []));
      // Everything else (type, enum, format ...) comes from the first part that has it.
      for (const [key, value] of Object.entries(r)) {
        if (key !== 'properties' && key !== 'required') merged[key] ??= value;
      }
    }
    delete merged.allOf;
    schema = merged;
  }

  if (!schema.type) {
    if (schema.properties || schema.additionalProperties) schema = {...schema, type: 'object'};
    else if (schema.items) schema = {...schema, type: 'array'};
  }
  return {schema, refName, nullable};
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function unionVariants(r: Resolved): JsonSchema[] | null {
  const v = r.schema.oneOf ?? r.schema.anyOf;
  return v && v.length > 1 ? v : null;
}

const PLURAL: Record<string, string> = {
  string: 'strings',
  integer: 'integers',
  double: 'doubles',
  boolean: 'booleans',
  object: 'objects',
  enum: 'enums',
  datetime: 'datetimes',
  date: 'dates',
  any: 'any',
};

/** Fern's type wording: `string`, `string or null`, `list of objects`, `map from strings to any`, `enum`, `"media"`. */
export function typeLabel(api: LoadedApi, input: JsonSchema | undefined, depth = 0): string {
  const r = resolve(api, input);
  const s = r.schema;
  let label: string;
  const variants = unionVariants(r);
  // A one-value enum is a literal, which Fern shows quoted (`"media"`), like a const.
  const literal = s.const !== undefined ? s.const : s.enum?.filter((v) => v !== null).length === 1 ? s.enum.find((v) => v !== null) : undefined;
  if (literal !== undefined) label = typeof literal === 'string' ? `"${literal}"` : String(literal);
  else if (s.enum) label = 'enum';
  else if (s.const !== undefined) label = typeof s.const === 'string' ? `"${s.const}"` : String(s.const);
  else if (variants && depth < 3) {
    const labels = [...new Set(variants.map((v) => typeLabel(api, v, depth + 1)))];
    label = labels.length <= 3 && labels.every((l) => !l.includes(' ')) ? labels.join(' or ') : 'object';
  } else if (Array.isArray(s.type)) label = s.type.join(' or ');
  else
    switch (s.type) {
      case 'string':
        label = s.format === 'date-time' ? 'datetime' : s.format === 'date' ? 'date' : 'string';
        break;
      case 'integer':
        label = 'integer';
        break;
      case 'number':
        label = 'double';
        break;
      case 'boolean':
        label = 'boolean';
        break;
      case 'array': {
        const item = depth < 3 ? typeLabel(api, s.items, depth + 1) : 'any';
        label = `list of ${PLURAL[item] ?? item}`;
        break;
      }
      case 'object':
        if (!s.properties && s.additionalProperties && typeof s.additionalProperties === 'object') {
          label = `map from strings to ${depth < 3 ? typeLabel(api, s.additionalProperties, depth + 1) : 'any'}`;
        } else if (!s.properties && s.additionalProperties === true) label = 'map from strings to any';
        else label = 'object';
        break;
      default:
        label = 'any';
    }
  return r.nullable && label !== 'any' ? `${label} or null` : label;
}

/** Constraint chips Fern shows next to the type: `format: "uuid"`, `>=1`, `<=100`. */
export function constraints(api: LoadedApi, input: JsonSchema | undefined): string[] {
  const s = resolve(api, input).schema;
  const out: string[] = [];
  if (s.format && !['date-time', 'date', 'int32', 'int64', 'double', 'float'].includes(s.format)) out.push(`format: "${s.format}"`);
  if (s.minimum !== undefined) out.push(`>=${s.minimum}`);
  if (s.exclusiveMinimum !== undefined) out.push(`>${s.exclusiveMinimum}`);
  if (s.maximum !== undefined) out.push(`<=${s.maximum}`);
  if (s.exclusiveMaximum !== undefined) out.push(`<${s.exclusiveMaximum}`);
  if (s.minLength !== undefined) out.push(`>=${s.minLength} character${s.minLength === 1 ? '' : 's'}`);
  if (s.maxLength !== undefined) out.push(`<=${s.maxLength} character${s.maxLength === 1 ? '' : 's'}`);
  if (s.minItems !== undefined) out.push(`>=${s.minItems} item${s.minItems === 1 ? '' : 's'}`);
  if (s.maxItems !== undefined) out.push(`<=${s.maxItems} item${s.maxItems === 1 ? '' : 's'}`);
  return out;
}

// --- examples ----------------------------------------------------------------------------------

/** Placeholder values for schemas with no example, following Fern's generated examples. */
function placeholder(s: JsonSchema): unknown {
  switch (s.type) {
    case 'string':
      if (s.format === 'date-time') return '2024-01-15T09:30:00Z';
      if (s.format === 'date') return '2024-01-15';
      if (s.format === 'uuid') return 'd5e9c84f-c2b2-4bf4-b4b0-7ffd7a9ffc32';
      return 'string';
    case 'integer':
      return 1;
    case 'number':
      return 1.1;
    case 'boolean':
      return true;
    default:
      return null;
  }
}

export interface ExampleOptions {
  /** Request bodies list required properties only; responses and payloads list every property. */
  requiredOnly: boolean;
  /** Skip readOnly (request) or writeOnly (response) properties. */
  skip?: 'readOnly' | 'writeOnly';
  /**
   * For the Markdown exports: leave out optional properties the spec gives no value for, and show a
   * required string without one as `<name>`, so a made-up value never looks like a real one.
   */
  documentedOnly?: boolean;
}

/** Whether the spec itself gives a value for (part of) a schema: an example, default, const or enum. */
export function hasDocumentedValue(api: LoadedApi, input: JsonSchema | undefined, stack: string[] = []): boolean {
  const r = resolve(api, input);
  const s = r.schema;
  if (s.examples?.length || s.example !== undefined || s.default !== undefined || s.const !== undefined || s.enum?.length) return true;
  if (r.refName && stack.includes(r.refName)) return false;
  const next = r.refName ? [...stack, r.refName] : stack;
  const variants = unionVariants(r);
  if (variants) return hasDocumentedValue(api, variants[0], next);
  if (s.items) return hasDocumentedValue(api, s.items, next);
  return Object.values(s.properties ?? {}).some((p) => hasDocumentedValue(api, p, next));
}

export function exampleFor(
  api: LoadedApi,
  input: JsonSchema | undefined,
  opts: ExampleOptions,
  stack: string[] = [],
  propertyName?: string,
): unknown {
  const r = resolve(api, input);
  const s = r.schema;
  if (s.examples && s.examples.length > 0) return s.examples[0];
  if (s.example !== undefined) return s.example;
  if (s.default !== undefined) return s.default;
  if (s.const !== undefined) return s.const;
  if (s.enum && s.enum.length > 0) return s.enum.find((v) => v !== null) ?? s.enum[0];
  if (r.refName && stack.includes(r.refName)) return {};
  const next = r.refName ? [...stack, r.refName] : stack;
  const variants = unionVariants(r);
  if (variants) return exampleFor(api, variants[0], opts, next, propertyName);
  if (s.type === 'array') return [exampleFor(api, s.items, opts, next, propertyName)];
  if (s.type === 'object' || s.properties) {
    const out: Record<string, unknown> = {};
    const required = new Set(s.required ?? []);
    for (const [name, prop] of Object.entries(s.properties ?? {})) {
      if (opts.requiredOnly && !required.has(name)) continue;
      const pr = resolve(api, prop).schema;
      if (opts.skip && pr[opts.skip]) continue;
      if (opts.documentedOnly && !required.has(name) && !hasDocumentedValue(api, prop, next)) continue;
      out[name] = exampleFor(api, prop, opts, next, name);
    }
    if (!s.properties && s.additionalProperties && typeof s.additionalProperties === 'object') {
      out.key = exampleFor(api, s.additionalProperties, opts, next);
    }
    return out;
  }
  if (opts.documentedOnly) {
    if (r.nullable) return null;
    if (propertyName && s.type === 'string' && !s.format) return `<${propertyName}>`;
  }
  return r.nullable && s.type === undefined ? null : placeholder(s);
}
