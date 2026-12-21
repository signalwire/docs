# Fern to Docusaurus migration: team contract

Every Build agent reads this file before touching anything. It says what you own, what you may
rely on from the other areas, and what you must hand them. If something here is wrong or missing,
say so in your `integration_notes`. Don't work around it silently.

## Stack

| | Version | Notes |
|---|---|---|
| Docusaurus | **3.10.2** (latest release, `npm view @docusaurus/core version`) | `future: { v4: true, faster: true }`, so Rspack, SWC, Lightning CSS and SSG worker threads are on, plus the v4 behavior flags (CSS cascade layers, no MDX 1 compatibility, site storage namespacing). |
| React | 19.3.1 | The root `react` devDependency now resolves to 19.3.1 as well, so only one copy is installed. |
| Node / Yarn | Node >= 22, Yarn 1.22.22 | `website` is a workspace of the root `package.json`, alongside `specs` and `specs/emitters/*`. |
| TypeScript | ~5.9.3 | Used only for `yarn typecheck` and editor support (Docusaurus compiles TS itself). TypeScript 7 is not usable yet: it removed `baseUrl`, which `@docusaurus/tsconfig` sets. |

Site constants, fixed in `website/docusaurus.config.ts`:

- `url: 'https://signalwire.com'`, `baseUrl: '/docs/'`, `trailingSlash: false`
- one docs plugin instance (the preset's), `routeBasePath: '/'`
- the preset blog is forced off. The changelog is its own blog plugin instance, owned by content.
- Mermaid is on (`markdown.mermaid: true` plus `@docusaurus/theme-mermaid`)
- no "Edit this page" link (`editUrl` is never set)
- `onBrokenLinks`, `onBrokenAnchors`, `markdown.hooks.onBrokenMarkdownLinks` and
  `onBrokenMarkdownImages` are all `'warn'` for now. **The goal is `'throw'`**, which gets flipped
  before cutover.

## Ground rules

- `fern/`, `specs/` and `fern/apis/**` are read-only. Everything new lives under `website/`.
- Never start a dev server (`docusaurus start`, `docusaurus serve`, `yarn start`, `fern docs dev`).
  Check your work with `docusaurus build` and by reading files under `website/build/`.
- Never push and never open PRs. Commit locally, on your own branch only (see "Branches").
- Never commit build output (`build/`, `.docusaurus/`, `node_modules/`) or generated output (see
  "Generated, gitignored").
- Customer-facing text: never invent content. If something can't be ported faithfully, write it up
  in `website/migration/notes/<area>.md`. Never put a placeholder in a rendered page.
- Stay inside your owned paths. If you really need a change outside them, make the smallest
  possible edit and list it in `integration_notes`.

## Directory ownership

| Area | Owns |
|---|---|
| **content** | `website/scripts/migrate/**`; `website/docs/**` (GENERATED, gitignored during migration: `fern/` stays the source of truth until cutover, and `yarn migrate:content` regenerates it) **except `website/docs/api-reference/**`**; `website/snippets/**` (generated); `website/changelog/**` (generated); `website/static/img/**`, `website/static/assets/**` and other copied assets (generated); `website/generated/sidebars.js`; `website/generated/nav.json`; `website/config/content.ts`; `website/src/lib/nav/**` (nav.json and customProps types plus the `useNav` hook); `website/migration/notes/content.md` |
| **components** | `website/src/components/fern/**`; `website/src/components/custom/**` (VoiceWidget, Skeleton, SigmondCard ports; Foundation left temporary stubs here); `website/src/theme/MDXComponents.tsx` (Foundation left a temporary pass-through fallback); `website/src/lib/spec/**`; `website/src/plugins/spec-data/**`; `website/config/components.ts`; `website/migration/notes/components.md` |
| **style** | `website/src/css/**` (Foundation left an empty `custom.css`); `website/static/fonts/**`; `website/static/favicon.png`; `website/src/theme/**` **except** `MDXComponents` and the openapi-theme swizzles (Navbar, DocSidebar, DocItem/*, TOC, Footer, product switcher, header tabs, version dropdown, variant switcher, page-actions toolbar, admonitions, CodeBlock theme, etc.); `website/config/style.ts`; `website/migration/notes/style.md` |
| **redirects** | `website/scripts/redirects/**`; `website/config/redirects.ts`; `website/deploy/redirects/**`; `website/generated/redirects.json`; `website/migration/notes/redirects.md` |
| **api-reference** | `website/scripts/api-reference/**`; `website/config/api-reference.ts`; `website/api-docs/**` (generated staging, for example processed specs); **`website/docs/api-reference/**`** (generated API MDX, see "API reference splice"); `website/generated/api-sidebars/**`; swizzles of `docusaurus-theme-openapi-docs` components (for example `website/src/theme/ApiItem/**`, `ApiExplorer/**`, `Schema*/**`, `ParamsItem/**`, `ResponseSchema/**`); `website/migration/fixtures/docs/api-reference/**` if you add API fixtures; `website/migration/notes/api-reference.md` |
| **platform** | `website/config/platform.ts`; `website/static/llms.txt` handling; `website/src/clientModules/**`; `website/scripts/platform/**`; `website/deploy/**` except `deploy/redirects`; new root `Dockerfile*` / `docker-compose*` files for the new site (new files only); `website/README.md`; `website/migration/notes/platform.md` |
| **Foundation / integrator** | `website/docusaurus.config.ts`; `website/config/{types,compose,paths}.ts`; `website/config/stubs/**`; `website/package.json`; root `package.json`; `yarn.lock`; `website/tsconfig.json`; `website/.gitignore`; `website/scripts/verify/**`; `website/migration/live-urls.txt`; `website/migration/fixtures/**` (except api-reference's subfolder); `website/generated/README.md`; this file |

### Generated, gitignored

Never hand-edit or commit these. They're listed in `website/.gitignore`:
`website/docs/*` (only `docs/.gitkeep` is tracked), `website/snippets/`, `website/changelog/`,
`website/api-docs/`, `website/static/img/`, `website/static/assets/`, and everything in
`website/generated/` except its README.

When `website/docs` holds no `.md`/`.mdx` file and `DOCS_PATH` is unset, the build falls back to a
one-page, unlisted placeholder (`config/stubs/docs/index.md`) and logs a warning. That way a bare
`yarn build` still works before `migrate:content` exists.

## Config composition

`docusaurus.config.ts` imports one module per area and composes them with `composeAreas()` from
`config/compose.ts`. **Don't put area settings in `docusaurus.config.ts`.** Edit your module.

Each module default-exports an `AreaConfig` (`config/types.ts`):

```ts
interface AreaConfig {
  plugins?: PluginConfig[];          // concatenated
  themes?: PluginConfig[];           // concatenated (later theme wins on component clashes)
  presetOverrides?: Partial<Preset.Options>;  // deep-merged
  themeConfig?: Partial<Preset.ThemeConfig>;  // deep-merged
  stylesheets?: Config['stylesheets'];        // concatenated
  scripts?: Config['scripts'];                // concatenated
  clientModules?: string[];                   // concatenated
  headTags?: Config['headTags'];              // concatenated
  markdown?: Partial<Config['markdown']>;     // deep-merged
  mdxPlugins?: {remarkPlugins?, rehypePlugins?, beforeDefaultRemarkPlugins?, beforeDefaultRehypePlugins?};
  staticDirectories?: string[];               // concatenated after 'static'
  customFields?: Record<string, unknown>;     // deep-merged
}
```

### Merge rules

1. **Area order** is fixed: `content, components, style, redirects, api-reference, platform`. Every
   concatenation follows this order.
2. **Array fields** are concatenated in area order.
3. **Object fields** (`presetOverrides`, `themeConfig`, `markdown`, `customFields`) are
   deep-merged. Plain objects recurse, and arrays found inside them concatenate. If two areas set
   the same scalar key to different values, the build **fails** with a `ConfigConflictError` that
   names both areas and the key path. Setting the same value twice is allowed.
4. **`mdxPlugins`** from every area are concatenated in area order, then appended to the matching
   remark/rehype lists of the preset docs, blog and pages options, and of every plugin entry
   written as `['@docusaurus/plugin-content-docs' | '-blog' | '-pages', options]`. So the
   changelog blog instance and any extra docs instance get the same MDX pipeline. To opt an
   instance out, put `sharedMdxPlugins: false` in its options; the composer strips that key
   before Docusaurus validates the options.
5. Fixed in `docusaurus.config.ts` and not overridable: `url`, `baseUrl`, `trailingSlash`, the
   broken-link settings, `future`, `i18n`, `markdown.mermaid`, the mermaid theme, and
   `presets[0].blog = false`. `markdown.hooks` defaults to `'warn'`, and an area may set it
   through `markdown.hooks`.

### Key ownership inside merged objects

| Key | Owner |
|---|---|
| `presetOverrides.docs` (path, sidebarPath, routeBasePath, include/exclude, …) | content |
| `presetOverrides.docs.remarkPlugins` etc. | prefer `mdxPlugins`; content may also list plugins here |
| `presetOverrides.pages` | content |
| `presetOverrides.theme` (`customCss`) | style |
| `presetOverrides.sitemap`, `.googleTagManager`, `.gtag`, `.googleAnalytics` | platform |
| `presetOverrides.svgr` | style |
| `themeConfig.navbar`, `.footer`, `.colorMode`, `.prism`, `.metadata`, `.image`, `.docs`, `.tableOfContents`, `.announcementBar`, `.mermaid` | style |
| `themeConfig.algolia` / search config, llms-txt UI config | platform |
| `themeConfig.api`, `.languageTabs` and other docusaurus-theme-openapi-docs keys | api-reference |
| `markdown.format`, `.mdx1Compat`, `.parseFrontMatter`, `.remarkRehypeOptions`, `.preprocessor` | content |
| `customFields.<area>` | each area writes only under its own name (`customFields.style.…`) |

Helpers in `config/paths.ts`: `SITE_DIR`, `REPO_ROOT`, `fromSite()`, `fromRepo()`, `DOCS_PATH`,
`IS_FIXTURE_BUILD`, `SNIPPETS_DIR`, `firstExisting()`.

### Environment variables

All optional. Paths are relative to `website/`.

| Variable | Default | Purpose |
|---|---|---|
| `DOCS_PATH` | `docs` (placeholder if empty) | Docs folder. `migration/fixtures/docs` gives the fixture build. |
| `SIDEBAR_PATH` | fixture build: `migration/fixtures/generated/sidebars.sample.js`; else `generated/sidebars.js` if it exists; else `config/stubs/sidebars.stub.js` (`{}`) | Sidebars module |
| `NAV_PATH` | same pattern: `nav.sample.json` / `generated/nav.json` / `config/stubs/nav.stub.json` | nav.json |
| `SNIPPETS_PATH` | fixture build: `migration/fixtures/snippets`; else `snippets` | Where `<Markdown src="/snippets/…">` resolves |

## URLs and slugs

The ground truth is `website/migration/live-urls.txt`: 3568 paths from the live sitemap, sorted,
one per line, without the host (`/docs/platform/voice/make-and-receive-calls`). **The new site
must serve every one of them at the identical path.** No existing page may need a redirect.

- **`slug` is absolute and leaves out `/docs`**: live URL `/docs/platform/getting-started` means
  `slug: /platform/getting-started`. The homepage `/docs` is `slug: /`. Fern's relative slugs get
  resolved by content: product slug, plus the version slug for non-default versions, plus the
  Fern frontmatter slug, with nav `slug` / `skip-slug` applied.
- **Doc file path mirrors the URL**: `website/docs/<url path minus /docs/>.mdx`, and the homepage
  is `website/docs/index.mdx`. So a doc id equals its slug without the leading `/`
  (`platform/getting-started`), and the generators can compute ids from URLs. A URL that is both
  a page and a parent (`/docs/platform/calling` and `/docs/platform/calling/voice`) becomes
  `platform/calling.mdx` next to the folder `platform/calling/`. Don't use `index.mdx` for those.
  The exception is API reference MDX, which lives under `docs/api-reference/**` (see below).
- **131 live URLs end in `$`** (Browser SDK v4 RxJS observables, for example
  `/docs/browser-sdk/reference/signalwire/audio-input-devices$`). Keep the `$` in the slug and in
  the file name. The fixture build proves Docusaurus emits these correctly
  (`build/browser-sdk/reference/signalwire/audio-input-devices$.html`).
- Live paths only use `[a-z0-9-]` and the trailing `$`. No path segment starts with `_`, which
  matters because Docusaurus excludes `_*` files and folders by default.
- With `trailingSlash: false`, a page is written to `build/<path>.html` and the homepage to
  `build/index.html`. The production server has to map `/docs/<path>` to `<path>.html` (platform).
- Fern pages with `hidden: true` / `noindex: true` (for example
  `/docs/platform/voice/tts/smallest`) are **not** in the live sitemap, but Fern still serves
  them by URL. Build them anyway. `verify:slugs` lists them under "not in live list", which is fine.
- `/docs/platform`, `/docs/browser-sdk` and some other product roots aren't live pages. `/docs/apis`
  is one: its overview page has `slug: /` in the APIs product.

## Frontmatter: Fern to Docusaurus

Content emits exactly this. Style and components may rely on it.

| Fern | Docusaurus | Notes |
|---|---|---|
| `title` | `title` | |
| `sidebar-title` | `sidebar_label` | A label given by the nav yml (`page: Foo`) goes on the sidebar item instead, and wins. |
| `description` | `description` | |
| `keywords` (one comma-separated string) | `keywords` (YAML list) | Split on commas and trim. |
| `slug` | `slug` (absolute, without `/docs`) | See "URLs and slugs". |
| `subtitle` | `subtitle` | **Custom key.** Style renders it under the H1 (`useDoc().frontMatter.subtitle`). |
| `hide-toc: true` | `hide_table_of_contents: true` | |
| `max-toc-depth: N` | `toc_max_heading_level: N` | Clamped to 2 to 6. `toc_max_heading_level` already written Docusaurus-style passes through. |
| `layout` (`custom`, `guide`, `overview`, `reference`, `page`) | `layout` | **Custom key**, passed through verbatim. Style's DocItem decides: `custom` means no sidebar, no TOC, no H1, full width. Only `home/pages/welcome.mdx` uses it today. |
| `noindex: true` | `noindex: true` **and** `<head><meta name="robots" content="noindex" /></head>` at the top of the body | Docusaurus has no noindex frontmatter. The `<head>` tag does the work, and the sitemap plugin skips noindex pages. |
| `headline` | content's call, probably a `<head><title>…</title></head>` override in the body | One page uses it (`swml/pages/get-started/index.mdx`). Content checks what Fern does with it before mapping it, and records the result in `notes/content.md`. |
| `hidden: true` | `customProps.hidden: true` on the page's sidebar item | The page stays built and routable. |
| `availability` | `availability` (custom key) and `customProps.availability` on its sidebar item | Page badge plus sidebar badge. |
| `hide_title`, `unlisted` | same keys | Already Docusaurus keys. |
| `position` | `sidebar_position` | Only matters where content expands a Fern `folder:`. Explicit sidebars ignore it. |
| `id` (Fern UUID) | `fern_id` | **Never emit `id`**: in Docusaurus it overrides the doc id. |
| (none) | `fern_source` | Repo-relative path of the Fern source (`fern/products/…/x.mdx`), for traceability. |
| `tags` (changelog) | `tags` | Changelog blog instance. |
| `x-custom`, `excerpt`, `author`, `coauthor`, `canonical-url`, `og:*` | dropped, or mapped by content and recorded in `notes/content.md` | |

### MDX body

- **Fern component tags stay exactly as written** (`<ParamField>`, `<Indent>`, `<CardGroup>`,
  `<Card>`, `<CodeBlock>`, `<CodeBlocks>`, `<Tabs>`, `<Tab>`, `<Accordion>`, `<AccordionGroup>`,
  `<Steps>`, `<Step>`, `<Note>`, `<Warning>`, `<Info>`, `<Tip>`, `<Frame>`, `<Icon>`,
  `<Tooltip>`, `<Markdown src>`, `<EndpointSchemaSnippet>`, `<EndpointResponseSnippet>`,
  `<EndpointRequestSnippet>`, `<WebhookPayloadSnippet>`, …). Components provides them globally
  through `src/theme/MDXComponents.tsx`. Content only fixes what MDX 3 can't parse.
- `import { VoiceWidget } from "@/components/index"` stays. `config/components.ts` aliases
  `@/components` to `src/components/custom`.
- `<Markdown src="/snippets/x.mdx" />` stays. `website/snippets/` mirrors `fern/snippets/`, and
  `SNIPPETS_DIR` says where it is for the current build.
- `<llms-only>` / `<llms-ignore>` stay (the llms-txt plugin understands them).
- Fern asset paths (`/assets/images/…`) can stay if content copies `fern/assets/**` to
  `website/static/assets/**`. Be aware that Docusaurus also writes its own bundles to
  `build/assets/{js,css,images,files}`. Copied static files merge into the same folder, and
  hashed bundle names keep them from colliding.

## nav.json

Written by content to `website/generated/nav.json`, and exposed to the client as global data by
the `signalwire-nav` plugin in `config/content.ts`. Read it with `useNav()` /
`locateSidebar()` from `src/lib/nav/useNav.ts`. The TypeScript types are in
`src/lib/nav/types.ts`. The full sample is `migration/fixtures/generated/nav.sample.json`.

```jsonc
{
  "products": [                      // in fern/docs.yml order
    {
      "id": "platform",              // Fern product slug; "home" for the "/" product
      "displayName": "Platform",
      "slug": "platform",            // path after /docs ("" for home)
      "icon": "fa-regular fa-planet-ringed",   // Fern icon string verbatim, or a site path to an SVG
      "subtitle": "Dashboard, configuration & administration",
      "href": "/docs/platform/getting-started",  // product switcher target: first page
      "hidden": false,               // true for Home (Fern hides it from the switcher)
      "tabs": [ /* NavTab, unversioned products only */ ],
      "sidebarId": "swml",           // unversioned product with no tabs
      "versions": [                  // versioned products only (Browser SDK)
        {
          "id": "v4", "displayName": "v4",
          "slug": "/docs/browser-sdk",   // default version has no version segment
          "availability": "stable",      // Fern availability
          "default": true,               // exactly one; Fern's first version, served unversioned
          "href": "/docs/browser-sdk/…", // first page of the version
          "tabs": [ /* NavTab */ ],      // or "sidebarId" when the version has no tabs
        }
      ]
    }
  ],
  "sidebars": {                      // sidebar id -> location, for header/version/variant UI
    "browser-sdk-v3-reference": {"product": "browser-sdk", "version": "v3", "tab": "reference"},
    "server-sdks-reference-python": {"product": "server-sdks", "tab": "reference", "variant": "python"}
  }
}
```

`NavTab`: `{ id, displayName, icon?, href, sidebarId?, skipSlug?, isLink?, variants? }`

- `id` is the key in the yml `tabs:` map. `href` is where clicking the tab goes: the tab's
  first page, or the Fern `href` for link-only tabs (`isLink: true`, no `sidebarId`). Examples:
  Home/Platform/Calling/AI/Messaging on the Home product, Home on Platform, Click-to-Call on
  Browser SDK v4.
- `variants` (Fern tab `variants:`, used by Server SDKs reference Python/TypeScript and by APIs
  Relay Server/Client): `[{ id, displayName, icon?, default, href, sidebarId }]`. A tab with
  variants has no `sidebarId` of its own.

### Sidebar ids

`<product>[-<version>][-<tab>][-<variant>]`, with each part being the Fern id (the version
`slug`, the tab key, the slugified variant title). **The default version is omitted.**

| Sidebar | Id |
|---|---|
| Home product, home tab | `home-home` |
| Platform, Calling tab | `platform-calling` |
| Browser SDK v4 (default), Reference tab | `browser-sdk-reference` |
| Browser SDK v3, Click-to-Call tab | `browser-sdk-v3-click-to-call` |
| Server SDKs, Reference tab, Python variant | `server-sdks-reference-python` |
| SWML (no tabs) | `swml` |

### Finding a page's product, tab and version

A page gets these from its sidebar: `useDoc().metadata.sidebar`, then `nav.sidebars[id]`, then
`locateSidebar()`. Each doc should appear as a `doc` item in exactly one sidebar. Where Fern lists
the same page twice, content picks the primary location and uses `link` items elsewhere. A page in
no sidebar falls back to its URL: the first segment after `/docs` is the product, and the next one
is the version if it matches a non-default version slug.

## sidebars.js

Written by content to `website/generated/sidebars.js` as CommonJS (`module.exports = { … }`), one
key per sidebar id above. The sample is `migration/fixtures/generated/sidebars.sample.js`.

| Fern nav node | Docusaurus item |
|---|---|
| `page: Label` + `path` | `{type: 'doc', id, label}`. The label comes from the nav entry, which overrides `sidebar_label`. |
| `link: Label` + `href` | `{type: 'link', label, href}`. Internal hrefs are absolute and include `/docs`. |
| `section: Label` + `contents` | `{type: 'category', label, collapsible: false, collapsed: false, items, customProps: {fernKind: 'section'}}`. When Fern gives `collapsed` / `collapsible`, follow it. A section with `path:` gets `link: {type: 'doc', id}`. |
| `folder: ./dir` | `{type: 'category', collapsible: true, collapsed: <Fern collapsed, else Fern's default>, items, customProps: {fernKind: 'folder'}}`, expanded from the folder's files (ordered by `position`, then as Fern orders them). A folder index page becomes the category `link`. |
| `changelog: ./changelog` | `{type: 'link', label, href: '/docs/platform/changelog', customProps: {fernKind: 'changelog'}}` |
| `api: Name` + `api-name` | see "API reference splice" |

`customProps` that style renders (all optional, typed as `SidebarItemCustomProps`):

| Key | Meaning |
|---|---|
| `icon` | Fern `icon` string verbatim (`"fa-regular fa-rocket"`, `"brands fa-python"`) or a site path to an SVG |
| `availability` | `stable`, `beta`, `generally-available`, `in-development`, `pre-release` or `deprecated` badge |
| `hidden` | Fern `hidden: true`. The item stays in the sidebar, so the hidden page still shows its sidebar, but style must not display it. |
| `method` | HTTP method badge for API items (`get`, `post`, …) |
| `fernKind` | `page`, `link`, `section`, `folder`, `api` or `changelog`, so style can tell a Fern section heading from a collapsible folder |
| `apiName` | on `fernKind: 'api'` categories, the Fern `api-name` |

## API reference splice

- api-reference writes generated API MDX into the **main docs instance** under
  `website/docs/api-reference/<api-name>/**` (for docusaurus-plugin-openapi-docs:
  `docsPluginId: 'classic'`, `outputDir` inside that folder). Every page carries its absolute live
  `slug` (for example `/apis/rest/video/streams/get-stream`). The folder name is safe because no
  live URL starts with `/docs/api-reference`, so API doc ids can never clash with content ids.
  `migrate:content` must never delete or write `docs/api-reference/**`.
- For each Fern `api:` node, api-reference writes `website/generated/api-sidebars/<api-name>.json`:
  a JSON **array of Docusaurus sidebar items** (categories, `doc` items whose ids point into
  `api-reference/…`, and `link` items), already laid out per the node's `layout:` (sections,
  `flattened`, `alphabetized`, `hidden`, `availability`). Item labels come from the spec
  (operation `summary`).
