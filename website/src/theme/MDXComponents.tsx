/**
 * MDX component map (owned by the components area).
 *
 * Adds every Fern MDX component (src/components/fern) under its Fern tag name, so migrated pages
 * render <ParamField>, <CardGroup>, <Note>… without imports, and overrides `a` with Fern's link
 * behavior (`fern-mdx-link` class; no nested <a> inside linked cards).
 *
 * Fern's `<llms-only>` (agent-only text) and `<llms-ignore>` (human-only text) are renamed to
 * LlmsOnly / LlmsIgnore by remark/llmsTags.ts (MDX never maps explicit tags) and render as divs
 * carrying `data-llms`, the marker the Markdown export's rehype-llms-tags plugin
 * (scripts/platform) reads. `<llms-only>` is `hidden`, so human readers never see it, as on Fern.
 */
import type {ReactNode} from 'react';
import MDXComponents from '@theme-original/MDXComponents';
import {fernComponents} from '@site/src/components/fern';
import MdxLink from '@site/src/components/fern/utils/MdxLink';

function LlmsOnly({children}: {children?: ReactNode}) {
  return (
    <div data-llms="only" hidden>
      {children}
    </div>
  );
}

function LlmsIgnore({children}: {children?: ReactNode}) {
  return <div data-llms="ignore">{children}</div>;
}

export default {
  ...MDXComponents,
  a: MdxLink,
  ...fernComponents,
  // remark-fern's llmsTags step renames <llms-only>/<llms-ignore> to these.
  LlmsOnly,
  LlmsIgnore,
};
