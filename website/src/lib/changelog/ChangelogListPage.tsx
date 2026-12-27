/**
 * Changelog index (blogListComponent of the 'changelog' blog instance in config/changelog.ts):
 * intro, a search box and tag filter, then a timeline with one card per `##` section of each
 * post (see remarkSections.ts). Entry pages link to the `?filter=<tag>` query string.
 */
import React, {
  Children,
  createContext,
  isValidElement,
  useContext,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import Link from '@docusaurus/Link';
import {MDXProvider} from '@mdx-js/react';
import {PageMetadata} from '@docusaurus/theme-common';
import {useHistory, useLocation} from '@docusaurus/router';
import useIsBrowser from '@docusaurus/useIsBrowser';
import useIsomorphicLayoutEffect from '@docusaurus/useIsomorphicLayoutEffect';
import type {Props} from '@theme/BlogListPage';
import MarkdownAlternate from '@site/src/components/MarkdownAlternate';
import Intro from '@site/changelog/_overview.mdx';
import {Check, ChevronDown, Rss, Search} from '@site/src/theme/SignalWire/icons';
import {useDropdown} from '@site/src/theme/SignalWire/useDropdown';
import ChangelogShell, {ChangelogHeading, entryTags, formatDay} from './ChangelogShell';

type Post = Props['items'][number]['content'];

const Feed = createContext<{post: Post; query: string} | null>(null);

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return isValidElement<{children?: ReactNode}>(node) ? textOf(node.props.children) : '';
}

/** One `##` section of a post. Rendered by the post's MDX in place of its <section>. */
function EntryCard({children}: {children?: ReactNode}): ReactNode {
  const {post, query} = useContext(Feed)!;
  const [heading, ...body] = Children.toArray(children) as [ReactElement<{id: string; children: ReactNode}>, ...ReactNode[]];
  const {id, children: title} = heading.props;
  const {permalink} = post.metadata;
  const tags = entryTags(post.metadata);
  const text = textOf(body);

  // A long entry fades out. The text length is a guess for the server render; the browser measures.
  const preview = useRef<HTMLDivElement>(null);
  const [faded, setFaded] = useState(text.length > 180);
  const matches = [textOf(title), text, ...tags].some((t) => t.toLowerCase().includes(query));
  useIsomorphicLayoutEffect(() => {
    const el = preview.current;
    if (el) setFaded(el.scrollHeight > el.clientHeight + 1);
  }, [matches]);

  if (!matches) return null;
  return (
    <div className="fern-changelog-card">
      <span className="fern-changelog-card-marker" aria-hidden="true" />
      <div className="fern-changelog-card-body">
        <h3 className="fern-changelog-card-title">
          <Link className="fern-changelog-card-link" to={id === post.toc[0].id ? permalink : `${permalink}#${id}`}>
            {title}
          </Link>
        </h3>
        <div ref={preview} className="fern-changelog-card-preview" data-faded={faded ? '' : undefined} inert>
          <div className="fern-prose markdown">{body}</div>
        </div>
        {tags.length > 0 && (
          <div className="fern-changelog-card-tags">
            {tags.map((tag) => (
              <span className="fern-docs-badge" key={tag}>
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const CARD = {section: EntryCard};

function FilterDropdown({
  tags,
  selected,
  onToggle,
}: {
  tags: string[];
  selected: string[];
  onToggle: (tag: string) => void;
}): ReactNode {
  const {rootRef, triggerProps, panelProps} = useDropdown();
  return (
    <div className="fern-filter-dropdown" ref={rootRef}>
      <button {...triggerProps} className="fern-filter-dropdown-button">
        <span className="fern-filter-dropdown-button-text">
          {selected.length ? `${selected.length} selected` : 'Select filters'}
        </span>
        <ChevronDown />
      </button>
      <div {...panelProps} className="fern-filter-dropdown-menu" role="group" aria-label="Filter by tag">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            role="checkbox"
            aria-checked={selected.includes(tag)}
            className="fern-filter-dropdown-item"
            onClick={() => onToggle(tag)}>
            <span className="fern-filter-dropdown-check">
              <Check width="12" height="12" strokeWidth="3" />
            </span>
            {tag}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ChangelogListPage({metadata, items}: Props): ReactNode {
  const location = useLocation();
  const history = useHistory();
  const isBrowser = useIsBrowser();
  const [query, setQuery] = useState('');
  // The server render has no query string, so filters apply after hydration.
  const selected = isBrowser ? new URLSearchParams(location.search).getAll('filter') : [];

  const setFilters = (tags: string[]) => {
    const params = new URLSearchParams(location.search);
    params.delete('filter');
    for (const tag of tags) params.append('filter', tag);
    history.replace({...location, search: params.toString()});
  };
  const toggle = (tag: string) =>
    setFilters(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);

  const posts = items.map((item) => item.content);
  const allTags = [...new Set(posts.flatMap((post) => entryTags(post.metadata)))].sort();
  const visible = selected.length
    ? posts.filter((post) => entryTags(post.metadata).some((tag) => selected.includes(tag)))
    : posts;

  return (
    <ChangelogShell className="sw-changelog-index">
      <PageMetadata title={metadata.blogTitle} description={metadata.blogDescription} />
      <MarkdownAlternate permalink={metadata.permalink} />
      <div className="fern-changelog-feed">
        <div className="fern-changelog-overview">
          <div className="sw-changelog-header-row">
            <ChangelogHeading />
            <a className="fern-rss-feed-button" href={`${metadata.permalink}/rss.xml`}>
              Subscribe via RSS
              <Rss width="14" height="14" />
            </a>
          </div>
          <div className="fern-prose markdown">
            <Intro />
          </div>
        </div>

        <div className="fern-changelog-controls">
          <div className="fern-changelog-controls-row">
            <div className="fern-changelog-search">
              <span className="fern-input-icon">
                <Search />
              </span>
              <input
                className="fern-input"
                placeholder="Search..."
                aria-label="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <FilterDropdown tags={allTags} selected={selected} onToggle={toggle} />
          </div>
          {selected.length > 0 && (
            <div className="fern-changelog-selected">
              {selected.map((tag) => (
                <button key={tag} type="button" className="fern-filter-badge fern-filter-badge-selected" onClick={() => toggle(tag)}>
                  {tag}
                  <span aria-label={`Remove ${tag} filter`}>×</span>
                </button>
              ))}
              <button type="button" className="fern-filter-clear" onClick={() => setFilters([])}>
                Clear
              </button>
            </div>
          )}
        </div>

        {/* changelog.css hides a day whose cards are all filtered out, and shows the empty message when no card is left. */}
        <div className="fern-changelog-timeline">
          <MDXProvider components={CARD}>
            {visible.map((Post) => {
              const day = Post.metadata.date.slice(0, 10);
              return (
                <div className="fern-changelog-day-group" key={day}>
                  <time className="fern-changelog-day" dateTime={day}>
                    {formatDay(day)}
                  </time>
                  <div className="fern-changelog-day-entries">
                    <Feed.Provider value={{post: Post, query: query.trim().toLowerCase()}}>
                      <Post />
                    </Feed.Provider>
                  </div>
                </div>
              );
            })}
          </MDXProvider>
        </div>
        <div className="fern-changelog-empty">No entries match your search.</div>
      </div>
    </ChangelogShell>
  );
}
