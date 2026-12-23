/**
 * Page actions toolbar under the page title (fern/docs.yml
 * `theme.page-actions: toolbar`): the first actions inline, separated by "|",
 * the rest under "More actions". Data lives in ./pageActionsConfig.ts.
 *
 * Markdown URLs follow @signalwire/docusaurus-plugin-llms-txt: the page's
 * path without a trailing slash plus ".md" (constructMarkdownUrl in
 * @signalwire/docusaurus-theme-llms-txt). Copy page uses the same
 * ClipboardItem-with-a-promise pattern as that theme's useCopyActions, which
 * keeps the user gesture alive in Safari while the Markdown downloads, and
 * falls back to the rendered article text when the .md file is missing.
 */
import React, {Fragment, type ReactNode, useCallback, useEffect, useRef, useState} from 'react';
import {useLocation} from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import NavIcon from './NavIcon';
import {useFaIcon} from './useFaIcon';
import {ArrowUpRight, Check, ChevronDown, Copy, ExternalLink, FileText, Printer} from './icons';
import {useDropdown} from './useDropdown';
import {INLINE_COUNT, llmPrompt, PAGE_ACTIONS, type PageActionDef} from './pageActionsConfig';

/** "/docs/platform/x/" -> "/docs/platform/x.md"; the site root -> "/docs.md". */
export function markdownPath(pathname: string): string {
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
  const article = document.querySelector('.sw-doc-article article, article');
  return (article as HTMLElement | null)?.innerText ?? document.title;
}

type CopyState = 'idle' | 'copied' | 'error';

function useCopyPage(relativeUrl: string) {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = (next: CopyState) => {
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  };
  const copy = useCallback(() => {
    const textPromise = fetch(relativeUrl)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.text();
      })
      .catch(() => articleText());
    try {
      if (typeof ClipboardItem === 'undefined') throw new Error('ClipboardItem unsupported');
      const item = new ClipboardItem({
        'text/plain': textPromise.then((text) => new Blob([text], {type: 'text/plain'})),
      });
      navigator.clipboard.write([item]).then(
        () => flash('copied'),
        () => flash('error'),
      );
    } catch {
      textPromise
        .then((text) => navigator.clipboard.writeText(text))
        .then(
          () => flash('copied'),
          () => flash('error'),
        );
    }
  }, [relativeUrl]);
  return {state, copy};
}

function ActionGlyph({action}: {action: PageActionDef}): ReactNode {
  // An FA icon the free packs lack falls back to the built-in glyph.
  const fa = useFaIcon(action.icon);
  if (action.icon && fa) return <NavIcon icon={action.icon} />;
  switch (action.glyph) {
    case 'copy':
      return <Copy />;
    case 'markdown':
      return <FileText />;
    case 'printer':
      return <Printer />;
    default:
      return <ExternalLink />;
  }
}

function actionHref(action: PageActionDef, urls: {relative: string; absolute: string}): string | undefined {
  switch (action.kind) {
    case 'view-markdown':
      return urls.relative;
    case 'open-llm':
      return `${action.llmUrl}${encodeURIComponent(llmPrompt(urls.absolute))}`;
    case 'link':
      return action.url;
    default:
      return undefined;
  }
}

/** External targets open in a new tab; app deep links (cursor:, vscode:) do not. */
function linkTarget(href: string): {target?: string; rel?: string} {
  return /^https?:/.test(href) || href.startsWith('/') ? {target: '_blank', rel: 'noopener noreferrer'} : {};
}

function useRunAction(copy: () => void) {
  return (action: PageActionDef) => {
    if (action.kind === 'copy-page') copy();
    else if (action.kind === 'print') window.print();
  };
}

function InlineAction({
  action,
  urls,
  copyState,
  run,
}: {
  action: PageActionDef;
  urls: {relative: string; absolute: string};
  copyState: CopyState;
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
  const copied = action.kind === 'copy-page' && copyState === 'copied';
  return (
    <button type="button" className="sw-page-actions__btn" onClick={() => run(action)} title={action.subtitle}>
      {copied ? <Check /> : <ActionGlyph action={action} />}
      <span aria-live="polite">{copied ? 'Copied' : action.label}</span>
    </button>
  );
}

function MenuAction({
  action,
  urls,
  run,
  close,
}: {
  action: PageActionDef;
  urls: {relative: string; absolute: string};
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
      <a className="sw-page-actions__item" role="menuitem" href={href} {...linkTarget(href)} onClick={close}>
        {body}
      </a>
    );
  }
  return (
    <button
      type="button"
      className="sw-page-actions__item"
      role="menuitem"
      onClick={() => {
        close();
        run(action);
      }}>
      {body}
    </button>
  );
}

interface CustomPageAction {
  title: string;
  subtitle?: string;
  icon?: string;
  url: string;
}

/**
 * The docs.yml `page-actions.options.custom` entries come from the platform area
 * (customFields.platform.pageActions, read from fern/docs.yml at build time).
 * They replace the static `link` entries in place, so docs.yml stays the single
 * source; the static entries are the fallback when platform supplies none.
 */
function usePageActions(): PageActionDef[] {
  const {siteConfig} = useDocusaurusContext();
  const custom = (siteConfig.customFields?.platform as {pageActions?: CustomPageAction[]} | undefined)?.pageActions;
  if (!custom?.length) return PAGE_ACTIONS;
  const links: PageActionDef[] = custom.map((c) => ({
    id: `custom-${c.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    kind: 'link',
    label: c.title,
    subtitle: c.subtitle,
    icon: c.icon,
    url: c.url,
  }));
  const first = PAGE_ACTIONS.findIndex((a) => a.kind === 'link');
  const rest = PAGE_ACTIONS.filter((a) => a.kind !== 'link');
  if (first < 0) return [...rest, ...links];
  return [...rest.slice(0, first), ...links, ...rest.slice(first)];
}

export default function PageActions(): ReactNode {
  const actions = usePageActions();
  const urls = useMarkdownUrls();
  const {state, copy} = useCopyPage(urls.relative);
  const run = useRunAction(copy);
  const {open, toggle, close, rootRef, triggerRef} = useDropdown();
  const inline = actions.slice(0, INLINE_COUNT);
  const more = actions.slice(INLINE_COUNT);
  return (
    <div className="sw-page-actions" role="toolbar" aria-label="Page actions">
      {inline.map((action, i) => (
        <Fragment key={action.id}>
          {i > 0 && (
            <span className="sw-page-actions__sep" aria-hidden="true">
              |
            </span>
          )}
          <InlineAction action={action} urls={urls} copyState={state} run={run} />
        </Fragment>
      ))}
      {more.length > 0 && (
        <>
          <span className="sw-page-actions__sep" aria-hidden="true">
            |
          </span>
          <div className="sw-page-actions__more" ref={rootRef}>
            <button
              ref={triggerRef}
              type="button"
              className="sw-page-actions__btn"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={toggle}>
              <span>More actions</span>
              <ChevronDown className="sw-page-actions__chevron" />
            </button>
            <div className="sw-dropdown-menu sw-page-actions__menu" role="menu" hidden={!open}>
              {more.map((action) => (
                <MenuAction key={action.id} action={action} urls={urls} run={run} close={close} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
