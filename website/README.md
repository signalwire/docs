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
| `yarn check:markdown` | Every `.md` export of a finished build: envelope, leftovers of JSX or the API explorer, tables, fences, links, size, and 40 pages against the fields of Fern's exports |
| `yarn test:unit` | The Markdown export of API and Relay pages, from a small made-up spec to the finished text, and the request bodies the API pages start with, against the published specs. Needs no build |
| `yarn verify:slugs` | Every live URL is still served (`migration/live-urls.txt`) |
| `yarn verify` | `verify:slugs` + `check:build` + `check:markdown` + `check:redirects --build build` (root: `yarn verify:site`) |
| `yarn test:nginx` | Real nginx in Docker on `build/`: every redirect, every live URL, exports, headers, 404s. `--url <origin>` tests a running server instead |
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
  `<link rel="alternate" type="text/markdown">`. The theme adds the copy-page menu. How the exports
  are written: [Markdown exports](#markdown-exports).
- **Search.** Typesense. See [Search](#search).
- **Analytics and scripts.** GTM container `GTM-567VSN6`, and `fern/js/signup-attribution.js`
  loaded unchanged by a client module (`src/clientModules/signupAttribution.ts`).
- **Sitemap and robots.** `/docs/sitemap.xml` with `<lastmod>` taken from the git history of each
  page's Fern source (build from a full clone), plus `/docs/robots.txt`.

## Markdown exports

Exports are written from the MDX source, never from the built HTML, by
[`scripts/platform/markdown/`](scripts/platform/markdown/):

| Pages | Written by |
|---|---|
| Everything not below, REST pages included | `prepass.ts` (source fixes), `components.ts` (one rule per component), `finish.ts` (links, tables) |
| Relay methods and events | `relay-page.ts`, from the AsyncAPI specs |
| Changelog list | `changelog.ts`, from the entries |

**REST, Compatibility and webhook pages** are MDX that docusaurus-plugin-openapi-docs generates: a
description and four components (`MethodEndpoint`, `ParamsDetails`, `RequestSchema`, `StatusCodes`).
`api-page.ts` has the components' rules. Fields are printed by that plugin's own formatter, which
`api-schema.ts` prepares schemas for, and `examples.ts` builds the example requests and responses.

`fields.ts` prints the field lists of Relay pages and of the spec components in guides (`snippets.ts`).
`index.ts` puts it together and adds the preamble, title and description.

**New component.** Add its rule to `components.ts`: `'unwrap'` keeps the children, `'remove'` drops it, a
function returns the Markdown. A component without a rule fails the full build, with the page named.

**Text for one audience.** `<llms-only>` is only in the export, `<llms-ignore>` only on the page. The
llms-txt plugin does both, with no setup here, and fails the build if agent-only text reaches the HTML
or a JS bundle.

**Accepting a change.** When `check:markdown` reports a golden field you changed on purpose, edit
`migration/fixtures/markdown/golden.json`, or add the page to `GOLDEN_EXCEPTIONS` in the script.

**Vendored plugin.** `vendor/` holds a build of `@signalwire/docusaurus-plugin-llms-txt` that isn't on
npm yet; it adds the source pipeline and the two tags above. To replace it, build the package in the plugin repo, set its
version to the next `2.0.0-alpha.7.vendor.<n>` (yarn caches tarballs by version), run
`npm pack --pack-destination <this repo>/website/vendor`, point the `file:` dependency in
`package.json` at the new file, delete the old one and run `yarn install` at the repo root. Once the
version is published, depend on it by number and delete `vendor/`, including its `COPY` line in
`Dockerfile.docusaurus`.

## Hosting

nginx in Docker, laid out like the legacy Docusaurus site: `Dockerfile.docusaurus` builds the site,
then copies the build and [`provisioning/nginx/`](provisioning/nginx/) into an nginx image.

- `nginx.conf`: the whole server config. A page at `/docs/<path>` is the file `build/<path>.html`;
  `<path>.md` and `Accept: text/markdown` answer the Markdown export. If a CDN caches `/docs`, its
  cache key must include `Accept`, or the negotiation has to move to the edge.
- `redirects.map` (308) and `redirects-temporary.map` (307): **every** redirect, one `from to;` per
  line. Generated: edit `fern/redirects.yml`, run `yarn gen:redirects`, and commit the maps. The
  build itself contains no redirect pages, so redirects don't work in `docusaurus serve`.

From the repo root:

```bash
# Serve the build you already have (nothing is built). http://localhost:8080/docs
docker compose -f docker-compose.docusaurus.yml up docs-local

# Build and run the real image. http://localhost:8080/docs
docker compose -f docker-compose.docusaurus.yml up --build docs

# Test the config on build/ in a throwaway container, or test one that is running
yarn --cwd website test:nginx
yarn --cwd website test:nginx --url http://localhost:8080
```

Details of the redirect rules: [`migration/notes/redirects.md`](migration/notes/redirects.md).

CI: [`deploy/github/docs-site.yml`](deploy/github/docs-site.yml) builds the fixtures, then the full
site with every check. It moves to `.github/workflows/` at cutover.

## Search

The search box queries the `signalwire-docs` collection on SignalWire's Typesense server. The
DocSearch scraper fills it by crawling the site's sitemap.

- [`scripts/platform/typesense.ts`](scripts/platform/typesense.ts): server, collection and ranking.
- [`src/theme/SearchBar/`](src/theme/SearchBar/): the header button and the dialog.
- [`deploy/search/`](deploy/search/): `typesense-scraper.json` says what to index, and `scrape.py`
  runs the stock scraper with it.
- [`deploy/github/search-index.yml`](deploy/github/search-index.yml): the daily run. It moves to
  `.github/workflows/` at cutover.

The site always searches the production server. To try a change to `deploy/search/` first, index
the site in `website/build` into a local server, from the repo root (about 3 minutes), then query
it at `http://localhost:8108` with the API key `local-dev-api-key`:

```bash
docker compose -f docker-compose.docusaurus.yml --profile local --profile search \
  run --rm docs-scraper
```

The steps for production, and why the ranking is set the way it is, are in
[`migration/notes/platform.md`](migration/notes/platform.md#search).

## Environment variables

| Variable | Used by |
|---|---|
| `DOCS_PATH`, `SIDEBAR_PATH`, `NAV_PATH`, `SNIPPETS_PATH` | Build inputs, see `MIGRATION.md` |
| `SITEMAP_LASTMOD=off` | Skip the git call for sitemap lastmod |
| `FERN_DOCS_YML`, `FERN_LLMS_TXT` | Override where the page directive and root llms.txt are read from |
| `REDIRECTS_FILE` | Rules file for `check:redirects` (default `fern/redirects.yml`) |
