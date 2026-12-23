/**
 * Swizzled (eject) from docusaurus-theme-search-typesense SearchBar.
 *
 * Differences from the original:
 * - Renders nothing when search is off (no `themeConfig.typesense`, see
 *   scripts/platform/typesense.ts). This file is used either way.
 * - Fern's search button: an outlined field with a "/" hint, an icon on phones.
 * - Each hit shows where it lives ("Python › Relay › Call"), because many reference
 *   pages share a title: every SDK has a `record`.
 * - On a page of one SDK language or of an older Browser SDK version, results from the
 *   same one come first among equally good matches.
 */
import React, {useCallback, useMemo, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import Link from '@docusaurus/Link';
import {useHistory, useLocation} from '@docusaurus/router';
import {useThemeConfig} from '@docusaurus/theme-common';
import {useBaseUrlUtils} from '@docusaurus/useBaseUrl';
import {useDocSearchKeyboardEvents, type DocSearchModalProps} from 'typesense-docsearch-react';
import {useTypesenseContextualFilters} from 'docusaurus-theme-search-typesense/client';
import './styles.css';

type ModalComponent = (props: DocSearchModalProps) => ReactNode;
type HitComponent = NonNullable<DocSearchModalProps['hitComponent']>;
type FooterComponent = NonNullable<DocSearchModalProps['resultsFooterComponent']>;
type SearchConfig = Pick<
  DocSearchModalProps,
  'typesenseCollectionName' | 'typesenseServerConfig' | 'typesenseSearchParameters'
> & {searchPagePath?: string};

let Modal: ModalComponent | null = null;

async function loadModal(): Promise<void> {
  if (Modal) return;
  const [module] = await Promise.all([
    import('typesense-docsearch-react/modal'),
    import('typesense-docsearch-react/style'),
  ]);
  Modal = module.DocSearchModal as ModalComponent;
}

const LANGUAGES: Record<string, string> = {python: 'Python', typescript: 'TypeScript'};

type HitFields = {breadcrumb?: string; tags?: string[]; hierarchy?: {lvl1?: string | null}};

/** Python › Relay › Call. `breadcrumb` is "Relay | Call | " (deploy/search/typesense-scraper.json). */
function hitLocation({breadcrumb = '', tags = [], hierarchy}: HitFields): string {
  return [...tags.map((tag) => LANGUAGES[tag]), ...breadcrumb.split(' | ').map((part) => part.trim())]
    .filter((part) => part && part !== hierarchy?.lvl1)
    .join(' › ');
}

const Hit: HitComponent = ({hit, children}) => {
  const location = hitLocation(hit as HitFields);
  return (
    <Link to={hit.url}>
      {children}
      {location && <span className="sw-search-hit__location">{location}</span>}
    </Link>
  );
};

/** The tag (scraper config) of the SDK language or old version the reader is in. */
function contextTag(pathname: string): string | undefined {
  return pathname.match(/\/(?:server-sdks\/reference\/(python|typescript)|browser-sdk\/(v[23]))(?:\/|$)/)
    ?.slice(1)
    .find(Boolean);
}

function useSearchParameters(base: SearchConfig['typesenseSearchParameters']) {
  const contextualFilter = useTypesenseContextualFilters();
  const tag = contextTag(useLocation().pathname);
  return useMemo(() => {
    const [match, ...rest] = String(base.sort_by).split(/,(?![^(]*\))/);
    return {
      filter_by: contextualFilter,
      ...base,
      ...(tag && {sort_by: [match, `_eval(tags:=${tag}):desc`, ...rest].join(',')}),
    };
  }, [base, contextualFilter, tag]);
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function DocSearch({searchPagePath = 'search', typesenseSearchParameters, ...config}: SearchConfig): ReactNode {
  const parameters = useSearchParameters(typesenseSearchParameters);
  const history = useHistory();
  const {withBaseUrl} = useBaseUrlUtils();
  const button = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [initialQuery, setInitialQuery] = useState<string>();

  const open = useCallback(async (query?: string) => {
    await loadModal();
    if (!container.current) {
      container.current = document.createElement('div');
      document.body.insertBefore(container.current, document.body.firstChild);
    }
    setInitialQuery(query);
    setIsOpen(true);
  }, []);
  const onOpen = useCallback(() => void open(), [open]);
  const onInput = useCallback((event: KeyboardEvent) => void open(event.key), [open]);
  const onClose = useCallback(() => {
    setIsOpen(false);
    container.current?.remove();
    container.current = null;
    button.current?.focus();
  }, []);

  useDocSearchKeyboardEvents({
    isOpen,
    onOpen,
    onClose,
    onInput,
    searchButtonRef: button as React.RefObject<HTMLButtonElement>,
  });

  const navigator = useRef<DocSearchModalProps['navigator']>({
    navigate: ({itemUrl}) => history.push(itemUrl),
  }).current;
  // Records hold public URLs; links stay on the site the search runs on.
  const transformItems = useRef<DocSearchModalProps['transformItems']>((items) =>
    items.map((item) => {
      const {pathname, hash} = new URL(item.url);
      return {...item, url: withBaseUrl(pathname) + hash};
    }),
  ).current;
  const resultsFooterComponent = useMemo<FooterComponent>(
    () =>
      ({state}) => (
        <Link to={`${withBaseUrl(searchPagePath)}?q=${encodeURIComponent(state.query)}`} onClick={onClose}>
          See all {Number(state.context.nbHits)} results
        </Link>
      ),
    [onClose, searchPagePath, withBaseUrl],
  );

  return (
    <>
      <button
        ref={button}
        type="button"
        className="sw-search-button"
        aria-label="Search"
        aria-keyshortcuts="/ Control+K Meta+K"
        onClick={onOpen}
        onFocus={loadModal}
        onMouseOver={loadModal}
        onTouchStart={loadModal}>
        <SearchIcon />
        <span className="sw-search-button__label">Search</span>
        <kbd className="sw-search-button__key">/</kbd>
      </button>
      {isOpen &&
        Modal &&
        container.current &&
        createPortal(
          <Modal
            {...config}
            typesenseSearchParameters={parameters}
            initialScrollY={window.scrollY}
            initialQuery={initialQuery}
            onClose={onClose}
            navigator={navigator}
            transformItems={transformItems}
            hitComponent={Hit}
            resultsFooterComponent={resultsFooterComponent}
            placeholder="Search"
          />,
          container.current,
        )}
    </>
  );
}

export default function SearchBar(): ReactNode {
  const {typesense} = useThemeConfig() as {typesense?: SearchConfig};
  return typesense ? <DocSearch {...typesense} /> : null;
}
