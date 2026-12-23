# Migration status (integration)

State of `devon/docs/docusaurus-migration` after the six Build branches were merged and the full
pipeline was run (2026-12-21). Docusaurus 3.10.2, React 19.3.1, Node 22.

## What works

A full build regenerates the whole site from `fern/` and passes every check:

```sh
yarn install                          # repo root; yarn.lock regenerated here
cd website
yarn build:full                       # gen:api, migrate:content, gen:redirects, docusaurus build
yarn verify:slugs                     # every live URL is a built page
node scripts/api-reference/verify-build.mjs build
yarn check:redirects --build build
yarn check:build                      # llms.txt, exports, sitemap, GTM, robots
```

- **Every live URL is served at its identical path.** All 3568 paths in `live-urls.txt` are built
  pages (not redirect stubs), and an nginx container serving `build/` with the platform and
  redirects config answers 200 for all 3568.
- **Content:** 2925 MDX pages and 69 changelog posts, converted from `fern/` in about 7 seconds,
  plus 21 sidebars and `nav.json`.
- **API reference:** 581 of 581 pages at their live URLs (REST 320, Relay server 78, Relay client
  98, Compatibility REST 85), each with the live canonical URL. Their sidebars are spliced into
  the content sidebars (`content-report.json` shows `spliced: true` for all four API nodes).
- **Components:** every Fern MDX tag renders through `src/theme/MDXComponents.tsx`, with Fern's
  class names and ids. All 1021 spec-component uses resolve at build time.
- **Style:** the Fern chrome: header, product switcher, version dropdown, header tabs, sidebar,
  page header, page-actions toolbar, TOC, prev/next, light and dark.
- **Redirects:** all 408 `fern/redirects.yml` rules, plus Fern's implicit redirects, ship as
  nginx maps (`provisioning/nginx/`), the only redirect layer. Chains are flattened to one hop.
- **Platform:** the root `/docs/llms.txt` is a byte-for-byte copy of `fern/llms.txt`. The build
  also writes 365 product, section and changelog indexes and a `.md` export of every page, and
  nginx answers `Accept: text/markdown`. GTM, the signup-attribution script, the sitemap with
  lastmod and robots.txt are in place.
- **Broken links fail the build.** For a full build, `onBrokenLinks`,
  `onBrokenMarkdownLinks` and `onBrokenMarkdownImages` are now `'throw'`, and the build passes
  with them. `onBrokenAnchors` stays at `'warn'` (see below). Fixture and placeholder builds
  stay at `'warn'`, because their sample nav links to pages they don't contain.
- `yarn typecheck` and `yarn build:fixtures` both pass.

## Numbers

| | Count |
|---|---|
| Docs pages built (content + API) | 3506 (2925 + 581) |
| Changelog posts | 69, plus the index |
| Routes in `build/` that are pages | 3589 |
| HTML files in `build/` | 6946 in the Dec 21 build: the 3589 pages, `404.html`, and 3356 redirect pages that the next build no longer writes |
| Markdown exports / llms.txt files | 3576 / 323 (the root file plus 322 generated indexes, the paths Fern served) |
| Sitemap entries | 3570 (275 have no `<lastmod>`) |
| Full build time | 3.5 to 9 minutes on this machine; `build/` is 575 MB |

### Live URLs

| | Before integration fixes (first full build) | After |
|---|---|---|
| Live URLs | 3568 | 3568 |
| Missing from build | **0** | **0** |
| Built, not in the live list | 22 | 21 |

The 21 extra routes are expected:

- the Browser SDK v2 and v3 first pages (`/docs/browser-sdk/v{2,3}/js`), which Fern serves but
  leaves out of the sitemap, and which redirects land on
- 6 hidden or noindex TTS pages, which Fern also serves by URL
- 13 changelog tag pages (`/docs/platform/changelog/tags/**`)

The changelog `/archive` page was turned off during integration (`archiveBasePath: null`). The
area branches arrived complete, so no live-URL class needed fixing at integration. The first
full build already matched 3568 of 3568.

### Redirects by class (`generated/redirects.json`)

| Class | Count |
|---|---|
| `fern/redirects.yml` rules | 408: 399 exact, 9 wildcard, 0 param; 2 of them have external destinations |
| Implicit: section and product roots (307 to the first page, from a live snapshot) | 117 |
| Implicit: Browser SDK `/v4/...` copies of default-version pages (308 to the unversioned page) | 484 |
| nginx exact keys | 1012 (890 permanent, 122 temporary) |
| nginx regex rules | 11 (2 derived from flattening) |

