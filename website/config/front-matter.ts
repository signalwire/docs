import path from 'node:path';
import type {MarkdownConfig} from '@docusaurus/types';

const icon = (value: unknown) => (typeof value === 'string' ? {icon: value} : {});
const availability = (value: unknown) => (typeof value === 'string' ? {availability: value} : {});

/** Title and URL of changelog/YYYY-MM-DD.mdx. */
export function changelogEntry(file: string): {title: string; slug: string} | undefined {
  const date = /\bchangelog\/(\d{4})-(\d\d)-(\d\d)\.mdx$/.exec(file.split(path.sep).join('/'));
  if (!date) return undefined;
  const [year, month, day] = date.slice(1).map(Number) as [number, number, number];
  return {
    title: new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {dateStyle: 'long', timeZone: 'UTC'}),
    slug: `/${year}/${month}/${day}`,
  };
}

/**
 * Front matter that follows from other front matter or from the file name:
 *
 * - `icon` and `availability` show in the sidebar too, unless a page has its own `sidebar_custom_props`.
 * - changelog/2026-01-05.mdx is titled "January 5, 2026", at /platform/changelog/2026/1/5.
 */
export const parseFrontMatter: MarkdownConfig['parseFrontMatter'] = async (params) => {
  const {frontMatter, content} = await params.defaultParseFrontMatter(params);
  const entry = changelogEntry(params.filePath);
  if (entry) return {content, frontMatter: {...entry, ...frontMatter}};
  const props = {...icon(frontMatter.icon), ...availability(frontMatter.availability)};
  return {content, frontMatter: Object.keys(props).length ? {sidebar_custom_props: props, ...frontMatter} : frontMatter};
};
