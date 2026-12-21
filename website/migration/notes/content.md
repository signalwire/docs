# Content migration notes

How `yarn migrate:content` (`website/scripts/migrate/`) turns `fern/` into the Docusaurus content
tree, what it checked, and what still needs another area. The contract is `website/MIGRATION.md`;
where this file disagrees with it, the reason is given here.

## Commands

| Command | What it does |
|---|---|
| `yarn migrate:content` | Regenerates `docs/` (except `docs/api-reference/**`), `changelog/`, `snippets/`, `static/assets/`, `generated/{sidebars.js,nav.json,changelog.json}`, `migration/url-ownership.json` and `migration/content-report.json`. About 6 s. Idempotent: unchanged files are not rewritten, stale files are deleted, so a re-run after `git pull` is a clean re-sync. `--strict` exits 1 if an MDX-owned live URL isn't produced. |
| `yarn migrate:check` | Compiles every generated file with MDX 3 (GFM + directives + frontmatter, like Docusaurus) in about 8 s, and flags what compiles but breaks at render time: string `style`, HTML attribute names, undefined `{identifiers}`, JSX components that `src/theme/MDXComponents.tsx` doesn't provide. It also prints every component name in use. |
| `node scripts/migrate/compare-live-sidebars.mjs [--per N]` | Dev tool, not part of the build. Fetches a sample of live pages (cached in `$TMPDIR/signalwire-live-sidebars`), parses Fern's server-rendered sidebar, and compares the visible labels, hrefs and order with `generated/sidebars.js`. |

`content-report.json` lists everything the last run noticed: counts, transforms applied, API splice
state, content pages not in the sitemap, orphans, unused snippets, unresolved links and warnings.

## Results (run of 2026-12-21)

- 2925 pages, 69 changelog entries, 21 sidebars. `yarn build` succeeds in about 35 s and writes 3009 pages.
- Live URLs: 3568 = **2987 content** + **581 api-reference** + 0 unassigned (`migration/url-ownership.json`).
- `yarn verify:slugs` matches all 2987 content-owned live URLs. The 581 it reports missing are exactly the
  api-reference-owned URLs (`/docs/apis/rest/**`, `/docs/apis/relay/{server,client}/**` endpoint pages,
  `/docs/compatibility-api/rest/**`). 22 built routes aren't live, and every one is expected (see below).
- `migrate:check`: 3029 files, 0 compile errors. The only render-time gap is two component names the
  Foundation fallback doesn't list (see "For components").
- Live sidebar comparison: 169 of 170 sampled pages match exactly (labels, hrefs, order, which folders are
  open). The one difference is a Fern quirk: on `/docs/browser-sdk/reference` itself, Fern renders its
  sidebar links with the `/v4` alias.
- Broken links in the build: 153 targets. 152 are api-reference pages that don't exist yet, and the other is
  `/docs/llms.txt` (platform). Broken anchors: 305, almost all ids that Fern components generate (see
  "For components").

## URL resolution (how Fern does it, reimplemented in `lib/nav.mjs`)

- The base is `/docs` plus the product slug (`""` for the `/` product). For a **non-default** version,
  the version slug follows. Fern's first listed version is the default and is served unversioned
  (Browser SDK v4 = `/docs/browser-sdk/...`, v3 = `/docs/browser-sdk/v3/...`, v2 = `/docs/browser-sdk/v2/...`).
- **A frontmatter `slug` is absolute within its product and version.** URL = base + frontmatter slug,
  whatever tabs, sections and folders sit above the page. `slug: /` is the product (or version) root,
  and a leading `/` changes nothing (`/auto-top-up` = `auto-top-up`). Every page except the changelog has
  a frontmatter slug, so this one rule produces 2923 of the 2925 URLs. The comment on the Platform tab
  in `platform.yml` describes the same behavior.
- Without a frontmatter slug, the URL is base + tab slug + variant slug + section and folder segments +
  the nav `slug` or the slugified nav title. Each segment is the node's `slug` or its slugified title,
  and is dropped when the node has `skip-slug: true`. Only the changelog relies on this today
  (`/docs/platform/changelog`, thanks to `skip-slug` on the Platform tab).
- `hidden: true` pages (6 TTS pages) are built and routable and stay in the sidebar with
  `customProps.hidden`. They carry `noindex`, so they're not in the live sitemap, which is expected.
- Pages that no nav entry reaches are not served by Fern, and are not generated:
  `server-sdks/pages/guides/{add-chat,add-video,send-messages}/overview.mdx`. All three have
  `slug: overview`, so if they were added to the nav they would collide at `/docs/server-sdks/overview`.
