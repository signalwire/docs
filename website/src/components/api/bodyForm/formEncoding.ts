/**
 * Form-encoded request bodies. The Try-it form keeps every body as JSON in the theme's body slice;
 * this turns that JSON into what a form-encoded request carries.
 */
import {getMediaType} from '@theme/ApiExplorer/utils/mediaType';
import type {Body} from '@theme/ApiExplorer/Body/slice';

export function isFormEncoded(contentType: string | undefined): boolean {
  return getMediaType(contentType) === 'application/x-www-form-urlencoded';
}

/**
 * One field per property, a list as one field per item, and nothing for an empty value. The theme's
 * form body holds one value per key, so a body that repeats a key goes out as the encoded string.
 */
export function formEncode(body: Body, contentType: string | undefined): Body {
  if (!isFormEncoded(contentType) || body.type !== 'raw' || body.content?.type !== 'string') return body;
  const fields = Object.entries<unknown>(JSON.parse(body.content.value ?? '{}'))
    .flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map((item) => [key, item] as const))
    .filter(([, value]) => value !== null && value !== '')
    .map(([key, value]): [string, string] => [key, typeof value === 'object' ? JSON.stringify(value) : String(value)]);
  const byKey = new Map(fields);
  if (byKey.size < fields.length) return {type: 'raw', content: {type: 'string', value: new URLSearchParams(fields).toString()}};
  return {type: 'form', content: Object.fromEntries(fields.map(([key, value]) => [key, {type: 'string', value}]))};
}
