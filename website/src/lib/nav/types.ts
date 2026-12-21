/**
 * nav.json and sidebar customProps schema. Owned by content (it writes
 * website/generated/nav.json and website/generated/sidebars.js); style and
 * components read it. The prose version of this contract is in
 * website/MIGRATION.md; keep the two in step.
 */

/** A Font Awesome class string exactly as Fern writes it ("fa-regular fa-rocket"), or a site path to an SVG ("/img/icons/swml.svg"). */
export type IconRef = string;

export type Availability = 'stable' | 'beta' | 'generally-available' | 'in-development' | 'pre-release' | 'deprecated';

export interface NavVersion {
  /** Version id, e.g. "v4". Used in sidebar ids for non-default versions. */
  id: string;
  /** Label in the version dropdown, from Fern `display-name`. */
  displayName: string;
  /**
   * URL path prefix of this version, absolute and starting with /docs.
   * The default version has no version segment: "/docs/browser-sdk";
   * others do: "/docs/browser-sdk/v3".
   */
  slug: string;
  /** From Fern `availability`, if set. */
  availability?: Availability;
  /** Exactly one version per product is the default (Fern lists it first and serves it unversioned). */
  default: boolean;
  /** Where the version dropdown navigates: the first page of the version. */
  href: string;
  /** Header tabs of this version (versions can have different tabs). */
  tabs?: NavTab[];
  /** Sidebar id when this version has no tabs. */
  sidebarId?: string;
}

export interface NavTab {
  /** Tab key from the Fern yml `tabs:` map, e.g. "calling". */
  id: string;
  displayName: string;
  icon?: IconRef;
  /**
   * Link-only tab (Fern `href`): the tab navigates here and owns no sidebar.
   * Otherwise `href` is the tab's first page, which is where clicking the tab goes.
   */
  href: string;
  /** Sidebar shown while a page of this tab is active. Absent for link-only tabs. */
  sidebarId?: string;
  /** Fern `skip-slug`; informational (every doc carries an absolute slug). */
  skipSlug?: boolean;
  /** True when Fern gave the tab an `href` (a link to somewhere else). */
  isLink?: boolean;
  /**
   * Fern tab `variants` (e.g. Server SDKs reference: Python / TypeScript;
   * APIs Relay: Server / Client). Each variant has its own sidebar; the tab
   * then has no sidebarId of its own.
   */
  variants?: NavVariant[];
}

export interface NavVariant {
  /** Slugified Fern variant `title`: "python", "typescript", "server". */
  id: string;
  displayName: string;
  icon?: IconRef;
  /** Exactly one variant per tab is the default (Fern `default: true`, else the first). */
  default: boolean;
  /** First page of the variant. */
  href: string;
  sidebarId: string;
}

export interface NavProduct {
  /** Product id: the Fern product slug, with "home" for the "/" product. */
  id: string;
  displayName: string;
  /** URL path segment(s) after /docs, "" for home. */
  slug: string;
  icon?: IconRef;
  subtitle?: string;
  /** Landing URL for the product switcher, absolute and starting with /docs. */
  href: string;
  /** True for products hidden from the product switcher (Home). */
  hidden?: boolean;
  /** Present for versioned products. Tabs/sidebarId then live on each version. */
  versions?: NavVersion[];
  /** Header tabs of an unversioned product. */
  tabs?: NavTab[];
  /** Sidebar id of an unversioned product with no tabs. */
  sidebarId?: string;
}

export interface NavData {
  products: NavProduct[];
  /** Map of sidebar id -> where it sits, so a page can find its product/version/tab from its sidebar. */
  sidebars?: Record<string, {product: string; version?: string; tab?: string; variant?: string}>;
}

/**
 * customProps on sidebar items (doc, link, category) that style renders.
 * Everything is optional; absent means "Fern had nothing to say".
 */
export interface SidebarItemCustomProps {
  /** Fern `icon` on the nav entry. */
  icon?: IconRef;
  /** Fern `availability` badge on a page/section. */
  availability?: Availability;
  /** Fern `hidden: true`: page is built and routable but not shown in the sidebar. */
  hidden?: boolean;
  /** HTTP method badge for API reference items: "get", "post", ... */
  method?: string;
  /** Which Fern nav node produced the item. */
  fernKind?: 'page' | 'link' | 'section' | 'folder' | 'api' | 'changelog';
  /** For fernKind 'api': the Fern `api-name` (matches website/generated/api-sidebars/<apiName>.json). */
  apiName?: string;
  /** Sections and folders: the nav slug path with every slug kept (skip-slug ignored), starting
   * with /docs. Fern names the section's llms.txt index after it. */
  fernPath?: string;
}
