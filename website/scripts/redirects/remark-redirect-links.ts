/**
 * Remark plugin: point internal links at the page they end up on.
 *
 * migrate:content already rewrites links in the MDX it converts. Some links only
 * appear at build time, though: anything injected after conversion. (OpenAPI
 * descriptions, such as `/docs/browser-sdk/v4` in the subscriber-token
 * description, go through `rewriteLink` in src/plugins/spec-data.) Those would hit a
 * redirect (or fail the broken-link check), so this plugin rewrites every
 * Markdown link whose path is the source of a one-hop server redirect in
 * generated/redirects.json to that redirect's internal destination, keeping the
 * query string and hash.
 *
 * Links to files the build writes outside Docusaurus' routes (`/docs/llms.txt`,
 * `.md` exports, the sitemap) become `pathname://` links: Docusaurus then
 * renders them verbatim and the broken-link checker, which only knows routes,
 * leaves them alone.
 */
import fs from 'node:fs';
import {visit} from 'unist-util-visit';
import {fromSite} from '../../config/paths';

interface LinkNode {
  type: string;
  url?: string;
}

interface ServerExact {
  from: string;
  to: string;
}

const FILE_RE = /^\/docs\/(?:.+\.(?:txt|md|xml)|llms\.txt)$/;

let cache: Map<string, string> | undefined;

function redirectMap(): Map<string, string> {
  if (cache) return cache;
  cache = new Map();
  const file = fromSite('generated/redirects.json');
  if (!fs.existsSync(file)) return cache;
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as {server?: {exact?: ServerExact[]}};
  for (const {from, to} of data.server?.exact ?? []) {
    if (to.startsWith('/docs')) cache.set(from, to);
  }
  return cache;
}

/** The URL an internal link should use: its redirect destination, or a `pathname://` file link. */
export function rewriteLink(url: string): string {
  const m = /^(\/docs(?:\/[^?#]*)?)([?#].*)?$/.exec(url);
  if (!m) return url;
  const [, rawPath, rest = ''] = m;
  if (FILE_RE.test(rawPath)) return `pathname://${rawPath}${rest}`;
  const p = rawPath.length > 5 ? rawPath.replace(/\/+$/, '') : rawPath;
  const to = redirectMap().get(p);
  return to ? to + rest : url;
}

export default function remarkRedirectLinks() {
  return (tree: unknown): void => {
    visit(tree as never, (node: LinkNode) => {
      if ((node.type !== 'link' && node.type !== 'definition') || !node.url) return;
      node.url = rewriteLink(node.url);
    });
  };
}
