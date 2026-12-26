/**
 * Remark plugin for changelog posts: prefixes the id of each `##` heading with the post's date, so ids
 * stay unique on the list page, which shows every post.
 */
import path from 'node:path';
import type {Heading, Nodes, Root} from 'mdast';

const textOf = (node: Nodes): string => ('value' in node ? node.value : 'children' in node ? node.children.map(textOf).join('') : '');

export default function headingDates() {
  return (tree: Root, file: {path: string}) => {
    const date = path.basename(file.path, '.mdx');
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) return;
    for (const heading of tree.children.filter((node): node is Heading => node.type === 'heading' && node.depth === 2)) {
      const slug = heading.children
        .filter((node) => (node.type as string) !== 'mdxTextExpression')
        .map(textOf)
        .join('')
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s/g, '-');
      heading.data = {...heading.data, hProperties: {id: `${date}-${slug}`}} as Heading['data'];
    }
  };
}
