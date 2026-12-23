# Style: notes and selector assumptions

Area: style (Fern look and feel). Covers `website/src/css/**`, `website/src/theme/**` (except
`MDXComponents` and the openapi-theme swizzles), `website/static/fonts/**`, `website/config/style.ts`.

The reference is the live Fern site (`https://signalwire.com/docs`, captured December 2026; Fern
now renders with Astro and Tailwind v4) plus `fern/docs.yml`, `fern/styles.css`,
`fern/brand-tokens.css` and `fern/brand-overrides.css`.

## What lives where

| File | Holds |
|---|---|
| `src/css/fonts.css` | `@font-face` for Lexend 400 (body), Instrument Sans 500/700 (headings), JetBrains Mono 400 (code), plus metric-matched fallback faces (Fern's `size-adjust` values) |
| `src/css/tokens.css` | brand palette (`fern/brand-tokens.css`), Fern accent/grayscale/Radix scales for light and dark, layout sizes, and the Infima variable mapping |
| `src/css/base.css` | html/body, headings, focus ring, scrollbars, and the utility rules from `fern/styles.css` (`img.diagram`, `.light-only`/`.dark-only`, status dot, Postman button, `.required-yes/no`, mermaid overflow, `.llms-hint`) |
| `src/css/layout.css` | sidebar 288px, 640px article centered in the main column, TOC 288px; `layout: custom`; print |
| `src/css/navbar.css` | header row, product/version selectors, search slot, navbar buttons, Support dropdown, header tabs, mobile panel |
| `src/css/sidebar.css` | sections, folders, links, badges, variant switcher |
| `src/css/content.css` | prose, heading anchors, links, inline code, tables, page header, badges, toolbar, TOC, prev/next |
| `src/css/code.css` | code blocks, titles, copy button, Docusaurus tabs, `.fern-code*` |
| `src/css/fern-components.css` | Fern component class names (below) and Docusaurus admonitions mapped onto Fern callouts |
| `src/css/landing.css` | the homepage `.lp-*` rules, ported from `fern/styles.css` (LANDING PAGE section) |
| `src/css/custom.css` | last-resort overrides (empty) |
| `config/style.ts` | `customCss` order, navbar links, color mode, Prism themes, TOC depth, the icon plugin |
| `src/theme/SignalWire/*` | shared chrome pieces: nav lookup, icons, badges, dropdowns, product switcher, version dropdown, header tabs, variant switcher, page actions |

Swizzles (all ejected from `@docusaurus/theme-classic` 3.10.2): `Navbar/Content`, `Navbar/Layout`,
`Navbar/Logo`, `Navbar/MobileSidebar/PrimaryMenu`, `DocSidebar/Desktop/Content`, `DocSidebar/Mobile`,
`DocSidebarItem` (+ `/Link`, `/Category`), `DocRoot/Layout/Main`, `DocItem/Layout`, `DocItem/Content`,
`DocItem/Paginator`, `DocBreadcrumbs`, `TOC`, `BackToTopButton`.

## nav.json: which file the chrome reads

Style never reads a file. The product switcher, version dropdown, header tabs and variant switcher
read the global data of content's `signalwire-nav` plugin (`useGlobalData()['signalwire-nav']`).
That plugin picks the file in `config/content.ts` `resolveNavPath()`:

1. `NAV_PATH` (env), else
2. `migration/fixtures/generated/nav.sample.json` in a fixture build, else
3. `generated/nav.json` once `migrate:content` writes it, else
4. `config/stubs/nav.stub.json` (no products: the chrome renders logo, search and links only).

The icon plugin uses the same `resolveNavPath()` / `resolveSidebarPath()`, so it always sees the
nav and sidebars the site builds with.

The current page's product / version / tab / variant comes from the active doc's sidebar id
through `nav.sidebars` (exact). Pages outside a docs sidebar (changelog, API pages from another
plugin) fall back to the URL: longest product slug, longest version slug (else the default
version), then the tab whose first page shares the longest path with the URL, else the product's
first non-link tab. See `src/theme/SignalWire/nav.ts`.

## Selector assumptions for components

Components render Fern's class names; `fern-components.css` and `code.css` style these. Each
selector below is what the CSS matches, so keep the markup to it.

| Component | Markup the CSS expects |
|---|---|
| Callout | `.fern-callout[data-intent=note|info|tip|success|check|warning|error|danger|launch]` containing an optional `.fern-callout-title`; any `svg` inside takes the intent's icon color. Docusaurus admonitions (`.theme-admonition-note/info/tip/warning/caution/danger`) get the same colors |
| Card | `.fern-card`; render a link card as `a.fern-card` (or add `.interactive`) for the hover lift. Parts: `.fern-card-icon` / `.card-icon`, `.fern-card-icon-row`, `.fern-card-title`, `.fern-card-description`, `.fern-card-content`. Groups: `.fern-card-group`, a grid with 2 columns from 640px; set `style="--fern-card-group-cols: N"` for Fern's `cols` |
| Steps | `.fern-steps` > `.fern-step`, with the number in `.fern-step-number` and the heading anchor `.fern-step > .fern-anchor` |
| Accordion | `.fern-accordion` (optionally `.fern-card`) > `details.fern-accordion-item` > `summary.fern-accordion-trigger` (`.fern-accordion-trigger-title`, `.fern-accordion-trigger-arrow`), body `.fern-accordion-content` |
| ParamField | `.fern-api-property` > `.fern-api-property-header` (`.fern-api-property-key` in mono, `.fern-api-property-meta`, `.fern-api-property-required`), `.fern-api-property-description` |
| Code | Docusaurus `CodeBlock` is styled directly (`.theme-code-block`, `[class*='codeBlockTitle']`, `[class*='buttonGroup']`). A Fern-shaped block may use `.fern-code` with a `.fern-code-header`; code-group tabs are `.fern-code-group-tab[data-state=active]` with the text in `.fern-code-label` |
| Tabs | Docusaurus `Tabs` (`.tabs`, `.tabs__item--active`) get Fern's underline tabs |
| Frame | `.fern-frame` with `.fern-frame-caption` |
| Indent | `.fern-indent` |
| Tooltip | `.fern-tooltip-trigger` |
| Icon | render with `@site/src/theme/SignalWire/NavIcon` (`<NavIcon icon="fa-regular fa-rocket" />`) or read paths with `useFaIcon()` from `@site/src/theme/SignalWire/useFaIcon` |
| Badges | `@site/src/theme/SignalWire/Badges` exports `AvailabilityBadge` and `MethodBadge` (`.sw-badge`, `--green/blue/amber/orange/red/accent`) |

Dark mode is `[data-theme='dark']` on `<html>`, not Fern's `.dark` class. Component CSS ported
from Fern must swap `.dark` for `[data-theme='dark']`.

Colors come from CSS variables: `--accent`, `--accent-a3/a9/a11`, `--grayscale-a3/a5/a9/a11/a12`,
`--green-a3/a11` and the other Radix scales, and the brand tokens (`--bg-surface`,
`--fg-headings`, `--callout-*`). Prefer these to literal colors so light and dark both work.

## Front matter the chrome reads

| Key | Effect |
|---|---|
| `subtitle` | 18px line under the title |
| `availability` | badge after the title (long label: Stable, Generally Available, Beta, In Development, Pre-release, Deprecated) |
| `layout: custom` | no sidebar, no TOC, no page header, full width; `<html>` gets `sw-layout-custom`; the body renders without the `.markdown` wrapper |
| `hide_table_of_contents` | no TOC |
| `toc_max_heading_level` / `toc_min_heading_level` | Docusaurus TOC depth (site default 2 to 3, Fern's default) |

Sidebar `customProps` rendered: `icon`, `availability`, `method` (GET green, POST blue, PUT
amber, PATCH orange, DELETE red, label DEL), `hidden` (item kept, not displayed), `fernKind`
(`section` at the top level renders as a heading; everything else as a chevron folder).

## Icons (decision needed)

Fern names Font Awesome **Pro** icons. The `signalwire-style-icons` plugin (in `config/style.ts`)
collects every icon string in nav.json, the sidebars, the generated API sidebars, the page-actions
config and every `fa-<style> fa-<name>` string in the docs and snippets, resolves them against the
free packs already in `package.json`, and publishes the SVG paths as global data. Nothing is
downloaded at runtime and no icon font loads.

Resolution: the requested style first, then the other free styles under the same name or alias
(for example `fa-home` resolves to `house`). The build prints both lists. Against the whole of
`fern/` (44 distinct icon strings):

- **Resolved as written (14):** brands fa-golang, brands fa-java, brands fa-php, brands fa-python,
  brands fa-rust, brands fa-typescript, fa-regular fa-bell, fa-regular fa-clock, fa-regular
  fa-comments, fa-regular fa-compass, fa-regular fa-envelope, fa-regular fa-folder, fa-regular
  fa-home, fa-regular fa-star.
- **Same icon, solid weight instead of regular (21):** arrow-pointer, bolt, book, code,
  diagram-project, globe, key, microphone, plug, robot, rocket, server, tower-broadcast,
  triangle-exclamation, user-check, user-clock, users, video, volume-high, warning, wrench. These
  draw filled rather than outlined.
- **Missing from every free pack, render nothing (9):** fa-books, fa-browser, fa-message-dots,
  fa-phone-arrow-down-left, fa-phone-arrow-up-right, fa-planet-ringed, fa-rectangle-api,
  fa-scroll-old, fa-waveform-lines. Today that leaves an empty icon box on the Platform, Browser
  SDK, APIs and Compatibility API products and no icon on the Platform, Calling and Messaging tabs.

Options for the integrator (not decided here, per MIGRATION.md):

1. **Font Awesome Pro.** Add `@fortawesome/pro-regular-svg-icons` (needs the SignalWire Pro
   token in `.npmrc`) and add it to `getPacks()` in `config/style.ts`; the resolver then finds
   every icon in its requested style with no other change.
2. **Licensed SVG subset.** Export the nine missing icons from a Pro account into
   `website/static/img/icons/` and have content write those paths into nav.json. Path icons
   already render as `<img>` (inverted in dark mode, as Fern does for its custom SVGs).
3. **Accept substitutes.** Pick free replacements and have content rewrite the icon names.

Fern's own sprite was not copied: the Pro paths are licensed to Fern's kit.

## Page actions

`src/theme/SignalWire/pageActionsConfig.ts` lists them in Fern's live order. Inline: Copy page,
View as Markdown, Open in Claude. Under "More actions": Open in ChatGPT, the three custom entries
from `fern/docs.yml` (exact URLs), Open in Perplexity, Grok, AI Studio, Devin and Windsurf (Fern
built-ins that its live toolbar shows), and Export as PDF (`window.print()`, with print CSS that
hides the chrome).

- The Markdown URL is the page path without a trailing slash plus `.md`, the convention of
  `@signalwire/docusaurus-plugin-llms-txt` (`constructMarkdownUrl`). The prompt for the LLM links
  is Fern's: `Read https://signalwire.com/docs/<page>.md so I can ask questions about it.`
- Copy page fetches that `.md` file with the ClipboardItem-promise pattern from
  `@signalwire/docusaurus-theme-llms-txt` `useCopyActions`, and falls back to the article text
  when the file is missing (fixture builds have no `.md` files).
- The theme's own `CopyPageContent` button is not used: its UI is not Fern's, and its hooks are
  not exported by the package. This site's `DocBreadcrumbs` replaces the theme's
  `DocBreadcrumbs` wrapper, so its button does not render twice.
- Not ported: Fern's "Copy MCP URL" (it copies Fern's own `/_mcp/server` endpoint, which goes away
  with Fern) and "Open in Claude Code" (Fern shows it only with Ask AI, which `docs.yml` turns
  off). Cursor/VS Code built-ins are off in `docs.yml` and stay off; the custom Cursor and VS Code
  entries are the docs.yml ones.

## Deliberate differences from Fern

- **Breakpoints.** Docusaurus switches to the mobile menu below 997px in JS, so the sidebar
  breakpoint stays 997px (Fern: 1024px). The TOC follows Fern: visible from 1280px.
- **No mobile TOC**, as on Fern.
- **Back to top.** Docusaurus' floating button is off; "Scroll to top" sits under the TOC.
- **Sidebar background.** `fern/brand-overrides.css` styles `.fern-sidebar-container`, which no
  longer exists in Fern's markup; the live sidebar is transparent, so this one is too.
- **Footer.** Fern's site footer is empty, and `themeConfig.footer` is unset. The in-page footer is
  the prev/next pair. Not ported: "Was this page helpful? Yes/No" (it posts to Fern's analytics)
  and "Built with Fern".
- **Scroll progress bar** in Fern's header: not ported.
- **Navbar link targets.** `docs.yml` gives no target for llms.txt, Log in and Sign up, so they
  open in the same tab (`target: _self`); the Support links say `_blank`.
- **Version switch** goes to the selected version's first page (nav.json `href`). Fern tries the
  same page in the other version first; nav.json has no per-page version map to do that.
- **Product switcher.** Columns and labels follow `fern/styles.css`. A product nav.json lists that
  `productGroups.ts` does not name is appended to the last column.
- **Page title from an MDX `# Heading`.** The header renders the front matter title. A page whose
  body starts with its own H1 shows that H1 after the header (Docusaurus' synthetic-title rule).
  Migrated Fern pages keep their title in front matter, so this should not occur.
- **Fonts** are bundled through the CSS (`/fonts/*.woff2` resolves to `static/fonts`), so they get
  hashed, long-cacheable URLs. There are no preload tags: a preload of the static path would
  download each face twice.

## Verification notes

- `yarn build:fixtures` passes. Its broken-link warnings for `/docs/server-sdks`, `/docs/apis`,
  `/docs/platform/calling|ai|messaging` and `/docs/platform/changelog` come from nav.sample.json
  hrefs and the Changelog navbar link pointing at pages the fixture set does not contain; they
  resolve in a full build once content writes those pages and the changelog instance.
- The SSG warning on `/docs/` ("No p element in scope") comes from the fixture homepage MDX
  (`<p class="lp-hero-copy">` around paragraphs), not from the chrome.
