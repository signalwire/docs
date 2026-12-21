#!/usr/bin/env node
/**
 * Dev tool: compare the generated sidebars with what the live Fern site renders.
 * NOT part of the build (it fetches https://signalwire.com/docs pages).
 *
 * For every sidebar in generated/sidebars.js it samples a few pages (the first
 * page plus the deepest ones, which open nested folders), fetches each live page
 * once (cached under $TMPDIR/signalwire-live-sidebars), parses Fern's server-
 * rendered sidebar, and compares the visible (label, href) sequence with the
 * generated sidebar under the same visibility rules (Fern only renders children
 * of open folders; hidden pages are not rendered; API reference subtrees are
 * skipped because api-reference generates them).
 *
 * Usage: node scripts/migrate/compare-live-sidebars.mjs [--per 3] [--only <sidebarId>] [--refresh]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {SITE_DIR} from './lib/util.mjs';

const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i === -1 ? def : argv[i + 1];
};
const per = Number(opt('--per', 3));
const only = opt('--only', null);
const refresh = argv.includes('--refresh');
const cacheDir = path.join(os.tmpdir(), 'signalwire-live-sidebars');
fs.mkdirSync(cacheDir, {recursive: true});

const sidebars = require(path.join(SITE_DIR, 'generated/sidebars.js'));
const docUrl = (id) => (id === 'index' ? '/docs' : `/docs/${id}`);

const unescape = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;/g, '/')
    .trim();

async function fetchLive(url) {
  const file = path.join(cacheDir, encodeURIComponent(url) + '.html');
  if (!refresh && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const res = await fetch('https://signalwire.com' + url, {headers: {'user-agent': 'Mozilla/5.0 (docs-migration sidebar check)'}});
  const html = res.ok ? await res.text() : '';
  fs.writeFileSync(file, html);
  return html;
}

/** Parse Fern's sidebar into a flat list of visible {label, href}. */
function parseFern(html) {
  const start = html.indexOf('fern-sidebar-group');
  if (start === -1) return null;
  const s = html.slice(start).replace(/<svg[\s\S]*?<\/svg>/g, '');
  const re =
    /class="fern-sidebar-heading-content">([^<]*)<|<a [^>]*href="([^"]*)"[^>]*class="fern-sidebar-link[^"]*"[^>]*>|<button[^>]*class="fern-sidebar-link[^"]*"[^>]*>|fern-sidebar-link-title-inner">(?:<span[^>]*>)?([^<]*)</g;
  const out = [];
  let pendingHref;
  let m;
  while ((m = re.exec(s))) {
    if (m[1] !== undefined) out.push({label: unescape(m[1]), href: null});
    else if (m[2] !== undefined) pendingHref = m[2];
    else if (m[0].startsWith('<button')) pendingHref = null;
    else if (m[3] !== undefined) {
      out.push({label: unescape(m[3]), href: pendingHref ?? null});
      pendingHref = undefined;
    }
    // stop at the end of the sidebar navigation
    if (/<\/nav>/.test(s.slice(re.lastIndex, re.lastIndex + 6))) break;
  }
  // Fern renders the sidebar twice (desktop + mobile); keep the first copy.
  const firstKey = out.length ? out[0].label + out[0].href : '';
  const dup = out.findIndex((e, i) => i > 0 && e.label + e.href === firstKey);
  return dup > 0 ? out.slice(0, dup) : out;
}

const contains = (item, url) =>
  (item.type === 'doc' && docUrl(item.id) === url) ||
  (item.type === 'category' && ((item.link?.type === 'doc' && docUrl(item.link.id) === url) || item.items.some((c) => contains(c, url))));

/** Flatten a generated sidebar the way Fern renders it for `current`. */
function flattenMine(items, current, out = []) {
  for (const it of items) {
    if (it.customProps?.hidden) continue;
    if (it.customProps?.fernKind === 'api') {
      out.push({label: '<api>', href: null, api: true});
      continue;
    }
    if (it.type === 'doc') out.push({label: it.label, href: docUrl(it.id)});
    else if (it.type === 'link') out.push({label: it.label, href: it.href});
    else if (it.type === 'category') {
      const href = it.link?.type === 'doc' ? docUrl(it.link.id) : null;
      out.push({label: it.label, href: it.collapsible ? href : href});
      const open = !it.collapsible || !it.collapsed || contains(it, current);
      if (open) flattenMine(it.items, current, out);
    }
  }
  return out;
}

function samplePages(items) {
  const all = [];
  const walk = (list, depth) => {
    for (const it of list) {
      if (it.customProps?.hidden) continue;
      if (it.type === 'doc') all.push({url: docUrl(it.id), depth});
      if (it.type === 'category') {
        if (it.link?.type === 'doc') all.push({url: docUrl(it.link.id), depth});
        walk(it.items, depth + 1);
      }
    }
  };
  walk(items, 0);
  if (!all.length) return [];
  const picks = [all[0]];
  const deep = [...all].sort((a, b) => b.depth - a.depth);
  for (const p of deep) {
    if (picks.length >= per) break;
    if (!picks.some((x) => x.url === p.url)) picks.push(p);
  }
  return picks.map((p) => p.url);
}

let pagesChecked = 0;
let pagesMatching = 0;
const report = [];
for (const [id, items] of Object.entries(sidebars)) {
  if (only && id !== only) continue;
  for (const url of samplePages(items)) {
    const html = await fetchLive(url);
    const fern = parseFern(html);
    if (!fern) {
      report.push({id, url, status: 'no live sidebar'});
      continue;
    }
    const mine = flattenMine(items, url);
    // Compare up to the first API subtree (generated elsewhere).
    const apiAt = mine.findIndex((e) => e.api);
    const mineCmp = apiAt === -1 ? mine : mine.slice(0, apiAt);
    let diff = -1;
    for (let i = 0; i < mineCmp.length; i++) {
      const a = mineCmp[i];
      const b = fern[i];
      if (!b || a.label !== b.label || (a.href ?? null) !== (b.href ?? null)) {
        diff = i;
        break;
      }
    }
    if (diff === -1 && apiAt === -1 && fern.length !== mineCmp.length) diff = mineCmp.length;
    pagesChecked++;
    if (diff === -1) {
      pagesMatching++;
      report.push({id, url, status: 'match', items: mineCmp.length});
    } else {
      report.push({
        id,
        url,
        status: 'differs',
        at: diff,
        mine: mineCmp.slice(Math.max(0, diff - 1), diff + 3),
        fern: fern.slice(Math.max(0, diff - 1), diff + 3),
      });
    }
  }
}
for (const r of report) {
  if (r.status === 'match') console.log(`ok   ${r.id} ${r.url} (${r.items} items)`);
  else if (r.status === 'differs') {
    console.log(`DIFF ${r.id} ${r.url} at #${r.at}`);
    console.log(`     mine: ${r.mine.map((e) => `${e.label} -> ${e.href}`).join(' | ')}`);
    console.log(`     fern: ${r.fern.map((e) => `${e.label} -> ${e.href}`).join(' | ')}`);
  } else console.log(`??   ${r.id} ${r.url}: ${r.status}`);
}
console.log(`\n${pagesMatching}/${pagesChecked} sampled pages match the live sidebar`);
