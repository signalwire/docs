#!/usr/bin/env node
/**
 * Checks a Docusaurus build against migration/api-url-map.json: every API
 * reference URL must be a real page at its own path (build/<path>.html, not a
 * redirect stub) whose canonical URL is the live URL.
 *
 * Usage (from website/): node scripts/api-reference/verify-build.mjs [buildDir]
 * Exits 1 when any URL is missing or wrong.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fromSite} from './lib/util.mjs';

const buildDir = fromSite(process.argv[2] ?? 'build');
const map = JSON.parse(fs.readFileSync(fromSite('migration/api-url-map.json'), 'utf8'));
const perApi = {};
const problems = [];
for (const entry of map.urls) {
  const stats = (perApi[entry.api] ??= {total: 0, ok: 0});
  stats.total++;
  const file = path.join(buildDir, `${entry.url.replace(/^\/docs\/?/, '')}.html`);
  if (!fs.existsSync(file)) {
    problems.push(`missing   ${entry.url}`);
    continue;
  }
  const html = fs.readFileSync(file, 'utf8');
  if (/<meta\s+http-equiv=["']?refresh/i.test(html)) {
    problems.push(`redirect  ${entry.url}`);
    continue;
  }
  const canonical = html.match(/rel=["']?canonical["']?\s+href=["']?([^"' >]+)/)?.[1];
  if (canonical !== `https://signalwire.com${entry.url}`) {
    problems.push(`canonical ${entry.url} (${canonical ?? 'none'})`);
    continue;
  }
  stats.ok++;
}
for (const [api, s] of Object.entries(perApi)) console.log(`${api.padEnd(16)} ${s.ok}/${s.total}`);
console.log(`total            ${map.urls.length - problems.length}/${map.urls.length}`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
