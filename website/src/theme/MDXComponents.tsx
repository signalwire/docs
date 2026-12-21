/**
 * TEMPORARY Foundation fallback. Owner: components agent, who replaces this
 * file with real implementations of the Fern MDX components.
 *
 * Until then every Fern built-in component name is mapped to a pass-through
 * that renders its children, so migrated pages compile and build. MDX v3
 * throws at render time for a component that is neither imported nor provided
 * here, so the list must cover every Fern tag used in the docs.
 */
import React, {type ReactNode} from 'react';
import MDXComponents from '@theme-original/MDXComponents';

type PassThroughProps = {children?: ReactNode};

function passThrough(name: string, inline = false) {
  const Tag = inline ? 'span' : 'div';
  function FernFallback({children}: PassThroughProps) {
    return <Tag data-fern-component={name}>{children}</Tag>;
  }
  FernFallback.displayName = `FernFallback(${name})`;
  return FernFallback;
}

const BLOCK = [
  'Accordion',
  'AccordionGroup',
  'Callout',
  'Card',
  'CardGroup',
  'Check',
  'CodeBlock',
  'CodeBlocks',
  'EndpointRequestSnippet',
  'EndpointResponseSnippet',
  'EndpointSchemaSnippet',
  'Error',
  'Frame',
  'Indent',
  'Info',
  'Markdown',
  'Note',
  'ParamField',
  'Step',
  'Steps',
  'Success',
  'Tab',
  'Tabs',
  'Tip',
  'Warning',
  'WebhookPayloadSnippet',
] as const;

const INLINE = ['Icon', 'Tooltip', 'Badge'] as const;

const fallbacks = Object.fromEntries([
  ...BLOCK.map((name) => [name, passThrough(name)]),
  ...INLINE.map((name) => [name, passThrough(name, true)]),
]);

export default {
  ...MDXComponents,
  ...fallbacks,
};
