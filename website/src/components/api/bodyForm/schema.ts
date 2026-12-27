/**
 * Schema reading for the Try-it body form (components/api/bodyForm). Works on
 * the request-body schema the OpenAPI plugin hands the theme, already
 * dereferenced, once bodySchema() has prepared it.
 *
 * Labels follow Fern's explorer: "list of enums", "map from strings to any",
 * "string or list of strings", constraints as "1-600" / ">=0".
 */
import {sampleFromSchema} from 'docusaurus-plugin-openapi-docs/lib/openapi/createSchemaExample';
import {mergeAllOf} from '@theme/Schema/normalize';
import {isFormEncoded} from './formEncoding';

export type Schema = Record<string, any>;

export type Kind = 'union' | 'object' | 'map' | 'array' | 'enum' | 'string' | 'number' | 'integer' | 'boolean' | 'null' | 'any';

/**
 * The schema the form edits: `allOf` merged by the theme, at every level. In a form-encoded body a list
 * takes the key `name[]` when its description names that key, because the API then reads no other.
 */
export function bodySchema(schema: Schema, contentType: string): Schema {
  const merged: Schema = mergeAllOf(schema);
  if (!isFormEncoded(contentType) || !merged.properties) return merged;
  const key = (name: string) => (merged.properties[name].description?.includes(`\`${name}[]\``) ? `${name}[]` : name);
  return {
    ...merged,
    properties: Object.fromEntries(Object.entries(merged.properties).map(([name, p]) => [key(name), p])),
    required: merged.required?.map(key),
  };
}

export type NamedExample = {name: string; label: string; value: unknown};

/** The request body's named examples (`content[type].examples` in the spec). */
export function namedExamples(media: Schema | undefined): NamedExample[] {
  return Object.entries<{summary?: string; value?: unknown}>(media?.examples ?? {})
    .filter(([, ex]) => ex?.value !== undefined)
    .map(([name, ex]) => ({name, label: ex.summary ?? name, value: ex.value}));
}

/** The schema's own type, ignoring `null` in a 3.1 type list. */
function baseType(s: Schema): string | undefined {
  const t = s.type;
  if (Array.isArray(t)) return t.find((x) => x !== 'null');
  return t;
}

/** The schemas a union offers. A nullable schema (scripts/api-reference folds `X | null` into one) offers null last. */
export function variantsOf(s: Schema | undefined): Schema[] | null {
  const list: Schema[] | undefined = s?.oneOf ?? s?.anyOf;
  if (!s?.nullable) return list?.length ? list : null;
  const {nullable: _nullable, ...own} = s;
  return [...(list?.length ? list : [own]), {type: 'null'}];
}

export function kindOf(s: Schema | undefined): Kind {
  if (!s) return 'any';
  if (variantsOf(s)) return 'union';
  if (Array.isArray(s.enum) && s.enum.length > 0) return 'enum';
  const t = baseType(s);
  if (t === 'array') return 'array';
  if (t === 'object' || (!t && s.properties)) {
    return s.properties && Object.keys(s.properties).length > 0 ? 'object' : 'map';
  }
  if (t === 'string' || t === 'number' || t === 'integer' || t === 'boolean' || t === 'null') return t;
  return 'any';
}

/** The value schema of a map: `additionalProperties`, any when absent or `true`. */
export function mapValueSchema(s: Schema): Schema {
  const ap = s.additionalProperties;
  return ap && typeof ap === 'object' ? ap : {};
}

function plural(label: string): string {
  if (label.endsWith(' to any') || label.includes(' or ')) return label;
  if (label.startsWith('map ') || label.startsWith('list ')) return label;
  return label.endsWith('s') ? label : `${label}s`;
}

export function typeLabel(s: Schema | undefined): string {
  if (!s) return 'any';
  switch (kindOf(s)) {
    case 'union': {
      const labels = Array.from(new Set(variantsOf(s)!.map((v) => typeLabel(v))));
      return labels.join(' or ');
    }
    case 'enum':
      return s.enum.length === 1 ? JSON.stringify(s.enum[0]) : 'enum';
    case 'array':
      return `list of ${plural(typeLabel(s.items))}`;
    case 'map':
      return `map from strings to ${typeLabel(mapValueSchema(s))}`;
    case 'object':
      return 'object';
    case 'number':
      return s.format === 'float' ? 'float' : 'double';
    case 'integer':
    case 'string':
    case 'boolean':
    case 'null':
      return kindOf(s);
    default:
      return 'any';
  }
}

/** Fern's constraint chips: a numeric range, a length limit, a format or pattern. */
export function constraintLabels(s: Schema | undefined): string[] {
  if (!s) return [];
  const out: string[] = [];
  const min = s.minimum ?? s.exclusiveMinimum;
  const max = s.maximum ?? s.exclusiveMaximum;
  if (typeof min === 'number' && typeof max === 'number') out.push(`${min}-${max}`);
  else if (typeof min === 'number') out.push(`>=${min}`);
  else if (typeof max === 'number') out.push(`<=${max}`);
  if (typeof s.minLength === 'number' && typeof s.maxLength === 'number') out.push(`${s.minLength}-${s.maxLength} characters`);
  else if (typeof s.maxLength === 'number') out.push(`<=${s.maxLength} characters`);
  else if (typeof s.minLength === 'number' && s.minLength > 0) out.push(`>=${s.minLength} characters`);
  if (typeof s.format === 'string' && kindOf(s) === 'string') out.push(`format: "${s.format}"`);
  else if (typeof s.pattern === 'string') out.push(`format: "${s.pattern}"`);
  return out;
}

