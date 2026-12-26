# Platform area notes

What the platform area built, where it differs from Fern, and what has to change at cutover.
How to run things: [`website/README.md`](../../README.md).

## What was built

| Fern feature | Docusaurus replacement | Where |
|---|---|---|
| `agents.llms-txt` root file | `fern/llms.txt` copied byte for byte to `build/llms.txt` at the end of the build (path read from `fern/docs.yml`) | `scripts/platform/llms-plugin.ts` |
| Product, version, section and changelog `llms.txt` | Generated from nav.json, the sidebars and page `description` (fallback `subtitle`), at the paths Fern used | `scripts/platform/llms-indexes.ts` |
| `<url>.md` page export | Written from the MDX source and the specs, through `@signalwire/docusaurus-plugin-llms-txt` (`contentSource: 'source'`) | `scripts/platform/markdown/`, `llms-plugin.ts` |
| `agents.page-directive` | Read from `fern/docs.yml`, printed at the top of every export and index | `scripts/platform/fern-settings.ts` |
| `<llms-only>` / `<llms-ignore>` | The export drops `llms-ignore` and unwraps `llms-only`; the page never has `llms-only` text or a wrapper tag, in HTML or JS | the llms-txt plugin, on by default |
| `Accept: text/markdown` | nginx `map` on `Accept`, plus `Vary: Accept` | `provisioning/nginx/nginx.conf` |
| Page actions (copy page, view as Markdown, ChatGPT, Claude) | Style's toolbar; the custom entries from `fern/docs.yml` reach it in `customFields.platform.pageActions` | `src/theme/SignalWire/PageActions.tsx`, `config/platform.ts` |
| Search (Fern Algolia + Ask AI) | Typesense DocSearch on SignalWire's server, on when the search key is set ([Search](#search)) | `scripts/platform/typesense.ts`, `src/theme/SearchBar/`, `deploy/search/`, `deploy/github/search-index.yml` |
| `analytics.gtm` | `presetOverrides.googleTagManager` `GTM-567VSN6` | `config/platform.ts` |
| `js: signup-attribution.js` | Client module that loads `fern/js/signup-attribution.js` unchanged after `window.load`, and calls its `refresh()` on route changes | `src/clientModules/signupAttribution.ts` |
| Sitemap with `lastmod` | Preset sitemap, `lastmod` from the git history of the Fern sources (`future.experimental_vcs`), homepage as `https://signalwire.com/docs`, which is also its canonical URL | `scripts/platform/sitemap.ts` |
| robots.txt | Allow all, plus the sitemap | `static/robots.txt` |
| API specs and `/.well-known/api-catalog` | Written by a small plugin from one table of specs | `scripts/platform/spec-files.ts` |
| `fern check` / `fern docs md check` | The build itself (every `onBroken*` option throws), `check:redirects`; plus `check:build` and `check:markdown` for platform outputs | `docusaurus.config.ts`, `scripts/platform/*.mjs` |
| Fern hosting | `Dockerfile.docusaurus` (Node build, nginx serve, or nginx on an existing build), `docker-compose.docusaurus.yml`, CI workflow | repo root, `provisioning/nginx/`, `deploy/github/` |

## Matching what Fern serves today

These were checked with `curl` against the live site on 2026-12-21.

- **Export preamble.** Fern starts each export with `> This page is for <Product>.` (versioned
  pages: `> This page is for Browser SDK, version v3.` plus a list of the other versions' indexes,
  with the default labelled `v4 (default)`), then the page directive, then `# Title`, then
  `> description`. `scripts/platform/markdown/index.ts` writes the same.
- **Product indexes.** Same section order as Fern: directive, `# Product`, `## Versions`,
  `## Docs`, `## API Docs`. When a product root is itself a page, Fern's landing note and that
  page's export are appended. Products over 200 pages (Fern collapses large products too; live,
  server-sdks has 1,964 URLs and browser-sdk 657) list one line per section, pointing at a
  per-section index ("section index (llms.txt) listing N pages"). The changelog index has
  `## Entries` with dates written like "December 1, 2026".
