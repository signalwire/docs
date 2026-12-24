/**
 * OpenAPI schemas as Markdown, in the wording of docusaurus-plugin-openapi-docs, whose formatter does
 * the work. tidy() prepares a schema for it: the plugin has replaced every `$ref` by then, and writes a
 * circular one as the string `circular(<name>)`.
 */
import {formatSchema, formatSchemaField} from 'docusaurus-plugin-openapi-docs/lib/markdownExport/schema';
import {withUnsaid} from '../../api-reference/lib/descriptions.mjs';
import type {JsonSchema} from '../../../src/lib/spec/types';
import {descriptionMarkdown} from './text';

const ONE = ['items', 'additionalProperties', 'not', 'contains', 'propertyNames', 'if', 'then', 'else'] as const;
const MANY = ['oneOf', 'anyOf', 'allOf', 'prefixItems'] as const;
const NAMED = ['properties', 'patternProperties', 'dependentSchemas'] as const;

const RECURSIVE = 'Takes the same alternatives as the field it is nested in.';

/** Adds what `inner` says besides to the description the reader sees. */
function describe(schema: JsonSchema, {description: more}: JsonSchema): void {
  if (more) schema.description = schema.description ? withUnsaid(schema.description, more) : more;
}

export function tidy(input: JsonSchema): JsonSchema;
export function tidy(input: unknown): unknown;
export function tidy(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input;
  const schema: JsonSchema = {...input};
  if (schema.description) schema.description = descriptionMarkdown(schema.description);
  for (const key of ONE) if (key in schema) schema[key] = tidy(schema[key]) as JsonSchema;
  for (const key of NAMED) {
    const entries = schema[key] as Record<string, unknown> | undefined;
    if (entries) schema[key] = Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, tidy(value)])) as never;
  }
  for (const key of MANY) {
    const branches: unknown = schema[key];
    if (Array.isArray(branches)) schema[key] = branches.map(tidy) as never;
    else if (branches !== undefined) {
      // The whole union is circular. The formatter expects a list.
      delete schema[key];
      schema.description = [schema.description, RECURSIVE].filter(Boolean).join('\n\n');
    }
  }
  // The formatter leaves out a circular type of a map's values.
  const values: unknown = schema.additionalProperties;
  if (typeof values === 'string') schema.additionalProperties = {title: /\((.+)\)/.exec(values)?.[1], description: RECURSIVE};
  // "No other properties", which the formatter would print as JSON.
  if (JSON.stringify(schema.unevaluatedProperties) === '{"not":{}}') delete schema.unevaluatedProperties;

  for (const key of ['oneOf', 'anyOf'] as const) {
    const branches = schema[key];
    const [only, ...others] = branches?.filter((b) => b.type !== 'null') ?? [];
    if (!only || others.length || branches!.length !== 2 || typeof only !== 'object') continue;
    // `T | null` reads as a nullable T.
    const {[key]: _union, ...outer} = schema;
    const nullable: JsonSchema = {...only, ...outer, nullable: true};
    describe(nullable, only);
    return nullable;
  }
  // The formatter goes straight to the fields of an item that has any.
  const {items} = schema;
  if (items && [items.properties, items.items, items.oneOf, items.anyOf, items.allOf].some(Boolean)) describe(schema, items);
  return schema;
}

/** `` `application/json` body: `object` ``, then the fields. Its title is only a name in the spec. */
export const bodyMarkdown = (type: string, schema: JsonSchema | undefined): string =>
  schema ? formatSchema({...tidy(schema), title: undefined}).replace(/^Schema:/, `\`${type}\` body:`) : `\`${type}\` body`;

export const fieldMarkdown = (name: string, schema: JsonSchema, required: boolean): string =>
  formatSchemaField(name, tidy(schema), required);

/** One alternative of a body whose alternatives a property tells apart. */
export interface Variant {
  property: string;
  value: unknown;
  description?: string;
  /** Its other fields, a Markdown list each. */
  fields: string[];
}

const literal = (schema: JsonSchema | undefined): unknown => schema?.const ?? (schema?.enum?.length === 1 ? schema.enum[0] : undefined);

/** The alternatives of a union in which every branch pins one property to a value of its own. */
export function variantsOf(schema: JsonSchema | undefined): Variant[] | undefined {
  const branches = schema?.oneOf ?? schema?.anyOf;
  if (!Array.isArray(branches) || branches.some((b) => typeof b !== 'object' || !b.properties)) return undefined;
  const property = Object.keys(branches[0]!.properties!).find((name) => {
    const values = branches.map((b) => literal(b.properties![name]));
    return values.every((v) => v !== undefined) && new Set(values).size === values.length;
  });
  if (!property) return undefined;
  return branches.map((branch) => {
    const {[property]: tag, ...others} = branch.properties!;
    return {
      property,
      value: literal(tag),
      description: descriptionMarkdown(branch.description ?? tag!.description),
      fields: Object.entries(others).map(([name, field]) => fieldMarkdown(name, field, Boolean(branch.required?.includes(name)))),
    };
  });
}
