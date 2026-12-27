/**
 * Changelog entry page (blogPostComponent of the 'changelog' blog instance): a "Changelog" back
 * link, then the date and tag badges (each tag links to the index filtered by it) beside the
 * entry body.
 */
import React, {Fragment, type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {MDXProvider} from '@mdx-js/react';
import {BlogPostProvider, useBlogPost} from '@docusaurus/plugin-content-blog/client';
import BlogPostPageMetadata from '@theme/BlogPostPage/Metadata';
import BlogPostPageStructuredData from '@theme/BlogPostPage/StructuredData';
import type {Props} from '@theme/BlogPostPage';
import MarkdownAlternate from '@site/src/components/MarkdownAlternate';
import ChangelogShell, {ChangelogHeading, entryTags, formatDay} from './ChangelogShell';

function Entry({children}: {children: ReactNode}): ReactNode {
  const {metadata} = useBlogPost();
  const tags = entryTags(metadata);
  const indexHref = metadata.permalink.replace(/\/\d{4}\/\d{1,2}\/\d{1,2}$/, '');
  return (
    <div className="sw-changelog-entry">
      <ChangelogHeading backHref={indexHref} />
      <article className="sw-changelog-entry-body">
        <aside className="sw-changelog-entry-label">
          <Link className="fern-docs-badge fern-docs-badge--date" to={metadata.permalink}>
            {formatDay(metadata.date, 'long')}
          </Link>
          {tags.length > 0 && (
            <div className="sw-changelog-entry-tags">
              {tags.map((tag) => (
                <Link key={tag} className="fern-docs-badge" to={`${indexHref}?filter=${encodeURIComponent(tag)}`}>
                  {tag}
                </Link>
              ))}
            </div>
          )}
        </aside>
        {/* The RSS and Atom feeds take the entry's text from the element with this id. */}
        <div id="__blog-post-container" className="sw-changelog-entry-content markdown">
          {children}
        </div>
      </article>
    </div>
  );
}

export default function ChangelogPostPage(props: Props): ReactNode {
  const Content = props.content;
  return (
    <BlogPostProvider content={props.content} isBlogPostPage>
      <BlogPostPageMetadata />
      <MarkdownAlternate permalink={props.content.metadata.permalink} />
      <BlogPostPageStructuredData />
      <ChangelogShell className="sw-changelog-post">
        <Entry>
          {/* The index needs the sections; the page styles expect the headings as direct children. */}
          <MDXProvider components={{section: Fragment}}>
            <Content />
          </MDXProvider>
        </Entry>
      </ChangelogShell>
    </BlogPostProvider>
  );
}
