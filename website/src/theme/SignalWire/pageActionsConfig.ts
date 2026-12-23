/**
 * Page actions toolbar: the port of fern/docs.yml `page-actions` with
 * `theme.page-actions: toolbar`.
 *
 * Pure data (no React), so config/style.ts can import it to pre-resolve the
 * icons at build time.
 *
 * What the live Fern site renders for this config (read from its page header
 * island props and bundle, December 2026):
 *   options: copyPage, viewAsMarkdown, claude, openAi (ChatGPT) on;
 *            cursor, vscode, askAi off (docs.yml); claudeCode needs Ask AI, so
 *            it is off too.
 *   inline:  the first three by Fern's priority order (Copy page, View as
 *            Markdown, Open in Claude), then "More actions" holding the rest:
 *            Open in ChatGPT, the three docs.yml custom entries, Fern's
 *            built-in extra LLM links, Export as PDF.
 * Not ported: Fern's "Copy MCP URL" (copies Fern's own /_mcp/server URL, which
 * stops existing with Fern). See website/migration/notes/style.md.
 */

export type PageActionKind = 'copy-page' | 'view-markdown' | 'open-llm' | 'link' | 'print';

export interface PageActionDef {
  id: string;
  kind: PageActionKind;
  label: string;
  /** Second line in the dropdown (Fern helperText / docs.yml subtitle). */
  subtitle?: string;
  /** Fern-style icon string, resolved by the signalwire-style-icons plugin. */
  icon?: string;
  /** Built-in glyph from src/theme/SignalWire/icons.tsx when no FA icon fits. */
  glyph?: 'copy' | 'markdown' | 'external' | 'printer';
  /** `link`: target URL, verbatim from docs.yml. */
  url?: string;
  /** `open-llm`: prompt URL prefix; the encoded prompt is appended. */
  llmUrl?: string;
}

/** Same prompt Fern sends: `Read <page>.md so I can ask questions about it.` */
export function llmPrompt(markdownUrl: string): string {
  return `Read ${markdownUrl} so I can ask questions about it.`;
}

const ASK = 'Ask questions about this page';

/** In display order. The first INLINE_COUNT render inline in the toolbar. */
export const PAGE_ACTIONS: PageActionDef[] = [
  {
    id: 'copy-page',
    kind: 'copy-page',
    label: 'Copy page',
    subtitle: 'Copy this page as Markdown for LLMs',
    glyph: 'copy',
  },
  {
    id: 'view-as-markdown',
    kind: 'view-markdown',
    label: 'View as Markdown',
    subtitle: 'View this page as plain text',
    icon: 'fa-brands fa-markdown',
    glyph: 'markdown',
  },
  {
    id: 'open-claude',
    kind: 'open-llm',
    label: 'Open in Claude',
    subtitle: ASK,
    icon: 'fa-brands fa-claude',
    llmUrl: 'https://claude.ai/new?q=',
  },
  {
    id: 'open-chatgpt',
    kind: 'open-llm',
    label: 'Open in ChatGPT',
    subtitle: ASK,
    icon: 'fa-brands fa-openai',
    llmUrl: 'https://chat.openai.com/?hint=search&q=',
  },
  // fern/docs.yml page-actions.options.custom, verbatim
  {
    id: 'custom-connect-to-cursor',
    kind: 'link',
    label: 'Connect to Cursor',
    subtitle: 'Install the SignalWire MCP server',
    icon: 'fa-regular fa-arrow-pointer',
    url: 'cursor://anysphere.cursor-deeplink/mcp/install?name=signalwire&config=eyJ1cmwiOiJodHRwczovL21jcC5zaWduYWx3aXJlLmNvbS9tY3AifQ==',
  },
  {
    id: 'custom-connect-to-vs-code',
    kind: 'link',
    label: 'Connect to VS Code',
    subtitle: 'Install the SignalWire MCP server',
    icon: 'fa-regular fa-code',
    url: 'vscode:mcp/install?%7B%22name%22%3A%22signalwire%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.signalwire.com%2Fmcp%22%7D',
  },
  {
    id: 'custom-signalwire-mcp-server',
    kind: 'link',
    label: 'SignalWire MCP server',
    subtitle: 'Set up Claude Code, Codex, and other AI tools',
    icon: 'fa-regular fa-plug',
    url: 'https://signalwire.com/docs/platform/mcp-server',
  },
  // Fern built-ins the live dropdown also lists (no docs.yml switch turns them off)
  {id: 'open-perplexity', kind: 'open-llm', label: 'Open in Perplexity', subtitle: ASK, glyph: 'external', llmUrl: 'https://www.perplexity.ai/search/new?q='},
  {id: 'open-grok', kind: 'open-llm', label: 'Open in Grok', subtitle: ASK, glyph: 'external', llmUrl: 'https://grok.com/?q='},
  {id: 'open-aistudio', kind: 'open-llm', label: 'Open in AI Studio', subtitle: ASK, glyph: 'external', llmUrl: 'https://aistudio.google.com/prompts/new_chat?prompt='},
  {id: 'open-devin', kind: 'open-llm', label: 'Open in Devin', subtitle: ASK, glyph: 'external', llmUrl: 'https://app.devin.ai/?prompt='},
  {id: 'open-windsurf', kind: 'open-llm', label: 'Open in Windsurf', subtitle: ASK, glyph: 'external', llmUrl: 'https://windsurf.com/editor?q='},
  {
    id: 'export-pdf',
    kind: 'print',
    label: 'Export as PDF',
    subtitle: 'Print or save this page as a PDF',
    glyph: 'printer',
  },
];

export const INLINE_COUNT = 3;

/** Every FA icon string the toolbar needs (fed to the icon plugin). */
export const PAGE_ACTION_ICONS: string[] = PAGE_ACTIONS.flatMap((a) => (a.icon ? [a.icon] : []));
