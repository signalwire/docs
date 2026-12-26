/** Builders for the mdast nodes the exports use. */
import type {MdastNode} from '@signalwire/docusaurus-plugin-llms-txt/public';

export const text = (value: string): MdastNode => ({type: 'text', value});
export const inlineCode = (value: string): MdastNode => ({type: 'inlineCode', value});
export const strong = (...children: MdastNode[]): MdastNode => ({type: 'strong', children});
export const paragraph = (...children: MdastNode[]): MdastNode => ({type: 'paragraph', children});
export const heading = (depth: number, ...children: MdastNode[]): MdastNode => ({
  type: 'heading',
  depth: Math.min(Math.max(depth, 1), 6),
  children,
});
export const blockquote = (children: MdastNode[]): MdastNode => ({type: 'blockquote', children});

export const isElement = (node: MdastNode, name?: string): boolean =>
  (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && (name === undefined || node.name === name);

/** A JSX attribute with a plain string value. */
export const stringAttribute = (node: MdastNode, name: string): string | undefined => {
  const attribute = (node.attributes as MdastNode[] | undefined)?.find((a) => a.name === name);
  return typeof attribute?.value === 'string' ? attribute.value : undefined;
};

/** The visible text of a node. */
export const plainText = (node: MdastNode): string =>
  typeof node.value === 'string' ? node.value : (node.children ?? []).map(plainText).join('');
