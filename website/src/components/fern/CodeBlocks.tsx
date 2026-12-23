/**
 * Fern <CodeBlock title language for> and <CodeBlocks>.
 *
 * Both shapes Fern accepts work as written:
 *   <CodeBlocks>```py title="A" …```  ```ts title="B" …```</CodeBlocks>
 *   <CodeBlocks><CodeBlock title="A">```py …```</CodeBlock> …</CodeBlocks>
 * A tab is labeled by the <CodeBlock> title, else the fence's `title="…"`, else its language; the
 * fence inside a tab draws no title bar of its own (the tab shows it). A standalone
 * <CodeBlock title="X"> hands the title to its fence, so the theme CodeBlock draws its usual
 * title bar.
 *
 * Tabs sync site-wide by language (or by the `for` group), and the choice persists, as on Fern.
 * Every tab's code stays in the HTML (inactive ones `hidden`) so search and llms.txt see it.
 */
import React, {Children, cloneElement, createContext, isValidElement, useContext, useId, useState, type ReactElement, type ReactNode} from 'react';
import clsx from 'clsx';
import {normalize, useSyncedSelection} from './utils/selectionSync';
import styles from './styles.module.css';

export interface CodeBlockProps {
  title?: string;
  /** Defaults to the fence's language. */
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

type CodeProps = {className?: string; metastring?: string; title?: string; children?: ReactNode};

const TITLE = /\btitle=("[^"]*"|'[^']*')/;

/** The fenced block MDX made: <pre><code className="language-x" metastring="…">. */
function fenceOf(node: ReactNode): {pre: ReactElement<{children?: ReactNode}>; code: ReactElement<CodeProps>} | null {
  if (!isValidElement<{children?: ReactNode}>(node)) return null;
  const code = Children.toArray(node.props.children).find(isValidElement) as ReactElement<CodeProps> | undefined;
  if (!code || !/\blanguage-/.test(code.props.className ?? '') && code.props.metastring === undefined) return null;
  return {pre: node, code};
}

function fenceLanguage(code: ReactElement<CodeProps>): string | undefined {
  return /\blanguage-([\w+#-]+)/.exec(code.props.className ?? '')?.[1];
}

function fenceTitle(code: ReactElement<CodeProps>): string | undefined {
  return code.props.title ?? TITLE.exec(code.props.metastring ?? '')?.[1].slice(1, -1);
}

/** The fence with its title replaced (undefined: no title bar). */
function retitle(fence: NonNullable<ReturnType<typeof fenceOf>>, title: string | undefined): ReactElement {
  const metastring = (fence.code.props.metastring ?? '').replace(TITLE, '').trim() || undefined;
  return cloneElement(fence.pre, {}, cloneElement(fence.code, {metastring, title}));
}

/** True inside <CodeBlocks>, where the tab shows the title. */
const InGroup = createContext(false);

export function CodeBlock({title, language, className, children}: CodeBlockProps) {
  const inGroup = useContext(InGroup);
  const items = Children.toArray(children);
  const first = items.map(fenceOf).find(Boolean);
  const lang = language ?? (first ? fenceLanguage(first.code) : undefined);
  const content = items.map((child) => {
    const fence = fenceOf(child);
    if (!fence) return child;
    if (inGroup) return retitle(fence, undefined);
    return title && !fenceTitle(fence.code) ? retitle(fence, title) : child;
  });
  return (
    <div className={clsx('fern-code-block', styles.codeBlock, className)} data-language={lang} data-title={title}>
      {content}
    </div>
  );
}

type Item = {title: string; syncValue: string | null; element: ReactElement<CodeBlockProps>};

function itemsOf(children: ReactNode): Item[] {
  const items: Item[] = [];
  Children.forEach(children, (child) => {
    // A bare fence is a tab of its own.
    const bare = fenceOf(child);
    const element = bare ? <CodeBlock>{child}</CodeBlock> : child;
    if (!isValidElement<CodeBlockProps>(element)) return;
    const fence = Children.toArray(element.props.children).map(fenceOf).find(Boolean) ?? null;
    const language = element.props.language ?? (fence ? fenceLanguage(fence.code) : undefined);
    const title = element.props.title || (fence ? fenceTitle(fence.code) : undefined);
    const sync = element.props.for ?? language;
    items.push({
      title: title || languageLabel(language),
      syncValue: sync ? normalize(sync) : null,
      element: element as ReactElement<CodeBlockProps>,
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
          <InGroup.Provider value>{item.element}</InGroup.Provider>
        </div>
      ))}
    </div>
  );
}