`check:redirects --build build`: all 8 checks pass. There are 4 informational warnings, all
listed in `notes/redirects.md`. `test:nginx` runs real nginx on the build: all 1012 exact rules and
2809 wildcard URLs return the expected status and Location, and all 3568 live URLs answer 200.

### Broken links and anchors (full build)

| | First full build | After |
|---|---|---|
| Broken links | 3 | **0** |
| Broken anchors | 125 (on 78 pages) | 125 (on 78 pages) |
| Broken Markdown links and images | 0 | 0 |

The 3 broken links, and how they were fixed:

- **2 × `/docs/browser-sdk/v4`.** The link sits in an OpenAPI description that the spec
  components expand at build time, so `migrate:content` never sees it. A new remark plugin,
  `scripts/redirects/remark-redirect-links.ts`, rewrites any build-time link whose path is a
  one-hop redirect source in `generated/redirects.json` to that redirect's destination.
- **1 × `/docs/llms.txt`** (homepage). The file is written after the build, so the link checker
  can't see it. The same plugin turns links to non-route files (`llms.txt`, `.md`, `.xml`) into
  `pathname://` links.

**All 125 broken anchors are broken on the live Fern site too.** I fetched each of the 40 target
pages from signalwire.com/docs: none of the 125 fragments exists as an id there. By class:

| Class | Count | Where to fix |
|---|---|---|
| Browser SDK v4 reference: links to `#name$` and camelCase ids, where Fern's ParamField id drops the `$` (for example `#history$` vs `history`) | 92 | `fern/products/browser-sdk/**` (or its generator) |
| Browser SDK v3 reference: method anchors with no matching heading | 12 | `fern/products/browser-sdk/**` |
| SWML reference and guides: renamed headings (`#when-then-params`, `#document-fetching-webhook`, …) | 12 | `fern/products/swml/**` |
| Platform TTS page linking to SWML param ids that don't exist (`#paramsheygen_model`, …) | 4 | `fern/products/platform/**` |
| Server SDKs reference | 2 | `fern/products/server-sdks/**` |
| REST webhook descriptions with Redoc-style `#tag/calls/webhook/...` anchors | 3 | TypeSpec under `specs/` |

Flip `onBrokenAnchors` to `'throw'` once those source fixes land on `main` and are re-synced with
`migrate:content`.

## Integration changes

Changes made on this branch, beyond the six merges:

- **`website/package.json` conflicts:** script entries were unioned. `check:redirects` is now the
  redirects area's full check (`scripts/redirects/check.mjs`). Platform's lint of the raw
  `fern/redirects.yml` was renamed `check:redirects:rules`: it still reports 4 rule-level issues
  that the redirects generator already resolves.
- **`yarn.lock`** regenerated for `@mdx-js/mdx`, `remark-directive`, `lodash` and
  `docusaurus-theme-search-typesense`.
- **Component classes vs style selectors** (`src/components/fern/README.md` vs
  `notes/style.md`). Style's CSS now reads:
  - `--fern-card-cols`, the property the components set
  - `.fern-card-body`
  - `.fern-accordion-group`
  - the Fern `Tabs` markup (`.fern-tabs-list`, `.fern-tab[data-state]`, `.fern-tab-panel`)
- **`<llms-only>` was visible to human readers on 98 pages.** The llms-txt plugin now removes the
  text before MDX runs, so it is in the `.md` export only. `<llms-ignore>` leaves no wrapper.
- **Page actions:** the toolbar's three custom entries now come from
  `customFields.platform.pageActions`, which platform reads from `fern/docs.yml`. The static list
  is the fallback, and the style icon plugin also collects those icons.
- **Icons:** `NavIcon` (style) falls back to the components icon registry, which has Free
  stand-ins for Pro-only names. The 9 nav and product icons that drew nothing (planet-ringed,
  browser, rectangle-api, …) now render a stand-in.
- **`/docs/apis-2/llms.txt` and other `-2` section indexes.** Platform guessed section index
  paths, and the guesses collided. Content now writes `customProps.fernPath` on sections and
  folders: the nav slug path, with skip-slug ignored. Platform names section indexes after the
  section's own page, else after that path. All 323 paths Fern served now exist, with the same pages;
  `check:build` compares the build with `migration/live-llms-indexes.txt`.
