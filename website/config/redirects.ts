/**
 * Area: redirects. Owner: redirects agent (see website/MIGRATION.md).
 *
 * nginx answers every redirect (provisioning/nginx/), so the build has no redirect
 * pages and there is no redirect plugin here. What the build does need is
 * generated/redirects.json: links that point at a redirected URL are rewritten to
 * the final page by scripts/redirects/remark-redirect-links.ts. `yarn gen:redirects`
 * writes that file; when it is missing, generate it (well under a second).
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import type {AreaConfig} from './types';
import {fromSite} from './paths';
import remarkRedirectLinks from '../scripts/redirects/remark-redirect-links';

if (!fs.existsSync(fromSite('generated/redirects.json'))) {
  try {
    execFileSync(process.execPath, [fromSite('scripts/redirects/generate.mjs'), '--quiet'], {stdio: 'inherit'});
  } catch (err) {
    console.warn(`[signalwire:redirects] gen:redirects failed; links to redirected URLs are not rewritten. ${String(err)}`);
  }
}

const redirects: AreaConfig = {
  mdxPlugins: {remarkPlugins: [remarkRedirectLinks]},
};

export default redirects;
