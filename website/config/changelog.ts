import fs from 'node:fs';
import type {PluginConfig} from '@docusaurus/types';
import remarkSections from '../src/lib/changelog/remarkSections';
import {IS_FIXTURE_BUILD, fromSite} from './paths';

interface ChangelogMeta {
  routeBasePath: string;
  title: string;
  description: string;
}

/**
 * The Fern changelog (fern/products/platform/changelog) as a blog instance at
 * /docs/platform/changelog. Entries are served at /YYYY/M/D (no zero padding),
 * the list shows every entry in full (Fern does not paginate or truncate), and
 * the intro comes from the generated changelog/_overview.mdx.
 * Only wired when migrate:content has generated the changelog.
 */
export function changelogPlugins(): PluginConfig[] {
  const metaFile = fromSite('generated/changelog.json');
  if (IS_FIXTURE_BUILD || !fs.existsSync(metaFile) || !fs.existsSync(fromSite('changelog/_overview.mdx'))) return [];
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) as ChangelogMeta | null;
  if (!meta) return [];
  return [
    [
      '@docusaurus/plugin-content-blog',
      {
        id: 'changelog',
        path: 'changelog',
        routeBasePath: meta.routeBasePath,
        blogTitle: meta.title,
        blogDescription: meta.description,
        blogListComponent: '@site/src/lib/changelog/ChangelogListPage',
        blogPostComponent: '@site/src/lib/changelog/ChangelogPostPage',
        postsPerPage: 'ALL',
        remarkPlugins: [remarkSections],
        // Fern has no archive page; tag pages stay (Docusaurus can't turn them off).
        archiveBasePath: null,
        blogSidebarCount: 0,
        showReadingTime: false,
        onUntruncatedBlogPosts: 'ignore',
        onInlineTags: 'ignore',
        // Fern announces the feed as "<changelog URL>.rss"; Docusaurus writes
        // rss.xml / atom.xml under the changelog route (see notes/content.md).
        feedOptions: {type: ['rss', 'atom'], title: `SignalWire ${meta.title}`, description: meta.description, limit: false},
      },
    ],
  ];
}
