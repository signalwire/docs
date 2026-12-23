/**
 * OpenAPI schemas as Markdown field lists:
 *
 *   - `name` (type, required|optional[, default: `v`][, nullable][, deprecated][, limits]) — text
 *     - Allowed values: `a`, `b`
 *     - nested fields
 *
 * A union whose branches a property tells apart is listed by that property's values.
 *
 * An inline object is listed under the field that uses it, two levels deep; deeper ones and every
 * schema with a name in the spec go to a `## Types` section, once each (`types: 'section'`), or under
 * the first field that uses them (`types: 'nested'`, for snippets inside a page).
 *
 * References, nullability and unions are resolved by src/lib/spec, as on the page.
 */
import type {JsonSchema, LoadedApi, ParameterObject} from '../../../src/lib/spec/types';
import {resolve, unionVariants, type Resolved} from '../../../src/lib/spec/schema';
import {blocks, bullet, code, oneLine, splitDescription, unsaid} from './text';

/** Inline objects nest this deep under a field before they move to their own type. */
const MAX_INLINE_DEPTH = 2;

/** A type that repeats this many fields of an earlier one, and this much text, names them instead. */
const MIN_REPEATED_FIELDS = 5;
const MIN_REPEATED_CHARS = 600;

/** In `nested` mode, how deep fields go at all. */
const MAX_NESTED_DEPTH = 4;

interface TypeInfo {
  text: string;
  nullable: boolean;
  /** Limits of the items of a list, or of the branches of a union. */
  limits?: string[];
  values?: unknown[];
  /** The object or union whose fields describe this type, through lists and maps. */
  object?: Resolved;
  /** `object` is a union of plain types, listed for their descriptions. */
  plain?: boolean;
}

interface Scope {
  /** Dotted path from the section's root, for naming inline types. */
  path: string;
  /** What the section is about; tells apart inline types with the same path. */
  root: string;
  depth: number;
  exclude?: ReadonlySet<string>;
}

interface NamedType {
  name: string;
  schema: JsonSchema;
  level: number;
}

/** One alternative of a union whose branches a property tells apart. */
export interface TaggedVariant {
  property: string;
  value: unknown;
  description?: string;
  /** Its other fields, as bullets. */
  fields: string[];
}

export interface FieldRendererOptions {
  types: 'section' | 'nested';
  /** Types this far from the fields are described elsewhere (`note` says where). */
  elsewhere?: {applies: (name: string, level: number) => boolean; note: string};
}

const literalOf = (s: JsonSchema): unknown => {
  if (s.const !== undefined) return s.const;
  const values = s.enum?.filter((v) => v !== null);
  return values?.length === 1 ? values[0] : undefined;
};

/** min, max, length, pattern and format, which the type alone doesn't say. */
function limits(s: JsonSchema): string[] {
  const out: string[] = [];
  const add = (label: string, v: unknown) => v !== undefined && out.push(`${label}: ${v}`);
  if (s.format && !['date-time', 'date', 'int32', 'int64', 'double', 'float'].includes(s.format)) add('format', s.format);
  add('min', s.minimum);
  add('more than', s.exclusiveMinimum);
  add('max', s.maximum);
  add('less than', s.exclusiveMaximum);
  add('min length', s.minLength);
  add('max length', s.maxLength);
  add('min items', s.minItems);
  add('max items', s.maxItems);
  add('min properties', s.minProperties);
  add('max properties', s.maxProperties);
  add('multiple of', s.multipleOf);
  if (s.pattern) out.push(`pattern: ${code(s.pattern)}`);
  return out;
}

const typeName = (name: string): string => (/^[\w.]+$/.test(name) ? name : code(name));

export class FieldRenderer {
  private queue: NamedType[] = [];
  private named = new Map<string, string>();
  private level = 0;

  constructor(
    private readonly api: LoadedApi,
    private readonly options: FieldRendererOptions,
  ) {}

