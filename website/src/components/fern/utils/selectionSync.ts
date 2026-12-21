/**
 * Site-wide tab selection sync, Fern style.
 *
 * Fern keeps one "language" choice for the whole site: picking Python in one CodeBlocks group or
 * in a Tabs group whose Tab has `language="python"` switches every group on every page that
 * offers python, and the choice survives reloads (localStorage). A `?language=<value>` query
 * parameter sets the choice on page load. Docusaurus-style `groupId` on Tabs gets its own key.
 *
 * Server render and first client render always show the first tab, so hydration matches; the
 * stored choice is applied right after mount.
 */
import {useCallback, useEffect, useState, useSyncExternalStore} from 'react';

const PREFIX = 'fern-selection:';
const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function storageKey(key: string): string {
  return PREFIX + key;
}

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  if (typeof window === 'undefined') return null;
  if (key === 'language') {
    const fromQuery = new URLSearchParams(window.location.search).get('language');
    if (fromQuery) return normalize(fromQuery);
  }
  try {
    return window.localStorage.getItem(storageKey(key));
  } catch {
    return null;
  }
}

export function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function setSelection(key: string, value: string): void {
  memory.set(key, value);
  try {
    window.localStorage.setItem(storageKey(key), value);
  } catch {
    // Private mode or storage disabled: the in-memory copy still syncs this page.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(PREFIX)) {
      memory.delete(e.key.slice(PREFIX.length));
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Returns the current choice for `key` (null before mount and when nothing was chosen) and a
 * setter. `key` null means "this group doesn't sync".
 */
export function useSyncedSelection(key: string | null): [string | null, (value: string) => void] {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const value = useSyncExternalStore(
    subscribe,
    () => (key && mounted ? read(key) : null),
    () => null,
  );
  const set = useCallback((v: string) => key && setSelection(key, v), [key]);
  return [value, set];
}
