/**
 * Rehype plugin for the Markdown export: applies Fern's `<llms-only>` / `<llms-ignore>` tags.
 *
 * - `<llms-ignore>` content is for humans only, so it is dropped from the export.
 * - `<llms-only>` content is for agents only, so its wrapper is removed and its children kept.
 *
 * The export is converted from the built HTML, so the tags are matched however Components
 * renders them: as the custom elements themselves (`<llms-only>`), or as any element carrying
 * `data-llms="only"` / `data-llms="ignore"`. Hiding `<llms-only>` from human readers is the
 * HTML side's job (Components); this plugin only touches the export.
 */
import {visit, SKIP} from 'unist-util-visit';

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

type LlmsKind = 'only' | 'ignore' | undefined;

const llmsKind = (node: HastNode): LlmsKind => {
  if (node.type !== 'element') return undefined;
  if (node.tagName === 'llms-only') return 'only';
  if (node.tagName === 'llms-ignore') return 'ignore';
  const data = node.properties?.dataLlms ?? node.properties?.['data-llms'];
  return data === 'only' || data === 'ignore' ? data : undefined;
};

export default function rehypeLlmsTags() {
  return (tree: HastNode): void => {
    visit(tree as never, 'element', (node: HastNode, index: number | undefined, parent: HastNode | undefined) => {
      if (!parent?.children || index === undefined) return undefined;
      const kind = llmsKind(node);
      if (kind === 'ignore') {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      if (kind === 'only') {
        parent.children.splice(index, 1, ...(node.children ?? []));
        // Revisit from the same index so nested tags inside the unwrapped content are handled.
        return [SKIP, index];
      }
      return undefined;
    });
  };
}
