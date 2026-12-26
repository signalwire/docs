/** Exposes the site's navigation to the client: usePluginData('signalwire-nav') (src/lib/nav/useNav.ts). */
import fs from 'node:fs';
import type {LoadContext, Plugin} from '@docusaurus/types';

export default function navDataPlugin(_context: LoadContext, {path}: {path: string}): Plugin<unknown> {
  return {
    name: 'signalwire-nav',
    getPathsToWatch: () => [path],
    async loadContent() {
      const {$comment: _ignored, ...nav} = JSON.parse(fs.readFileSync(path, 'utf8'));
      return nav;
    },
    async contentLoaded({content, actions}) {
      actions.setGlobalData(content);
    },
  };
}