- When content's sidebar generator meets an `api:` node, it emits
  `{type: 'category', label: <api title>, collapsible: false, collapsed: false, customProps: {fernKind: 'api', apiName}, items: <contents of that JSON>}`.
  If the node has `flattened: true`, it inlines the JSON items directly with no wrapper category.
  If the JSON file doesn't exist, it emits a single `{type: 'link', label: <api title>, href: <API landing page>}`
  and logs a warning.
- Order for a full build: `gen:api`, then `migrate:content`, then `gen:redirects`, then
  `docusaurus build` (`yarn build:full`).

## Dependencies

Installed once by Foundation. These are the latest versions compatible with Docusaurus 3.10.2:

- `@docusaurus/{core,preset-classic,plugin-client-redirects,theme-mermaid,faster}` 3.10.2, plus
  `plugin-content-docs`, `theme-common`, `utils`, `utils-validation` (explicit, to satisfy
  openapi-docs peers), `module-type-aliases`, `tsconfig`, `types`
- `docusaurus-plugin-openapi-docs` / `docusaurus-theme-openapi-docs` ^5.3.0 (upstream), with their
  peers `docusaurus-plugin-sass` ^0.2.7 and `sass` ^1
- `@signalwire/docusaurus-plugin-llms-txt` **2.0.0-alpha.7** and
  `@signalwire/docusaurus-theme-llms-txt` **1.0.0-alpha.9**. These are the newest published
  versions, and they're the pair `~/projects/docusaurus-plugins` and the legacy site use. On npm
  the theme's `latest` tag points at an old 2025 canary and the plugin's `latest` is 1.2.2, so
  don't "fix" these to `@latest`. The published theme declares `react@^18` as a peer, which
  gives a harmless install warning under React 19.
