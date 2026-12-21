/**
 * Area: platform. Owner: platform agent (see website/MIGRATION.md).
 *
 * llms-txt plugin + theme, search, analytics (GTM container from
 * fern/docs.yml), scripts (fern/js/signup-attribution.js port), clientModules,
 * sitemap options, and site-wide headTags.
 *
 * Foundation stub: sitemap defaults only; no analytics, search or llms-txt yet.
 */
import type {AreaConfig} from './types';

const platform: AreaConfig = {
  presetOverrides: {
    sitemap: {
      // Live sitemap has no trailing slashes; trailingSlash: false in the main config handles that.
      changefreq: null,
      priority: null,
    },
  },
  themes: [],
  plugins: [],
  scripts: [],
  clientModules: [],
  headTags: [],
};

export default platform;
