/**
 * Area: redirects. Owner: redirects agent (see website/MIGRATION.md).
 *
 * Client-side redirects (@docusaurus/plugin-client-redirects) for every
 * concrete old URL that fern/redirects.yml (and Fern's implicit redirects)
 * send somewhere. Data comes from generated/redirects.json, written by
 * `yarn gen:redirects` (scripts/redirects/generate.mjs); this module only wires
 * it up. When the file is missing it runs the generator once (it needs nothing
 * but files in the repo and takes well under a second).
 *
 * This is the FALLBACK layer: meta-refresh pages can't express wildcards,
 * answer 200 instead of a redirect status, and carry the query string and hash
 * only through JavaScript. The authoritative layer is the server config in
 * deploy/redirects/ (nginx.conf + redirects-server.conf, or _redirects).
 *
 * Internal redirects use `createRedirects`, keyed by the destination route, so
 * a redirect is only written when its destination page is actually in the
 * build. A partial build (fixtures, placeholder, a content subset) never fails
 * on a missing destination; it just writes fewer redirect pages.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import type {PluginConfig} from '@docusaurus/types';
import type {AreaConfig} from './types';
import {fromSite} from './paths';
import remarkRedirectLinks from '../scripts/redirects/remark-redirect-links';

const BASE = '/docs';
const GENERATED = fromSite('generated/redirects.json');

interface ClientRedirect {
  from: string;
  to: string;
}

function loadClientRedirects(): ClientRedirect[] {
  if (!fs.existsSync(GENERATED)) {
    try {
      execFileSync(process.execPath, [fromSite('scripts/redirects/generate.mjs'), '--quiet'], {stdio: 'inherit'});
    } catch (err) {
      console.warn(`[signalwire:redirects] gen:redirects failed; building without client redirects. ${String(err)}`);
      return [];
    }
  }
  if (!fs.existsSync(GENERATED)) return [];
  const data = JSON.parse(fs.readFileSync(GENERATED, 'utf8')) as {client?: ClientRedirect[]};
  return data.client ?? [];
}

/** "/docs/x" -> "/x" (plugin paths are relative to baseUrl); null outside /docs. */
const stripBase = (p: string): string | null =>
  p === BASE ? '/' : p.startsWith(`${BASE}/`) ? p.slice(BASE.length) : null;

const isExternal = (p: string): boolean => /^https?:\/\//i.test(p);

const fromsByTarget = new Map<string, string[]>();
const externalRedirects: {from: string; to: string}[] = [];
for (const {from, to} of loadClientRedirects()) {
  const f = stripBase(from);
  if (!f || f === '/') continue;
  if (isExternal(to)) {
    externalRedirects.push({from: f, to});
    continue;
  }
  const t = stripBase(to);
  if (!t) continue;
  const list = fromsByTarget.get(t);
  if (list) list.push(f);
  else fromsByTarget.set(t, [f]);
}

const clientRedirectsPlugin: PluginConfig = [
  '@docusaurus/plugin-client-redirects',
  {
    redirects: externalRedirects,
    createRedirects: (existingPath: string) => fromsByTarget.get(existingPath),
  },
];

const redirects: AreaConfig = {
  plugins: [clientRedirectsPlugin],
  // Build-time links (spec descriptions, injected snippets) that point at a
  // redirect source are rewritten to the destination; see the plugin header.
  mdxPlugins: {remarkPlugins: [remarkRedirectLinks]},
};

export default redirects;
