/**
 * Publishes the Platform sidebar for the changelog pages (src/lib/changelog/ChangelogShell.tsx), which
 * are blog routes, so the docs plugin gives them none.
 */
import type {Plugin} from '@docusaurus/types';
import type {LoadedContent} from '@docusaurus/plugin-content-docs';
// The docs plugin's own step from its content to what the theme draws. It has no public export.
import {toSidebarsProp} from '@docusaurus/plugin-content-docs/lib/props.js';

const SIDEBAR = 'platform';

export default function changelogSidebar(): Plugin {
  return {
    name: 'signalwire-changelog-sidebar',
    async allContentLoaded({allContent, actions}) {
      const {loadedVersions} = allContent['docusaurus-plugin-content-docs']!.default as LoadedContent;
      await actions.createData('sidebar.json', {name: SIDEBAR, items: toSidebarsProp(loadedVersions[0]!)[SIDEBAR]});
    },
  };
}
