/**
 * Spec data for the spec components, loaded on demand.
 *
 * Each API's spec is one JSON module written by src/plugins/spec-data. A component asks for it
 * with React's `use()` inside a <Suspense> boundary.
 *
 * On the server the specs start loading when the bundle loads, long before the first page
 * renders, and each promise records its result (`status` / `value`, the fields React reads).
 * `use()` then returns at once instead of suspending. That matters: React streams a large
 * boundary that suspended as a placeholder plus out-of-place content swapped in by a script,
 * which the Markdown export and non-JS readers would see as empty.
 *
 * In the browser the first use suspends while the module downloads; during hydration React keeps
 * the server HTML in place meanwhile, so nothing flickers.
 */
import {use} from 'react';
import {SpecIndex} from '../../../lib/spec/specIndex';
import {API_ORDER} from '../../../lib/spec/snippets';
import type {SpecData} from '../../../plugins/spec-data';

const loaders: Record<string, () => Promise<{default: SpecData}>> = {
  'signalwire-rest': () => import('@generated/signalwire-spec-data/default/signalwire-rest.json'),
  compatibility: () => import('@generated/signalwire-spec-data/default/compatibility.json'),
};

const indexes = new Map<string, Promise<SpecIndex | null>>();

function loadIndex(name: string): Promise<SpecIndex | null> {
  let pending = indexes.get(name);
  if (!pending) {
    const load = loaders[name];
    const promise = load
      ? load().then(({default: data}) => (data ? new SpecIndex([data], data.referenceUrls) : null))
      : Promise.resolve(null);
    // The fields React's use() reads to return a settled promise's result without suspending.
    Object.assign(promise, {status: 'pending'});
    promise.then(
      (value) => Object.assign(promise, {status: 'fulfilled', value}),
      (reason) => Object.assign(promise, {status: 'rejected', reason}),
    );
    pending = promise;
    indexes.set(name, pending);
  }
  return pending;
}

if (typeof window === 'undefined') API_ORDER.forEach(loadIndex);

/**
 * Runs `find` against each API in Fern's order (or only `api`) and returns the first hit with
 * the index it came from. Suspends while a spec loads; a later API loads only when needed.
 */
export function useSpecLookup<T>(api: string | undefined, find: (index: SpecIndex) => T | null): {hit: T; index: SpecIndex} | null {
  for (const name of api ? [api] : API_ORDER) {
    const index = use(loadIndex(name));
    if (!index) continue;
    const hit = find(index);
    if (hit) return {hit, index};
  }
  return null;
}
