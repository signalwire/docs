/**
 * Descriptions in the OpenAPI specs, completed before the pages are generated.
 *
 * openapi-docs replaces each `$ref` with the type it names. Where a field has a description of its own,
 * the type's is dropped, though it often says what the values mean.
 */

/** After a full stop that ends a sentence (not "vs. machine"), or a colon before a list. */
const SENTENCE_END = /(?<=[.!?])(?<!\b(?:e\.g|i\.e|vs)\.)\s+(?=[^\p{Ll}])|(?<=:)\s*\n(?=\s*[-*|])/u;

/** A line that can't be folded into the paragraph before it. */
export const BLOCK_LINE = /^\s*(?:[-*+]\s|\d+[.)]\s|\||#{1,6}\s|```|~~~|>)/;

/** Letters and digits only, to tell whether a text was said already. Link targets don't count. */
const spoken = (text) => text.replace(/\]\([^)\s]*\)/g, ']').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/**
 * What a type's description adds to `said`. The first sentence only names the type ("The status of a
 * room."), so it adds nothing.
 * @param {string | undefined} description
 * @param {string} said
 * @returns {string}
 */
export function unsaid(description, said) {
  const text = (description ?? '').trim();
  const sentences = text.split(SENTENCE_END);
  const known = spoken(said);
  const fresh = sentences.slice(1).filter((s) => !known.includes(spoken(s)));
  if (!fresh.length) return '';
  // A description with a list or a table stays whole.
  return text.split('\n').some((line) => BLOCK_LINE.test(line)) ? text : fresh.join(' ');
}

/** `description`, then what `other` adds to it as a paragraph. */
export const withUnsaid = (description, other) => [description, unsaid(other, description)].filter(Boolean).join('\n\n');

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  Object.values(node).forEach((value) => walk(value, visit));
}

/** Adds to each described `$ref` (or `allOf` of one) what the type's own description says besides. */
export function shareTypeDescriptions(spec) {
  const {schemas = {}} = spec.components ?? {};
  const about = (node) => {
    const text = typeof node?.$ref === 'string' && schemas[node.$ref.replace('#/components/schemas/', '')]?.description;
    return typeof text === 'string' ? text : undefined;
  };
  walk(spec, (node) => {
    // A property can itself be named "description".
    if (typeof node.description !== 'string') return;
    for (const type of [node, ...(Array.isArray(node.allOf) ? node.allOf : [])]) {
      node.description = withUnsaid(node.description, about(type));
    }
  });
}

/**
 * Links written for the old API explorer: `#tag/<tag>/webhook/<key>` becomes the webhook's page, and
 * `#schema/<name>`, which has no page, its text.
 */
export function fixExplorerLinks(spec) {
  const page = (key) => Object.values(spec.webhooks?.[key] ?? {})[0]?.['x-sw-slug'];
  walk(spec, (node) => {
    if (typeof node.description !== 'string') return;
    node.description = node.description
      .replace(/\[([^\]]+)\]\(#schema\/[^)]*\)/g, '$1')
      .replace(/\(#tag\/[^)/]+\/webhook\/(\w+)\)/g, (link, key) => (page(key) ? `(/docs${page(key)})` : link));
  });
}
