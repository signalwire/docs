/**
 * Remark plugin: point internal links at the page they end up on.
 *
 * migrate:content already rewrites links in the MDX it converts. Some links only
 * appear at build time, though: OpenAPI descriptions expanded by remark-fern's
 * spec components (for example `/docs/browser-sdk/v4` in the subscriber-token
 * description), and anything else injected after conversion. Those would hit a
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

export default function remarkRedirectLinks() {
  return (tree: unknown): void => {
    const map = redirectMap();
    visit(tree as never, (node: LinkNode) => {
      if ((node.type !== 'link' && node.type !== 'definition') || !node.url) return;
      const m = /^(\/docs(?:\/[^?#]*)?)([?#].*)?$/.exec(node.url);
      if (!m) return;
      const [, rawPath, rest = ''] = m;
      if (FILE_RE.test(rawPath)) {
        node.url = `pathname://${rawPath}${rest}`;
        return;
      }
      const p = rawPath.length > 5 ? rawPath.replace(/\/+$/, '') : rawPath;
      const to = map.get(p);
      if (to) node.url = to + rest;
    });
  };
}
