/**
 * What an export says that the plugin can't know: how our components, the API reference and the
 * changelog list read as Markdown, and what stands above every page.
 *
 *   pages          prepass.ts → components.ts → finish.ts, with rules for the API reference (api-page.ts)
 *                  and for spec components (snippets.ts)
 *   Relay pages    relay-page.ts                written whole from the specs (fields.ts)
 *   changelog      changelog.ts                 the list page, which has no source file
 *   every page     envelope below: preamble, `# Title`, `> description`
 */
import type {MarkdownOptions, SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {createPreamble} from '..';
import {renderChangelogIndex} from './changelog';
import components from './components';
import markdownFinish from './finish';
import markdownPrepass from './prepass';
import {renderRelayPage} from './relay-page';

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

const preamble = createPreamble();

/** `markdown` options of the plugin. */
export const markdownRules: MarkdownOptions = {
  components,
  mdxRemarkPlugins: [markdownPrepass],
  renderPage: async (ctx) => renderRelayPage(ctx) ?? (await renderChangelogIndex(ctx)),
  transformOutput: (markdown, ctx) => envelope(markdown, ctx, preamble(ctx.routePath)),
  beforeDefaultRemarkPlugins: [markdownFinish],
};
