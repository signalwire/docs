/**
 * Rehype plugin for the Markdown export: drops Docusaurus heading permalinks
 * (`<a class="hash-link">​</a>`), which otherwise turn every heading into
 * `## Title[​](#title "Direct link to Title")`. Fern's exports have plain headings.
 */
import {visit, SKIP} from 'unist-util-visit';

interface HastNode {
  type: string;
  tagName?: string;
  properties?: {className?: unknown};
  children?: HastNode[];
}

const isHashLink = (node: HastNode): boolean => {
  if (node.type !== 'element' || node.tagName !== 'a') return false;
  const cls = node.properties?.className;
  return Array.isArray(cls) ? cls.includes('hash-link') : typeof cls === 'string' && cls.split(/\s+/).includes('hash-link');
};

export default function rehypeStripHashLinks() {
  return (tree: HastNode): void => {
    visit(tree as never, 'element', (node: HastNode, index: number | undefined, parent: HastNode | undefined) => {
      if (parent?.children && index !== undefined && isHashLink(node)) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      return undefined;
    });
  };
}