- **Section indexes.** All 323 paths Fern served are in `migration/live-llms-indexes.txt`, and
  `check:build` fails when one is missing. The generator writes exactly those paths, with the same
  pages, sections, titles and descriptions as live, except for the differences below. The rules, read
  from the live files:
  - A section with its own page has its index at that page's URL. The page's full text comes first,
    then `## Docs` with every page below it. The parent lists the page.
  - A section without one uses its nav slug path (`customProps.fernPath`). `FERN_PATH_FIXES` holds the
    three places where Fern's slug differs from ours, such as `reference/type-script/agents`.
  - An API section sits at the folder its pages share. Groups such as Calling or Campaign Registry,
    whose pages are all in deeper folders, have no index.
  - Default-version Browser SDK indexes sit under `/browser-sdk/v4/`. Their page links leave out `/v4`,
    because that is where the pages are.
  - A section over 200 pages lists its sections, like a product. A list that would pass 150 lines
    counts its deepest sections in the one above (only the Server SDKs product index).
  - Pages of a hidden section are listed, without an index for the section. That is why the five
    legacy SIP endpoint pages are in `/docs/apis/rest/llms.txt`. A page hidden by itself is left out.
- **`llms-full.txt`.** Fern answers 301 to the `llms.txt` in the same folder. The plugin's full
  file is turned off, and nginx does the 301.
- **Changelog feeds.** Fern serves `/docs/platform/changelog.rss` and `.atom`. Docusaurus writes
  `changelog/rss.xml` and `atom.xml`; nginx answers both URLs with them, with the feed MIME types.
- **`/docs.md`, `.mdx`, `/browser-sdk/v4/…md`.** Fern serves all three. nginx rewrites them to
  the matching file.
- **Headers.** `provisioning/nginx/nginx.conf` sends Fern's HSTS, `nosniff`, `Referrer-Policy` and
  `Permissions-Policy`, and the CSP directives that don't touch scripts (`base-uri`, `form-action`,
  `frame-ancestors`, `object-src`). The proxy in front of the live site adds none of these to `/docs`.
  A `Link` header on pages and exports names the export, the product's `llms.txt` and the API catalog.
- **`Accept`.** The same answers as Fern for the orders and weights that clients send. Two weighted
  types are not compared by weight: the first listed wins. Fern also answers `text/plain` with
  Markdown and `text/markdown;q=0` with a 406; nginx answers both with the page.
- **`/docs/.well-known/`.** `api-catalog` is byte for byte the live one. `llms.txt` redirects to the
  root index, where Fern redirects to a "Page Not Found" stub.
- **Head tags.** Each page links its export (`<link rel="alternate" type="text/markdown">`)
  and the root `llms.txt` (`type="text/plain"`), like Fern.

## Differences from Fern

None of these is visible on a rendered page. Humans decide whether any of them matters.

1. **Section indexes differ from live in small ways.** API pages have their one-line summary, where
   Fern prints the group name. The lines for REST Core and Server SDKs Getting Started count the
   product's root page, which Fern leaves out of the count but lists. `/docs/apis/llms.txt` has the
   REST line after the other REST sections, not in the middle.
2. **Spec links go straight to the files.** Fern's indexes link to `/docs/openapi.json` and
   `/docs/asyncapi.json`, HTML pages that list the specs. Ours link to each spec's own file, at the
   URL Fern has for it (`/docs/openapi/signalwire-rest-api.json`; `scripts/platform/spec-files.ts`).
   nginx redirects the two list URLs to the REST and Relay server specs.
