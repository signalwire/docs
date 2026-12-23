/**
 * Search: docusaurus-theme-search-typesense against SignalWire's Typesense server,
 * the one the legacy docs and the FreeSWITCH docs use.
 *
 * The API key is public: it can only search the collection below, and it ships to every
 * browser. Never put an admin or indexing key here.
 *
 * The index comes from website/deploy/search/ (scraper config and scrape.py). The
 * search parameters here depend on fields that only exist there (`page`,
 * `hierarchy_radio.*`, `breadcrumb`), so change the two together.
 */
const SERVER = {host: 'typesense.signalwire.cloud', port: 443, protocol: 'https'};
const SEARCH_ONLY_KEY = '3BGfXh8sbHygzha5XXFhFYAbW8Qw5vpT';
/** Same name as `index_name` in deploy/search/typesense-scraper.json. */
const COLLECTION = 'signalwire-docs';

/**
 * Searched fields and their weights (Typesense allows 0 to 15). `hierarchy_radio.lvlN` is
 * only set on the record of that heading itself, so a page titled "record_call" beats the
 * hundred paragraphs under it. `hierarchy.lvlN` lets the other words of a query match the
 * page or section around a record.
 */
const FIELDS: Record<string, number> = {
  'hierarchy_radio.lvl1': 15,
  'hierarchy_radio.lvl2': 12,
  'hierarchy_radio.lvl3': 11,
  'hierarchy_radio.lvl4': 10,
  'hierarchy_radio.lvl5': 9,
  'hierarchy_radio.lvl6': 8,
  'hierarchy.lvl1': 7,
  'hierarchy.lvl2': 6,
  'hierarchy.lvl3': 5,
  'hierarchy.lvl4': 4,
  'hierarchy.lvl5': 3,
  'hierarchy.lvl6': 3,
  content: 4,
  breadcrumb: 5,
  tags: 5,
  'hierarchy.lvl0': 5,
};

const HIERARCHY = [0, 1, 2, 3, 4, 5, 6].map((level) => `hierarchy.lvl${level}`);

const searchParameters = {
  query_by: Object.keys(FIELDS).join(','),
  query_by_weights: Object.values(FIELDS).join(','),
  // Rank by the best field that matched, not by how many fields did.
  text_match_type: 'max_weight',
  // Results that match about equally well are ordered by the page rank in the scraper
  // config, then by heading level. The theme's default ignores the text match completely.
  // src/theme/SearchBar puts the reader's SDK language or version between the two.
  sort_by: '_text_match(buckets: 20):desc,item_priority:desc',
  // One result per page. `page` is a hash from scrape.py; grouping by URL is far slower.
  group_by: 'page',
  group_limit: 3,
  // "how do I forward a call": with few hits, drop words from the left and try again.
  drop_tokens_threshold: 5,
  drop_tokens_mode: 'left_to_right',
  typo_tokens_threshold: 5,
  include_fields: [...HIERARCHY, 'content', 'anchor', 'url', 'type', 'id', 'breadcrumb', 'tags'].join(','),
};

export const TYPESENSE_THEME = 'docusaurus-theme-search-typesense';

/** themeConfig.typesense. */
export const typesense = {
  typesenseCollectionName: COLLECTION,
  typesenseServerConfig: {nodes: [SERVER], apiKey: SEARCH_ONLY_KEY},
  typesenseSearchParameters: searchParameters,
  // Filters on the `language` and `docusaurus_tag` metadata every page carries. The
  // Browser SDK versions are folders, not Docusaurus versions, so they all share one
  // docusaurus_tag; the scraper config tags and ranks them instead.
  contextualSearch: true,
  // Lives at /docs/search. No live Fern URL uses that path.
  searchPagePath: '/search',
};
