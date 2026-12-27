import React, {type ReactNode} from 'react';
import Head from '@docusaurus/Head';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

/** Points agents at the page's Markdown export. For every page that has one. */
export default function MarkdownAlternate({permalink}: {permalink: string}): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  const page = `${siteConfig.url}${permalink.replace(/\/$/, '')}`;
  return (
    <Head>
      <link rel="alternate" type="text/markdown" href={`${page}.md`} />
    </Head>
  );
}
