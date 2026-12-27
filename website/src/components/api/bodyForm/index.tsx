/**
 * The Try-it request body as a form, as Fern's explorer edits it (fields in
 * ./fields). The theme's body slice stays the one source of truth: the form
 * reads its value from the raw body, JSON for every content type, and writes
 * each change back with the theme's own action. A form-encoded body is encoded
 * when the request is built (./formEncoding).
 *
 * Under the form: the request body's named examples as a menu, and "Clear
 * form", which leaves only the required fields, empty.
 */
import React, {useEffect, useMemo, useState, type ReactNode} from 'react';
import {setStringRawBody, type Body} from '@theme/ApiExplorer/Body/slice';
import {getMediaType} from '@theme/ApiExplorer/utils/mediaType';
import {useTypedDispatch, useTypedSelector} from '@theme/ApiItem/hooks';
import SelectMenu from '@site/src/components/api/SelectMenu';
import {Control} from './fields';
import {isFormEncoded} from './formEncoding';
import {
  bodySchema,
  canonical,
  initialValue,
  kindOf,
  namedExamples,
  shownVariant,
  startingBody,
  variantValue,
  variantsOf,
  type Choice,
  type Schema,
} from './schema';

/** Whether the form can edit this body; otherwise the theme's editor stays. */
export function formSupports(contentType: string | undefined, schema: Schema | undefined): boolean {
  if (!contentType || !schema || schema.format === 'binary') return false;
  const kind = kindOf(schema);
  if (isFormEncoded(contentType)) return kind === 'object';
  const mediaType = getMediaType(contentType);
  if (mediaType !== 'application/json' && !mediaType.endsWith('+json')) return false;
  return kind === 'object' || kind === 'union' || kind === 'map' || kind === 'array';
}

function readBody(body: Body): unknown {
  if (body.type !== 'raw' || body.content?.type !== 'string') return undefined;
  try {
    return JSON.parse(body.content.value ?? '');
  } catch {
    return undefined;
  }
}

export default function BodyForm({media, contentType}: {media: Schema; contentType: string}): ReactNode {
  const schema = useMemo(() => bodySchema(media.schema, contentType), [media, contentType]);
  const value = readBody(useTypedSelector((state) => state.body));
  const dispatch = useTypedDispatch();
  const write = (next: unknown) => dispatch(setStringRawBody(JSON.stringify(next ?? {}, null, 2)));

  // Nothing set yet (the theme's editor would have put its default here).
  useEffect(() => {
    if (value === undefined) write(startingBody(media, contentType));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentType]);

  const examples = namedExamples(media);
  const [picked, setPicked] = useState(0);
  const matched = examples.findIndex((ex) => canonical(ex.value) === canonical(value));
  const current = matched >= 0 ? matched : picked;

  const [choice, setChoice] = useState<Choice | null>(null);
  const clear = () => {
    const variants = variantsOf(schema);
    const index = variants ? shownVariant(schema, value, choice) : 0;
    const next = variants ? variantValue(variants[index]) : initialValue(schema);
    setChoice({index, value: canonical(next)});
    write(next);
  };

  return (
    <div className="sw-body-form">
      <div className="sw-body-form__card">
        <Control schema={schema} value={value} onChange={write} label="Body" choice={[choice, setChoice]} />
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