/** The one value a property can have (a discriminator such as `command`), if there is one. */
export function pinnedValue(s: Schema | undefined): unknown {
  if (!s) return undefined;
  if (Array.isArray(s.enum) && s.enum.length === 1) return s.enum[0];
  return s.const;
}

/**
 * A variant's name: the value it pins its union's discriminator to (or its
 * one pinned required property, such as `type: "audio"`), else its title,
 * else its type.
 */
export function variantLabel(v: Schema, index: number, union?: Schema): string {
  const props: Record<string, Schema> = v.properties ?? {};
  const disc = union?.discriminator?.propertyName;
  const pinnedKeys = disc ? [disc] : (v.required ?? []).filter((k: string) => pinnedValue(props[k]) !== undefined);
  if (pinnedKeys.length === 1) {
    const pinned = pinnedValue(props[pinnedKeys[0]]);
    if (pinned !== undefined) return String(pinned);
  }
  return v.title ?? (typeLabel(v) || `Option ${index + 1}`);
}

/** A reader's pick of a union variant, with the value the form held after it. */
export type Choice = {index: number; value: string | undefined};

/** The variant a union shows: the reader's pick, until the value changes from outside the union. */
export function shownVariant(s: Schema, value: unknown, choice: Choice | null): number {
  return choice && choice.value === canonical(value) ? choice.index : matchVariant(s, value);
}

/**
 * Which variant a value belongs to. A discriminator property, or a property
 * the variant pins to one value, decides; otherwise the variant whose
 * properties best cover the value's keys, then the first whose type fits.
 */
export function matchVariant(s: Schema, value: unknown): number {
  const variants = variantsOf(s)!;
  const isObj = value !== null && typeof value === 'object' && !Array.isArray(value);
  let best = 0;
  let bestScore = -Infinity;
  variants.forEach((v, i) => {
    const k = kindOf(v);
    let score = 0;
    if (value === undefined) score = 0;
    else if (isObj) {
      if (k !== 'object' && k !== 'map') score -= 1000;
      const props = v.properties ?? {};
      for (const [key, p] of Object.entries<Schema>(props)) {
        const pinned = pinnedValue(p);
        if (pinned !== undefined && key in (value as object)) {
          score += (value as Record<string, unknown>)[key] === pinned ? 100 : -1000;
        }
      }
      for (const key of Object.keys(value as object)) score += key in props ? 1 : -2;
      for (const key of v.required ?? []) if (!(key in (value as object))) score -= 3;
    } else if (Array.isArray(value)) score = k === 'array' ? 10 : -1000;
    else if (typeof value === 'string') score = k === 'string' || (k === 'enum' && v.enum.includes(value)) ? 10 : -1000;
    else if (typeof value === 'number') score = k === 'number' || k === 'integer' ? 10 : -1000;
    else if (typeof value === 'boolean') score = k === 'boolean' ? 10 : -1000;
    else if (value === null) score = k === 'null' ? 10 : -1000;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * The value a field starts with. An object gets its required properties only,
 * as Fern's form does, and a union its first variant. For a `sample`, the rest
 * is the theme's sample value (spec example, default, first enum value or a
 * placeholder); otherwise the default, or an empty value of the type (for a number, the lowest from 0 up).
 */
export function initialValue(s: Schema | undefined, sample = false): unknown {
  if (!s) return undefined;
  const k = kindOf(s);
  if (k === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of s.required ?? []) {
      const p = s.properties?.[key];
      if (!p || p.readOnly) continue;
      const v = initialValue(p, sample);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  if (k === 'union') return variantValue(variantsOf(s)![0], sample);
  if (sample) return sampleFromSchema(s, {type: 'request'});
  if (s.default !== undefined) return s.default;
  switch (k) {
    case 'enum':
      return s.enum.length === 1 ? s.enum[0] : undefined;
    case 'map':
      return {};
    case 'array':
      return [];
    case 'string':
      return '';
    case 'number':
    case 'integer':
      return Math.max(0, s.minimum ?? (s.exclusiveMinimum ?? -1) + 1);
    case 'boolean':
      return false;
    case 'null':
      return null;
    default:
      return undefined;
  }
}

/**
 * The value a union variant starts with. Its pinned properties are included even when optional: without
 * `chunking_strategy: "sliding"` the API takes a document for the default strategy.
 */
export function variantValue(v: Schema, sample = false): unknown {
  const value = initialValue(v, sample);
  if (kindOf(v) !== 'object') return value;
  const pins = Object.entries<Schema>(v.properties).filter(([, p]) => pinnedValue(p) !== undefined);
  return {...(value as object), ...Object.fromEntries(pins.map(([key, p]) => [key, pinnedValue(p)]))};
}

/** The body a request starts with: the first named example, else a sample of the required fields. */
export function startingBody(media: Schema, contentType: string): unknown {
  return namedExamples(media)[0]?.value ?? initialValue(bodySchema(media.schema, contentType), true);
}

/** A stable string for comparing two values as JSON (object keys sorted, undefined ones dropped). */
export function canonical(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v,
  );
}
