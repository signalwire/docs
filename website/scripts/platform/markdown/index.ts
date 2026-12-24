/**
 * Markdown exports from MDX source: everything SignalWire-specific that
 * @signalwire/docusaurus-plugin-llms-txt needs for `contentSource: 'source'`.
 *
 *   pages          prepass.ts → components.ts → finish.ts, with rules for the API reference (api-page.ts)
 *                  and for spec components (snippets.ts)
 *   Relay pages    relay-page.ts                written whole from the specs (fields.ts)
 *   changelog      changelog.ts                 the list page, which has no source file
 *   every page     envelope below: preamble, `# Title`, `> description`
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {PluginOptions, SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {fromSite} from '../../../config/paths';
import {changelogFiles, renderChangelogIndex} from './changelog';
import components from './components';
import markdownFinish from './finish';
import markdownPrepass from './prepass';
import {renderRelayPage} from './relay-page';
import {specFiles} from './specs';

type MarkdownOptions = NonNullable<PluginOptions['markdown']>;

export interface EnvelopeInput {
  /** The lines above the title: product, version and the page directive. */
  preamble: (routePath: string) => string;
}

const description = (ctx: SourceContext): string => {
  const value = [ctx.frontMatter.description, ctx.frontMatter.subtitle].find((v) => typeof v === 'string' && v.trim());
  return value ? `> ${String(value).trim().replace(/\s*\n\s*/g, ' ')}` : '';
};

/** An API page starts with its full description, and front matter has the first sentence of it. */
const isApiPage = (ctx: SourceContext): boolean => Boolean(ctx.frontMatter.api_method);

const availability = (ctx: SourceContext): string =>
  typeof ctx.frontMatter.availability === 'string' ? `Availability: ${ctx.frontMatter.availability}` : '';

/** Pages rendered whole write their own description. */
const writesOwnHead = (ctx: SourceContext): boolean => !ctx.sourcePath || ctx.frontMatter.api_kind === 'websocket';

/** Preamble, title, description, body: a document always starts with its `# Title` line. */
function envelope(markdown: string, ctx: SourceContext, preamble: string): string {
  if (writesOwnHead(ctx)) return preamble + markdown;
  const end = markdown.indexOf('\n');
  const title = end === -1 ? markdown : markdown.slice(0, end);
  const about = isApiPage(ctx) ? '' : description(ctx);
  const head = [title, about, availability(ctx)].filter(Boolean).join('\n\n');
  const blocks = (end === -1 ? '' : markdown.slice(end).trimStart()).split('\n\n');
  // Reference pages often open with their description, sometimes below the signature.
  const heading = blocks.findIndex((block) => block.startsWith('#'));
  const bare = (value: string): string => value.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  const repeated = blocks.findIndex((block) => about && bare(block) === bare(about.slice(2)));
  if (repeated !== -1 && (heading === -1 || repeated < heading)) blocks.splice(repeated, 1);
  const body = blocks.join('\n\n').trimStart();
  return `${preamble}${head}\n${body && `\n${body}`}`;
}

/** Changes when anything besides the page itself changes what an export says. */
function cacheKey(): string {
  const sources = (dir: string): string[] =>
    fs.readdirSync(dir, {recursive: true, encoding: 'utf8'}).filter((f) => /\.m?[tj]s$/.test(f)).sort().map((f) => path.join(dir, f));
  const hash = crypto.createHash('sha256');
  for (const file of [
    ...specFiles(),
    ...changelogFiles(),
    fromSite('generated/redirects.json'),
    fromSite('generated/nav.json'),
    fromSite('../fern/docs.yml'),
    fromSite('scripts/platform/llms-indexes.ts'),
    fromSite('scripts/redirects/remark-redirect-links.ts'),
    fromSite('scripts/api-reference/lib/asyncapi-gen.mjs'),
    fromSite('scripts/api-reference/lib/descriptions.mjs'),
    ...sources(fromSite('src/lib/spec')),
    ...sources(fromSite('scripts/platform/markdown')),
  ]) {
    if (fs.existsSync(file)) hash.update(file).update(fs.readFileSync(file));
  }
  return hash.digest('hex').slice(0, 16);
}

/** Plugin options for exports generated from source. */
export function markdownFromSource(input: EnvelopeInput): Pick<MarkdownOptions, 'contentSource' | 'source' | 'beforeDefaultRemarkPlugins' | 'remarkGfm'> {
  return {
    contentSource: 'source',
    source: {
      components,
      // Without this a component that has no rule stays in the Markdown as its tag.
      unknownComponents: 'fallback',
      remarkPlugins: [markdownPrepass],
      renderPage: async (ctx) => renderRelayPage(ctx) ?? (await renderChangelogIndex(ctx)),
      transformOutput: (markdown, ctx) => envelope(markdown, ctx, input.preamble(ctx.routePath)),
      description: 'omit',
      links: 'resolve',
      cacheKey: cacheKey(),
    },
    beforeDefaultRemarkPlugins: [markdownFinish],
    // Padding a column to its widest cell only costs tokens.
    remarkGfm: {tablePipeAlign: false},
  };
}
