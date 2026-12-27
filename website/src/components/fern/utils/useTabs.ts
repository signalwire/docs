import {useId, useState, type KeyboardEvent} from 'react';
import {useStorageSlot} from '@docusaurus/theme-common';
import {slugify} from './slug';
import {useHashTarget} from './useHashTarget';

export interface TabItem {
  title: string;
  /** What the group stores when the reader picks this tab. Tabs without a value don't sync. */
  value?: string;
  /** DOM id of the panel. */
  id?: string;
}

/**
 * State and ARIA props of a tab group. Groups with the same `groupId` share the reader's last
 * choice, across pages and visits. A link to something inside a tab, or to a tab's title, opens
 * that tab.
 */
export function useTabs(items: TabItem[], groupId: string | null) {
  const uid = useId();
  const [stored, slot] = useStorageSlot(groupId && `docusaurus.tab.${groupId}`);
  // The tab opened in this group. It wins until the shared choice changes to another of its tabs.
  const [picked, setPicked] = useState({index: 0, stored: null as string | null});
  const storedIndex = items.findIndex((item) => item.value !== undefined && item.value === stored);
  const active = storedIndex < 0 || picked.stored === stored ? picked.index : storedIndex;

  const tabId = (index: number) => `${uid}-tab-${index}`;
  const panelId = (index: number) => items[index].id ?? `${uid}-panel-${index}`;
  const open = (index: number) => setPicked({index, stored: slot.get()});
  const select = (index: number) => {
    const {value} = items[index];
    if (value) slot.set(value);
    open(index);
  };

  useHashTarget((id, element) => {
    const index = element
      ? items.findIndex((_, i) => document.getElementById(panelId(i))?.contains(element))
      : items.findIndex((item) => slugify(item.title) === id);
    if (index < 0) return null;
    open(index);
    return element ?? document.getElementById(tabId(index));
  });

  return {
    tabProps: (index: number) =>
      ({
        type: 'button',
        role: 'tab',
        id: tabId(index),
        'aria-selected': index === active,
        'aria-controls': panelId(index),
        'data-state': index === active ? 'active' : 'inactive',
        tabIndex: index === active ? 0 : -1,
        onClick: () => select(index),
        onKeyDown: (event: KeyboardEvent) => {
          const step = {ArrowRight: 1, ArrowLeft: items.length - 1}[event.key];
          if (!step) return;
          const next = (index + step) % items.length;
          select(next);
          document.getElementById(tabId(next))?.focus();
        },
      }) as const,
    panelProps: (index: number) => ({
      role: 'tabpanel',
      id: panelId(index),
      'aria-labelledby': tabId(index),
      hidden: index !== active,
    }),
  };
}