- Built but not live (22): `/docs/browser-sdk/v2/js` and `/docs/browser-sdk/v3/js` are the first page of
  each deprecated version. Fern serves both and lists them in the sidebar, but leaves them out of its
  sitemap. Then the 6 hidden TTS pages, and 14 Docusaurus blog extras (`/docs/platform/changelog/archive`,
  `/tags`, `/tags/<tag>`).
- Fern also serves the default version under its slug (`/docs/browser-sdk/v4/...` is the same page as
  `/docs/browser-sdk/...`, as the comment in `fern/redirects.yml` says). Those URLs aren't in the sitemap,
  so they aren't built. **Redirects area:** add `/docs/browser-sdk/v4/:path*` → `/docs/browser-sdk/:path*`
  so old links keep working.
- One Fern page starts with a UTF-8 byte-order mark (`compatibility-api/pages/cxml/core/overview.mdx`).
  The converter strips it. Without that, its frontmatter was read as body text and the page landed at
  the wrong URL.

## Sidebars and nav.json (`generated/sidebars.js`, `generated/nav.json`)

Shapes follow MIGRATION.md. Ids: `<product>[-<version>][-<tab>][-<variant>]`, for example `home-home`,
`platform-calling`, `browser-sdk-reference`, `browser-sdk-v3-click-to-call`,
`server-sdks-reference-typescript`, `apis-relay-client`, `swml-reference`, `call-flow-builder`.
Rules checked against the live sidebars:

- **Folder order:** entries with a frontmatter `position` come first, ascending. The rest follow, ordered
  case-insensitively by the frontmatter **`title`**, not the sidebar label. For example, "Multilingual
  voice" (title "Build multilingual voice applications") sorts first in AI > Guides. Position ties sort
  the same way. A subfolder sorts by its `index.mdx`'s position and title.
- **Labels:** frontmatter `sidebar-title`, then `title` (`folder-title-source: frontmatter`). A folder
  with no `index.mdx` is titled from its directory name (`PBX-Systems` → "PBX Systems").
- **Deviation from MIGRATION.md:** when a nav entry says `page: Foo` but the page sets `sidebar-title`,
  Fern shows the `sidebar-title` ("Click-to-Call", not "Click-to-Call Widget"; "Users", not
  "Subscribers"). The generator follows the live site. Without a `sidebar-title`, the nav label wins
  over `title` ("Overview" for the page titled "Calling").
- A subfolder's `index.mdx` becomes the category `link`. `overview.mdx` is an ordinary page.
  Directories that hold only `.mdx.draft` files are dropped, as Fern drops them
  (`ai/guides/prompt-engineering/advanced-techniques`).
- **Heading vs collapsible:** a section or folder directly in a tab/variant layout renders as a fixed
  heading (`collapsible: false`), unless the yml gives `collapsed:`. In that case it's collapsible and
  follows the value (Server SDKs reference folders are open). Nested sections and folders (including a
  folder inside a section, like Browser SDK > Entities > SignalWire) are collapsible and start
  collapsed. Docusaurus expands the active page's category, as Fern does. `customProps.fernKind` says
  which Fern node produced each item.
- When Fern lists the same page twice, the first occurrence is the `doc` item and later ones are `link`
  items. No such page exists today.
- `customProps.icon` keeps Fern's icon string verbatim. File icons are rewritten to a site path relative
  to `baseUrl`: SWML's `./assets/icons/swml.svg` and cXML's `../../assets/icons/cxml_file.svg` become
  `/assets/icons/…`, so use `useBaseUrl()`.
- **API splice:** 4 `api:` nodes (`signalwire-rest`, `relay-server`, `relay-client`, `compatibility`). With
  no `generated/api-sidebars/<name>.json` yet, each becomes a single link to the first api-reference-owned
  live URL under the API's prefix, and the run warns. Once api-reference writes the JSON,
  re-running `migrate:content` splices it in (inlined when `flattened: true`).
