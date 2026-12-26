/**
 * The look: stylesheets (src/css), the navbar, color mode, and the code block colors.
 */
import type {PrismTheme} from 'prism-react-renderer';
import type {AreaConfig} from './types';

// ---------------------------------------------------------------------------
// Stylesheets, in cascade order. Infima and the theme CSS sit in cascade
// layers (future.v4), so every unlayered rule here wins over them.
// ---------------------------------------------------------------------------
const CSS_ORDER = [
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

// ---------------------------------------------------------------------------
// Prism: Fern renders code with Shiki "min-light" and "material-theme-darker"
// (comments #8a8a8a italic). These are the same token colors in Prism terms.
// The block background comes from CSS (--grayscale-surface), so both themes
// leave it to the stylesheet.
// ---------------------------------------------------------------------------
const swMinLight: PrismTheme = {
  plain: {color: '#24292e', backgroundColor: 'var(--grayscale-surface)'},
  styles: [
    {types: ['comment', 'prolog', 'doctype', 'cdata'], style: {color: '#c2c3c5'}},
    {types: ['punctuation'], style: {color: '#212121'}},
    {types: ['keyword', 'atrule', 'important', 'selector', 'operator'], style: {color: '#d32f2f'}},
    {types: ['string', 'char', 'attr-value', 'regex', 'inserted', 'url'], style: {color: '#22863a'}},
    {types: ['function', 'class-name', 'builtin'], style: {color: '#6f42c1'}},
    {types: ['number', 'boolean', 'constant', 'symbol', 'variable'], style: {color: '#1976d2'}},
    {types: ['tag', 'property', 'attr-name', 'key'], style: {color: '#1976d2'}},
    {types: ['deleted'], style: {color: '#d32f2f'}},
    {types: ['italic'], style: {fontStyle: 'italic'}},
    {types: ['bold'], style: {fontWeight: 'bold'}},
  ],
};

const swMaterialDarker: PrismTheme = {
  plain: {color: '#eeffff', backgroundColor: 'var(--grayscale-surface)'},
  styles: [
    {types: ['comment', 'prolog', 'doctype', 'cdata'], style: {color: '#8a8a8a', fontStyle: 'italic'}},
    {types: ['punctuation', 'operator'], style: {color: '#89ddff'}},
    {types: ['keyword', 'atrule', 'important', 'selector'], style: {color: '#c792ea'}},
    {types: ['string', 'char', 'attr-value', 'regex', 'inserted', 'url'], style: {color: '#c3e88d'}},
    {types: ['function', 'builtin'], style: {color: '#82aaff'}},
    {types: ['number', 'boolean', 'constant', 'symbol'], style: {color: '#f78c6c'}},
    {types: ['tag', 'property', 'key', 'deleted'], style: {color: '#f07178'}},
    {types: ['attr-name'], style: {color: '#c792ea'}},
    {types: ['class-name'], style: {color: '#ffcb6b'}},
    {types: ['variable'], style: {color: '#eeffff'}},
    {types: ['italic'], style: {fontStyle: 'italic'}},
    {types: ['bold'], style: {fontWeight: 'bold'}},
  ],
};

const style: AreaConfig = {
  presetOverrides: {
    theme: {
      customCss: CSS_ORDER.map((name) => require.resolve(`../src/css/${name}.css`)),
    },
  },
  themeConfig: {
    colorMode: {
      defaultMode: 'light',
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'SignalWire Docs',
      logo: {src: 'assets/logo-no-text.svg'},
      items: [
        {type: 'custom-productSwitcher', position: 'left'},
        {type: 'custom-versionDropdown', position: 'left'},
        {type: 'search', position: 'left', className: 'sw-navbar__search'},
        // `html`, not `label`: Docusaurus adds an external-link icon to labels.
        {html: 'llms.txt', href: 'pathname:///docs/llms.txt', position: 'right', target: '_self', className: 'sw-navbar-btn'},
        {label: 'Changelog', to: '/platform/changelog', position: 'right', className: 'sw-navbar-btn'},
        {html: 'Log in', href: 'https://signalwire.com/signin', position: 'right', target: '_self', className: 'sw-navbar-btn'},
        {
          // `cta` names this button in the signup attribution payload.
          html: 'Sign up',
          href: 'https://signalwire.com/signup?cta=docs-navbar',
          position: 'right',
          target: '_self',
          className: 'sw-navbar-btn sw-navbar-btn--outlined',
        },
        {
          type: 'dropdown',
          label: 'Support',
          position: 'right',
          className: 'sw-navbar-btn',
          items: [
            {html: 'Create a ticket', href: 'https://signalwire.zohodesk.com/portal/en/newticket'},
            {html: 'My tickets', href: 'https://signalwire.zohodesk.com/portal/en/myarea'},
            {html: 'Status', href: 'https://status.signalwire.com/'},
          ],
        },
      ],
    },
    prism: {
      theme: swMinLight,
      darkTheme: swMaterialDarker,
      additionalLanguages: [
        'bash',
        'json',
        'ruby',
        'csharp',
        'java',
        'php',
        'perl',
        'docker',
        'http',
        'makefile',
        'apacheconf',
        'nginx',
        'powershell',
        'ini',
        'toml',
        'groovy',
        'regex',
        'ignore',
        'diff',
        'sql',
      ],
    },
  },
  // Outside themeConfig.metadata, which keeps only one tag per name.
  headTags: [
    {tagName: 'meta', attributes: {name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)'}},
    {tagName: 'meta', attributes: {name: 'theme-color', content: '#0e0e18', media: '(prefers-color-scheme: dark)'}},
  ],
};

export default style;
