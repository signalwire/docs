/**
 * Changelog entry page (blogPostComponent of the 'changelog' blog instance),
 * laid out like Fern's: a "Changelog" back link, then the date and tag badges
 * (each tag links to the index filtered by it) beside the entry body.
 */
import React, {type ReactNode} from 'react';
import {BlogPostProvider, useBlogPost} from '@docusaurus/plugin-content-blog/client';
import BlogPostPageMetadata from '@theme/BlogPostPage/Metadata';
import BlogPostPageStructuredData from '@theme/BlogPostPage/StructuredData';
import type {Props} from '@theme/BlogPostPage';
import MarkdownAlternate from '@site/src/components/MarkdownAlternate';
import ChangelogShell, {ChangelogHeading, formatDay} from './ChangelogShell';

function Entry({children}: {children: ReactNode}): ReactNode {
  const {metadata} = useBlogPost();
  const indexHref = metadata.permalink.replace(/\/\d{4}\/\d{1,2}\/\d{1,2}$/, '');
  return (
    <div className="sw-changelog-entry">
      <ChangelogHeading backHref={indexHref} />
      <article className="sw-changelog-entry-body">
        <aside className="sw-changelog-entry-label">
          <a className="fern-docs-badge fern-docs-badge--date" href={metadata.permalink}>
            {formatDay(metadata.date, 'long')}
          </a>
          {metadata.tags.length > 0 && (
            <div className="sw-changelog-entry-tags">
              {metadata.tags.map((tag) => (
                <a key={tag.label} className="fern-docs-badge fern-docs-badge--interactive" href={`${indexHref}?filter=${encodeURIComponent(tag.label)}`}>
                  {tag.label}
                </a>
              ))}
            </div>
          )}
        </aside>
        <div className="sw-changelog-entry-content markdown">{children}</div>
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
          <Content />
        </Entry>
      </ChangelogShell>
    </BlogPostProvider>
  );
}