- Content tooling: `js-yaml` ^5, `yaml` ^2, `gray-matter`, `fast-glob`, `unified`,
  `remark-parse`, `remark-mdx`, `remark-gfm`, `remark-frontmatter`, `remark-stringify`,
  `unist-util-visit`, `unist-util-visit-parents`, `mdast-util-to-string`, `mdast-util-mdx-jsx`
- UI: `@fortawesome/fontawesome-svg-core`, `free-solid-svg-icons`, `free-regular-svg-icons`,
  `free-brands-svg-icons`, `react-fontawesome`, `clsx`, `prism-react-renderer`, `@mdx-js/react`

**Font Awesome:** Fern uses **Font Awesome Pro** icon names and styles. In the nav ymls these
include `fa-planet-ringed`, `fa-waveform-lines`, `fa-message-dots`, `fa-rectangle-api`,
`fa-scroll-old`, `fa-browser` and `fa-tower-broadcast`, with `fa-regular` style throughout (the
free regular pack has only a small subset). The free packs above do not contain most of them.
**Nothing is decided yet** (Pro kit, SVG subset, or substitution). Style and components: raise
it in your notes instead of silently swapping icons.

**Policy:** a Build agent may add dependencies to `website/package.json` in its own worktree to
test. List each one in `deps_added` (name, version, why), and **don't commit `yarn.lock`**. The
integrator regenerates it. Foundation's commit is the only Build-era commit that touches
`yarn.lock`.

