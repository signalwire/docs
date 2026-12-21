/**
 * Read nav.json (exposed as global data by the 'signalwire-nav' plugin in
 * website/config/content.ts). Owned by content; consumed by style.
 */
import {usePluginData} from '@docusaurus/useGlobalData';
import type {NavData, NavProduct, NavTab, NavVariant, NavVersion} from './types';

export const NAV_PLUGIN_NAME = 'signalwire-nav';

export function useNav(): NavData {
  return usePluginData(NAV_PLUGIN_NAME) as NavData;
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
