/**
 * Adds two things to a doc's <head>: the link to its Markdown export, and the homepage's
 * canonical URL without a trailing slash (Docusaurus writes `baseUrl`, /docs/).
 */
import React, {type ReactNode} from 'react';
import Head from '@docusaurus/Head';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import OriginalMetadata from '@theme-original/DocItem/Metadata';
import MarkdownAlternate from '@site/src/components/MarkdownAlternate';

export default function DocItemMetadata(): ReactNode {
  const {permalink} = useDoc().metadata;
  const {url, baseUrl} = useDocusaurusContext().siteConfig;
  const homepage = `${url}${baseUrl.replace(/\/$/, '')}`;
  return (
    <>
      <OriginalMetadata />
      <MarkdownAlternate permalink={permalink} />
      {permalink === baseUrl && (
        <Head>
          <link rel="canonical" href={homepage} />
          <meta property="og:url" content={homepage} />
        </Head>
      )}
    </>
  );
}