## Building and verifying

From the repo root, run `yarn install` once. Then, in `website/`:

| Command | What it does |
|---|---|
| `yarn build:fixtures` | **Fast loop** (a few seconds). Builds `migration/fixtures/docs` with the sample sidebars and nav. Same as `DOCS_PATH=migration/fixtures/docs yarn build`. |
| `yarn build` | Builds whatever `website/docs` holds (the placeholder until `migrate:content` exists). |
| `yarn build:full` | `gen:api`, `migrate:content`, `gen:redirects`, then build. |
| `yarn verify:slugs` | Compares `build/` with `migration/live-urls.txt`. Prints counts per product, then (a) live URLs missing from the build, which makes it exit 1, and (b) built routes that aren't live, which is informational. Redirect-stub HTML doesn't count as serving a live URL. Options: `node scripts/verify/slug-parity.mjs <buildDir> --json report.json --show 200`. |
| `yarn typecheck` | `tsc --noEmit` over the config and `src/` |
| `yarn clear` | Clears `.docusaurus/` and the caches |

`migrate:content`, `gen:api` and `gen:redirects` are placeholders that exit 1 until their owners
implement them.

### Fixtures

`migration/fixtures/docs/` holds 12 real Fern pages. Each keeps its body verbatim and has its
frontmatter converted per the table above. Together they exercise ParamField with `Indent`,
Card/CardGroup, CodeBlock/CodeBlocks, Tabs/Tab, Accordion/AccordionGroup, Steps/Step,
Note/Warning/Info/Tip, Frame (with both a markdown image and an `<img>`), Icon,
EndpointSchemaSnippet, EndpointResponseSnippet, WebhookPayloadSnippet, a VoiceWidget import, the
`layout: custom` homepage with its SigmondWidget import, a page with a `subtitle`, a
`sidebar-title`, a `$` slug, and the Browser SDK v4/v3/v2 URL shapes. `migration/fixtures/snippets`
and `migration/fixtures/static` hold only the snippets and images those pages reference.
`fixtures/generated/{nav.sample.json,sidebars.sample.js}` cover Home, Platform (tabs
Home/Platform/Calling/AI/Messaging), Server SDKs (tab variants), Browser SDK (v4 default
unversioned, v3, v2) and APIs (REST with an API splice, Relay with variants). All their hrefs are
live URLs.

Unknown components still build because `src/theme/MDXComponents.tsx` maps every Fern tag to a
pass-through (`<div data-fern-component="Name">children</div>`). Components replaces it.

## Branches

Foundation committed the scaffold on `devon/docs/docusaurus-migration`. Each Build agent:

1. creates `devon/docs/docusaurus-<area>` from the Foundation commit (`content`, `components`,
   `style`, `redirects`, `api-reference`, `platform`)
2. commits only its owned paths, never `yarn.lock` or generated output
3. reports `deps_added` and `integration_notes` (any edit outside its paths, any contract change
   it needs)

The integrator merges the area branches back into `devon/docs/docusaurus-migration` and
regenerates `yarn.lock`.
