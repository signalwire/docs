/**
 * Markdown text helpers for the spec renderers: nested bullets, and spec descriptions made safe to
 * nest under one.
 */

import {BLOCK_LINE} from '../../../../scripts/api-reference/lib/descriptions.mjs';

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
