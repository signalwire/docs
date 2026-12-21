/**
 * Fern <CodeBlock title language for> and <CodeBlocks>.
 *
 * The remark plugin (remark/index.ts) normalizes both shapes Fern accepts:
 *   <CodeBlocks>```py title="A" …```  ```ts title="B" …```</CodeBlocks>
 *   <CodeBlocks><CodeBlock title="A">```py …```</CodeBlock> …</CodeBlocks>
 * into the second one, with `title` and `language` set on every <CodeBlock> and the title taken
 * out of the fence (the tab shows it). A standalone <CodeBlock title="X"> gets `title="X"` put on
 * its fence instead, so the theme CodeBlock draws its usual title bar.
 *
 * Tabs sync site-wide by language (or by the `for` group), and the choice persists, as on Fern.
 * Every tab's code stays in the HTML (inactive ones `hidden`) so search and llms.txt see it.
 */
import React, {Children, isValidElement, useId, useState, type ReactElement, type ReactNode} from 'react';
import clsx from 'clsx';
import {normalize, useSyncedSelection} from './utils/selectionSync';
import styles from './styles.module.css';

export interface CodeBlockProps {
  title?: string;
  /** Set by the remark plugin from the fence's language. */
  language?: string;
  /** Fern custom sync group; overrides language-based sync. */
  for?: string;
  className?: string;
  children?: ReactNode;
}

const LANGUAGE_LABELS: Record<string, string> = {
  bash: 'Bash',
  sh: 'Shell',
  shell: 'Shell',
  zsh: 'Shell',
  curl: 'cURL',
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'JSX',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  py: 'Python',
  python: 'Python',
  rb: 'Ruby',
  ruby: 'Ruby',
  cs: 'C#',
  csharp: 'C#',
  go: 'Go',
  golang: 'Go',
  java: 'Java',
  kotlin: 'Kotlin',
  php: 'PHP',
  rust: 'Rust',
  swift: 'Swift',
  cpp: 'C++',
  c: 'C',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  xml: 'XML',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  text: 'Text',
  plaintext: 'Text',
  graphql: 'GraphQL',
  http: 'HTTP',
  dockerfile: 'Dockerfile',
  toml: 'TOML',
  ini: 'INI',
  perl: 'Perl',
  lua: 'Lua',
  dart: 'Dart',
  elixir: 'Elixir',
};

export function languageLabel(language?: string): string {
  if (!language) return 'Code';
  return LANGUAGE_LABELS[language.toLowerCase()] ?? language.charAt(0).toUpperCase() + language.slice(1);
}

export function CodeBlock({title, language, className, children}: CodeBlockProps) {
  return (
    <div className={clsx('fern-code-block', styles.codeBlock, className)} data-language={language} data-title={title}>
      {children}
    </div>
  );
}

type Item = {title: string; syncValue: string | null; element: ReactElement<CodeBlockProps>};

function itemsOf(children: ReactNode): Item[] {
  const items: Item[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<CodeBlockProps>(child)) return;
    const {title, language} = child.props;
    const sync = child.props.for ?? language;
    items.push({
      title: title || languageLabel(language),
      syncValue: sync ? normalize(sync) : null,
      element: child,
    });
  });
  return items;
}

export function CodeBlocks({className, children}: {className?: string; children?: ReactNode}) {
  const items = itemsOf(children);
  const id = useId();
  const [synced, setSynced] = useSyncedSelection(items.some((i) => i.syncValue) ? 'language' : null);
  const [local, setLocal] = useState<number | null>(null);
  const syncedIndex = synced ? items.findIndex((i) => i.syncValue === synced) : -1;
  const active = local !== null && (syncedIndex < 0 || items[local]?.syncValue === synced) ? local : syncedIndex >= 0 ? syncedIndex : (local ?? 0);

  const select = (index: number) => {
    setLocal(index);
    const v = items[index]?.syncValue;
    if (v) setSynced(v);
  };

  if (items.length === 0) return null;
  return (
    <div className={clsx('fern-code', 'fern-code-group', styles.codeGroup, className)}>
      <div className={clsx('fern-code-header', 'fern-code-group-header', styles.codeGroupHeader)}>
        <div className={clsx('fern-x-overflow', 'fern-code-group-tabs', styles.codeGroupTabs)} role="tablist">
          {items.map((item, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-selected={index === active}
              aria-controls={`${id}-panel-${index}`}
              data-state={index === active ? 'active' : 'inactive'}
              tabIndex={index === active ? 0 : -1}
              className={clsx('fern-code-group-tab', styles.codeGroupTab)}
              onClick={() => select(index)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  const next = (index + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length;
                  select(next);
                  document.getElementById(`${id}-tab-${next}`)?.focus();
                }
              }}>
              <span className={clsx('fern-code-label', 'fern-code-group-tab-label')}>{item.title}</span>
            </button>
          ))}
        </div>
      </div>
      {items.map((item, index) => (
        <div
          key={index}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={index !== active}
          className={clsx('fern-code-group-content', styles.codeGroupContent)}>
          {item.element}
        </div>
      ))}
    </div>
  );
}
