/**
 * Where the current page sits in nav.json: its product, version, header tab and variant.
 *
 * The active doc's sidebar id gives the exact answer through `nav.sidebars`. Pages without a
 * sidebar (the changelog) go by URL: the product with the longest matching slug, its version
 * with the longest matching slug (else the default version), and the tab whose href shares the
 * longest path prefix with the page (else the first tab that is not a link).
 */
import {useMemo} from 'react';
import {useLocation} from '@docusaurus/router';
import {usePluginData} from '@docusaurus/useGlobalData';
import {useActiveDocContext, useActivePlugin} from '@docusaurus/plugin-content-docs/client';
import type {NavData, NavProduct, NavTab, NavVariant, NavVersion} from './types';

/** nav.json, published by the 'signalwire-nav' plugin (config/content.ts). */
export function useNavData(): NavData {
  return usePluginData('signalwire-nav') as NavData;
}

export interface NavLocation {
  product?: NavProduct;
  version?: NavVersion;
  tab?: NavTab;
  variant?: NavVariant;
}

/** Resolve product/version/tab for a sidebar id using nav.sidebars. */
export function locateSidebar(nav: NavData, sidebarId: string | undefined): NavLocation {
  if (!sidebarId || !nav.sidebars?.[sidebarId]) return {};
  const where = nav.sidebars[sidebarId];
  const product = nav.products.find((p) => p.id === where.product);
  const version = product?.versions?.find((v) => v.id === where.version);
  const tabs = version?.tabs ?? product?.tabs ?? [];
  const tab = tabs.find((t) => t.id === where.tab);
  const variant = tab?.variants?.find((v) => v.id === where.variant);
  return {product, version, tab, variant};
}

/** Sidebar id of the active doc, on any page (undefined outside docs). */
function useActiveSidebarId(): string | undefined {
  const plugin = useActivePlugin({failfast: false});
  const context = useActiveDocContext(plugin?.pluginId);
  return plugin ? context.activeDoc?.sidebar : undefined;
}

const trimSlash = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

function isUnder(pathname: string, prefix: string): boolean {
  const a = trimSlash(pathname);
  const b = trimSlash(prefix);
  return a === b || a.startsWith(b === '/' ? '/' : `${b}/`);
}

function commonSegments(a: string, b: string): number {
  const x = trimSlash(a).split('/');
  const y = trimSlash(b).split('/');
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  return n;
}

export function productTabs(product?: NavProduct, version?: NavVersion): NavTab[] {
  return version?.tabs ?? product?.tabs ?? [];
}

function defaultVersion(product?: NavProduct): NavVersion | undefined {
  return product?.versions?.find((v) => v.default) ?? product?.versions?.[0];
}

function locateByUrl(nav: NavData, pathname: string): NavLocation {
  const productPath = (p: NavProduct) => (p.slug ? `/docs/${p.slug}` : '/docs');
  const product = [...nav.products]
    .filter((p) => isUnder(pathname, productPath(p)))
    .sort((a, b) => productPath(b).length - productPath(a).length)[0];
  if (!product) return {};
  const version =
    [...(product.versions ?? [])]
      .filter((v) => isUnder(pathname, v.slug))
      .sort((a, b) => b.slug.length - a.slug.length)[0] ?? defaultVersion(product);
  const tabs = productTabs(product, version).filter((t) => !t.isLink);
  let tab: NavTab | undefined;
  let best = 0;
  for (const candidate of tabs) {
    const hrefs = [candidate.href, ...(candidate.variants ?? []).map((v) => v.href)];
    for (const href of hrefs) {
      // A shared prefix only counts past the product (and version) segments.
      const score = commonSegments(pathname, href);
      if (score > best) {
        best = score;
        tab = candidate;
      }
    }
  }
  const floor = trimSlash(version?.slug ?? productPath(product)).split('/').length;
  if (!tab || best <= floor) tab = tabs[0];
  return {product, version, tab};
}

export function useNavLocation(): NavLocation & {nav: NavData} {
  const nav = useNavData();
  const sidebarId = useActiveSidebarId();
  const {pathname} = useLocation();
  return useMemo(() => {
    const fromSidebar = locateSidebar(nav, sidebarId);
    if (fromSidebar.product) return {...fromSidebar, nav};
    return {...locateByUrl(nav, pathname), nav};
  }, [nav, sidebarId, pathname]);
}
