import type {PluginConfig} from '@docusaurus/types';
import remarkSections from '../src/lib/changelog/remarkSections';
import headingDates from '../src/lib/changelog/headingDates';

export const CHANGELOG = {
  title: 'Changelog',
  path: 'platform/changelog',
  description: 'New capabilities, changed defaults, and deprecations across the SignalWire platform, newest first.',
};

/**
 * The changelog: one changelog/YYYY-MM-DD.mdx per date, whose title and URL come from its name
 * (config/front-matter.ts). The list page shows every entry, below changelog/_overview.mdx.
 */
export const changelogPlugin: PluginConfig = [
  '@docusaurus/plugin-content-blog',
  {
    id: 'changelog',
    path: 'changelog',
    routeBasePath: CHANGELOG.path,
    blogTitle: CHANGELOG.title,
    blogDescription: CHANGELOG.description,
    blogListComponent: '@site/src/lib/changelog/ChangelogListPage',
    blogPostComponent: '@site/src/lib/changelog/ChangelogPostPage',
    postsPerPage: 'ALL',
    beforeDefaultRemarkPlugins: [headingDates],
    remarkPlugins: [remarkSections],
    archiveBasePath: null,
    blogSidebarCount: 0,
    showReadingTime: false,
    onUntruncatedBlogPosts: 'ignore',
    onInlineTags: 'ignore',
    feedOptions: {type: ['rss', 'atom'], title: `SignalWire ${CHANGELOG.title}`, description: CHANGELOG.description, limit: false},
  },
];