3. **Exports have more in them, in fewer bytes.** Like Fern's they come from the MDX source and the
   specs. Unlike Fern's:
   - Links inside exports point at `.md` URLs, and links to a redirect go to its destination.
   - On Relay pages, nested types are listed once and named, not repeated in full wherever they appear
     (`calling.ai`: 182 KB, Fern 1,015 KB). REST pages show each field with its full path
     (`data[].e164`), as openapi-docs prints it. Enum values, defaults, limits and formats are kept.
   - API pages have one cURL request and the example response, where Fern repeats the request in eight
     languages. The Server SDK reference pages have the SDK calls.
   - Relay pages say who sends each message, list the parameters of every `type`, and keep SWML
     documents one level deep, with a link to the SWML reference.
   - Tabs, steps and accordions are headings, cards are link lists, and check and cross icons in
     tables are "Yes" and "No".
4. **The `Link` header names the product's index**, where Fern names the nearest section index. Its
   `api-catalog` link goes to `/docs/.well-known/api-catalog`; Fern's goes to a 404 at the root.
5. **A missing `.md` is a real 404.** Fern answers 200 with a `# Page Not Found` Markdown stub.
   `scripts/check-md-exports.js` and `scripts/export-rag-corpus.js` look for that stub, so they
   need to accept a 404 too (see the audit below).
6. **`llms.txt` and the exports only exist after `docusaurus build`.** The dev server doesn't
   serve them.
7. **No local search fallback.** A local index (`@easyops-cn/docusaurus-search-local` or similar)
   would ship the whole index to every browser: ~3,500 pages, about 1,960 of them SDK
   reference pages. Agents already have `llms.txt`, the exports and the MCP server. Fern's "Ask AI" has no replacement.
8. **SPA page views.** GTM fires once per full page load. Docusaurus navigates client-side, so the
   GTM container needs a History Change trigger for page views after the first. Check the container
   before cutover. The attribution script gets `refresh()` on every route change.
9. **`lastmod` needs full git history.** CI checks out with `fetch-depth: 0`, and the Docker
   build keeps `.git` in its context. A shallow clone gives every page the same date, and without
   git the build stops. Set `SITEMAP_LASTMOD=off` to skip the dates.
10. **A trailing slash redirects.** Fern answers 200 for `/docs/<page>/`; nginx sends a 301 to
    `/docs/<page>`. `yarn test:nginx` checks the server config against a finished build.
11. **CDN caching.** If anything in front of nginx caches `/docs`, its cache key must include
    `Accept` (or it must honour `Vary: Accept`). Otherwise a Markdown response can be served to a
    browser.

## Belongs to other areas

- **Style:** favicon (`static/favicon.png` from `fern/assets/signalwire-favicon.png`),
  `theme-color` metas, the 404 page, where the search box sits in the navbar, and rendering the
  page actions from `customFields.platform.pageActions`. Fern has `og:dynamic: false` and no
  `og:image`, so there is no OG image to port.
- **Foundation:** the page title format. Fern renders `<Page> | SignalWire`.
- **Redirects:** `check:redirects` against the live URL list found four real problems in
  `fern/redirects.yml`: rules #11 and #12 redirect to `/docs/browser-sdk/v4/reference/participant`
  and `…/self-participant`, which only exist through Fern's `/v4/` alias; rule #154 sends
  `/docs/browser-sdk/js` to `/docs/browser-sdk/v3/js`, which isn't in the sitemap (Fern serves it
  anyway); rule #406 sends `/docs/platform/tools` to `/docs/platform`, which is a 307, not a page.
  The redirects area also needs the `/docs/browser-sdk/v4/*` alias and the product-root and
  version-root 307s (`/docs/platform` → `getting-started`, `/docs/browser-sdk/v3` → `/v3/js`).
  Both are done; see `notes/redirects.md`.
- **Content:** `lastmod` uses the `fern_source` frontmatter when content writes it, and the
  changelog index uses the changelog blog's title and description.

## Search

`typesense.signalwire.cloud`, the server the legacy docs used and the FreeSWITCH docs still use.
The site uses the legacy docs' collection name, `signalwire-docs`, so their search-only key works
unchanged. On 22 December 2026 the name was pointed at an index of the new site (71,371 records).
The legacy index it replaced had 6,143 records whose `developer.signalwire.com` URLs all redirect.

