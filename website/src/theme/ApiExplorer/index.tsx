/**
 * Swizzled (eject, presentation only) from docusaurus-theme-openapi-docs
 * ApiExplorer (owner: api-reference). The classic layout is the theme's own.
 *
 * The modern layout's right panel, arranged as Fern's:
 * - a picker of the request body's named examples (`content[type].examples`
 *   in the spec) above the request card, when there are two or more. The
 *   chosen example becomes the request body the theme's code generators read,
 *   so every language shows it; with one example, that one is used;
 * - the request card: the method and server path on the left of its header,
 *   the theme's language menu and a copy button on the right, the theme's
 *   generated snippet, and "Try it" in a footer, which opens the theme's
 *   Try-it drawer;
 * - the response card (theme/ApiExplorer/ResponsePreview), told which
 *   example is chosen so it can name the success response after it.
 *
 * The snippet code, the drawer and the response bodies stay the theme's.
 */
import React, {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import * as sdk from 'postman-collection';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import OriginalApiExplorer from '@theme-original/ApiExplorer';
import CodeSnippets from '@theme/ApiExplorer/CodeSnippets';
import ResponsePreview from '@theme/ApiExplorer/ResponsePreview';
import TryItDrawer from '@theme/ApiExplorer/TryItDrawer';
import {openTryIt} from '@theme/ApiExplorer/TryItDrawer/events';
import useApiLayout from '@theme/ApiExplorer/useApiLayout';
import useCanSendRequest from '@theme/ApiExplorer/useCanSendRequest';
import {setStringRawBody} from '@theme/ApiExplorer/Body/slice';
import {useTypedDispatch, useTypedSelector} from '@theme/ApiItem/hooks';
import {MethodBadge, type ApiFrontMatter} from '@site/src/components/api/EndpointUrl';
import SelectMenu from '@site/src/components/api/SelectMenu';
import CopyCodeButton from '@site/src/components/api/CopyCodeButton';

type Props = {item: any; infoPath?: string};
type NamedExample = {name: string; label: string; body: string};

const NO_CODE_SAMPLES: unknown[] = [];

/**
 * Opens the theme's Try-it drawer on the chosen example: its body editor has
 * one tab per named example, labelled with the example's name.
 */
function tryExample(name?: string): void {
  openTryIt();
  if (!name) return;
  window.requestAnimationFrame(() => {
    const tabs = document.querySelectorAll<HTMLElement>('.openapi-try-it__panel .openapi-tabs__schema [role="tab"]');
    const tab = Array.from(tabs).find((t) => t.textContent?.trim() === name);
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
  });
}

/** The request body's named examples for the current content type. */
function useNamedExamples(item: any): NamedExample[] {
  const contentType = useTypedSelector((state: any) => state.contentType?.value) as string | undefined;
  return useMemo(() => {
    const content = item.requestBody?.content ?? {};
    const media = content[contentType ?? ''] ?? content[Object.keys(content)[0]];
    const examples = media?.examples;
    if (!examples || typeof examples !== 'object') return [];
    return Object.entries(examples as Record<string, {summary?: string; value?: unknown}>)
      .filter(([, ex]) => ex?.value !== undefined)
      .map(([name, ex]) => ({
        name,
        label: ex.summary ?? name,
        body: typeof ex.value === 'string' ? ex.value : JSON.stringify(ex.value, null, 2),
      }));
  }, [item.requestBody, contentType]);
}

/**
 * Puts the chosen example into the request body. Rendered after the Try-it
 * drawer so its effect runs after the drawer's body editor has set the
 * schema-generated default on mount.
 */
function SyncExampleBody({body}: {body?: string}): null {
  const dispatch = useTypedDispatch();
  useEffect(() => {
    if (body !== undefined) dispatch(setStringRawBody(body));
  }, [body, dispatch]);
  return null;
}

function ModernExplorer({item, infoPath}: Props): ReactNode {
  const {frontMatter} = useDoc();
  const fm = frontMatter as ApiFrontMatter & {mask_credentials?: boolean};
  const canSend = useCanSendRequest(item.method);
  const cardRef = useRef<HTMLDivElement>(null);
  const postman = useMemo(
    () => new sdk.Request(item.postman ? (sdk.Request.isRequest(item.postman) ? item.postman.toJSON() : item.postman) : {}),
    [item.postman],
  );

  const examples = useNamedExamples(item);
  const [exampleName, setExampleName] = useState<string>();
  const example = examples.find((ex) => ex.name === exampleName) ?? examples[0];

  if (item.method === 'event') {
    return (
      <div className="openapi-explorer--modern">
        <ResponsePreview responses={item.responses} />
      </div>
    );
  }

  const snippets = (
    <CodeSnippets
      pathTemplate={item.path}
      postman={postman}
      codeSamples={item['x-codeSamples'] ?? NO_CODE_SAMPLES}
      maskCredentials={fm.mask_credentials}
      requestBody={item.requestBody}
    />
  );
  const serverPath = (fm.api_server ?? '').replace(/^[a-z]+:\/\/[^/]*/i, '').replace(/\/$/, '');

  return (
    <div className="openapi-explorer--modern">
      {examples.length > 1 && example && (
        <SelectMenu
          className="sw-example-picker"
          label="Example"
          value={example.name}
          onChange={setExampleName}
          options={examples.map((ex) => ({value: ex.name, label: ex.label, text: ex.label}))}
        />
      )}
      <div ref={cardRef} className="sw-request-card">
        <div className="sw-request-card__header">
          <span className="sw-request-card__endpoint">
            <MethodBadge method={item.method} />
            <span className="sw-request-card__path">
              {serverPath}
              {item.path}
            </span>
          </span>
          <CopyCodeButton scope={cardRef} />
        </div>
        {snippets}
        {canSend && (
          <div className="sw-request-card__footer">
            <button type="button" className="sw-try-it" onClick={() => tryExample(examples.length > 0 ? example?.name : undefined)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M6 3v18l14-9z" />
              </svg>
              Try it
            </button>
          </div>
        )}
      </div>
      <ResponsePreview responses={item.responses} method={item.method} exampleLabel={examples.length > 0 ? example?.label : undefined} />
      {canSend && <TryItDrawer item={item} infoPath={infoPath} snippets={snippets} />}
      <SyncExampleBody body={example?.body} />
    </div>
  );
}

export default function ApiExplorer(props: Props): ReactNode {
  const layout = useApiLayout();
  if (layout !== 'modern') return <OriginalApiExplorer {...props} />;
  return <ModernExplorer {...props} />;
}
