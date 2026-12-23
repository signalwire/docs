/**
 * Fern's endpoint URL bar (`.fern-endpoint-url`): method badge, the server in
 * muted text, the path split into segments and a copy button.
 *
 * DocItem/Content renders it under the page header separator of OpenAPI
 * pages, full width above both columns, as Fern does. It reads the
 * `api_method` / `api_path` / `api_server` front matter that
 * scripts/api-reference/templates/api.mustache writes, so it renders in SSR
 * and needs no Redux store. "Try it" sits in the request card's footer
 * (theme/ApiExplorer), as on Fern.
 */
import React, {useCallback, useState, type ReactNode} from 'react';
import clsx from 'clsx';

export type ApiFrontMatter = {
  api_method?: string;
  api_path?: string;
  api_server?: string;
  proxy?: string;
  hide_send_button?: boolean;
};

export function methodLabel(method: string): string {
  return method === 'event' ? 'Webhook' : method.toUpperCase();
}

export function MethodBadge({method, large}: {method: string; large?: boolean}): ReactNode {
  return (
    <span className={clsx('fern-docs-badge', 'sw-method-badge', `sw-method-badge--${method.toLowerCase()}`, large && 'large')}>
      {methodLabel(method)}
    </span>
  );
}

/** `/a/{id}/b` -> the Fern segments, path parameters shown as `:id`. */
function PathSegments({path}: {path: string}): ReactNode {
  const parts = path.split('/').filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        const param = /^\{(.+)\}$/.exec(part);
        return (
          <React.Fragment key={i}>
            <span className="fern-endpoint-url__slash">/</span>
            <span className={clsx('fern-endpoint-url__segment', param && 'fern-endpoint-url__segment--param')}>
              {param ? `:${param[1]}` : part}
            </span>
          </React.Fragment>
        );
      })}
    </>
  );
}

function CopyButton({text}: {text: string}): ReactNode {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }, [text]);
  return (
    <button
      type="button"
      className="fern-endpoint-url__copy"
      onClick={copy}
      aria-label={copied ? 'Copied' : 'Copy URL'}
      title={copied ? 'Copied' : 'Copy URL'}>
      {copied ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M20 6 9 17l-5-5" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
          <path fill="none" stroke="currentColor" strokeWidth="2" d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      )}
    </button>
  );
}

export default function EndpointUrl({frontMatter}: {frontMatter: ApiFrontMatter}): ReactNode {
  const {api_method: method, api_path: path, api_server: server = ''} = frontMatter;
  if (!method || !path || method === 'event') return null;

  const serverUrl = server.replace(/\/$/, '');

  return (
    <div className="sw-endpoint-url-row">
      <div className="fern-endpoint-url">
        <MethodBadge method={method} large />
        <span className="fern-endpoint-url__path">
          {serverUrl && <span className="fern-endpoint-url__server">{serverUrl}</span>}
          <PathSegments path={path} />
        </span>
        <CopyButton text={`${serverUrl}${path}`} />
      </div>
    </div>
  );
}
