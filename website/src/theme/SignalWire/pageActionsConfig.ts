/** The page actions toolbar's entries, in display order. No React here: the config reads the icon names. */
import {MCP_ACTIONS} from '../../../config/agents';

export interface PageActionDef {
  kind: 'copy-page' | 'view-markdown' | 'open-llm' | 'link' | 'print';
  label: string;
  /** Second line in the dropdown. */
  subtitle?: string;
  /** Font Awesome name. */
  icon?: string;
  /** Glyph from ./icons.tsx for an action without an `icon`. Default: the external-link arrow. */
  glyph?: 'copy' | 'external' | 'printer';
  /** `link`: the target. `open-llm`: the prompt URL up to the encoded prompt. */
  url?: string;
}

const ASK = 'Ask questions about this page';
const MARKDOWN_ICON = 'fa-brands fa-markdown';
const CLAUDE_ICON = 'fa-brands fa-claude';
const OPENAI_ICON = 'fa-brands fa-openai';
export const PAGE_ACTION_ICONS = [MARKDOWN_ICON, CLAUDE_ICON, OPENAI_ICON, ...MCP_ACTIONS.map(({icon}) => icon)];

/** How many actions show inline; the rest go under "More actions". */
export const INLINE_COUNT = 3;

const llm = (name: string, url: string, icon?: string): PageActionDef => ({
  kind: 'open-llm',
  label: `Open in ${name}`,
  subtitle: ASK,
  icon,
  url,
});

export const PAGE_ACTIONS: PageActionDef[] = [
  {kind: 'copy-page', label: 'Copy page', subtitle: 'Copy this page as Markdown for LLMs', glyph: 'copy'},
  {kind: 'view-markdown', label: 'View as Markdown', subtitle: 'View this page as plain text', icon: MARKDOWN_ICON},
  llm('Claude', 'https://claude.ai/new?q=', CLAUDE_ICON),
  llm('ChatGPT', 'https://chat.openai.com/?hint=search&q=', OPENAI_ICON),
  ...MCP_ACTIONS.map(({title, ...action}): PageActionDef => ({kind: 'link', label: title, ...action})),
  llm('Perplexity', 'https://www.perplexity.ai/search/new?q='),
  llm('Grok', 'https://grok.com/?q='),
  llm('AI Studio', 'https://aistudio.google.com/prompts/new_chat?prompt='),
  llm('Devin', 'https://app.devin.ai/?prompt='),
  llm('Windsurf', 'https://windsurf.com/editor?q='),
  {kind: 'print', label: 'Export as PDF', subtitle: 'Print or save this page as a PDF', glyph: 'printer'},
];
