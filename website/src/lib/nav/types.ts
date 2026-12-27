export type Availability = 'stable' | 'generally-available' | 'in-development' | 'pre-release' | 'deprecated' | 'beta';

/**
 * Font Awesome classes ("fa-regular fa-rocket", "brands fa-python"), or the path of an image in static/
 * ("/assets/icons/swml.svg"). src/components/fern/Icon draws both.
 */
export type IconRef = string;

/** A language or side of a tab, picked at the top of the sidebar. */
export interface NavVariant {
  label: string;
  icon?: IconRef;
  sidebar: string;
}

/** Has one of `sidebar`, `variants` (the first is the default) and `to` (a page of another product). */
export interface NavTab {
  label: string;
  icon?: IconRef;
  sidebar?: string;
  variants?: NavVariant[];
  to?: string;
}

/** An entry of config/nav.ts. */
export interface NavProduct {
  label: string;
  /** After /docs/. The docs instance of that id, if there is one, has its pages. */
  path: string;
  icon?: IconRef;
  subtitle?: string;
  /** Column of the product switcher. A product without `menu` and `menuFooter` isn't in it. */
  menu?: string;
  /** Text of its link below the columns. */
  menuFooter?: string;
  /** For a product without tabs. */
  sidebar?: string;
  tabs?: NavTab[];
  /** Tabs by the name of the docs version. */
  versions?: Record<string, {availability?: Availability; tabs: NavTab[]}>;
}

/** What `sidebar_custom_props` and `customProps` in sidebars may hold. */
export interface SidebarItemCustomProps {
  icon?: IconRef;
  availability?: Availability;
  /** HTTP method of an API page. */
  method?: string;
}
