/** Converts one MDX file: front matter, snippet imports, body. */
import {readText, repoRel, splitFrontmatter} from './util.mjs';
import {convertBody} from './mdx.mjs';
import {mapFrontmatter, stringifyFrontmatter} from './frontmatter.mjs';

/** website/docs/_snippets is outside every docs instance, so its files are partials, not pages. */
export const SNIPPETS_DIR = 'docs/_snippets';

/**
 * @param {string} source
 * @param {{links: import('./links.mjs').LinkResolver, page?: object, isPartial: boolean}} options
 * @returns {{text: string, snippets: string[]}} the file, and the snippets it imports
 */
export function convertFile(source, {links, page, isPartial}) {
  const {data: fm, body: fernBody} = splitFrontmatter(readText(source));
  const file = repoRel(source);
  const {body, snippets} = convertBody(fernBody, {file, resolveLink: (url) => links.resolve(url, file)});
  const {data, head} = mapFrontmatter(fm, page);
  const [, own = '', rest] = /^\s*((?:import\s[^\n]*\n)*)\n*([\s\S]*)$/.exec(body);
  const imports = own + snippets.map(({name, src}) => `import ${name} from '@site/${SNIPPETS_DIR}/${src}';\n`).join('');
  const lead = [imports, head.length && `<head>\n${head.map((tag) => `  ${tag}\n`).join('')}</head>\n`].filter(Boolean);
  return {text: (isPartial ? '' : stringifyFrontmatter(data)) + [...lead, rest].join('\n'), snippets: snippets.map(({src}) => src)};
}
