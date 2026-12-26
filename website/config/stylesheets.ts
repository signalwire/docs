/**
 * The site's stylesheets, in cascade order. Infima and the theme CSS sit in cascade layers
 * (`future.v4`), so every rule here wins over them.
 */
const FILES = [
  'fonts', // @font-face (Lexend, Instrument Sans, JetBrains Mono + metric fallbacks)
  'tokens', // Fern/brand color tokens and the Infima variable mapping
  'base', // html/body, headings, scrollbars, ported fern/styles.css utilities
  'layout', // sidebar | 640px article | TOC columns
  'navbar', // header row, selectors, header tabs, mobile panel
  'sidebar', // sidebar sections, folders, links, variant switcher
  'content', // prose, tables, page header, badges, toolbar, TOC, prev/next
  'code', // code blocks and tabs
  'fern-components', // Fern component class names (callouts, cards, steps, ...)
  'landing', // the homepage (`.lp-*`), ported from fern/styles.css
];

export const customCss = FILES.map((name) => require.resolve(`../src/css/${name}.css`));