  /** The type's wording, as Fern writes it. */
  private type(input: JsonSchema | undefined): TypeInfo {
    const r = resolve(this.api, input);
    const s = r.schema;
    const {nullable} = r;
    if (s.type === 'null' || (s.enum?.length === 1 && s.enum[0] === null)) return {text: 'null', nullable: false};
    const literal = literalOf(s);
    if (s.enum || literal !== undefined) {
      return {text: 'enum', nullable, values: s.enum?.filter((v) => v !== null) ?? [literal]};
    }
    const variants = unionVariants(r);
    if (variants) {
      const infos = variants.map((v) => this.type(v));
      const texts = [...new Set(infos.map((i) => i.text))];
      if (infos.some((i) => i.object) || variants.some((v) => resolve(this.api, v).schema.description)) {
        // Branches told apart by a property are listed by its values, so their names are never defined.
        const readable = !r.refName && texts.length <= 4 && !texts.includes('object') && !this.discriminator(s, variants);
        const names = infos.map((i) => (i.text === 'enum' && i.values?.length === 1 ? code(i.values[0]) : i.text));
        return {text: readable ? [...new Set(names)].join(' or ') : this.objectName(r), nullable, object: r, plain: !infos.some((i) => i.object)};
      }
      const values = infos.flatMap((i) => i.values ?? []);
      return {
        text: texts.join(' or '),
        nullable,
        values: values.length ? [...new Set(values)] : undefined,
        limits: [...new Set(variants.flatMap((v, i) => limits(resolve(this.api, v).schema).map((l) => `${infos[i]!.text} ${l}`)))],
      };
    }
    const wrap = (prefix: string, inner: JsonSchema | undefined): TypeInfo => {
      const {text, values, object} = this.type(inner);
      return {text: `${prefix} ${/ or /.test(text) ? `(${text})` : text}`, nullable, values, object};
    };
    if (Array.isArray(s.type)) return {text: s.type.join(' or '), nullable};
    switch (s.type) {
      case 'string':
        return {text: s.format === 'date-time' ? 'datetime' : s.format === 'date' ? 'date' : 'string', nullable};
      case 'integer':
        return {text: s.format === 'int64' ? 'long' : 'integer', nullable};
      case 'number':
        return {text: s.format === 'float' ? 'float' : 'double', nullable};
      case 'boolean':
        return {text: 'boolean', nullable};
      case 'array':
        return {...wrap('list of', s.items), limits: limits(resolve(this.api, s.items).schema).map((l) => `items ${l}`)};
      case 'object':
        if (Object.keys(s.properties ?? {}).length) return {text: this.objectName(r), nullable, object: r};
        if (s.additionalProperties) {
          return wrap('map from string to', typeof s.additionalProperties === 'object' ? s.additionalProperties : undefined);
        }
        return {text: 'object', nullable};
      default:
        return {text: 'any', nullable: false};
    }
  }

  private objectName = (r: Resolved): string => (r.refName ? typeName(r.refName) : 'object');

  /** One field or parameter. */
  field(
    name: string,
    schema: JsonSchema | undefined,
    required: boolean,
    scope: Scope = {path: '', root: '', depth: 0},
    extra: {description?: string; deprecated?: boolean} = {},
  ): string {
    const s = resolve(this.api, schema).schema;
    const type = this.type(schema);
    const path = scope.path ? `${scope.path}.${name}` : name;
    const nested = this.objectFields(type, {...scope, path, exclude: undefined});
    const facts = [nested.text ?? type.text, required ? 'required' : 'optional'];
    // A one-value enum's default says nothing new.
    if (s.default !== undefined && s.default !== null && type.values?.length !== 1) facts.push(`default: ${code(s.default)}`);
    if (type.nullable) facts.push('nullable');
    if (extra.deprecated || s.deprecated) facts.push('deprecated');
    facts.push(...limits(s), ...(type.limits ?? []));
    const description = extra.description ?? s.description;
    const write = (text: string | undefined) =>
      bullet(`${code(name)} (${facts.join(', ')})`, text, [...allowedValues(type.values, text), ...nested.children]);
    const line = write(description);
    const more = this.plainTypes(schema).map((t) => unsaid(t, line)).filter(Boolean);
    // After a list or a table, or as one, it needs a paragraph of its own.
    const apart = Boolean(splitDescription(description).rest) || more.some((t) => splitDescription(t).rest);
    return more.length ? write([description, ...more].filter(Boolean).join(apart ? '\n\n' : ' ')) : line;
  }

