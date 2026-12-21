/**
 * Fern <Tabs> / <Tab title language id icon>.
 *
 * - `language` on a Tab joins Fern's site-wide language sync (shared with CodeBlocks): picking
 *   Python here switches every group that offers Python, and the choice persists.
 * - `groupId` on Tabs (Docusaurus-style, five SignalWire pages use it) syncs groups that share it.
 * - Opening the page with a Tab's `id` (or the slug of its title) as the URL hash selects that
 *   tab. Only an explicit `id` becomes a DOM id, so tab titles can't collide with heading ids.
 * Inactive panels stay in the HTML (`hidden`), so search and llms.txt index every tab.
 */
import React, {Children, isValidElement, useEffect, useId, useState, type ReactElement, type ReactNode} from 'react';
import clsx from 'clsx';
import {FernIcon} from './Icon';
import InlineMarkdown from './utils/InlineMarkdown';
import {normalize, useSyncedSelection} from './utils/selectionSync';
import {slugify} from './utils/slug';
import styles from './styles.module.css';

export interface TabProps {
  title?: string;
  language?: string;
  id?: string;
  icon?: string;
  className?: string;
  children?: ReactNode;
}

/** Rendered by <Tabs>; on its own it just shows its content. */
export function Tab({className, children}: TabProps) {
  return <div className={clsx('fern-tab-content', className)}>{children}</div>;
}

export interface TabsProps {
  groupId?: string;
  className?: string;
  children?: ReactNode;
}

export function Tabs({groupId, className, children}: TabsProps) {
  const tabs: ReactElement<TabProps>[] = [];
  Children.forEach(children, (c) => {
    if (isValidElement<TabProps>(c)) tabs.push(c);
  });
  const uid = useId();
  const keys = tabs.map((t, i) => normalize(t.props.language ?? t.props.title ?? String(i)));
  const syncKey = groupId ? `group:${groupId}` : tabs.some((t) => t.props.language) ? 'language' : null;
  const [synced, setSynced] = useSyncedSelection(syncKey);
  const [local, setLocal] = useState<number | null>(null);

  const syncedIndex = synced ? keys.indexOf(synced) : -1;
  const active =
    local !== null && (syncedIndex < 0 || keys[local] === synced) ? local : syncedIndex >= 0 ? syncedIndex : (local ?? 0);

  const panelIds = tabs.map((t, i) => t.props.id ?? `${uid}-panel-${i}`);
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const i = hash ? tabs.findIndex((t) => t.props.id === hash || slugify(t.props.title ?? '') === hash) : -1;
    if (i >= 0) setLocal(i);
    // Only on mount: the hash names the tab to open first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const select = (index: number) => {
    setLocal(index);
    if (syncKey && (groupId || tabs[index]?.props.language)) setSynced(keys[index]);
  };

  return (
    <div className={clsx('fern-tabs', styles.tabs, className)}>
      <div className={clsx('fern-tabs-list', styles.tabsList)} role="tablist">
        {tabs.map((tab, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            id={`${uid}-tab-${index}`}
            aria-selected={index === active}
            aria-controls={panelIds[index]}
            data-state={index === active ? 'active' : 'inactive'}
            tabIndex={index === active ? 0 : -1}
            className={clsx('fern-tab', styles.tab)}
            onClick={() => select(index)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const next = (index + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
                select(next);
                document.getElementById(`${uid}-tab-${next}`)?.focus();
              }
            }}>
            {tab.props.icon ? <FernIcon icon={tab.props.icon} className={styles.tabIcon} /> : null}
            <span className="fern-tab-title">
              <InlineMarkdown text={tab.props.title} />
            </span>
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={index}
          role="tabpanel"
          id={panelIds[index]}
          aria-labelledby={`${uid}-tab-${index}`}
          hidden={index !== active}
          data-state={index === active ? 'active' : 'inactive'}
          className={clsx('fern-tab-panel', styles.tabPanel)}>
          {tab}
        </div>
      ))}
    </div>
  );
}
