/**
 * Changelog index page (blogListComponent of the 'changelog' blog instance in
 * website/config/content.ts). Owned by content.
 *
 * Same structure as @theme/BlogListPage, plus the intro that Fern renders above
 * the entries: the converted body of fern/products/platform/changelog/overview.mdx,
 * generated as website/changelog/_overview.mdx by `yarn migrate:content`.
 * Style may restyle it or swizzle the Blog* theme components it uses.
 */
import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {PageMetadata, HtmlClassNameProvider, ThemeClassNames} from '@docusaurus/theme-common';
import BlogLayout from '@theme/BlogLayout';
import BlogListPaginator from '@theme/BlogListPaginator';
import SearchMetadata from '@theme/SearchMetadata';
import type {Props} from '@theme/BlogListPage';
import BlogPostItems from '@theme/BlogPostItems';
import BlogListPageStructuredData from '@theme/BlogListPage/StructuredData';
import Heading from '@theme/Heading';
import Intro from '@site/changelog/_overview.mdx';

export default function ChangelogListPage(props: Props): ReactNode {
  const {metadata, items, sidebar} = props;
  return (
    <HtmlClassNameProvider className={clsx(ThemeClassNames.wrapper.blogPages, ThemeClassNames.page.blogListPage, 'changelog-list-page')}>
      <PageMetadata title={metadata.blogTitle} description={metadata.blogDescription} />
      <SearchMetadata tag="blog_posts_list" />
      <BlogListPageStructuredData {...props} />
      <BlogLayout sidebar={sidebar}>
        <header className="changelog-list-page__header margin-bottom--lg">
          <Heading as="h1">{metadata.blogTitle}</Heading>
          <div className="changelog-list-page__intro markdown">
            <Intro />
          </div>
        </header>
        <BlogPostItems items={items} />
        <BlogListPaginator metadata={metadata} />
      </BlogLayout>
    </HtmlClassNameProvider>
  );
}