  /**
   * Descriptions of the named types a field uses that get no entry under Types: enums, strings, maps, and
   * objects wrapped in `allOf`, which are listed in place. The field's own description hides them, though
   * they often say what its values mean.
   */
  private plainTypes(input: JsonSchema | undefined): string[] {
    if (!input) return [];
    const about = (ref: JsonSchema): string[] => {
      const {description} = resolve(this.api, {$ref: ref.$ref}).schema;
      return description ? [description] : [];
    };
    const {schema} = resolve(this.api, input);
    const isObject = Object.keys(schema.properties ?? {}).length > 0;
    if (input.$ref && (isObject || unionVariants({schema, nullable: false}))) return [];
    const wrapped = (input.allOf ?? []).filter((part) => part.$ref).flatMap(about);
    if (isObject) return wrapped;
    const {additionalProperties: rest} = schema;
    return [
      ...(input.$ref ? about(input) : []),
      ...wrapped,
      ...[schema.items, typeof rest === 'object' ? rest : undefined, ...(input.oneOf ?? input.anyOf ?? schema.oneOf ?? schema.anyOf ?? [])].flatMap(
        (inner) => this.plainTypes(inner),
      ),
    ];
  }

  /** Fields below a field whose type is an object: listed here, or queued for the Types section. */
  private objectFields(type: TypeInfo, scope: Scope): {text?: string; children: string[]} {
    const {object} = type;
    if (!object) return {children: []};
    const {refName, schema} = object;
    if (this.options.types === 'nested') {
      if (refName && this.named.has(refName)) return {children: []};
      if (scope.depth >= MAX_NESTED_DEPTH && !type.plain) return {children: []};
      if (refName) this.named.set(refName, refName);
      return {children: this.fields(object, {...scope, depth: scope.depth + 1})};
    }
    if (refName) {
      if (this.options.elsewhere?.applies(refName, this.level)) return {children: []};
      if (!this.named.has(refName)) {
        this.named.set(refName, refName);
        this.queue.push({name: refName, schema: {$ref: `#/components/schemas/${refName}`}, level: this.level + 1});
      }
      return {children: []};
    }
    // A union that isn't an `object` lists names and plain types, which nest no further.
    if (scope.depth < MAX_INLINE_DEPTH || !/object$/.test(type.text)) return {children: this.fields(object, {...scope, depth: scope.depth + 1})};

    // Too deep to nest: a type named after the path, shared by identical objects.
    const key = JSON.stringify(schema);
    let name = this.named.get(key);
    if (!name) {
      const taken = new Set(this.named.values());
      const candidates = [scope.path, `${scope.root} ${scope.path}`.trim()];
      name = candidates.find((c) => !taken.has(c)) ?? `${candidates[1]} (${taken.size})`;
      this.named.set(key, name);
      this.queue.push({name, schema, level: this.level + 1});
    }
    return {text: type.text.replace(/object$/, () => code(name)), children: []};
  }

  /** The fields of an object, or the alternatives of a union, as bullets. */
  private fields(r: Resolved, scope: Scope): string[] {
    const variants = unionVariants(r);
    if (variants) {
      const items = this.variants(r.schema, variants, scope);
      // Names alone are in the field's type already.
      const known = r.refName || items.some((item) => /\s/.test(item.slice(2)));
      return known ? [bullet('One of:', undefined, items)] : [];
    }
    const s = r.schema;
    const more = s.additionalProperties && this.type(typeof s.additionalProperties === 'object' ? s.additionalProperties : undefined).text;
    const required = new Set(s.required ?? []);
    const isDeprecated = (p: JsonSchema) => Boolean(resolve(this.api, p).schema.deprecated);
    return Object.entries(s.properties ?? {})
      .filter(([name]) => !scope.exclude?.has(name))
      .map(([name, prop], at) => ({name, prop, at, rank: (isDeprecated(prop) ? 2 : 0) + (required.has(name) ? 0 : 1)}))
      .sort((a, b) => a.rank - b.rank || a.at - b.at)
      .map(({name, prop}) => this.field(name, prop, required.has(name), {...scope, exclude: undefined}))
      .concat(more ? [`- Other fields are possible${more === 'any' ? '' : ` (${more})`}.`] : []);
  }

