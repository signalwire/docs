# Fern to Docusaurus: where it stands

`website/` is a complete Docusaurus site with the same URLs as the Fern one. It isn't live, and
`fern/` is still the source. `yarn migrate:content` writes the site's hand-edited files from it and
`yarn gen:api` the API reference; nothing else in `website/` knows Fern's format, apart from
`scripts/redirects`.

[`migration/CUTOVER.md`](migration/CUTOVER.md) has the steps that make `website/` the source.

## What is generated

| Written by | Files | After cutover |
|---|---|---|
| `yarn migrate:content` | Pages, `docs/_snippets/`, `changelog/`, `sidebars/`, `browser-sdk_version*`, `config/nav.ts`, `config/agents.ts`, `llms.txt`, `src/clientModules/signup-attribution.js`, `static/assets/` | Committed and edited by hand |
| `yarn migrate:content` | `generated/sources.json`: the `fern/` file of each page, for the sitemap's dates | Deleted |
| `yarn gen:api` | One page per API operation, and `api-docs/` | Still generated and never committed |
| `yarn gen:redirects` | `provisioning/nginx/redirects*.map` (committed) | Still generated |

All but the maps are in `.gitignore`.

## Before release

- **Index the site again.** The search index has the element ids and version names of an earlier
  build. Run the scraper against the new site once it is deployed
  ([`deploy/search/README.md`](deploy/search/README.md)). Until then search works, but mixes the
  pages of all Browser SDK versions.
- **Check the GTM container.** Docusaurus changes pages without a page load, so GTM needs a History
  Change trigger to count page views after the first.
- **Icons are close, not equal.** Fern has Font Awesome Pro. Installing
  `@fortawesome/pro-regular-svg-icons` and `pro-solid-svg-icons` makes every icon exact, with no code
  change; until then 21 icons use the stand-ins in `src/components/fern/icons/plugin.ts`.

## Differences from Fern

- A missing `.md` page is a 404. Fern answers 200 with a "Page Not Found" page.
- `/docs/browser-sdk/v4/<page>` redirects to `/docs/browser-sdk/<page>`. Fern serves both.
- `/docs/openapi.json` and `/docs/asyncapi.json` redirect to the main spec of each kind. Fern has a
  page that lists the specs.
- Not ported: "Ask AI", "Was this page helpful?", and the scroll progress bar.
