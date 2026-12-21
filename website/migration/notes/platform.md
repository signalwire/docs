# Platform area notes

What the platform area built, where it differs from Fern, and what has to change at cutover.
How to run things: [`website/README.md`](../../README.md).

## What was built

| Fern feature | Docusaurus replacement | Where |
|---|---|---|
| `agents.llms-txt` root file | `fern/llms.txt` copied byte for byte to `build/llms.txt` at the end of the build (path read from `fern/docs.yml`) | `scripts/platform/llms-plugin.ts` |
| Per-product `llms.txt` | Generated from nav.json, the sidebars and page `description` (fallback `subtitle`) | `scripts/platform/llms-indexes.ts` |
| `<url>.md` page export | `@signalwire/docusaurus-plugin-llms-txt` converts each built page, then the wrapper adds Fern's preamble and description | `config/platform.ts`, `llms-plugin.ts` |
| `agents.page-directive` | Read from `fern/docs.yml`, printed at the top of every export and index | `scripts/platform/fern-settings.ts` |
| `<llms-only>` / `<llms-ignore>` in exports | Rehype plugin: drops `llms-ignore`, unwraps `llms-only` | `scripts/platform/rehype-llms-tags.ts` |
| `Accept: text/markdown` | nginx `map` on `Accept`, plus `Vary: Accept` | `deploy/nginx/markdown-negotiation.conf`, `docs.conf` |
| Page actions (copy page, view as Markdown, ChatGPT, Claude) | `@signalwire/docusaurus-theme-llms-txt` copy-page menu; the custom entries from `fern/docs.yml` are passed to Style in `customFields.platform.pageActions` | `config/platform.ts` |
| Search (Fern Algolia + Ask AI) | Typesense DocSearch, gated on env vars, plus the scraper config | `scripts/platform/typesense.ts`, `deploy/search/typesense-scraper.json` |
| `analytics.gtm` | `presetOverrides.googleTagManager` `GTM-567VSN6` | `config/platform.ts` |
| `js: signup-attribution.js` | Client module that loads `fern/js/signup-attribution.js` unchanged after `window.load`, and calls its `refresh()` on route changes | `src/clientModules/signupAttribution.ts` |
| Sitemap with `lastmod` | Preset sitemap, `lastmod` from one `git log` over the Fern sources, homepage as `https://signalwire.com/docs` | `scripts/platform/sitemap.ts` |
| robots.txt | Written by the wrapper: allow all, plus the sitemap | `llms-plugin.ts` |
| `fern check` / `fern docs md check` | `check:mdx`, `build:strict`, `check:redirects`; plus `check:build` for platform outputs | `scripts/platform/*.mjs` |
| Fern hosting | `Dockerfile.docusaurus` (Node build, nginx serve), `docker-compose.docusaurus.yml`, CI workflow | repo root, `deploy/` |

## Matching what Fern serves today

These were checked with `curl` against the live site on 2026-12-21.

- **Export preamble.** Fern starts each export with `> This page is for <Product>.` (versioned
  pages: `> This page is for Browser SDK, version v3.` plus a list of the other versions' indexes,
  with the default labelled `v4 (default)`), then the page directive, then `# Title`, then
  `> description`. `decorateMarkdown` writes the same, and leaves an export alone if it already has it.
- **Product indexes.** Same section order as Fern: directive, `# Product`, `## Versions`,
  `## Docs`, `## API Docs`. When a product root is itself a page, Fern's landing note and that
  page's export are appended. Products over 200 pages (Fern collapses large products too; live,
  server-sdks has 1,964 URLs and browser-sdk 657) list one line per section, pointing at a
  per-section index ("section index (llms.txt) listing N pages"). The changelog index has
  `## Entries` with dates written like "December 1, 2026".
- **`llms-full.txt`.** Fern answers 301 to `/docs/llms.txt`. The plugin's full file is turned off
  and deleted, and nginx does the 301.
- **`/docs.md`, `.mdx`, `/browser-sdk/v4/…md`.** Fern serves all three. nginx rewrites them to
  the matching file.
- **Headers.** `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and Fern's
  `Permissions-Policy` are in `deploy/nginx/security-headers.conf`.
- **Head tags.** Each page links its export (`<link rel="alternate" type="text/markdown">`)
  and the root `llms.txt` (`type="text/plain"`), like Fern.

## Differences from Fern

None of these is visible on a rendered page. Humans decide whether any of them matters.

1. **Section index paths are approximations.** Fern names a collapsed section's index after its
   own nav slug, which isn't in nav.json. The generator uses the section's own page when it sits
   at the pages' common prefix, else the prefix, else the prefix plus the slugified label. Agents
   follow the links from the product index, so the exact path only matters to anyone who bookmarked
   a Fern section index.
2. **OpenAPI/AsyncAPI links are not listed.** Fern's product indexes end with
   `## OpenAPI Specification` / `## AsyncAPI Specification` links to its own spec endpoints. The
   Docusaurus build has no equivalent URL yet. If the API reference area publishes the specs at a
   stable path, add a section in `renderScopeIndex`.
3. **Exports come from the built HTML, not the MDX source.** So they show what a reader sees:
   rendered components, resolved snippets, real tables. Links inside exports point at `.md` URLs
   (`relativePaths`), where Fern keeps the HTML URLs.
