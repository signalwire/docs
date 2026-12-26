/**
 * Page actions toolbar under the page title: the first actions inline, separated by "|", the rest
 * under "More actions" (pageActionsConfig.ts).
 *
 * Copy page hands the clipboard a promise, which keeps the user gesture alive in Safari while the
 * Markdown downloads, and falls back to the rendered article text when the .md file is missing.
 */
import React, {Fragment, type ReactNode, useEffect, useRef, useState} from 'react';
import {useLocation} from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {FernIcon} from '@site/src/components/fern/Icon';
import {ArrowUpRight, Check, ChevronDown, Copy, ExternalLink, Printer} from './icons';
import {useDropdown} from './useDropdown';
import {INLINE_COUNT, pageActions, type CustomPageAction, type PageActionDef} from './pageActionsConfig';

/** "/docs/platform/x/" -> "/docs/platform/x.md"; the site root -> "/docs.md". */
function markdownPath(pathname: string): string {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return `${trimmed === '/' ? '/index' : trimmed}.md`;
}

function useMarkdownUrls() {
  const {pathname} = useLocation();
  const {siteConfig} = useDocusaurusContext();
  const relative = markdownPath(pathname);
  const absolute = `${siteConfig.url.replace(/\/$/, '')}${relative}`;
  return {relative, absolute};
}

function articleText(): string {
  return document.querySelector<HTMLElement>('article')?.innerText ?? document.title;
}

function useCopyPage(relativeUrl: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = () => {
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };
  const copy = () => {
    const markdown = fetch(relativeUrl)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.text();
      })
      .catch(articleText);
    const written =
      typeof ClipboardItem === 'undefined'
        ? markdown.then((text) => navigator.clipboard.writeText(text))
        : navigator.clipboard.write([
            new ClipboardItem({'text/plain': markdown.then((text) => new Blob([text], {type: 'text/plain'}))}),
          ]);
    // Permission denied: the button just doesn't confirm.
    written.then(flash, () => undefined);
  };
  return {copied, copy};
}

const GLYPHS = {copy: Copy, external: ExternalLink, printer: Printer};

function ActionGlyph({action}: {action: PageActionDef}): ReactNode {
  if (action.icon) return <FernIcon icon={action.icon} />;
  const Glyph = GLYPHS[action.glyph ?? 'external'];
  return <Glyph />;
}

type Urls = ReturnType<typeof useMarkdownUrls>;

function actionHref(action: PageActionDef, urls: Urls): string | undefined {
  switch (action.kind) {
    case 'view-markdown':
      return urls.relative;
    case 'open-llm':
      return action.url + encodeURIComponent(`Read ${urls.absolute} so I can ask questions about it.`);
    default:
      return action.url;
  }
}

/** External targets open in a new tab; app deep links (cursor:, vscode:) do not. */
function linkTarget(href: string): {target?: string; rel?: string} {
  return /^https?:/.test(href) || href.startsWith('/') ? {target: '_blank', rel: 'noopener noreferrer'} : {};
}

function InlineAction({action, urls, copied, run}: {
  action: PageActionDef;
  urls: Urls;
  copied: boolean;
  run: (a: PageActionDef) => void;
}): ReactNode {
  const href = actionHref(action, urls);
  if (href) {
    return (
      <a className="sw-page-actions__btn" href={href} {...linkTarget(href)} title={action.subtitle}>
        <ActionGlyph action={action} />
        <span>{action.label}</span>
      </a>
    );
  }
  return (
    <button type="button" className="sw-page-actions__btn" onClick={() => run(action)} title={action.subtitle}>
      {copied ? <Check /> : <ActionGlyph action={action} />}
      <span aria-live="polite">{copied ? 'Copied' : action.label}</span>
    </button>
  );
}

function MenuAction({action, urls, run, close}: {
  action: PageActionDef;
  urls: Urls;
  run: (a: PageActionDef) => void;
  close: () => void;
}): ReactNode {
  const href = actionHref(action, urls);
  const body = (
    <>
      <span className="sw-page-actions__item-icon">
        <ActionGlyph action={action} />
      </span>
      <span className="sw-page-actions__item-text">
        <span className="sw-page-actions__item-title">{action.label}</span>
        {action.subtitle && <span className="sw-page-actions__item-subtitle">{action.subtitle}</span>}
      </span>
      {href && <ArrowUpRight className="sw-page-actions__item-end" />}
    </>
  );
  if (href) {
    return (
      <a className="sw-page-actions__item" href={href} {...linkTarget(href)} onClick={close}>
        {body}
      </a>
    );
  }
  return (
    <button
      type="button"
      className="sw-page-actions__item"
      onClick={() => {
        close();
        run(action);
      }}>
      {body}
    </button>
  );
}

export default function PageActions(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  const {pageActions: custom} = siteConfig.customFields!.platform as {pageActions: CustomPageAction[]};
  const actions = pageActions(custom);
  const urls = useMarkdownUrls();
  const {copied, copy} = useCopyPage(urls.relative);
  const run = (action: PageActionDef) => (action.kind === 'print' ? window.print() : copy());
  const {close, rootRef, triggerProps, panelProps} = useDropdown();
  const separator = (
    <span className="sw-page-actions__sep" aria-hidden="true">
      |
    </span>
  );
  return (
    <div className="sw-page-actions" role="group" aria-label="Page actions">
      {actions.slice(0, INLINE_COUNT).map((action) => (
        <Fragment key={action.label}>
          <InlineAction action={action} urls={urls} copied={copied && action.kind === 'copy-page'} run={run} />
          {separator}
        </Fragment>
      ))}
      <div className="sw-page-actions__more" ref={rootRef}>
        <button className="sw-page-actions__btn" {...triggerProps}>
          <span>More actions</span>
          <ChevronDown className="sw-page-actions__chevron" />
        </button>
        <div className="sw-dropdown-menu sw-page-actions__menu" {...panelProps}>
          {actions.slice(INLINE_COUNT).map((action) => (
            <MenuAction key={action.label} action={action} urls={urls} run={run} close={close} />
          ))}
        </div>
      </div>
    </div>
  );
}
