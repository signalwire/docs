/** The changelog list page: the newest entries in full, as Fern serves it. */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type {MdastNode, MdastRoot, SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {CHANGELOG} from '../../../../config/changelog';
import {changelogEntry} from '../../../../config/front-matter';
import {fromSite} from '../../../../config/paths';
import {heading, paragraph, text} from './mdast';

const ENTRIES_SHOWN = 20;

const demote = (node: MdastNode): MdastNode =>
  node.type === 'heading' ? {...node, depth: Math.min((node.depth as number) + 1, 6)} : node;

const contentOf = (file: string): string => matter(fs.readFileSync(fromSite('changelog', file), 'utf8')).content;

export async function renderChangelogIndex(ctx: SourceContext): Promise<MdastRoot | undefined> {
  if (ctx.routePath !== `/docs/${CHANGELOG.path}`) return undefined;
  const posts = fs
    .readdirSync(fromSite('changelog'))
    .map((file) => ({file, ...changelogEntry(path.join('changelog', file))}))
    .filter(({title}) => title)
    .sort((a, b) => (a.file < b.file ? 1 : -1));
  const children: MdastNode[] = [
    heading(1, text(CHANGELOG.title)),
    {type: 'blockquote', children: [paragraph(text(CHANGELOG.description))]},
    ...(await ctx.parse(contentOf('_overview.mdx'))),
  ];
  for (const {file, title} of posts.slice(0, ENTRIES_SHOWN)) {
    children.push(heading(2, text(title!)), ...(await ctx.parse(contentOf(file))).map(demote));
  }
  if (posts.length > ENTRIES_SHOWN) {
    const note = `_Showing the ${ENTRIES_SHOWN} most recent of ${posts.length} entries. Append \`/llms.txt\` to the changelog URL for the complete index._`;
    children.push(...(await ctx.parse(note, {format: 'md'})));
  }
  return {type: 'root', children};
}
