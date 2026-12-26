/**
 * Remark plugin for changelog posts: puts each `##` heading and the content below it in a
 * <section>, so the changelog index can render every section of a post as its own card.
 */
import type {Root, RootContent} from 'mdast';

export default function remarkSections() {
  return (tree: Root) => {
    const out: RootContent[] = [];
    let section: RootContent[] | null = null;
    for (const node of tree.children) {
      if (node.type === 'heading' && node.depth === 2) {
        section = [node];
        out.push({type: 'section', data: {hName: 'section'}, children: section} as unknown as RootContent);
      } else if (section && node.type !== 'mdxjsEsm') {
        section.push(node);
      } else {
        out.push(node);
      }
    }
    tree.children = out;
  };
}
