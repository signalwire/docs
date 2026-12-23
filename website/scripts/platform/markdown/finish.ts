/**
 * Remark plugin that runs on the finished document, before links get their `.md`.
 *
 * - Links to a redirect go to its destination, and absolute links to this site become internal ones.
 * - `<Info>one line</Info>` has bare text in it, which becomes a paragraph.
 * - Neighbouring cards become one list.
 * - Backticks that MDX escaped, as generated reference tables do, become code again.
 * - Tables lose the columns that are empty in every row, and short rows get their missing cells.
 */
import type {MdastNode} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {rewriteLink} from '../../redirects/remark-redirect-links';
import {inlineCode, paragraph, plainText, text} from './mdast';

const SITE = /^https:\/\/signalwire\.com(?=\/docs(?:[/?#]|$))/;

function finishLink(node: MdastNode): void {
  const url = String(node.url);
  // A URL that is its own text is there to be copied.
  if (SITE.test(url) && plainText(node) === url) return;
  node.url = rewriteLink(url.replace(SITE, ''));
}

function joinNeighbours(children: MdastNode[]): MdastNode[] {
  const out: MdastNode[] = [];
  for (const node of children) {
    const previous = out.at(-1);
    if (previous?.data?.cards && node.data?.cards) previous.children!.push(...node.children!);
    // A field ends with a rule; so may the text after it.
    else if (!(node.type === 'thematicBreak' && previous?.type === 'thematicBreak')) out.push(node);
  }
  return out;
}

function codeInText(node: MdastNode): MdastNode[] {
  if (node.type !== 'text' || !String(node.value).includes('`')) return [node];
  return String(node.value)
    .split(/`([^`\n]+)`/)
    .map((part, i) => (i % 2 ? inlineCode(part) : text(part)))
    .filter((part) => part.value);
}

const PHRASING = new Set(['text', 'inlineCode', 'emphasis', 'strong', 'delete', 'link', 'image', 'break', 'footnoteReference']);
const CONTAINERS = new Set(['root', 'blockquote', 'listItem']);

function wrapBareText(children: MdastNode[]): MdastNode[] {
  const out: MdastNode[] = [];
  let run: MdastNode[] = [];
  const flush = (): void => {
    if (run.some((n) => n.type !== 'text' || String(n.value).trim())) {
      const [first, last] = [run[0]!, run.at(-1)!];
      if (first.type === 'text') first.value = String(first.value).trimStart();
      if (last.type === 'text') last.value = String(last.value).trimEnd();
      out.push(paragraph(...run));
    }
    run = [];
  };
  for (const child of children) {
    if (PHRASING.has(child.type)) run.push(child);
    else {
      flush();
      out.push(child);
    }
  }
  flush();
  return out;
}

const isEmptyCell = (cell: MdastNode | undefined): boolean => !cell?.children?.some((c) => c.type !== 'text' || String(c.value).trim());

function finishTable(table: MdastNode): void {
  const [head, ...rows] = table.children!;
  const width = head!.children!.length;
  const kept = Array.from({length: width}, (_, c) => c).filter((c) => !rows.length || rows.some((row) => !isEmptyCell(row.children![c])));
  for (const row of table.children!) row.children = kept.map((c) => row.children![c] ?? {type: 'tableCell', children: []});
  table.align = kept.map((c) => (table.align as unknown[] | undefined)?.[c] ?? null);
}

export default function markdownFinish() {
  const visit = (node: MdastNode): void => {
    if (node.type === 'link') finishLink(node);
    if (node.type === 'table') finishTable(node);
    if (!node.children) return;
    if (CONTAINERS.has(node.type)) node.children = wrapBareText(node.children);
    node.children = joinNeighbours(node.children).flatMap(codeInText);
    node.children.forEach(visit);
  };
  return (tree: unknown): void => {
    const root = tree as MdastNode;
    visit(root);
    // The rule after a page's last field separates it from nothing.
    if (root.children?.at(-1)?.type === 'thematicBreak') root.children.pop();
  };
}
