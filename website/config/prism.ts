import type * as Preset from '@docusaurus/preset-classic';
import type {PrismTheme} from 'prism-react-renderer';

// Prism: Fern renders code with Shiki "min-light" and "material-theme-darker"
// (comments #8a8a8a italic). These are the same token colors in Prism terms.
// The block background comes from CSS (--grayscale-surface), so both themes
// leave it to the stylesheet.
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

/** themeConfig.prism. */
export const prism: Preset.ThemeConfig['prism'] = {
  theme: swMinLight,
  darkTheme: swMaterialDarker,
  // prettier-ignore
  additionalLanguages: [
    'bash', 'json', 'ruby', 'csharp', 'java', 'php', 'perl', 'docker', 'http', 'makefile',
    'apacheconf', 'nginx', 'powershell', 'ini', 'toml', 'groovy', 'regex', 'ignore', 'diff', 'sql',
  ],
};
