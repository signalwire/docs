/**
 * Area: style. Owner: style agent (see website/MIGRATION.md).
 *
 * themeConfig pieces (colorMode, navbar, footer, prism, metadata, docs
 * sidebar options), stylesheets, the preset theme's customCss list, and font
 * preloads (headTags).
 *
 * Foundation stub: neutral values so the site builds. The style agent replaces
 * these with the Fern look (fern/docs.yml colors, logo, navbar-links, fonts).
 */
import type {AreaConfig} from './types';

const style: AreaConfig = {
  presetOverrides: {
    theme: {
      customCss: [require.resolve('../src/css/custom.css')],
    },
  },
  themeConfig: {
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'SignalWire Docs',
      items: [],
    },
    docs: {
      sidebar: {
        hideable: false,
        autoCollapseCategories: false,
      },
    },
  },
  stylesheets: [],
  headTags: [],
};

export default style;
