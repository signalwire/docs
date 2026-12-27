/** Fern front matter as Docusaurus front matter. */
import YAML from 'yaml';

/** Without a reader on the site. `position` and `hidden` are in the sidebar (native.mjs). */
const DROPPED = new Set(['x-custom', 'excerpt', 'author', 'coauthor', 'canonical-url', 'id', 'slug', 'sidebar-title', 'position', 'hidden']);

const COPIED = new Set(['title', 'description', 'subtitle', 'layout', 'hide_title', 'availability', 'tags']);

/** Output order. */
const ORDER = ['title', 'sidebar_label', 'slug', 'description', 'subtitle', 'keywords', 'availability', 'icon'];

/**
 * @param {object} fm  parsed Fern front matter
 * @param {object} [page]  what the page needs to be at its URL and in its sidebar (native.mjs)
 * @returns {{data: object, head: string[]}} front matter, and tags for a <head> in the body
 */
export function mapFrontmatter(fm, page = {}) {
  const data = {};
  const head = [];
  for (const [key, value] of Object.entries(fm)) {
    if (COPIED.has(key)) data[key] = value;
    else if (key === 'keywords') data.keywords = (Array.isArray(value) ? value : String(value).split(',')).map((k) => String(k).trim()).filter(Boolean);
    else if (key === 'hide-toc') data.hide_table_of_contents = value;
    else if (key === 'max-toc-depth' || key === 'toc_max_heading_level') {
      if (value !== 3) data.toc_max_heading_level = value;
    } else if (key === 'noindex' && value) {
      data.noindex = true;
      head.push('<meta name="robots" content="noindex" />');
    } else if (key === 'headline') {
      // Fern's HTML <title>. `title` stays the heading and the sidebar label.
      head.push(`<title>${value.replace(/&/g, '&amp;').replace(/</g, '&lt;')} | SignalWire Docs</title>`);
    } else if (key === 'unlisted') {
      if (value) data.unlisted = true;
    } else if (!DROPPED.has(key) && !key.startsWith('og:')) throw new Error(`unknown front matter key "${key}"`);
  }
  if (page.label && page.label !== page.title) data.sidebar_label = page.label;
  if (page.slug) data.slug = page.slug;
  if (page.icon) data.icon = page.icon;
  if (page.position) data.sidebar_position = page.position;
  if (page.hidden) data.displayed_sidebar = page.sidebar;
  return {data: Object.fromEntries([...ORDER.filter((k) => k in data), ...Object.keys(data).filter((k) => !ORDER.includes(k))].map((k) => [k, data[k]])), head};
}

export function stringifyFrontmatter(data) {
  if (!Object.keys(data).length) return '';
  return `---\n${YAML.stringify(data, {lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN'})}---\n\n`;
}
