/**
 * Page-unique element ids, the way Fern assigns them: the second field called `status` on a page
 * is `status-1`, as github-slugger does for headings.
 *
 * DocItem/Content wraps each doc in <PageIdsProvider>, seeded with the page's heading ids (fixed
 * when the MDX compiles), so a field never takes a heading's id. Components then claim ids in
 * render order, which is document order on the server and in the browser alike. Each component
 * keeps the id it claimed (keyed by useId), so re-renders don't claim again.
 *
 * Namespaces keep counters apart: Fern numbers accordions among themselves (`properties-1` is the
 * second "Properties" accordion even when a "Properties" heading exists).
 */
import React, {createContext, useContext, useId, useMemo, type ReactNode} from 'react';

class PageIds {
  private taken = new Map<string, Set<string>>();
  private claimed = new Map<string, string>();

  constructor(private seed: string[]) {}

  private set(ns: string): Set<string> {
    let s = this.taken.get(ns);
    if (!s) {
      s = new Set(ns === 'field' ? this.seed : []);
      this.taken.set(ns, s);
    }
    return s;
  }

  claim(ns: string, key: string, id: string): string {
    const k = `${ns}\0${key}`;
    const prior = this.claimed.get(k);
    if (prior) return prior;
    const taken = this.set(ns);
    let result = id;
    for (let n = 1; taken.has(result); n++) result = `${id}-${n}`;
    taken.add(result);
    this.claimed.set(k, result);
    return result;
  }
}

const Ctx = createContext<PageIds | null>(null);

export function PageIdsProvider({headingIds, children}: {headingIds: string[]; children?: ReactNode}) {
  // One registry per page: a new doc remounts the content, and the seed changes with it.
  const ids = useMemo(() => new PageIds(headingIds), [headingIds]);
  return <Ctx.Provider value={ids}>{children}</Ctx.Provider>;
}

/** `id`, made unique on the page within `ns`. Outside a doc (no provider) returns `id` as is. */
export function usePageId(ns: 'field' | 'accordion', id: string | undefined): string | undefined {
  const ids = useContext(Ctx);
  const key = useId();
  if (!id || !ids) return id;
  return ids.claim(ns, key, id);
}