`signalwire-docs` is an alias. Each run fills a new collection, points the alias at it, and deletes
the one before.

### Keys

- **Search-only key:** in `scripts/platform/typesense.ts`. It ships to browsers, so it isn't a secret.
- **Indexing key:** the repository secret `TYPESENSE_API_KEY` in `signalwire/docs`. It can only read
  and write `signalwire-docs` collections. Typesense doesn't limit aliases by collection, though, so
  treat it as sensitive.

### At cutover

Move `deploy/github/search-index.yml` to `.github/workflows/`. It runs daily and by hand. Name the
deploy workflow in it to also index after each deploy. Before cutover it would crawl the Fern site
and find too little to index.

To refresh the index before then, crawl the new site wherever it runs. The records store
`https://signalwire.com` URLs either way.

```bash
docker run --rm -v "$PWD/website/deploy/search:/search:ro" \
  -e TYPESENSE_API_KEY -e TYPESENSE_HOST=typesense.signalwire.cloud \
  -e TYPESENSE_PORT=443 -e TYPESENSE_PROTOCOL=https \
  -e SCRAPE_ORIGIN=https://staging.example.com \
  --entrypoint pipenv typesense/docsearch-scraper:0.12.2 run python /search/scrape.py
```

### What a run costs

3,568 pages become 71,354 records, about 170 MB on disk and 130 MB of memory in Typesense. The crawl takes
about 100 seconds. If a run finds fewer than 30,000 records, `scrape.py` keeps the old index.

### Ranking

Checked with 42 queries against the first draft of the config: the best page came first in 37
(was 32) and in the top five in 40 (was 36). To tune it, change one thing at a time and compare.

- **Text match first, then page rank.** The theme's default sorts by `item_priority` alone, so any
  weak match in a favored section beat an exact title. Matches are put in 20 buckets, and
  `page_rank` in the scraper config decides within a bucket: guides, SWML and SDK overviews first,
  then v4 of the Browser SDK and the API reference, then per-language SDK reference, then the
  Compatibility API and the changelog, then Browser SDK v2 and v3.
- **Where the reader is counts.** On a Python or TypeScript reference page, or in Browser SDK v2 or
  v3, results from the same one win ties (`src/theme/SearchBar`).
- **The record's own heading outweighs its parents.** `hierarchy_radio.*` holds only the former.
- **`_`, `-`, `.` and `/` split words**, so "record call" finds `record_call`.
- **`page_rank`, not `priority`.** The scraper ignores `priority` without a word. The legacy config
  used it, so its cXML demotion never worked.
- **Results are grouped by `page`**, a hash `scrape.py` adds. Grouping by URL took over a second.
- **No code blocks, no response schemas.** They tripled the index and matched everything.
- **No embeddings.** Building them would take an estimated 40 minutes of five CPU cores per run.

## Cutover checklist

1. Move `agents.page-directive`, `page-actions.options.custom` and the root `llms.txt` out of
   `fern/docs.yml` / `fern/llms.txt` into `website/` (for example `website/static/llms.txt` and a
   small settings file), then point `fern-settings.ts` at them. Until then, `FERN_DOCS_YML` and
   `FERN_LLMS_TXT` override the paths.
2. Move `fern/js/signup-attribution.js` into `website/src/` and update the import in
   `src/clientModules/signupAttribution.ts`.
3. Move `deploy/github/docs-site.yml` to `.github/workflows/`. Delete `check.yml`,
   `preview-docs.yml` and `publish-docs.yml`, and update `check-links.yml` and
   `publish-postman.yml` (see below).
4. Replace the root `Dockerfile`, `Dockerfile.dev`, `docker-compose.yml` and
   `docker-compose.dev.yml` (Fern self-hosted) with the `.docusaurus` versions.
5. Root `package.json`: drop `start`, `start:dev`, `build`, `fern-check`, `fern-md-check` and the
   `fern-api` devDependency. `build:site`, `check:site` and `verify:site` replace them.
