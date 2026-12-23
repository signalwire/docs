/**
 * MDX component map (owned by the components area).
 *
 * Adds every Fern MDX component (src/components/fern) under its Fern tag name, so migrated pages
 * render <ParamField>, <CardGroup>, <Note>… without imports or build-time conversion, and
 * overrides `a` with Fern's link behavior (`fern-mdx-link` class; no nested <a> inside linked
 * cards) and `p` (below).
 *
 * `<llms-only>` and `<llms-ignore>` need no entry: the llms-txt plugin applies them before MDX runs.
 */
import React, {Children, isValidElement, type ComponentProps, type ReactNode} from 'react';
import MDXComponents from '@theme-original/MDXComponents';
import {fernComponents} from '@site/src/components/fern';
import MdxLink from '@site/src/components/fern/utils/MdxLink';

/** Fern components that render a block (<div>), which a <p> may not contain. */
const BLOCK_COMPONENTS = new Set<unknown>(
  Object.entries(fernComponents)
    .filter(([name]) => !['Icon', 'Tooltip', 'Badge', 'Button'].includes(name))
    .map(([, component]) => component),
);
/** HTML elements that are equally invalid inside a <p>. */
const BLOCK_HTML = new Set([
  'address', 'article', 'aside', 'blockquote', 'details', 'dialog', 'div', 'dl', 'fieldset', 'figure', 'footer',
  'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul',
]);

function isBlock(node: ReactNode): boolean {
  if (!isValidElement(node)) return false;
  return typeof node.type === 'string' ? BLOCK_HTML.has(node.type) : BLOCK_COMPONENTS.has(node.type);
}

/**
 * A Markdown paragraph. MDX parses a component written on one line (`<Note>text</Note>`, Cards
 * with no blank line between them, a callout right under a line of text) as inline content of a
 * paragraph, which would put a <div> inside a <p>: invalid HTML and a hydration error. Block
 * children are rendered on their own, and the text around them stays in paragraphs.
 */
function Paragraph({children, ...props}: ComponentProps<'p'>) {
  const items = Children.toArray(children);
  if (!items.some(isBlock)) return <p {...props}>{children}</p>;
  const out: ReactNode[] = [];
  let run: ReactNode[] = [];
  const flush = () => {
    if (run.some((c) => typeof c !== 'string' || c.trim())) {
      out.push(
        <p {...props} key={`p${out.length}`}>
          {run}
        </p>,
      );
    }
    run = [];
  };
  for (const child of items) {
    if (isBlock(child)) {
      flush();
      out.push(child);
    } else {
      run.push(child);
    }
  }
  flush();
  return <>{out}</>;
}

export default {
  ...MDXComponents,
  a: MdxLink,
  p: Paragraph,
  ...fernComponents,
};
