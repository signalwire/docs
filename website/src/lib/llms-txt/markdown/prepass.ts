/**
 * Remark plugin that runs on a page's MDX before the component handlers.
 *
 * Handlers see one element at a time. This pass works out what depends on an element's surroundings
 * and leaves it on `node.data`:
 *
 * - `level`: heading level of a titled component (tab, step, accordion, card, schema): one below the
 *   nearest heading before it. Headings inside the component move below that.
 * - `title`: the title with its step number.
 * - `path`: a ParamField's full path, its parents (the ParamFields its <Indent>s follow) included.
 * - `underHeading`: the element directly follows a heading.
 *
 * It also resolves reference links, so a page never ends in a list of definitions, turns
 * `title="..."` of a code fence into a line above the fence, and keeps table cells on one line.
 */
import type {MdastNode} from '@signalwire/docusaurus-plugin-llms-txt/public';
import {heading, isElement, paragraph, plainText, stringAttribute, strong, text} from './mdast';

/** Components that print their title as a heading. */
const TITLED = new Set(['Tab', 'Step', 'Accordion', 'Card', 'Schema']);

export interface PrepassData {
  level?: number;
  title?: string;
  path?: string;
  underHeading?: boolean;
}

function inlineReferences(root: MdastNode): void {
  const definitions = new Map<string, MdastNode>();
  const collect = (node: MdastNode): void => {
    const id = String(node.identifier).toLowerCase();
    if (node.type === 'definition' && !definitions.has(id)) definitions.set(id, node);
    node.children?.forEach(collect);
  };
  collect(root);
  if (!definitions.size) return;
  const replace = (node: MdastNode): void => {
    node.children = node.children?.flatMap((child) => {
      if (child.type === 'definition') return [];
      replace(child);
      const target = definitions.get(String(child.identifier).toLowerCase());
      if (!target || !/^(?:link|image)Reference$/.test(child.type)) return [child];
      const {url, title} = target;
      return child.type === 'linkReference'
        ? [{type: 'link', url, title, children: child.children ?? []}]
        : [{type: 'image', url, title, alt: child.alt ?? ''}];
    });
  };
  replace(root);
}

/** `<h3>` as the heading it is, so the levels below count it. `## **Title**` as `## Title`. */
function normalizeHeadings(node: MdastNode): void {
  node.children = node.children?.map((child) => {
    const html = child.type === 'mdxJsxFlowElement' && /^h([1-6])$/.exec(String(child.name));
    if (!html) return child;
    const children = (child.children ?? []).flatMap((c) => (c.type === 'paragraph' ? (c.children ?? []) : [c]));
    return heading(Number(html[1]), ...children);
  });
  for (const child of node.children ?? []) {
    if (child.type === 'heading') {
      const content = child.children!.filter((c) => c.type !== 'mdxTextExpression' && !(c.type === 'text' && !String(c.value).trim()));
      if (content.length === 1 && content[0]!.type === 'strong') child.children = content[0]!.children;
    } else normalizeHeadings(child);
  }
}

const label = (title: string): MdastNode => paragraph(strong(text(title)));

const fenceTitle = (code: MdastNode): string | undefined => {
  const m = /\btitle=(?:"([^"]*)"|'([^']*)'|\{["'`]([^"'`]*)["'`]\})/.exec(String(code.meta ?? ''));
  return (m?.[1] ?? m?.[2] ?? m?.[3])?.trim() || undefined;
};

/** One title line per sample: the wrapper's, else the fence's. */
function titleFences(node: MdastNode): void {
  node.children = node.children?.flatMap((child) => {
    if (isElement(child, 'CodeBlock')) {
      const title = stringAttribute(child, 'title')?.trim();
      titleFences(child);
      if (!title) return [child];
      child.children = child.children!.filter((c, i, all) => !(c.data?.fenceTitle && all[i + 1]?.type === 'code'));
      return [label(title), child];
    }
    if (child.type !== 'code') {
      titleFences(child);
      return [child];
    }
    const title = fenceTitle(child);
    child.meta = null;
    return title ? [{...label(title), data: {fenceTitle: true}}, child] : [child];
  });
}

/** Icons that mean something in a table cell. */
const ICON_WORDS: Record<string, string> = {'circle-check': 'Yes', 'circle-xmark': 'No', check: 'Yes', xmark: 'No'};

const iconName = (node: MdastNode): string => stringAttribute(node, 'icon')?.trim().split(/\s+/).at(-1)?.replace(/^fa-/, '') ?? '';

export const iconWord = (node: MdastNode): string | undefined => ICON_WORDS[iconName(node)];

const isBlank = (node: MdastNode): boolean => node.type === 'text' && !String(node.value).trim();

