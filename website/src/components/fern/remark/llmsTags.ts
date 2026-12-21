/**
 * remark plugin: Fern's `<llms-only>` / `<llms-ignore>` tags become the `LlmsOnly` / `LlmsIgnore`
 * components from src/theme/MDXComponents.tsx.
 *
 * MDX never routes a tag written explicitly in the source (`<llms-only>`) through the components
 * map, so without this rename the tag renders as a bare custom element and its agent-only text is
 * visible to human readers. The components render `div[data-llms=only][hidden]` and
 * `div[data-llms=ignore]`, which platform's rehype-llms-tags applies to the Markdown export.
 */
import {visit} from 'unist-util-visit';

const RENAME: Record<string, string> = {'llms-only': 'LlmsOnly', 'llms-ignore': 'LlmsIgnore'};

export default function remarkLlmsTags() {
  return (tree: unknown): void => {
    visit(tree as never, (node: {type: string; name?: string | null}) => {
      if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name && RENAME[node.name]) {
        node.name = RENAME[node.name];
      }
    });
  };
}