- `nav.json`: product hrefs are the first non-link tab's first page (Home → `/docs`, Platform →
  `/docs/platform/getting-started`). Link-only tabs (Home's Platform/Calling/AI/Messaging, Platform's
  Home, v4's Click-to-Call) carry `isLink` and the Fern `href`. Every sidebar location carries its
  `version`, including the default (`v4`), so `locateSidebar()` finds the version's tabs. Compatibility
  API's `landing-page:` is the same doc as its Core folder's first page (`/docs/compatibility-api`), so
  it needs nothing extra.

## Page conversion rules (`lib/mdx.mjs`, `lib/frontmatter.mjs`)

Edits are positional splices into the original text. remark-mdx parses only to find offsets, and nothing
is re-serialized, so everything not listed here stays byte-for-byte as Fern had it. All Fern pages already
compile as MDX 3. These rules fix what Docusaurus/React render differently.

| Rule | Count | Detail |
|---|---|---|
| Frontmatter | all | Per the MIGRATION.md table. `slug` is replaced by the resolved absolute slug. `fern_source` is added. `id` → `fern_id`. `position` → `sidebar_position`. `noindex` → key plus `<head><meta name="robots" content="noindex" /></head>`. |
| `headline` | 1 (`swml/pages/get-started/index.mdx`) | Fern uses it as the HTML `<title>` (`SWML \| SignalWire Markup Language \| SignalWire`; the H1 stays "Introduction to SWML"). Mapped to the `headline` key plus `<head><title>… \| SignalWire Docs</title></head>`. The suffix matches the Docusaurus site title. |
| Dropped keys | x-custom 39, excerpt 6, author 3, coauthor 1 | Nothing in Fern renders them. |
| Snippets inlined | 128 | `<Markdown src="/snippets/…" />` is replaced by the converted snippet body at the same indentation (recursively). Snippet imports are hoisted. See "Snippets" for why this differs from the brief. |
| `class` → `className`, `tabindex` → `tabIndex` (and the other HTML-to-React renames) | 167 + 2 | Intrinsic (lowercase) elements only. |
| `style="…"` → `style={{…}}` | 1 (`call-flow-builder/pages/core/overview.mdx` iframe) | React throws on string styles during SSG. Other `style` strings are inside code fences and are left alone. |
| `/assets/…` in JSX attributes → `/docs/assets/…` | 69 | Raw JSX attributes aren't base-path-rewritten. Markdown images keep `/assets/…`: Docusaurus resolves them from `static/` and fingerprints them. |
| Code-fence titles | 35 | Fern takes the free text of the meta as the title (```` ```ts Browser {1} ````) → `title="Browser" {1}`. `{lines}`, `title="…"`, `maxLines`, `startLine`, `wordWrap` are kept in the metastring. Docusaurus ignores the last three, so style's CodeBlock can implement them. Kept verbatim as titles, as Fern shows them: `npm2yarn` (browser-sdk v3 signalwire-client overview) and `andJSON` (call-flow-builder execute-swml). Both look like source typos. |
| Heading ids | 84 | Fern's `## Title [#id]` → `## Title {/* #id */}`. The `{#id}` form doesn't parse, because `future.v4` turns off MDX 1 compat. |
| Undefined `{identifier}` | 3 | Escaped to literal text: `{query}` in `typescript/agents/skills/wikipedia-search.mdx`, and `${VAR}` ×2 in `typescript/agents/configuration/config-loader/index.mdx`. They're prose placeholders, and MDX would throw a ReferenceError. |
| Internal links | 1424 | See "Links". |

Kept as-is on purpose: every Fern component tag and prop, `<llms-only>` / `<llms-ignore>`, MDX comments,
`import { VoiceWidget } from "@/components/index"` (17) and `SigmondWidget` (homepage), and `/docs/…`
links. Docusaurus's `<Link>` leaves a path that already starts with `baseUrl` alone, and the
broken-link checker validates it. The build proves both.

### Links (`lib/links.mjs`)

Fern answers some URLs that have no page of their own, and pages link to them. Docusaurus would report
those links as broken (or depend on a redirect), so each one is rewritten to the page Fern ends up on.
A link is only rewritten when the result is a page this site builds.

- default-version alias, `/docs/browser-sdk/v4/x` → `/docs/browser-sdk/x`: 1354
- a `fern/redirects.yml` rule, first match wins, `:param` / `:name*`, up to 5 hops: 53
- product, version and tab roots that aren't pages (`/docs/browser-sdk`, `/docs/swml/reference`) → their
  first page, which is where Fern sends them: 16

Left alone and reported (`unresolvedLinks`):

- `/docs/llms.txt`: platform serves it.
- `/docs/server-sdks/reference/python/agents/skill-base/{skill-data,validate}`: these pages don't exist
  in `fern/` either, so the links are broken on the live site too. A source fix, outside this migration.

### Snippets: inlined, not imported (deviation from the brief)

The brief asked for MDX imports of generated partials. The converter inlines the snippet text instead,
for these reasons:

1. Docusaurus only compiles MDX inside a content plugin's own folders. A partial in `website/snippets/`
   has no loader. It would have to live under `docs/_…`, which clashes with the MIGRATION.md layout.
2. Docusaurus leaves headings from imported partials out of the TOC. Inlined, the headings of
   snippets such as `server-sdks/reference-overview.mdx` (`## Namespaces`) reach the TOC and get anchors.
   I haven't checked whether Fern's TOC includes snippet headings.
3. Search and the llms-txt Markdown export see the full page text.

`website/snippets/` is still written as a converted mirror of `fern/snippets/`, as MIGRATION.md
describes, so a `<Markdown src>` implementation from components keeps working for any snippet used
outside these pages. No generated page has a `<Markdown>` tag left. Fern passes no props to any
snippet (each of the 128 uses is a bare `src`). Unused snippets are listed in `content-report.json`.

## Changelog (`lib/pages.mjs` → `website/changelog/`, wired in `config/content.ts`)

- It's a `plugin-content-blog` instance with `id: 'changelog'` and `routeBasePath: 'platform/changelog'`.
  Entry `YYYY-MM-DD.mdx` gets `slug: /YYYY/M/D` (no zero padding, as live) and `date`, and keeps its
  `tags`. Its title is `"December 1, 2026"`, the live entry title.
- The index lists every entry in full, newest first: `postsPerPage: 'ALL'`, no truncation, and
  `onUntruncatedBlogPosts: 'ignore'`. It's titled "Changelog", with its description from `overview.mdx`.
- `overview.mdx` → `changelog/_overview.mdx`, rendered as the index intro by
  `src/lib/changelog/ChangelogListPage.tsx` (`blogListComponent`). That component is the theme's
  BlogListPage plus an H1 and the intro, and it sits outside content's listed paths (see
  integration notes).
- Live has only the index and the 69 entry URLs. Docusaurus adds `/archive`, `/tags` and `/tags/<tag>`.
  Tag slugs are Docusaurus's: `e911` → `/tags/e-911`. Fern filters by query string instead
  (`/docs/platform/changelog?filter=apis`). **Style:** tag chips should probably keep Fern's `?filter=`
  behavior on the index.
- **Feed:** the intro says "append `.rss` to this page's URL" (`/docs/platform/changelog.rss`).
  Docusaurus writes `/docs/platform/changelog/rss.xml` and `atom.xml` (`limit: false`, all entries).
  **Platform/redirects:** map `/docs/platform/changelog.rss` to `rss.xml`, or the intro's instruction
  stops being true.
- `blogSidebarCount: 0`. On Fern, the changelog pages show the Platform sidebar. Wrapping the blog pages
  in the `platform-platform` docs sidebar is a **style** decision.
- On the live index, heading anchors are prefixed with the date (`#2026-11-30-fixed-…`) because all
  entries share one page. Docusaurus doesn't do this.

## Home

`products/home/pages/welcome.mdx` → `docs/index.mdx`, at `slug: /` (`/docs`), with `layout: custom` and
`hide_table_of_contents: true`. Its 2 `SigmondWidget` uses and its `class` attributes are converted like
any other page. The two "No p element in scope" SSG diagnostics come from the raw HTML block in the Fern
page body. The same diagnostic appears on 3 SWML reference pages, plus a "control character" diagnostic
on cXML `say`. These are warnings only; the build still succeeds.

## For other areas

- **Components:** `<Schema>` (153 uses in 78 pages, `type=… api=…`) and `<Cards>` (2: `swml.mdx`,
  `swml/guides.mdx`) are used but aren't in the Foundation fallback list, so a build without
  components' MDXComponents fails at render time. For my verification builds I added them to the fallback
  locally and did **not** commit that. `yarn migrate:check` prints the full component list and flags gaps.
  Most of the broken anchors are ids that Fern components generate, and live pages link to them:
  ParamField (path with dots removed: `#paramsdebug`, `#aihints`, `#connectconfirm`; `#audiomuted-1`
  for a repeat on the same page), Step titles (`#create-the-swml-script`), and Accordion/Tab titles.
- **Redirects:** add the `/docs/browser-sdk/v4/*` alias, `/docs/platform/changelog.rss`, and Fern's
  implicit root redirects (product, version and tab roots → first page; the list is `rootHrefs` in
  `lib/nav.mjs`).
- **api-reference:** the splice is waiting on `generated/api-sidebars/<api-name>.json` for
  `signalwire-rest`, `relay-server`, `relay-client` and `compatibility`. Run `gen:api` before
  `migrate:content` (as `build:full` does).
- **Platform:** `website/static/assets/**` is a set of hard links to `fern/assets/**` (no extra disk
  space, about 100 MB of images). The build copies real files. Never edit `static/assets` in place.
