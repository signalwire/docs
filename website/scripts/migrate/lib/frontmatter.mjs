/**
 * Fern frontmatter -> Docusaurus frontmatter (MIGRATION.md, "Frontmatter").
 */
import YAML from 'yaml';

/** Keys Fern uses that have no Docusaurus meaning and no reader: dropped (see notes/content.md). */
const DROPPED = new Set(['x-custom', 'excerpt', 'author', 'coauthor', 'canonical-url']);

/** Output key order, for stable, readable files. */
const ORDER = [
  'title',
  'sidebar_label',
  'slug',
  'description',
  'subtitle',
  'keywords',
  'availability',
  'hide_title',
  'hide_table_of_contents',
  'toc_max_heading_level',
  'layout',
  'headline',
  'noindex',
  'unlisted',
  'sidebar_position',
  'tags',
  'date',
  'fern_id',
  'fern_source',
];

/**
 * @param {object} fm  parsed Fern frontmatter
 * @param {{slug?: string, source: string, warn: Function}} ctx
 * @returns {{data: object, head: string[]}} Docusaurus frontmatter and <head> children for the body
 */
export function mapFrontmatter(fm, {slug, source, warn}) {
  const data = {};
  const head = [];
  for (const [key, value] of Object.entries(fm)) {
    switch (key) {
      case 'title':
      case 'description':
      case 'subtitle':
      case 'layout':
      case 'hide_title':
      case 'unlisted':
      case 'availability':
      case 'tags':
        data[key] = value;
        break;
      case 'slug':
        break; // replaced by the resolved absolute slug
      case 'sidebar-title':
        data.sidebar_label = String(value);
        break;
      case 'keywords':
        data.keywords = Array.isArray(value)
          ? value.map(String)
          : String(value)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
        break;
      case 'hide-toc':
        if (value === true) data.hide_table_of_contents = true;
        break;
      case 'max-toc-depth':
      case 'toc_max_heading_level': {
        const n = Math.min(6, Math.max(2, Number(value)));
        if (Number.isFinite(n)) data.toc_max_heading_level = n;
        break;
      }
      case 'position':
        data.sidebar_position = value;
        break;
      case 'id':
        data.fern_id = String(value);
        break;
      case 'noindex':
        if (value === true) {
          data.noindex = true;
          head.push('<meta name="robots" content="noindex" />');
        }
        break;
      case 'hidden':
        break; // goes to the sidebar item's customProps (nav.mjs)
      case 'headline':
        // Fern renders `headline` as the HTML <title> ("<headline> | SignalWire"), keeping
        // `title` for the H1 and the sidebar. Docusaurus: keep the key, and override <title>.
        data.headline = String(value);
        head.push(`<title>${escapeHtml(String(value))} | SignalWire Docs</title>`);
        break;
      default:
        if (DROPPED.has(key) || key.startsWith('og:')) break;
        warn('frontmatter', `${source}: unknown frontmatter key "${key}" kept as-is`);
        data[key] = value;
    }
  }
  if (slug !== undefined) data.slug = slug;
  data.fern_source = source;
  return {data: orderKeys(data), head};
}

export function orderKeys(data) {
  const out = {};
  for (const k of ORDER) if (k in data) out[k] = data[k];
  for (const k of Object.keys(data)) if (!(k in out)) out[k] = data[k];
  return out;
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function stringifyFrontmatter(data) {
  const yaml = YAML.stringify(data, {lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN'});
  return `---\n${yaml}---\n`;
}