4. **No `Link:` response headers on pages.** The export is linked from the `<head>` instead. No
   script in this repo reads response headers for it.
5. **A missing `.md` is a real 404.** Fern answers 200 with a `# Page Not Found` Markdown stub.
   `scripts/check-md-exports.js` and `scripts/export-rag-corpus.js` look for that stub, so they
   need to accept a 404 too (see the audit below).
6. **`llms.txt` and the exports only exist after `docusaurus build`.** The dev server doesn't
   serve them.
7. **No local search fallback.** A local index (`@easyops-cn/docusaurus-search-local` or similar)
   would ship the whole index to every browser: ~3,500 pages, about 1,960 of them SDK
   reference pages. Agents already have `llms.txt`, the exports and the MCP server. When the
   Typesense variables aren't set, the site has no search box. Humans pick the final provider
   (Typesense, Algolia DocSearch, or another).
8. **SPA page views.** GTM fires once per full page load. Docusaurus navigates client-side, so the
   GTM container needs a History Change trigger for page views after the first. Check the container
   before cutover. The attribution script gets `refresh()` on every route change.
9. **`lastmod` needs full git history.** CI checks out with `fetch-depth: 0`, and the Docker
   build keeps `.git` in its context. A shallow clone gives every page the same date. Set
   `SITEMAP_LASTMOD=off` to skip it.
10. **nginx was not run.** Docker wasn't available while building this, so `nginx -t` (which the
    Dockerfile runs) has not been run yet. Run `docker build -f Dockerfile.docusaurus .` once
    before relying on the config.
11. **CDN caching.** If anything in front of nginx caches `/docs`, its cache key must include
    `Accept` (or it must honour `Vary: Accept`). Otherwise a Markdown response can be served to a
    browser.

## Belongs to other areas

- **Components:** `<llms-only>` renders as a plain custom element, so its text is **visible to
  human readers** in the HTML today. Map `llms-only` in `MDXComponents` to something hidden from
  people but still in the HTML, such as `<div data-llms="only" hidden>`. The export plugin keeps
  it either way. `<llms-ignore>` can render its children; the export drops it. `MIGRATION.md`
  says "the llms-txt plugin understands them". It doesn't: 2.0.0-alpha.7 has no code for these
  tags, which is why `rehype-llms-tags.ts` exists.
- **Style:** favicon (`static/favicon.png` from `fern/assets/signalwire-favicon.png`),
  `theme-color` metas, the 404 page, where the search box sits in the navbar, and rendering the
  page actions from `customFields.platform.pageActions`. Fern has `og:dynamic: false` and no
  `og:image`, so there is no OG image to port.
- **Foundation:** the page title format. Fern renders `<Page> | SignalWire`. Turn
  `onBrokenLinks` to `throw` once content is complete; `build:strict` fails on broken links
  either way.
- **Redirects:** `check:redirects` against the live URL list found four real problems in
  `fern/redirects.yml`: rules #11 and #12 redirect to `/docs/browser-sdk/v4/reference/participant`
  and `…/self-participant`, which only exist through Fern's `/v4/` alias; rule #154 sends
  `/docs/browser-sdk/js` to `/docs/browser-sdk/v3/js`, which isn't in the sitemap (Fern serves it
  anyway); rule #406 sends `/docs/platform/tools` to `/docs/platform`, which is a 307, not a page.
  The redirects area also needs the `/docs/browser-sdk/v4/*` alias and the product-root and
  version-root 307s (`/docs/platform` → `getting-started`, `/docs/browser-sdk/v3` → `/v3/js`).
  nginx includes `deploy/redirects/nginx/*.conf` in the server block and
  `deploy/redirects/nginx/http/*.conf` in the http block (for `map`s).
- **Content:** `lastmod` uses the `fern_source` frontmatter when content writes it, and the
  changelog index uses the changelog blog's title and description.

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
6. Set the Typesense variables (or the chosen provider's) in CI and run the scraper after deploy.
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
| `mdx-components.md` | Globs; "Fern's full default library"; snippets in `fern/snippets/`; `WebhookPayloadSnippet` `operationId` from `fern/apis/*/openapi.yaml`; custom components "registered in `docs.yml` → `fern/components/`"; "Fern's Markdown export flattens an untitled callout" | The Components area's `MDXComponents` and `src/components/custom`; check whether untitled callouts still flatten in the new export (they come from HTML now) |
| `mdx-diagrams.md` | Globs `fern/assets/images/img/*.svg`; dark mode "tracks Fern's theme", not Fern's `--accent` | New asset path; re-check against the Docusaurus theme's color-scheme handling |
| `mdx-capability-guides.md` | Glob `fern/products/*/pages/**/*.mdx`; exemplar paths; parent overview path; `fern/llms.txt` bullet; `fern/redirects.yml` | New paths |
| `mdx-reference-pages.md` | Glob; REST reference "renders from `fern/apis/*/openapi.yaml`" | New glob; spec path if it moves |
| `spec-conventions.md` | Says the specs emit into `fern/apis/` | Only if the output moves |
| `.claude/docs/mdx-style-reference.md` | "Fern platform notes" section (LLM surface, `<llms-only>`/`<llms-ignore>` as serve-time filters, snippets, fern-api version pin, `llms-full.txt`) | Rewrite for this build: the tags are applied at build time by `rehype-llms-tags.ts` and Components; `llms-full.txt` redirects to `llms.txt` |
