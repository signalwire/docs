/** The changelog list page: the newest entries in full, as Fern serves it. */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type {MdastNode, MdastRoot, SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {fromSite} from '../../../../config/paths';
import {heading, paragraph, text} from './mdast';

const ENTRIES_SHOWN = 20;

const CHANGELOG_DIR = fromSite('changelog');
const META_FILE = fromSite('generated/changelog.json');

/** The files the list page is made of. */
export const changelogFiles = (): string[] =>
  fs.existsSync(CHANGELOG_DIR)
    ? [META_FILE, ...fs.readdirSync(CHANGELOG_DIR).filter((f) => /\.mdx?$/.test(f)).sort().map((f) => path.join(CHANGELOG_DIR, f))]
    : [];

interface Meta {
  routeBasePath: string;
  title: string;
  description?: string;
}

const demote = (node: MdastNode): MdastNode =>
  node.type === 'heading' ? {...node, depth: Math.min((node.depth as number) + 1, 6)} : node;

export async function renderChangelogIndex(ctx: SourceContext): Promise<MdastRoot | undefined> {
  if (ctx.sourcePath || !fs.existsSync(META_FILE)) return undefined;
  const meta = JSON.parse(fs.readFileSync(META_FILE, 'utf8')) as Meta;
  if (ctx.routePath !== `/docs/${meta.routeBasePath}`) return undefined;

  const posts = changelogFiles()
    .filter((f) => /\d{4}-\d{2}-\d{2}[^/]*\.mdx?$/.test(f))
    .reverse()
    .map((f) => matter(fs.readFileSync(f, 'utf8')))
    .filter(({data}) => !data.unlisted && !data.draft);
  const intro = path.join(CHANGELOG_DIR, '_overview.mdx');
  const children: MdastNode[] = [heading(1, text(meta.title))];
  if (meta.description) children.push({type: 'blockquote', children: [paragraph(text(meta.description))]});
  if (fs.existsSync(intro)) children.push(...(await ctx.parse(matter(fs.readFileSync(intro, 'utf8')).content)));
  for (const {data, content} of posts.slice(0, ENTRIES_SHOWN)) {
    children.push(heading(2, text(String(data.title))), ...(await ctx.parse(content)).map(demote));
  }
  if (posts.length > ENTRIES_SHOWN) {
    const note = `_Showing the ${ENTRIES_SHOWN} most recent of ${posts.length} entries. Append \`/llms.txt\` to the changelog URL for the complete index._`;
    children.push(...(await ctx.parse(note, {format: 'md'})));
  }
  return {type: 'root', children};
}
