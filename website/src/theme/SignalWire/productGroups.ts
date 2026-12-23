/**
 * Column grouping of the product switcher, from fern/styles.css
 * ("PRODUCT SELECTOR STYLING"): three labelled columns, Home hidden, and the
 * Compatibility API as a text link under a separator.
 *
 * Products in nav.json that no group names are appended to the last column,
 * so a new product still shows up before this list is updated.
 */
export interface ProductGroup {
  label: string;
  /** Fern draws the first label in the primary text color, the rest muted. */
  primary?: boolean;
  productIds: string[];
}

export const PRODUCT_GROUPS: ProductGroup[] = [
  {label: 'Explore SignalWire', primary: true, productIds: ['platform', 'call-flow-builder']},
  {label: 'SDKs', productIds: ['server-sdks', 'browser-sdk']},
  {label: 'APIs', productIds: ['apis', 'swml']},
];

/** Rendered as a footer link instead of a card. */
export const PRODUCT_FOOTER_LINK = {
  productId: 'compatibility-api',
  text: 'Migrating from Twilio™? See Compatibility API →',
};