/** Table cells hold one line: lines and list items are joined with `; `. */
function flattenCells(node: MdastNode): void {
  if (node.type !== 'tableCell') {
    node.children?.forEach(flattenCells);
    return;
  }
  const flatten = (nodes: MdastNode[]): MdastNode[] =>
    nodes.flatMap((child, at): MdastNode[] => {
      if (isElement(child, 'br')) {
        const before = plainText({type: 'root', children: nodes.slice(0, at)}).trimEnd();
        const after = plainText({type: 'root', children: nodes.slice(at + 1)}).trimStart();
        return [text(!before || !after || /[.,;:!?]$/.test(before) || after.startsWith('(') ? ' ' : '; ')];
      }
      if (isElement(child, 'ul') || isElement(child, 'ol')) {
        const items = child.children!.filter((c) => isElement(c, 'li'));
        return items.flatMap((item, i) => [text(i ? '; ' : ' '), ...flatten(item.children!)]);
      }
      if (child.children) child.children = flatten(child.children);
      const next = nodes[at + 1];
      if (child.type === 'text' && next && isElement(next, 'br')) return [text(String(child.value).trimEnd())];
      return [child];
    });
  node.children = flatten(node.children!);
  const content = node.children.filter((c) => !isBlank(c));
  const lost = content.find((c) => isElement(c, 'Icon') && !iconWord(c));
  if (lost && content.every((c) => isElement(c, 'Icon'))) {
    throw new Error(`icon "${iconName(lost)}" is alone in a table cell; add its meaning to ICON_WORDS in src/lib/llms-txt/markdown/prepass.ts`);
  }
}

const headingsIn = (nodes: readonly MdastNode[]): MdastNode[] =>
  nodes.flatMap((n) => (n.type === 'heading' ? [n] : headingsIn(n.children ?? [])));

/** Moves the headings in `nodes` below one of `level`. */
export function moveBelow(level: number, nodes: readonly MdastNode[]): void {
  const inner = headingsIn(nodes);
  const shift = level + 1 - Math.min(...inner.map((h) => h.depth as number));
  if (shift > 0) for (const h of inner) h.depth = Math.min((h.depth as number) + shift, 6);
}

/** Sets `data.level` of titled components, in document order, and moves the headings inside them. */
function assignLevels(parent: MdastNode, outer: number): void {
  let current = outer;
  let steps = 0;
  let previous: MdastNode | undefined;
  for (const node of parent.children ?? []) {
    const data: PrepassData = {};
    if (previous?.type === 'heading') data.underHeading = true;
    if (node.type === 'heading') {
      current = node.depth as number;
    } else if (isElement(node) && TITLED.has(String(node.name))) {
      const title = stringAttribute(node, 'title');
      if (node.name === 'Step') data.title = `${++steps}. ${title ?? ''}`.trim();
      const titled = title !== undefined || node.name === 'Step' || node.name === 'Schema';
      const level = titled ? Math.min(current + 1, 6) : current;
      data.level = level;
      moveBelow(level, node.children ?? []);
      assignLevels(node, level);
    } else if (node.children) {
      assignLevels(node, current);
      // A heading inside a plain wrapper still opens a section for what follows it.
      if (!isElement(node)) current = (headingsIn([node]).at(-1)?.depth as number | undefined) ?? current;
    }
    if (Object.keys(data).length) node.data = {...node.data, ...data};
    if (node.type !== 'mdxFlowExpression') previous = node;
  }
}

/** `ai.params` + `params.x` is `ai.params.x`; `options` + `destination` is `options.destination`. */
export function joinPath(parent: string, child: string, parentIsList: boolean): string {
  if (!parent || child === parent || child.startsWith(`${parent}.`) || child.startsWith(`${parent}[`)) return child;
  // The child may repeat the end of its parent's path, one name or several.
  const names = (path: string): string[] => path.split('.').map((name) => name.replace(/(?:\[\])+$/, ''));
  const parts = parent.split('.');
  for (let from = 0; from < parts.length; from++) {
    const shared = parts.length - from;
    if (names(child).slice(0, shared).join('.') === names(parent).slice(from).join('.')) return [...parts.slice(0, from), child].join('.');
  }
  return `${parent}${parentIsList && !parent.endsWith('[]') ? '[]' : ''}.${child}`;
}

const isListType = (type: string | undefined): boolean => /\[\]\s*$|^(?:array|list)\b/i.test(type ?? '');

function assignPaths(parent: MdastNode, prefix: string, prefixIsList: boolean): void {
  let last: {path: string; isList: boolean} | undefined;
  for (const node of parent.children ?? []) {
    if (node.type === 'heading') last = undefined;
    if (isElement(node, 'ParamField')) {
      const own = stringAttribute(node, 'path') ?? '';
      const path = joinPath(prefix, own, prefixIsList);
      last = {path, isList: isListType(stringAttribute(node, 'type'))};
      node.data = {...node.data, path};
      assignPaths(node, path, last.isList);
    } else if (isElement(node, 'Indent')) {
      assignPaths(node, last?.path ?? prefix, last?.isList ?? prefixIsList);
    } else if (node.children) {
      assignPaths(node, prefix, prefixIsList);
    }
  }
}

export default function markdownPrepass() {
  return (tree: unknown): void => {
    const root = tree as MdastNode;
    inlineReferences(root);
    normalizeHeadings(root);
    titleFences(root);
    flattenCells(root);
    assignLevels(root, 1);
    assignPaths(root, '', false);
  };
}

