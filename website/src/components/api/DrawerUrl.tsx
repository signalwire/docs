/**
 * The Try-it drawer's title as Fern's explorer shows it: the full request URL,
 * live. Server variables (`{space_name}`) and path parameters (`:id`) show as
 * accented placeholders until the reader fills them in the form, then as the
 * typed values.
 *
 * Presentation only: it reads the theme's own `server` and `params` slices,
 * the same state the request is built from. theme/ApiExplorer/utils/endpoint
 * renders it in place of the theme's path-only title when inside the drawer
 * (theme/ApiExplorer/TryItDrawer provides InDrawer).
 */
import React, {createContext, useContext, type ReactNode} from 'react';
import clsx from 'clsx';
import {useTypedSelector} from '@theme/ApiItem/hooks';

type ServerObject = {url: string; variables?: Record<string, {default?: string}>};
type Param = {name: string; value?: unknown};

export const InDrawer = createContext(false);

const TOKEN = /(\{[^{}]+\})/;

function paramText(value: unknown): string {
  if (Array.isArray(value)) return value.join(',');
  return typeof value === 'string' ? value : '';
}

function Token({name, value, server}: {name: string; value: string; server?: boolean}): ReactNode {
  return (
    <span className={clsx('fern-endpoint-url__segment--param', !value && 'sw-drawer-url__placeholder')}>
      {value || (server ? `{${name}}` : `:${name}`)}
    </span>
  );
}

function DrawerUrl({path}: {path: string}): ReactNode {
  const server = useTypedSelector((state: any) => state.server?.value as ServerObject | undefined);
  const options = useTypedSelector((state: any) => (state.server?.options ?? []) as ServerObject[]);
  const pathParams = useTypedSelector((state: any) => (state.params?.path ?? []) as Param[]);

  // The spec's defaults are placeholders (`{Your_Space_Name}`): only a typed value fills the URL.
  const specVars = options.find((s) => s.url === server?.url)?.variables ?? {};
  const serverParts = (server?.url ?? '').replace(/\/$/, '').split(TOKEN);

  return (
    <span className="sw-drawer-url">
      {serverParts.map((part, i) => {
        const m = /^\{(.+)\}$/.exec(part);
        if (!m) return part && <span key={i} className="fern-endpoint-url__server">{part}</span>;
        const typed = server?.variables?.[m[1]]?.default ?? '';
        return <Token key={i} name={m[1]} value={typed === specVars[m[1]]?.default ? '' : typed} server />;
      })}
      {path.split(TOKEN).map((part, i) => {
        const m = /^\{(.+)\}$/.exec(part);
        if (!m) return part && <span key={`p${i}`} className="fern-endpoint-url__segment">{part}</span>;
        const value = paramText(pathParams.find((p) => p.name === m[1])?.value);
        return <Token key={`p${i}`} name={m[1]} value={value} />;
      })}
    </span>
  );
}

/** The theme's title, or the live URL inside the drawer. */
export default function EndpointTitle({path, fallback}: {path: string; fallback: ReactNode}): ReactNode {
  return useContext(InDrawer) ? <DrawerUrl path={path} /> : <>{fallback}</>;
}
