/**
 * Renders the inline Markdown that Fern accepts in string props such as `title` on Card,
 * Accordion, Step, Tab and callouts, and `tip` on Tooltip. Fern parses those strings as
 * Markdown: `title="~~RoomDevice~~"` renders <del>, a callout title can hold `code` and
 * [links](/docs/...). Only inline syntax is supported: code spans, links, strong, emphasis,
 * strikethrough, and backslash escapes. Plain strings come back unchanged.
 */
import React, {type ReactNode} from 'react';
import MdxLink from './MdxLink';

const SPECIAL = /[`*_~[\\]/;

type Rule = {
  re: RegExp;
  render: (m: RegExpExecArray, key: number) => ReactNode;
};

const RULES: Rule[] = [
  {re: /^\\([\\`*_{}[\]()#+\-.!~<>])/, render: (m) => m[1]},
  {re: /^(`+)([\s\S]*?[^`])\1(?!`)/, render: (m, k) => <code key={k}>{m[2].trim()}</code>},
  {
    re: /^\[((?:\\.|[^\]\\])*)\]\(\s*<?([^)\s>]*)>?(?:\s+"([^"]*)")?\s*\)/,
    render: (m, k) => (
      <MdxLink key={k} href={m[2]} title={m[3]}>
        {parseInline(m[1])}
      </MdxLink>
    ),
  },
  {re: /^\*\*([\s\S]+?)\*\*(?!\*)/, render: (m, k) => <strong key={k}>{parseInline(m[1])}</strong>},
  {re: /^__([\s\S]+?)__(?!_)/, render: (m, k) => <strong key={k}>{parseInline(m[1])}</strong>},
  {re: /^~~([\s\S]+?)~~/, render: (m, k) => <del key={k}>{parseInline(m[1])}</del>},
  {re: /^\*(?!\s)([\s\S]+?)(?<!\s)\*/, render: (m, k) => <em key={k}>{parseInline(m[1])}</em>},
  {re: /^_(?!\s)([\s\S]+?)(?<!\s)_(?![\p{L}\p{N}])/u, render: (m, k) => <em key={k}>{parseInline(m[1])}</em>},
];

export function parseInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let buffer = '';
  let i = 0;
  let key = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ch = rest[0];
    let matched = false;
    if (SPECIAL.test(ch)) {
      // `_` only opens emphasis at a word boundary (snake_case stays literal, as in CommonMark).
      const prev = i > 0 ? text[i - 1] : ' ';
      const intraword = ch === '_' && /[\p{L}\p{N}]/u.test(prev);
      for (const rule of intraword ? [] : RULES) {
        const m = rule.re.exec(rest);
        if (m) {
          if (buffer) {
            out.push(buffer);
            buffer = '';
          }
          out.push(rule.render(m, key++));
          i += m[0].length;
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      buffer += ch;
      i += 1;
    }
  }
  if (buffer) out.push(buffer);
  return out;
}

export default function InlineMarkdown({text}: {text?: ReactNode}): ReactNode {
  if (typeof text !== 'string') return text ?? null;
  if (!SPECIAL.test(text)) return text;
  return <>{parseInline(text)}</>;
}
