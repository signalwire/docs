/** Where a page is in config/nav.ts, and the first page of what the menus list. */
import {useLocation} from '@docusaurus/router';
import {useActiveDocContext, useActivePlugin, useAllDocsData, type GlobalVersion} from '@docusaurus/plugin-content-docs/client';
import {PRODUCTS} from '@site/config/nav';
import type {NavProduct, NavTab, NavVariant} from './types';

export interface NavLocation {
  product: NavProduct;
  /** All versions of a versioned product, and the one of this page. */
  versions: GlobalVersion[];
  version?: GlobalVersion;
  tabs: NavTab[];
  tab?: NavTab;
  variant?: NavVariant;
}

const tabsOf = (product: NavProduct, version?: GlobalVersion): NavTab[] =>
  (version && product.versions?.[version.name]?.tabs) ?? product.tabs ?? [];

const sidebarsOf = (tab: NavTab): (string | undefined)[] => tab.variants?.map((v) => v.sidebar) ?? [tab.sidebar];

/** The docs instance of a product. */
function useInstanceOf() {
  const instances = useAllDocsData();
  return (product: NavProduct) => (product.path in instances ? product.path : 'default');
}

/**
 * By the sidebar of the page's doc. A page without one (the changelog, search) belongs to the product
 * with the longest matching path, and its first tab.
 */
export function useNavLocation(): NavLocation {
  const instances = useAllDocsData();
  const instanceOf = useInstanceOf();
  const instance = useActivePlugin()?.pluginId;
  const {activeVersion, activeDoc} = useActiveDocContext(instance);
  const {pathname} = useLocation();
  const sidebar = activeDoc?.sidebar;

  const versionOf = (product: NavProduct) => (product.versions ? activeVersion : undefined);
  const bySidebar = PRODUCTS.find(
    (p) => sidebar && instanceOf(p) === instance && (p.sidebar === sidebar || tabsOf(p, versionOf(p)).some((tab) => sidebarsOf(tab).includes(sidebar))),
  );
  const byPath = () =>
    PRODUCTS.filter((p) => `${pathname}/`.startsWith(p.path ? `/docs/${p.path}/` : '/docs')).sort((a, b) => b.path.length - a.path.length)[0]!;
  const product = bySidebar ?? byPath();
  const version = versionOf(product);
  const tabs = tabsOf(product, version);
  const tab = tabs.find((t) => sidebar && sidebarsOf(t).includes(sidebar)) ?? tabs.find((t) => !t.to);
  return {
    product,
    versions: product.versions ? instances[instanceOf(product)]!.versions : [],
    version,
    tabs,
    tab,
    variant: tab?.variants?.find((v) => v.sidebar === sidebar),
  };
}

/** Links to the first page of a sidebar, tab, product or version. */
export function useNavLinks() {
  const instances = useAllDocsData();
  const instanceOf = useInstanceOf();
  const toSidebar = (product: NavProduct, sidebar: string, version?: GlobalVersion): string => {
    const {versions} = instances[instanceOf(product)]!;
    return (version ?? versions.find((v) => v.isLast)!).sidebars![sidebar]!.link!.path;
  };
  const toTab = (product: NavProduct, tab: NavTab, version?: GlobalVersion): string =>
    tab.to ?? toSidebar(product, sidebarsOf(tab)[0]!, version);
  const toProduct = (product: NavProduct, version?: GlobalVersion): string => {
    const tabs = tabsOf(product, version ?? instances[instanceOf(product)]!.versions.find((v) => v.isLast));
    return product.sidebar ? toSidebar(product, product.sidebar) : toTab(product, tabs.find((tab) => !tab.to)!, version);
  };
  return {toSidebar, toTab, toProduct};
}
