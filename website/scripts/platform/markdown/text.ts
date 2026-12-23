/**
 * Markdown text helpers for the spec renderers: nested bullets, and spec descriptions made safe to
 * nest under one.
 */

const CALLOUT = /^<(Note|Warning|Info|Tip|Check|Error|Success)(?:\s+title="([^"]*)")?\s*>\s*([\s\S]*?)\s*<\/\1>\s*$/gm;

/** `<Warning title="Beta">` in a spec description, as the blockquote every other callout becomes. */
const convertCallouts = (text: string): string =>
  text.replace(CALLOUT, (_m, type: string, title: string | undefined, body: string) =>
    [`> **${title ? `${type}: ${title}` : type}**`, '>', ...body.trim().split('\n').map((l) => `> ${l.trim()}`.trimEnd())].join('\n'),
  );

/** `<name>` in prose is text, not HTML. Code spans, fences and autolinks stay as they are. */
const escapeTags = (text: string): string =>
  text
    .split(/(```[\s\S]*?```|`+[^`\n]*`+|<https?:[^>\s]*>)/)
    .map((part, i) => (i % 2 ? part : part.replace(/<(?=[A-Za-z/!])/g, '\\<')))
    .join('');

/** Links to a schema on the old API explorer, which no page has. */
const EXPLORER_LINK = /\[([^\]]+)\]\(#schema\/[^)]*\)/g;

/** A spec description as Markdown of its own. */
export const descriptionMarkdown = (text: string | undefined): string =>
  escapeTags(convertCallouts((text ?? '').replace(/\r\n/g, '\n').replace(EXPLORER_LINK, '$1'))).trim();

/** Letters and digits only, to tell whether a text was said already. Link targets don't count. */
const spoken = (text: string): string => text.replace(/\]\([^)\s]*\)/g, ']').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** After a full stop that ends a sentence (not "vs. machine"), or a colon before a list. */
const SENTENCE_END = /(?<=[.!?])(?<!\b(?:e\.g|i\.e|vs)\.)\s+(?=[^\p{Ll}])|(?<=:)\s*\n(?=\s*[-*|])/u;

/**
 * What a type's description adds to `said`. The first sentence only names the type ("The status of a
 * room."), so it adds nothing.
 */
export function unsaid(description: string | undefined, said: string): string {
  const text = (description ?? '').trim();
  const sentences = text.split(SENTENCE_END);
  const known = spoken(said);
  const fresh = sentences.slice(1).filter((s) => !known.includes(spoken(s)));
  if (!fresh.length) return '';
  // A description with a list or a table stays whole.
  return text.split('\n').some((line) => BLOCK_LINE.test(line)) ? text : fresh.join(' ');
}

/** A line that can't be folded into the paragraph before it. */
const BLOCK_LINE = /^\s*(?:[-*+]\s|\d+[.)]\s|\||#{1,6}\s|```|~~~|>)/;

/** Splits a description into the prose that fits on the field's line and the blocks below it. */
export function splitDescription(text: string | undefined): {lead: string; rest: string} {
  const lines = descriptionMarkdown(text).split('\n');
  const at = lines.findIndex((l) => BLOCK_LINE.test(l));
  const lead = (at === -1 ? lines : lines.slice(0, at)).join(' ').replace(/\s+/g, ' ').trim();
  return {lead, rest: at === -1 ? '' : lines.slice(at).join('\n').trim()};
}

/** A description on one line, its code fences as inline code. */
export const oneLine = (text: string | undefined): string =>
  descriptionMarkdown(text)
    .replace(/```\w*\n([\s\S]*?)\n```/g, (_m, code: string) => `\`${code.trim()}\``)
    .replace(/\s+/g, ' ')
    .trim();

const indent = (text: string): string => text.replace(/^(?=.)/gm, '  ');

/** One bullet: `- head — description`, with blocks nested below it. */
export function bullet(head: string, description?: string, children: readonly string[] = []): string {
  const {lead, rest} = splitDescription(description);
  const below = [rest, ...children].filter(Boolean);
  const nested: string[] = [];
  for (const block of below) {
    // A paragraph after a list would be read as part of its last item.
    if (nested.length && !BLOCK_LINE.test(block)) nested.push('');
    nested.push(indent(block));
  }
  return [`- ${head}${lead ? ` — ${lead}` : ''}`, ...nested].join('\n');
}

export const code = (value: unknown): string => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.includes('`') ? `\`\` ${text} \`\`` : `\`${text}\``;
};

export const fence = (lang: string, content: string): string => `\`\`\`${lang}\n${content}\n\`\`\``;

export const json = (value: unknown): string => fence('json', JSON.stringify(value, null, 2));

/** Blocks separated by a blank line, empty ones left out. */
export const blocks = (...parts: (string | false | undefined | null)[]): string => parts.filter(Boolean).join('\n\n');
