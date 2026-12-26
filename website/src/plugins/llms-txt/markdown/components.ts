/**
 * How each MDX component reads in a Markdown export. src/theme/MDXComponents registers the same names
 * for the page; a component missing here falls back to the built HTML, which fails a full build
 * (`onSourceFallback` in config/llms-txt.ts). Add a rule for every new component.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {ComponentHandler, ComponentRule, MdastNode, MdxJsxElement} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {SNIPPETS_DIR} from '../../../../config/paths';
import {apiComponents} from './api-page';
import {blockquote, heading, inlineCode, paragraph, strong, text} from './mdast';
import {iconWord, type PrepassData} from './prepass';
import * as snippets from './snippets';

const dataOf = (node: MdxJsxElement): PrepassData => (node.data as PrepassData | undefined) ?? {};

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

type Context = Parameters<ComponentHandler>[1];

/** A string prop that may hold code or a link. */
async function inline(ctx: Context, value: string): Promise<MdastNode[]> {
  if (!/`|\]\(/.test(value)) return [text(value)];
  const [first] = await ctx.parse(value);
  return first?.type === 'paragraph' ? first.children! : [text(value)];
}

/** `<ParamField path="a" type="string" required default="x">` → `` **`a`** `string` — required, default: `x` `` */
const paramField: ComponentHandler = async (node, ctx) => {
  const a = ctx.attributes(node);
  const name = dataOf(node).path || str(a.path) || str(a.query) || str(a.body) || str(a.header) || str(a.name) || '';
  // Two pages have `toc={true}` typed inside the type string.
  const type = str(a.type)?.replace(/\s*toc=\{true\}/, '');
  const facts: MdastNode[][] = [];
  if (a.deprecated === true || a.deprecated === 'true') facts.push([text('deprecated')]);
  if (a.required === true || a.required === 'true') facts.push([text('required')]);
  const value = Array.isArray(a.default) ? a.default.join(', ') : a.default === undefined || a.default === null ? '' : String(a.default);
  if (value) facts.push([text('default: '), inlineCode(value)]);
  const line = paragraph(strong(inlineCode(name)));
  if (type) line.children!.push(text(' '), inlineCode(type));
  facts.forEach((fact, i) => line.children!.push(text(i ? ', ' : ' — '), ...fact));
  return [line, ...(await ctx.children(node)), {type: 'thematicBreak'}];
};

/** Cards are links, so they read as a list. A card with more than a paragraph becomes a section. */
const card: ComponentHandler = async (node, ctx) => {
  const a = ctx.attributes(node);
  const body = await ctx.children(node);
  const href = str(a.href);
  const title = str(a.title);
  if (!title && !href) return body;
  const label = text(title ?? href!);
  const linked: MdastNode = href ? {type: 'link', url: href, title: null, children: [label]} : strong(label);
  if (body.length > 1 || (body.length === 1 && body[0]!.type !== 'paragraph')) {
    return [heading(dataOf(node).level ?? 4, href ? linked : label), ...body];
  }
  const line = paragraph(linked, ...(body[0]?.children?.length ? [text(': '), ...body[0].children] : []));
  return [
    {type: 'list', ordered: false, spread: false, data: {cards: true}, children: [{type: 'listItem', spread: false, children: [line]}]},
  ];
};

/** Tabs, steps and accordions: the title as a heading, then the content. */
const titled: ComponentHandler = async (node, ctx) => {
  const a = ctx.attributes(node);
  const {level = 4, title = str(a.title) ?? str(a.label)} = dataOf(node);
  return [...(title ? [heading(level, ...(await inline(ctx, title)))] : []), ...(await ctx.children(node))];
};

const callout =
  (kind: string): ComponentHandler =>
  async (node, ctx) => {
    const title = str(ctx.attributes(node).title);
    return blockquote([paragraph(strong(text(title ? `${kind}: ` : kind), ...(title ? await inline(ctx, title) : []))), ...(await ctx.children(node))]);
  };

const imagesIn = (nodes: readonly MdastNode[]): MdastNode[] =>
  nodes.flatMap((n) => (n.type === 'image' ? [n] : imagesIn(n.children ?? [])));

const frame: ComponentHandler = async (node, ctx) => {
  const children = await ctx.children(node);
  const caption = str(ctx.attributes(node).caption);
  const shown = imagesIn(children).some((image) => String(image.alt ?? '').trim() === caption);
  return caption && !shown ? [...children, paragraph({type: 'emphasis', children: [text(caption)]})] : children;
};

/** An icon in a support table is the cell's answer (prepass.ts checks). Any other icon is decoration. */
const icon: ComponentHandler = (node) => {
  const word = iconWord(node);
  return word ? text(word) : null;
};

const tooltip: ComponentHandler = async (node, ctx) => {
  const children = await ctx.children(node);
  const tip = str(ctx.attributes(node).tip);
  if (!tip) return children;
  return [...children, text(' ('), ...(await inline(ctx, tip)), text(')')];
};

const snippetAfterHeading = (node: MdxJsxElement): boolean => Boolean(dataOf(node).underHeading);

const rules: Record<string, ComponentRule> = {
  ParamField: paramField,
  Card: card,
  Tab: titled,
  Step: titled,
  Accordion: titled,
  Frame: frame,
  Icon: icon,
  Tooltip: tooltip,
  Note: callout('Note'),
  Warning: callout('Warning'),
  Info: callout('Info'),
  Tip: callout('Tip'),
  Check: callout('Check'),
  Error: callout('Error'),
  Success: callout('Success'),
  Callout: callout('Note'),

  Button: async (node, ctx) => {
    const href = str(ctx.attributes(node).href);
    const children = await ctx.children(node);
    return href ? [{type: 'link', url: href, title: null, children}] : children;
  },

  // Layout only. `Indent` nesting is in the fields' paths (prepass.ts).
  CardGroup: 'unwrap',
  Cards: 'unwrap',
  Tabs: 'unwrap',
  Steps: 'unwrap',
  AccordionGroup: 'unwrap',
  CodeBlock: 'unwrap',
  CodeBlocks: 'unwrap',
  CodeGroup: 'unwrap',
  Indent: 'unwrap',
  Badge: 'unwrap',

  // Interactive, with no text of their own.
  VoiceWidget: 'remove',
  SigmondWidget: 'remove',
  iframe: 'remove',

  // `yarn migrate:content` puts snippets into their page; only the fixture pages still have this tag.
  Markdown: (node, ctx) => {
    const src = String(ctx.attributes(node).src).replace(/^\/snippets\//, '');
    return ctx.parse(fs.readFileSync(path.join(SNIPPETS_DIR, src), 'utf8'));
  },

  ...apiComponents,
  EndpointSchemaSnippet: (node, ctx) => snippets.endpointSchema(ctx.attributes(node)),
  EndpointRequestSnippet: (node, ctx) => snippets.endpointRequest(ctx.attributes(node)),
  EndpointResponseSnippet: (node, ctx) => {
    const {code, body} = snippets.endpointResponse(ctx.attributes(node));
    return `**Response (${code})**\n\n${body}`;
  },
  WebhookPayloadSnippet: (node, ctx) => snippets.webhookPayload(ctx.attributes(node)),
  Schema: async (node, ctx) => {
    const {name, body} = snippets.schema(ctx.attributes(node));
    const title = snippetAfterHeading(node)
      ? paragraph(strong(inlineCode(name)))
      : heading(dataOf(node).level ?? 3, inlineCode(name));
    return [title, ...(await ctx.parse(body, {format: 'md'}))];
  },
};

export default rules;
