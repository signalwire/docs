# Foundation notes

Decisions and open questions from the scaffold. The contract itself is `website/MIGRATION.md`.

## Decisions

- **Docusaurus 3.10.2** is the latest release (checked with `npm view @docusaurus/core version` on
  2026-12-21). `future.v4` and `future.faster` are both on.
- **TypeScript ~5.9.3, not 7.x.** TypeScript 7.1.2 rejects `baseUrl` (TS5102), and
  `@docusaurus/tsconfig` sets it. Revisit when `@docusaurus/tsconfig` drops `baseUrl`.
- **llms-txt packages are pinned to the newest published prereleases**
  (`plugin-llms-txt@2.0.0-alpha.7`, `theme-llms-txt@1.0.0-alpha.9`), the same pair the legacy site
  and `~/projects/docusaurus-plugins` use. npm `latest` tags point at older lines (plugin 1.2.2;
  theme at a 2025 canary). The theme's published peer range is `react@^18`, which only produces an
  install warning under React 19.
- **Root `react` lockfile entry moved from 19.2.7 to 19.3.1**, so the root and website workspaces
  share a single React (and a single `@docusaurus/core`). Before this, Yarn installed two copies.
- **API reference MDX lives in the main docs instance** under `website/docs/api-reference/**`, not
  in a second docs plugin instance. One instance means one sidebar per tab that mixes content
  pages and API pages as plain `doc` items. With two instances, every API tab sidebar would need
  to be generated twice. `website/api-docs/**` is still api-reference's, for staging.
- **Placeholder docs**: Docusaurus refuses to build a docs instance with no docs. When
  `website/docs` is empty and `DOCS_PATH` is unset, `config/paths.ts` falls back to
  `config/stubs/docs/` (one unlisted page) and logs a warning.

## Facts the other areas should know

- 131 live URLs end in `$` (Browser SDK v4 observables). The fixture build shows Docusaurus emits
  them correctly.
- Fern `hidden: true` + `noindex: true` pages (6 of them, for example
  `/docs/platform/voice/tts/smallest`) are not in the live sitemap. Fern still serves them by URL.
- The Fern JSON-RPC tab (`jsonrpc` in `fern/products/apis/apis.yml`) is declared under `tabs:` but
  not used in `navigation:`, so it doesn't render on the live site.
- Fern `<Markdown src>` snippet paths and `/assets/...` image paths are absolute from `fern/`.
  The fixture build serves the fixture images from `migration/fixtures/static/assets/...`, and
  they land in `build/assets/images/` next to Docusaurus's own hashed bundles.
- The homepage (`layout: custom`) produces two SSG "No p element in scope" minifier diagnostics.
  They come from raw HTML in the Fern page body and don't fail the build. Content or components
  may want to clean that up.