  /** The same, as a block of its own under a heading. */
  private block(r: Resolved, scope: Scope): string {
    const variants = unionVariants(r);
    return variants
      ? blocks('One of:', this.variants(r.schema, variants, scope).join('\n'))
      : this.fields(r, scope).join('\n');
  }

  /** The alternatives of a body whose branches a property tells apart, to write under a heading each. */
  taggedVariants(schema: JsonSchema | undefined): TaggedVariant[] | undefined {
    const union = resolve(this.api, schema);
    const variants = unionVariants(union);
    const tag = variants && this.discriminator(union.schema, variants);
    if (!tag) return undefined;
    const about = this.branchDescriptions(variants, tag.property);
    return variants.map((variant, i) => {
      const r = resolve(this.api, variant);
      const value = tag.values[i];
      const scope: Scope = {path: '', root: String(value), depth: 0, exclude: new Set([tag.property])};
      return {property: tag.property, value, description: about[i], fields: this.fields(r, scope)};
    });
  }

  /**
   * What each branch is for: its own description, else what it says about the value that selects it,
   * unless it says the same about every value ("The type of media.").
   */
  private branchDescriptions(variants: JsonSchema[], property: string): (string | undefined)[] {
    const schemas = variants.map((v) => resolve(this.api, v).schema);
    const ofValue = schemas.map((s) => resolve(this.api, s.properties?.[property]).schema.description);
    const same = new Set(ofValue).size === 1;
    return schemas.map((s, i) => s.description ?? (same ? undefined : ofValue[i]));
  }

  private variants(union: JsonSchema, variants: JsonSchema[], scope: Scope): string[] {
    const tag = this.discriminator(union, variants);
    const about = tag ? this.branchDescriptions(variants, tag.property) : [];
    return variants.map((variant, i) => {
      const r = resolve(this.api, variant);
      if (tag) {
        const value = tag.values[i];
        return bullet(`${code(tag.property)}: ${code(value)}`, about[i], this.fields(r, {
          ...scope,
          root: String(value),
          exclude: new Set([tag.property]),
        }));
      }
      const type = this.type(variant);
      const nested = this.objectFields(type, scope);
      const text = nested.text ?? type.text;
      // "AISidecarObject object" says no more than `SWML.Calling.AISidecarObject`.
      const title = r.refName?.endsWith(r.schema.title?.replace(/ object$/, '') || ' ') ? undefined : r.schema.title;
      // One value needs no "enum" and no list of one.
      const only = type.text === 'enum' && type.values?.length === 1 ? code(type.values[0]) : undefined;
      const range = [...limits(r.schema), ...(type.limits ?? [])].join(', ');
      return bullet(
        (only ?? (title && type.object ? (text === 'object' ? title : `${title}: ${text}`) : text)) + (range && ` (${range})`),
        r.schema.description,
        [...(only ? [] : allowedValues(type.values, r.schema.description)), ...nested.children],
      );
    });
  }

  /**
   * The property that tells the branches apart: the spec's discriminator, or a property every branch
   * pins to a value of its own.
   */
  private discriminator(union: JsonSchema, variants: JsonSchema[]): {property: string; values: unknown[]} | null {
    const resolved = variants.map((v) => resolve(this.api, v).schema);
    const properties = union.discriminator
      ? [union.discriminator.propertyName]
      : Object.keys(resolved[0]?.properties ?? {});
    const mapping = Object.entries(union.discriminator?.mapping ?? {});
    for (const property of properties) {
      const values = resolved.map((s, i) => {
        const mapped = mapping.find(([, ref]) => ref === variants[i]!.$ref || `#/components/schemas/${ref}` === variants[i]!.$ref);
        if (mapped) return mapped[0];
        const p = s.properties?.[property];
        return p ? literalOf(resolve(this.api, p).schema) : undefined;
      });
      if (values.every((v) => v !== undefined) && new Set(values).size === values.length) return {property, values};
    }
    return null;
  }

