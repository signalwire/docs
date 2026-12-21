/**
 * Area: content. Owner: content agent (see website/MIGRATION.md).
 *
 * Docs plugin options, the changelog blog instance(s), content remark/rehype
 * plugins, MDX format options, and the 'signalwire-nav' plugin that exposes
 * nav.json as global data.
 *
 * Foundation stub: builds today against DOCS_PATH (default 'docs'), using the
 * fixture sidebars/nav when DOCS_PATH points into migration/fixtures/.
 */
import fs from 'node:fs';
import type {LoadContext, Plugin} from '@docusaurus/types';
import type {AreaConfig} from './types';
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

const content: AreaConfig = {
  presetOverrides: {
    docs: {
      path: DOCS_PATH,
      // Every doc carries an absolute `slug` (URL path minus the /docs base).
      routeBasePath: '/',
      sidebarPath: resolveSidebarPath(),
      // No "Edit this page" link: leave editUrl unset.
      showLastUpdateTime: false,
      showLastUpdateAuthor: false,
    },
    // The preset blog is forced off in docusaurus.config.ts. The changelog is a
    // separate plugin-content-blog instance that content adds to `plugins` below.
  },
  plugins: [
    navDataPlugin,
    // Changelog: content adds ['@docusaurus/plugin-content-blog', {id: 'changelog', ...}] here.
  ],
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
