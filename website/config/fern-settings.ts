/**
 * Platform settings that still live in Fern's config during the migration.
 *
 * fern/ stays the source of truth until cutover, so a few strings are read
 * from it at build time instead of being copied into website/ (copying would
 * fork them):
 *
 * - `agents.page-directive` from fern/docs.yml: the line Fern prints at the top
 *   of every Markdown export and llms.txt index.
 * - `agents.llms-txt` from fern/docs.yml: the hand-maintained root llms.txt
 *   (fern/llms.txt), served verbatim at /docs/llms.txt.
 * - `page-actions.options.custom` from fern/docs.yml: the MCP install entries
 *   of the page-actions menu, handed to style through customFields.
 *
 * At cutover these move into website/ (see migration/notes/platform.md).
 * FERN_DOCS_YML and FERN_LLMS_TXT override the paths.
 */
import fs from 'node:fs';
import path from 'node:path';
import {parse} from 'yaml';
import {fromRepo} from './paths';

export interface FernPlatformSettings {
  /** Absolute path of fern/docs.yml (or FERN_DOCS_YML). */
  docsYmlPath: string;
  /** Absolute path of the root llms.txt that is served verbatim. */
  llmsTxtPath: string;
  /** `agents.page-directive`, folded to one line exactly as YAML `>-` folds it. */
  pageDirective: string;
  /** `page-actions.options.custom`: extra entries for the page-actions menu. */
  customPageActions: FernPageAction[];
}

export interface FernPageAction {
  title: string;
  subtitle?: string;
  icon?: string;
  url: string;
}

interface FernDocsYml {
  agents?: {'page-directive'?: string; 'llms-txt'?: string};
  'page-actions'?: {options?: {custom?: FernPageAction[]}};
}

let cached: FernPlatformSettings | undefined;

export function readFernPlatformSettings(): FernPlatformSettings {
  if (cached) return cached;
  const docsYmlPath = process.env.FERN_DOCS_YML
    ? path.resolve(process.env.FERN_DOCS_YML)
    : fromRepo('fern/docs.yml');
  if (!fs.existsSync(docsYmlPath)) {
    throw new Error(
      `[fern-settings] ${docsYmlPath} not found. The llms.txt page directive and root llms.txt ` +
        'are read from fern/docs.yml until cutover; set FERN_DOCS_YML or move them into website/.',
    );
  }
  const yml = parse(fs.readFileSync(docsYmlPath, 'utf8')) as FernDocsYml;
  const pageDirective = (yml.agents?.['page-directive'] ?? '').replace(/\s+/g, ' ').trim();
  if (!pageDirective) {
    throw new Error(`[fern-settings] agents.page-directive is missing from ${docsYmlPath}.`);
  }
  const llmsTxtPath = process.env.FERN_LLMS_TXT
    ? path.resolve(process.env.FERN_LLMS_TXT)
    : path.resolve(path.dirname(docsYmlPath), yml.agents?.['llms-txt'] ?? './llms.txt');
  if (!fs.existsSync(llmsTxtPath)) {
    throw new Error(`[fern-settings] root llms.txt not found at ${llmsTxtPath}.`);
  }
  const customPageActions = (yml['page-actions']?.options?.custom ?? []).map(({title, subtitle, icon, url}) => ({
    title,
    subtitle,
    icon,
    url,
  }));
  cached = {docsYmlPath, llmsTxtPath, pageDirective, customPageActions};
  return cached;
}