6. Turn search on: see [Search](#search).
7. Check the GTM container has a History Change trigger.

## Repo-tooling audit

Everything outside `website/` that assumes Fern. Nothing here was edited.

### scripts/

| File | Fern assumption | Needs at cutover |
|---|---|---|
| `scripts/check-links.js` | Scans `fern/` for links (`join(REPO_ROOT, 'fern')`), reads `custom-domain` from `fern/docs.yml` to remap preview sitemaps, retry timing "matches Fern's", `buildwithfern.com` sitemap examples in the help text | Scan `website/docs`, `website/changelog`, `website/snippets`; take the domain from `docusaurus.config.ts` (`url` + `baseUrl`) or a flag; replace the preview examples |
| `scripts/check-md-exports.js` | Crawls the `llms.txt` tree from `<base>/llms.txt`; strips the leading page directive; treats `# Page Not Found` (200) as a missing export; `--cross-check` maps URLs back to sources with `SOURCE_PATH_RE = /^fern\/products\/([^/]+)\/pages\/(?:(v\d+)\/)?/` and `git grep … fern/products/`; compares the browser-sdk sitemap with versioned llms.txt | Also treat a 404 as missing; rewrite `SOURCE_PATH_RE` and the `git grep` path to `website/docs/<product>/` (versioned docs live wherever content puts them); the "Fern components leaking unrendered" check still applies, since an unmapped component would leak the same way |
| `scripts/check-md-exports.test.js` | Fixtures with Fern paths and the stub | Update with the script |
| `scripts/export-rag-corpus.js` | Fetches each sitemap URL's `.md` with `Accept: text/markdown`; rejects `# Page Not Found` as "Fern returned a Page Not Found Markdown stub"; names the site root `index.md`; log header "Fern Markdown Corpus Export" | Works unchanged against the new site (same URLs, same negotiation, root export is `index.md`); accept 404 as missing; reword the Fern labels |
| `scripts/export-rag-corpus.test.js` | Same stub fixture | Update with the script |
| `scripts/utils/md-export.js` | Comment: "tools that read Fern's published Markdown" | Comment only |
| `scripts/postman/build-collection.mjs`, `rewrite-links.js`, `inline-examples.js` | Read `fern/apis/signalwire-rest/openapi.yaml` and `fern/apis/compatibility/openapi.yaml`; rewrite links to `https://signalwire.com/docs` | Only the spec paths, and only if `specs/` stops emitting into `fern/apis/`. The docs URLs stay the same |
| `scripts/README.md` | Describes Fern's Markdown export, the stub, and `buildwithfern.com` preview URLs | Rewrite those sections |
| `scripts/llm-agent-scenarios.md` | Scenarios run against the live site | Nothing, unless a scenario names a Fern path |
| `lychee.toml` | Excludes Fern "Ask AI" links and a phantom `/assets/images/…` URL that Fern renders from a CSS comment | Drop both excludes once Fern is gone |

### .github/workflows/

| File | Needs at cutover |
|---|---|
| `check.yml` (job `fern-check`: `yarn fern-check`, `yarn fern-md-check`, `FERN_TOKEN`) | Replaced by `docs-site.yml` |
| `preview-docs.yml` (`fern generate --docs --preview`) | Needs a new preview host (the Docker image, or a static host serving `build/` under `/docs`) |
| `publish-docs.yml` (`fern check`, `fern generate --docs`) | Replaced by building and deploying the image |
| `check-links.yml` | Parses the production URL from `fern/docs.yml` `instances:`; its failure instructions say to run `fern docs dev` and mention the Fern Writer. Take the URL from a variable, rewrite the instructions |
| `publish-postman.yml` | Path filters and `spec:` inputs on `fern/apis/*.yaml`. Only if the spec output moves |
| `stale-bot.yml` | Nothing |

### Root files

- `Dockerfile`, `Dockerfile.dev`, `docker-compose.yml`, `docker-compose.dev.yml`: the Fern
  self-hosted images. Replace with `Dockerfile.docusaurus` and `docker-compose.docusaurus.yml`.
- `package.json`: the Fern scripts and `fern-api` (see the cutover checklist).
- `README.md` (14 Fern mentions) and `CONTRIBUTING.md` (6): page locations under
  `fern/products/`, the `fern-check` table, `fern docs dev`, and "edit on GitHub" paths.

### CLAUDE.md

| Section | Needs at cutover |
|---|---|
| Intro ("Fern-powered", MDX under `fern/products/**/pages/`) | Docusaurus, and `website/docs/**` |
| "Root llms.txt is hand-maintained" (`fern/llms.txt`, `agents.llms-txt` in `fern/docs.yml`, product indexes "generated by Fern") | The new location of the root file, and "generated by `scripts/platform/llms-indexes.ts` from page `description`". The `## Products` section still needs the manual refresh |
| "Don't hand-edit generated output" (`fern/apis/*/openapi.yaml`) | New spec output paths, if they move |
| "Changelog" (`fern/products/platform/changelog/`, "Fern previews an entry by its opening content") | The new changelog folder; the rule about opening with a paragraph still holds for the blog list's truncated previews |
| "Verify" table (`yarn fern-md-check`, `yarn fern-check`, nav yml and `fern/redirects.yml`) | `yarn check:site` for MDX and redirects, `yarn build:site` + `yarn verify:site` for links and nav |
| "Never start the dev server" (`yarn start`, `yarn start:dev`, `fern docs dev`) | `yarn start`, `docusaurus start`, `docusaurus serve` |

### .claude/rules and .claude/docs

| File | Fern assumption | Needs at cutover |
|---|---|---|
| `docs-conventions.md` | `paths:` globs `fern/**/*.{mdx,md,yml,yaml}`; the where-things-live table (`fern/products/…`, `fern/apis/*`, `fern/snippets/**`, `fern/llms.txt`) | New globs and paths |
| `mdx-style.md` | Globs `fern/**/*.{mdx,md}`; glossary path under `fern/products` | New globs and path |
| `mdx-mechanics.md` | Title "MDX mechanics — Fern"; globs; nav in `fern/products/<product>/<product>.yml`; images in `fern/assets/images/**` referenced as `/assets/images/…`; `keywords` as a string because "Fern skips YAML lists"; `<llms-ignore>` semantics; "run `yarn fern-md-check` / `yarn fern-check`" | New nav source (nav.json/sidebars), image location, keyword handling as the Docusaurus build does it, the new check commands |
| `mdx-components.md` | Globs; "Fern's full default library"; snippets in `fern/snippets/`; `WebhookPayloadSnippet` `operationId` from `fern/apis/*/openapi.yaml`; custom components "registered in `docs.yml` → `fern/components/`"; "Fern's Markdown export flattens an untitled callout" | The Components area's `MDXComponents` and `src/components/custom`; untitled callouts no longer flatten: the export writes `> **Note**` for them |
| `mdx-diagrams.md` | Globs `fern/assets/images/img/*.svg`; dark mode "tracks Fern's theme", not Fern's `--accent` | New asset path; re-check against the Docusaurus theme's color-scheme handling |
| `mdx-capability-guides.md` | Glob `fern/products/*/pages/**/*.mdx`; exemplar paths; parent overview path; `fern/llms.txt` bullet; `fern/redirects.yml` | New paths |
| `mdx-reference-pages.md` | Glob; REST reference "renders from `fern/apis/*/openapi.yaml`" | New glob; spec path if it moves |
| `spec-conventions.md` | Says the specs emit into `fern/apis/` | Only if the output moves |
| `.claude/docs/mdx-style-reference.md` | "Fern platform notes" section (LLM surface, `<llms-only>`/`<llms-ignore>` as serve-time filters, snippets, fern-api version pin, `llms-full.txt`) | Rewrite for this build: the tags are applied at build time by `scripts/platform/markdown/`; `llms-full.txt` redirects to `llms.txt` |