- **Changelog exports had no preamble, no `text/markdown` alternate link and no changelog
  llms.txt.** The cause: the Docusaurus 3.10 blog content no longer carries
  `blogListPaginated`. Platform's `llms-plugin.ts` now derives the list permalink from
  `blogTagsListPath`. `check:build` also no longer counts client redirect stubs as pages
  (3356 false errors before), and now reports 0 errors.
- **nginx (platform + redirects):** the two halves did not fit together, so `nginx -t` failed.
  Fixed:
  - the Dockerfile now copies `deploy/redirects/nginx.conf` to `docs-redirects/http/` and
    `redirects-server.conf` to `docs-redirects/`
  - the redirects maps are included before any other `map` (the first map block fixes
    `map_hash_*`)
  - the duplicate `absolute_redirect` and `map_hash_*` directives and a duplicate `text/html`
    charset type are removed

  `nginx -t` now passes in `nginx:alpine`. Serving the real build answered 200 for all 3568 live
  URLs and matched all 253 sampled redirects. It also served `.md` and `Accept: text/markdown`
  as `text/markdown; charset=utf-8`, served `/docs/llms.txt`, `/docs` and a `$` URL, returned
  301 for a trailing slash and 404 for an unknown path. (Since replaced by one
  `provisioning/nginx/nginx.conf` plus generated maps.)
- **`docusaurus.config.ts`:** broken-link settings now depend on `IS_FULL_BUILD` (new in
  `config/paths.ts`).
- **`config/content.ts`:** turned off the changelog archive page.
- **`MIGRATION.md`:** updated for the contract changes the areas reported:
  - a page's own `sidebar-title` wins over the nav label
  - top-level folders render as fixed headings
  - snippets are inlined
  - the llms tags are rendered by components and applied by platform
  - the broken-link policy and the post-build checks

## Remaining work

Owners are area names. "Docs authors" means a source fix in `fern/` or `specs/`, which this
migration doesn't touch. `migrate:content` picks those fixes up.

### Decisions for humans

1. **Font Awesome Pro (components, style).** Only the Free packs are installed: 67 icons draw in
   solid instead of regular, and 21 Pro-only names show a Free stand-in. The fix is to add
   `@fortawesome/pro-regular-svg-icons` and `pro-solid-svg-icons`, which needs a token in `.npmrc`
   or CI. Both icon plugins pick them up with no code change.
2. **Search (platform).** The production index and the `TYPESENSE_API_KEY` secret are in place.
   Still to do: turn on `search-index.yml` at cutover. See `notes/platform.md`, "Search".
3. **Visual review (style).** The build was checked only by reading HTML and CSS; nobody has
   looked at it. Someone needs to preview it, light and dark, desktop and mobile, against the
   live site.

### Content

4. **Two links point at pages that don't exist in `fern/` either:**
   `server-sdks/.../skill-base/skill-data` and `skill-base/validate`. Owner: docs authors.
5. **Mojibake in `compatibility-api/pages/cxml/reference/voice/say.mdx`** (`pɪˈkɑːn` was
   double-encoded). It causes the build's one SSG minifier warning. Owner: docs authors.
6. **Changelog details (content, style).**
   - Docusaurus slugs the tag `e911` as `e-911`.
   - The 13 tag pages have no Fern equivalent: Fern filters with `?filter=`.
   - Heading ids on the index are not date-prefixed as they are on Fern.
   - The changelog pages show no Platform sidebar (`blogSidebarCount: 0`); someone has to decide
     whether to show it.
   - The feed is `rss.xml` / `atom.xml`, while Fern announces `<changelog URL>.rss`. Redirects
     could map `/docs/platform/changelog.rss` to the feed.
7. **Two code-fence titles that look like typos** are kept as Fern shows them: `npm2yarn` and
   `andJSON`. Owner: docs authors.

### Components

