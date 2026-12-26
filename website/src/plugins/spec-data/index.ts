/**
 * Gives the spec components in guides (src/components/fern/spec) their data, one small JSON file per
 * endpoint, webhook or schema that a page names. The specs are those of the reference pages, so a
 * field has the same description in both. A name that is not in the specs fails the build.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {LoadContext, Plugin} from '@docusaurus/types';
// The plugin has no public export for this step, which it runs before it writes a page: the theme
// draws schemas without `$ref`s.
import {loadAndResolveSpec} from 'docusaurus-plugin-openapi-docs/lib/openapi/utils/loadAndResolveSpec';
import {simplifyTypes} from '../../../scripts/api-reference/lib/descriptions.mjs';
import {SpecIndex} from '../../lib/spec/specIndex';
import {loadApis, specPaths} from '../../lib/spec/specs';
import {specModules} from './data';

export interface SpecDataOptions {
  /** Folders with the MDX that uses the components. */
  dirs: string[];
}

export default function specDataPlugin(_context: LoadContext, {dirs}: SpecDataOptions): Plugin<Map<string, string>> {
  const mdxFiles = (dir: string): string[] =>
    fs.readdirSync(dir, {recursive: true, encoding: 'utf8'}).flatMap((file) => (file.endsWith('.mdx') ? [path.join(dir, file)] : []));
  return {
    name: 'signalwire-spec-data',
    getPathsToWatch: () => [...specPaths(), ...dirs.map((dir) => `${dir}/**/*.mdx`)],
    async loadContent() {
      const apis = await Promise.all(
        loadApis().map(async ({name, doc}) => {
          simplifyTypes(doc);
          return {name, doc: await loadAndResolveSpec(doc)};
        }),
      );
      const sources = dirs.flatMap(mdxFiles).map((file) => fs.readFileSync(file, 'utf8'));
      return specModules(new SpecIndex(apis), sources);
    },
    async contentLoaded({content, actions}) {
      await Promise.all([...content].map(([name, code]) => actions.createData(name, code)));
    },
  };
}
