/**
 * MDX component map (owned by the components area).
 *
 * Adds every Fern MDX component (src/components/fern) under its Fern tag name, so migrated pages
 * render <ParamField>, <CardGroup>, <Note>… without imports, and overrides `a` with Fern's link
 * behavior (`fern-mdx-link` class; no nested <a> inside linked cards).
 */
import MDXComponents from '@theme-original/MDXComponents';
import {fernComponents} from '@site/src/components/fern';
import MdxLink from '@site/src/components/fern/utils/MdxLink';

export default {
  ...MDXComponents,
  a: MdxLink,
  ...fernComponents,
};