8. **Fern components have no build-time conversion.** `remark-fern` and `llmsTags` are gone:
   each Fern tag is a component of the same name. Spec components read the OpenAPI specs at
   render time (`src/components/fern/spec`), loaded on demand from `src/plugins/spec-data`'s JSON
   modules. `<ParamField toc>` is ignored, matching Fern, whose "On this page" never lists fields
   (checked on error-codes, rcs/send-messages, streams/update, swml/reference/variables). Field
   and accordion ids are made page-unique at render time (`utils/pageIds.tsx`), as Fern does.
   One difference remains: heading ids are fixed at compile time, so a heading that follows
   same-named fields keeps the bare id, while on Fern it takes the next number
   (`gather-input#input-options-2` lands on the second field instead of the heading). Spec
   components render without `<Suspense>`: React streams any boundary over 12.8 KB out of place,
   which emptied those spots in the Markdown export.
9. **Not ported:** Fern's "Try it" explorer link, the property-path popover, and zoom for images
   outside `<Frame>`.
10. Two `EndpointSchemaSnippet`s on one page would produce duplicate ids. No content page does
    this today.

### Style

11. **Fence defaults** are not implemented yet: line numbers on, `maxLines` 20, and `startLine`
    as the line a block opens scrolled to.
12. **Two icon registries.** `signalwire-style-icons` and `signalwire-fern-icons` overlap.
    `NavIcon` now falls back to the second, but one of them should go.
13. **Version switch** goes to the target version's first page. Fern tries the same page in the
    other version first. A per-page version map in `nav.json` (content) would allow it.
14. The mobile sidebar breakpoint is 997px (Docusaurus); Fern's is 1024px.

### API reference

15. **The `.md` exports of openapi-docs pages are thin.** The request section renders as empty
    comments, and schemas come out as bullet lists (for example
    `build/apis/rest/queues/list-queues.md`). Fern's exports carry full request and response
    detail. Owners: api-reference and platform.
16. Relay `calling.ai` is about 840 KB of MDX and is the slowest page to build.
17. **calling-rpc (OpenRPC) is not generated.** No nav entry uses it, so it has no live URLs
    either.

OpenAPI pages use the theme's modern layout with presentation swizzles (`src/theme/ApiItem/Layout`,
`ParamsDetails`, `ParamsItem`, `SchemaItem`, `StatusCodes`, `src/components/api`): one page
header with Fern's URL bar, Path/Query/Request/Response/Errors sections, Fern property rows,
and a sticky snippet aside. Still different from Fern: no "Authentication" section, no
"Optional" label on request fields, nested objects open in the theme's bordered box, and the
Relay (AsyncAPI) pages keep the guide layout.

### Platform

18. **The Docker image hasn't been built end to end** (`docker build -f Dockerfile.docusaurus .`).
    The serve stage was built from a finished build and passes `test:nginx`; the build stage has
    only been linted (`docker build --check`).
19. **GTM** needs a History Change trigger in the container for page views after the first one.
    Not checked.
20. **275 sitemap entries have no `<lastmod>`:** 231 REST and 43 Compatibility pages generated by
    openapi-docs, plus the changelog index. The OpenAPI pages resolve to no tracked source file.
    api-reference could stamp `fern_source: fern/apis/<api>/openapi.yaml` on them.
21. **Smaller differences from Fern:**
    - A missing `.md` is a real 404 (Fern answers 200 with a stub), so
      `scripts/check-md-exports.js` and `export-rag-corpus.js` need updating at cutover.
    - The API indexes link to each raw spec file (`/docs/openapi/signalwire-rest-api.json`), where
      Fern links to an HTML list of them.
22. **Cutover checklist** (in `notes/platform.md`):
    - move `deploy/github/docs-site.yml` into `.github/workflows/`
    - move the page directive, the custom page actions, `llms.txt` and `signup-attribution.js`
      out of `fern/`
    - replace the root Fern Dockerfile, compose files and `package.json` scripts
    - update `CLAUDE.md` and `.claude/rules`

### Redirects

23. **The 117 section-root redirects come from a live snapshot.** Re-run `probe-live.mjs` after
    any nav change while Fern is still up.
24. `/docs/browser-sdk/v4/<page>` was a 200 copy on Fern and is now a 308 to the unversioned
    page.
25. **Redirects exist only in nginx.** `docusaurus serve` or a plain static host answers 404 for an
    old URL.

### Foundation / integrator

26. **`onBrokenAnchors` stays at `'warn'`** until the 125 source anchors above are fixed.
27. **Build time and size.** A full build takes 3.5 to 9 minutes and writes 575 MB. The
    api-reference plugin that shares chunks in the server build is global, and it keeps
    `build/__server` around 100 MB.
