import {PAGE_DIRECTIVE} from '../../../config/agents';
import {CURRENT_BROWSER_SDK} from '../../../config/docs';
import {PRODUCTS} from '../../../config/nav';
import {llmsUrl} from './indexes';

const labelOf = (version: string): string => (version === 'current' ? CURRENT_BROWSER_SDK : version);

/** The lines above the title of a Markdown export: product, version and the page directive. */
export function preamble(permalink: string): string {
  const inside = (path: string): boolean => `${permalink}/`.startsWith(`/docs/${path}/`);
  const product = PRODUCTS.find(({path}) => path && inside(path)) ?? PRODUCTS.find(({path}) => !path)!;
  const lines = [`> This page is for ${product.label}.`];
  if (product.versions) {
    const names = Object.keys(product.versions);
    const name = names.find((v) => inside(`${product.path}/${v}`)) ?? 'current';
    const label = (v: string): string => `${labelOf(v)}${v === 'current' ? ' (default)' : ''}`;
    lines[0] = `> This page is for ${product.label}, version ${label(name)}.`;
    lines.push('> For other versions, use one of these documentation indexes:');
    lines.push(...names.map((v) => `> - ${label(v)}: ${llmsUrl(`/docs/${product.path}/${labelOf(v)}`)}`));
  }
  return `${lines.join('\n')}\n\n> ${PAGE_DIRECTIVE}\n\n`;
}
