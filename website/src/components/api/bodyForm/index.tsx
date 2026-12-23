/**
 * The Try-it request body as a form, as Fern's explorer edits it (fields in
 * ./fields). The theme's body slice stays the one source of truth: the form
 * reads its value from it and writes every change back with the theme's own
 * actions, so the theme's request builder and code snippets are unchanged.
 * - JSON bodies are the raw body, `JSON.stringify`d;
 * - form-encoded bodies are the theme's form body, one key per top-level
 *   property: scalars as strings, lists and objects as JSON, as the theme's
 *   own form fields send them.
 *
 * Under the form: the request body's named examples as a menu, and "Clear
 * form", which leaves only the required fields, empty.
 */
import React, {useEffect, useState, type ReactNode} from 'react';
import {clearFormBodyKey, setStringFormBody, setStringRawBody} from '@theme/ApiExplorer/Body/slice';
import {useTypedDispatch, useTypedSelector} from '@theme/ApiItem/hooks';
import SelectMenu from '@site/src/components/api/SelectMenu';
import {Control} from './fields';
import {canonical, initialValue, kindOf, matchVariant, variantsOf, type Schema} from './schema';

type Body =
  | {type: 'empty'}
  | {type: 'raw'; content: {type: 'string' | 'file'; value: unknown}}
  | {type: 'form'; content: Record<string, {type: string; value: unknown}>}
  | undefined;

type NamedExample = {name: string; label: string; value: unknown};

function mediaTypeOf(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase();
}

function isJson(contentType: string): boolean {
  const m = mediaTypeOf(contentType);
  return m === 'application/json' || m.endsWith('+json');
}

function isFormEncoded(contentType: string): boolean {
  return mediaTypeOf(contentType) === 'application/x-www-form-urlencoded';
}

/** Whether the form can edit this body; otherwise the theme's editor stays. */
export function formSupports(contentType: string | undefined, schema: Schema | undefined): boolean {
  if (!contentType || !schema || schema.format === 'binary') return false;
  const kind = kindOf(schema);
  if (isJson(contentType)) return kind === 'object' || kind === 'union' || kind === 'map' || kind === 'array';
  if (isFormEncoded(contentType)) return kind === 'object';
  return false;
}

function fromFormString(raw: unknown, s: Schema | undefined): unknown {
  if (typeof raw !== 'string') return raw;
  switch (kindOf(s)) {
    case 'integer':
    case 'number':
      return raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
    case 'boolean':
      return raw === 'true' ? true : raw === 'false' ? false : raw;
    case 'array':
    case 'object':
    case 'map':
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    default:
      return raw;
  }
}

function toFormString(v: unknown): string {
  return typeof v === 'string' ? v : JSON.stringify(v);
}

function readBody(body: Body, schema: Schema, form: boolean): unknown {
  if (form) {
    if (body?.type !== 'form') return undefined;
    return Object.fromEntries(
      Object.entries(body.content).map(([k, entry]) => [k, fromFormString(entry?.value, schema.properties?.[k])]),
    );
  }
  if (body?.type !== 'raw' || body.content?.type !== 'string') return undefined;
  try {
    return JSON.parse(String(body.content.value));
  } catch {
    return undefined;
  }
}

export default function BodyForm({media, contentType}: {media: Schema; contentType: string}): ReactNode {
  const schema: Schema = media.schema;
  const form = isFormEncoded(contentType);
  const body = useTypedSelector((state: any) => state.body) as Body;
  const dispatch = useTypedDispatch();
  const value = readBody(body, schema, form);

  const examples: NamedExample[] = Object.entries<{summary?: string; value?: unknown}>(media.examples ?? {})
    .filter(([, ex]) => ex?.value !== undefined)
    .map(([name, ex]) => ({name, label: ex.summary ?? name, value: ex.value}));
  if (examples.length === 0 && media.example !== undefined) examples.push({name: 'example', label: 'Example', value: media.example});

  const write = (next: unknown) => {
    if (!form) {
      dispatch(setStringRawBody(JSON.stringify(next ?? {}, null, 2)));
      return;
    }
    const obj = (next ?? {}) as Record<string, unknown>;
    const before = body?.type === 'form' ? Object.keys(body.content) : [];
    for (const key of before) if (!(key in obj) || obj[key] === undefined) dispatch(clearFormBodyKey(key));
    for (const [key, v] of Object.entries(obj)) if (v !== undefined) dispatch(setStringFormBody({key, value: toFormString(v)}));
  };

  // Nothing set yet (the theme's editor would have put its default here):
  // start from the first example, else the schema's required fields.
  useEffect(() => {
    if (value === undefined) write(examples[0]?.value ?? initialValue(schema, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentType]);

  // The page's example picker (theme/ApiExplorer) sets the chosen example as
  // the raw body; a form-encoded body takes it over as form fields.
  useEffect(() => {
    if (!form || body?.type !== 'raw') return;
    const parsed = readBody(body, schema, false);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) write(parsed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, body]);

  const [picked, setPicked] = useState(0);
  const matched = examples.findIndex((ex) => canonical(ex.value) === canonical(value));
  const current = matched >= 0 ? matched : picked;

  const clear = () => {
    const variants = variantsOf(schema);
    write(initialValue(variants ? variants[matchVariant(schema, value)] : schema));
  };

  return (
    <div className="sw-body-form">
      <div className="sw-body-form__card">
        <Control schema={schema} value={value} onChange={write} label="Body" />
      </div>
      <div className="sw-body-form__footer">
        {examples.length > 1 && (
          <SelectMenu
            className="sw-field__select sw-body-form__examples"
            label="Example"
            value={String(current)}
            onChange={(v) => {
              setPicked(Number(v));
              write(examples[Number(v)].value);
            }}
            options={examples.map((ex, i) => ({value: String(i), label: ex.label, text: ex.label}))}
          />
        )}
        <button type="button" className="sw-body-form__clear" onClick={clear}>
          Clear form
        </button>
      </div>
    </div>
  );
}