  /** A body, payload or schema: its fields, or its alternatives, or its plain type. */
  body(schema: JsonSchema | undefined, options: {exclude?: readonly string[]; root?: string} = {}): string {
    const r = resolve(this.api, schema);
    if (r.refName && this.options.types === 'nested') this.named.set(r.refName, r.refName);
    const type = this.type(schema);
    const scope: Scope = {path: '', root: options.root ?? '', depth: 0, exclude: options.exclude && new Set(options.exclude)};
    const isObject = r.schema.type === 'object' || unionVariants(r);
    if (type.object && isObject && !/^(?:list of|map from)/.test(type.text)) return this.block(r, scope);
    if (type.text === 'any') return '';
    const nested = this.objectFields(type, scope);
    return bullet(nested.text ?? type.text, undefined, [...allowedValues(type.values), ...nested.children]);
  }

  parameters(params: readonly ParameterObject[]): string {
    return params
      .map((p) => ({p, required: p.in === 'path' || Boolean(p.required)}))
      .sort((a, b) => Number(Boolean(a.p.deprecated)) - Number(Boolean(b.p.deprecated)) || Number(b.required) - Number(a.required))
      .map(({p, required}) =>
        this.field(p.name, p.schema, required, undefined, {description: p.description, deprecated: p.deprecated}),
      )
      .join('\n');
  }

  /** `## Types`: every named schema reached so far, breadth first. */
  typesSection(): string {
    const sections: string[] = [];
    const printed: {name: string; fields: string[]}[] = [];
    for (let i = 0; i < this.queue.length; i++) {
      const {name, schema, level} = this.queue[i]!;
      this.level = level;
      const r = resolve(this.api, schema);
      const scope: Scope = {path: '', root: name, depth: 0};
      let body: string;
      if (unionVariants(r)) body = this.block(r, scope);
      else {
        const {own, repeated} = withoutRepeated(this.fields(r, scope), printed);
        printed.push({name, fields: own});
        body = [...own, repeated].filter(Boolean).join('\n');
      }
      sections.push(blocks(`### ${typeName(name)}`, oneLine(r.schema.description), body));
    }
    const {elsewhere} = this.options;
    return sections.length ? blocks('## Types', elsewhere?.note, ...sections) : '';
  }
}

/** Leaves out the fields an earlier type already describes word for word, and says where they are. */
function withoutRepeated(
  fields: string[],
  printed: readonly {name: string; fields: string[]}[],
): {own: string[]; repeated?: string} {
  let best: {name: string; shared: string[]} | undefined;
  for (const type of printed) {
    const shared = fields.filter((f) => type.fields.includes(f));
    if (shared.length > (best?.shared.length ?? MIN_REPEATED_FIELDS - 1)) best = {name: type.name, shared};
  }
  if (!best || best.shared.join('\n').length < MIN_REPEATED_CHARS) return {own: fields};
  const {name, shared} = best;
  const names = shared.map((f) => {
    const [, field, facts] = /^- (`[^`]+`) \((.*?)(?: — |\n|$)/.exec(f) ?? [];
    return field && `${field}${/, required\b/.test(facts!) ? ' (required)' : ''}`;
  });
  if (names.some((n) => !n)) return {own: fields};
  return {
    own: fields.filter((f) => !shared.includes(f)),
    repeated: `- Also has these fields, exactly as described under ${typeName(name)}: ${names.join(', ')}`,
  };
}

/** The values an enum takes, unless its description names the only one or has a bullet for each. */
function allowedValues(values: readonly unknown[] | undefined, description = ''): string[] {
  if (!values?.length) return [];
  if (values.length === 1 && description.includes(code(values[0]))) return [];
  const listed = new Set([...description.matchAll(/^\s*[-*] `([^`]+)`/gm)].map((m) => m[1]));
  if (values.every((v) => listed.has(String(v)))) return [];
  return [`- Allowed values: ${values.map((v) => code(v)).join(', ')}`];
}
