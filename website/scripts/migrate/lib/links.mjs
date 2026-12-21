/**
 * Internal link resolution.
 *
 * Fern answers several URL shapes that are not pages of their own, and pages
 * link to them. Docusaurus only knows real routes, so a link to one of these
 * would 404 (or wait for a redirect) and fail the broken-link check. Each link
 * is rewritten to the page Fern would end up showing:
 *
 *  1. Default-version alias: Fern serves the default version of a versioned
 *     product both unversioned and under its version slug
 *     (/docs/browser-sdk/v4/x == /docs/browser-sdk/x). -> unversioned URL.
 *  2. Fern redirects (fern/redirects.yml, first match wins, `:param` = one
 *     segment, `:name*` = any number of segments), followed up to 5 hops.
 *  3. Product, version and tab roots (/docs/browser-sdk, /docs/swml/reference)
 *     that are not pages: Fern sends them to the first page; so do we.
 *
 * A link is only rewritten when the result is a page this site builds (content
 * page, changelog URL, or a live URL owned by api-reference). Everything else is
 * left untouched and reported.
 */
import path from 'node:path';
import {FERN_DIR, readYaml} from './util.mjs';

function compile(source) {
  const names = [];
  const re = source
    .split('/')
    .map((seg) => {
      let m;
      if ((m = /^:(\w+)\*$/.exec(seg))) {
        names.push(m[1]);
        return '(?:/(.*))?';
      }
      if ((m = /^:(\w+)$/.exec(seg))) {
        names.push(m[1]);
        return '/([^/]+)';
      }
      return seg === '' ? '' : '/' + seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return {re: new RegExp('^' + re + '/?$'), names};
}

export class LinkResolver {
  constructor({nav, knownUrls}) {
    this.known = knownUrls;
    this.rules = (readYaml(path.join(FERN_DIR, 'redirects.yml')).redirects ?? []).map((r) => ({...r, ...compile(r.source)}));
    this.aliases = [];
    for (const p of nav.products) {
      const def = p.versions?.find((v) => v.default);
      if (def) this.aliases.push({from: `${def.slug}/${def.id}`, to: def.slug});
    }
    this.roots = nav.rootHrefs;
    this.stats = {alias: 0, redirect: 0, root: 0};
    this.unresolved = new Map();
  }

  isKnown(p) {
    return this.known.has(p);
  }

  alias(p) {
    for (const a of this.aliases) if (p === a.from || p.startsWith(a.from + '/')) return a.to + p.slice(a.from.length);
    return p;
  }

  redirect(p) {
    for (const r of this.rules) {
      const m = r.re.exec(p);
      if (!m) continue;
      let dest = r.destination;
      r.names.forEach((name, i) => {
        const val = m[i + 1] ?? '';
        dest = dest.replace(new RegExp(`/:${name}\\*?`), val ? '/' + val : '');
      });
      return dest;
    }
    return null;
  }

  /**
   * @param {string} url  link target as written
   * @returns {string|null} replacement, or null to keep the link
   */
  resolve(url, from) {
    const m = /^(\/docs(?:\/[^?#]*)?)([?#].*)?$/.exec(url);
    if (!m) return null;
    const [, rawPath, rest = ''] = m;
    const p = rawPath.length > 5 ? rawPath.replace(/\/+$/, '') : rawPath;
    if (this.isKnown(p)) return p === rawPath ? null : p + rest;
    let cur = this.alias(p);
    if (cur !== p && this.isKnown(cur)) {
      this.stats.alias++;
      return cur + rest;
    }
    for (let hop = 0; hop < 5; hop++) {
      const next = this.redirect(cur);
      if (!next || next === cur) break;
      if (!next.startsWith('/docs')) return null; // external destination: leave the link, the redirect will handle it
      cur = this.alias(next.replace(/\/+$/, ''));
      if (this.isKnown(cur)) {
        this.stats.redirect++;
        return cur + rest;
      }
    }
    const root = this.roots[p] ?? this.roots[cur];
    if (root && this.isKnown(root)) {
      this.stats.root++;
      return root + rest;
    }
    if (!this.unresolved.has(p)) this.unresolved.set(p, new Set());
    this.unresolved.get(p).add(from);
    return null;
  }
}
