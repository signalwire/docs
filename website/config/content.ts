/**
 * Area: content. Owner: content agent (see website/MIGRATION.md).
 *
 * Docs plugin options, the changelog blog instance, MDX format options, and the
 * 'signalwire-nav' plugin that exposes nav.json as global data.
 *
 * Everything under website/docs, website/changelog, website/snippets and
 * website/static/assets is generated from fern/ by `yarn migrate:content`
 * (website/scripts/migrate). The fixture build (DOCS_PATH=migration/fixtures/docs)
 * uses the fixture sidebars/nav and has no changelog.
 */
import fs from 'node:fs';
import type {LoadContext, Plugin, PluginConfig} from '@docusaurus/types';
import type {AreaConfig} from './types';
import remarkSections from '../src/lib/changelog/remarkSections';
import {DOCS_PATH, IS_FIXTURE_BUILD, firstExisting, fromSite} from './paths';

/** Sidebars module: SIDEBAR_PATH, fixtures sample, generated, or the empty stub. */
export function resolveSidebarPath(): string {
  return firstExisting(
    [
      process.env.SIDEBAR_PATH && fromSite(process.env.SIDEBAR_PATH),
      IS_FIXTURE_BUILD && fromSite('migration/fixtures/generated/sidebars.sample.js'),
      fromSite('generated/sidebars.js'),
    ],
    fromSite('config/stubs/sidebars.stub.js'),
  );
}

/** nav.json: NAV_PATH, fixtures sample, generated, or the empty stub. */
export function resolveNavPath(): string {
  return firstExisting(
    [
      process.env.NAV_PATH && fromSite(process.env.NAV_PATH),
      IS_FIXTURE_BUILD && fromSite('migration/fixtures/generated/nav.sample.json'),
      fromSite('generated/nav.json'),
    ],
    fromSite('config/stubs/nav.stub.json'),
  );
}

/** Exposes nav.json to the client: usePluginData('signalwire-nav') (see src/lib/nav/useNav.ts). */
function navDataPlugin(_context: LoadContext): Plugin<unknown> {
  const navPath = resolveNavPath();
  return {
    name: 'signalwire-nav',
    getPathsToWatch: () => [navPath],
    async loadContent() {
      const {$comment: _ignored, ...nav} = JSON.parse(fs.readFileSync(navPath, 'utf8'));
      return nav;
    },
    async contentLoaded({content, actions}) {
      actions.setGlobalData(content);
    },
  };
}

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
function changelogPlugins(): PluginConfig[] {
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

const content: AreaConfig = {
  presetOverrides: {
    docs: {
      path: DOCS_PATH,
      // Every doc carries an absolute `slug` (URL path minus the /docs base).
      routeBasePath: '/',
      sidebarPath: resolveSidebarPath(),
      // File names mirror live URLs; never strip "01-"-style prefixes from them.
      numberPrefixParser: false,
      // No "Edit this page" link: leave editUrl unset.
      showLastUpdateTime: false,
      showLastUpdateAuthor: false,
    },
  },
  plugins: [navDataPlugin, ...changelogPlugins()],
  // Copied Fern assets are served from website/static (generated). The fixture
  // build adds its own small copy of the assets its pages reference.
  staticDirectories: IS_FIXTURE_BUILD ? ['migration/fixtures/static'] : [],
  mdxPlugins: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
  markdown: {
    format: 'mdx',
  },
};

export default content;
