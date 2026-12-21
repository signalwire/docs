# signalwire.com/docs on Docusaurus

The Docusaurus site replacing the Fern build of [signalwire.com/docs](https://signalwire.com/docs).
During the migration `fern/` stays the source of truth: content, nav, the API specs and
`fern/llms.txt` are converted at build time. The team contract (owners, URL rules, frontmatter,
config composition) is [`MIGRATION.md`](MIGRATION.md).

Never start a dev server while the migration is in flight. Check your work with a build and by
reading files under `build/`.

## Commands

Run `yarn install` once at the repo root, then from `website/`:

| Command | What it does |
|---|---|
| `yarn build:fixtures` | Seconds-long build of the 12 fixture pages (`migration/fixtures`) |
| `yarn build:full` | `gen:api`, `migrate:content`, `gen:redirects`, then `docusaurus build` (root: `yarn build:site`) |
| `yarn build:strict [args]` | `docusaurus build` that exits 1 on broken links, anchors, Markdown links or images |
| `yarn check:mdx [paths]` | Compiles every page with MDX 3 and checks `<Markdown src>` snippets (replaces `fern docs md check`) |
| `yarn check:redirects` | Redirect rules vs. live URLs and the build: loops, hidden pages, dead destinations |
| `yarn check:source` | `check:mdx` + `check:redirects` (root: `yarn check:site`) |
| `yarn check:build` | Platform outputs of a finished build: llms.txt, exports, indexes, sitemap, GTM, attribution |
| `yarn verify:slugs` | Every live URL is still served (`migration/live-urls.txt`) |
| `yarn verify` | `verify:slugs` + `check:build` + `check:redirects --build build` (root: `yarn verify:site`) |
| `yarn typecheck` | `tsc --noEmit` over config and `src/` |

`fern check` and `fern docs md check` map onto these as follows: broken links and local references
become `build:strict` (Docusaurus' own checks), circular redirects become `check:redirects`, and
the MDX check becomes `check:mdx`.

## What the platform layer adds

Configured in [`config/platform.ts`](config/platform.ts), code in [`scripts/platform/`](scripts/platform/):

- **llms.txt and Markdown export.** Every page is also built as `<page>.md`, starting with the
  same preamble Fern prints. `/docs/llms.txt` is `fern/llms.txt` copied byte for byte. Per-product,
  per-version, per-section and changelog `llms.txt` indexes are generated from nav.json, the
  sidebars and page descriptions. Each HTML page links its export with
  `<link rel="alternate" type="text/markdown">`. The theme adds the copy-page menu.
- **Search.** Typesense, only when `TYPESENSE_HOST`, `TYPESENSE_API_SEARCH_KEY`,
  `TYPESENSE_COLLECTION_NAME` and `TYPESENSE_PORT` are set at build time. Without them there is no
  search box. The scraper config is [`deploy/search/typesense-scraper.json`](deploy/search/typesense-scraper.json).
- **Analytics and scripts.** GTM container `GTM-567VSN6`, and `fern/js/signup-attribution.js`
  loaded unchanged by a client module (`src/clientModules/signupAttribution.ts`).
- **Sitemap and robots.** `/docs/sitemap.xml` with `<lastmod>` taken from the git history of each
  page's Fern source (build from a full clone), plus `/docs/robots.txt`.

## Hosting

The build is static: a page at `/docs/<path>` is the file `build/<path>.html`. The server has to
map extensionless URLs to `.html`, serve `.md` as `text/markdown`, and answer `Accept: text/markdown`
with the export. [`deploy/nginx/`](deploy/nginx/) does all three:

- `nginx.conf`: the http block (MIME types, gzip, includes)
- `docs.conf`: the `/docs` server (pages, exports, `.mdx` and `/v4/` export aliases, caching, 404)
- `markdown-negotiation.conf`: the `Accept: text/markdown` maps. If a CDN caches `/docs`, its
  cache key must include `Accept`, or the negotiation has to move to the edge.
- `security-headers.conf`: the headers Fern sends

The redirects area's generated rules are included from `/etc/nginx/docs-redirects/`.

```bash
docker build -f Dockerfile.docusaurus -t signalwire-docs .   # from the repo root
docker run --rm -p 8080:80 signalwire-docs                    # http://localhost:8080/docs
docker compose -f docker-compose.docusaurus.yml up --build    # same, plus an optional `search` profile
```

CI: [`deploy/github/docs-site.yml`](deploy/github/docs-site.yml) builds the fixtures, then the full
site with every check. It moves to `.github/workflows/` at cutover.

## Environment variables

| Variable | Used by |
|---|---|
| `DOCS_PATH`, `SIDEBAR_PATH`, `NAV_PATH`, `SNIPPETS_PATH` | Build inputs, see `MIGRATION.md` |
| `TYPESENSE_HOST`, `TYPESENSE_PORT` (or `TYPESENSE_EXPORTS`), `TYPESENSE_PROTOCOL`, `TYPESENSE_COLLECTION_NAME`, `TYPESENSE_API_SEARCH_KEY` | Search (all but protocol required to turn it on) |
| `SITEMAP_LASTMOD=off` | Skip the git call for sitemap lastmod |
| `FERN_DOCS_YML`, `FERN_LLMS_TXT` | Override where the page directive and root llms.txt are read from |
| `REDIRECTS_FILE` | Rules file for `check:redirects` (default `fern/redirects.yml`) |
