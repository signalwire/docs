/**
 * Ejected from docusaurus-theme-openapi-docs ApiExplorer/Server (presentation only).
 *
 * The drawer's "Base URL" is just the server variables as fields (`space_name`), always visible,
 * as in the theme's edit view minus its server picker: the server itself is not editable. The
 * theme hides the fields behind an "Edit" button. A server without variables shows its URL. On
 * this point the site keeps the plugin's behavior rather than Fern's.
 *
 * State and persistence stay the theme's: the server slice, `setServerVariable`, and the
 * persistence middleware (so a typed space name carries over to other pages).
 */
import React, {type ReactNode} from 'react';
import FormItem from '@theme/ApiExplorer/FormItem';
import FormSelect from '@theme/ApiExplorer/FormSelect';
import FormTextInput from '@theme/ApiExplorer/FormTextInput';
import {useTypedDispatch, useTypedSelector} from '@theme/ApiItem/hooks';
import {setServer, setServerVariable} from '@theme/ApiExplorer/Server/slice';

type ServerVariable = {default?: string; enum?: string[]; description?: string};
type ServerObject = {url: string; description?: string; variables?: Record<string, ServerVariable>};

/** `{Your_Space_Name}` → `Your_Space_Name`: the spec's default is a placeholder, not a value. */
const bare = (v?: string) => (v ?? '').replace(/^\{|\}$/g, '');

export default function Server({labelId}: {labelId?: string}): ReactNode {
  const value = useTypedSelector((state) => state.server.value as ServerObject | undefined);
  const options = useTypedSelector((state) => state.server.options as ServerObject[]);
  const dispatch = useTypedDispatch();

  if (options.length <= 0) return null;
  // As the theme: start on the first server, and fall back to it when the stored one is gone.
  if (!value || !options.some((s) => s.url === value.url)) {
    dispatch(setServer(JSON.stringify(options[0])));
    return null;
  }

  // The spec's own defaults, untouched by what the reader typed.
  const original = options.find((s) => s.url === value.url)?.variables ?? {};
  const variables = value.variables ?? {};
  let url = value.url.replace(/\/$/, '');
  for (const [key, v] of Object.entries(variables)) url = url.replace(`{${key}}`, v.default ?? '');

  const set = (key: string, typed: string) =>
    dispatch(setServerVariable(JSON.stringify({key, value: typed || original[key]?.default || ''})));

  if (!Object.keys(variables).length) {
    return (
      <FormItem>
        <span className="openapi-explorer__server-url" aria-labelledby={labelId} title={url}>
          {url}
        </span>
      </FormItem>
    );
  }

  return (
    <div className="openapi-explorer__server-container sw-server">
      {Object.entries(variables).map(([key, v]) => {
        const spec = original[key]?.default;
        if (v.enum) {
          return (
            <FormItem key={key}>
              <FormSelect label={key} options={v.enum} value={v.default} onChange={(e) => set(key, e.target.value)} />
            </FormItem>
          );
        }
        return (
          <FormItem key={key}>
            <FormTextInput
              label={key}
              paramName={key}
              isRequired
              placeholder={bare(spec) || key}
              value={v.default === spec ? '' : v.default}
              onChange={(e) => set(key, e.target.value.trim())}
            />
          </FormItem>
        );
      })}
    </div>
  );
}
