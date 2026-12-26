# API reference: migration notes

Owner: api-reference. Code: `website/scripts/api-reference/`, `website/config/api-reference.ts`,
`website/src/theme/ApiItem/`.

## What gets generated

`yarn gen:api` (`node scripts/api-reference/index.mjs`, about 5 s) reads every Fern `api:` node in
`fern/products/*/*.yml` and writes:

| Output | What |
|---|---|
| `docs/api-reference/<api-name>/<url path below the API base>.api.mdx` | OpenAPI pages (signalwire-rest: 320, compatibility: 85), rendered by upstream `docusaurus-plugin-openapi-docs` 5.3.0 |
| `docs/api-reference/relay-{server,client}/<url path>.mdx` | Relay pages (server: 78, client: 98), written by our own generator |
| `generated/api-sidebars/<api-name>.json` | Sidebar items per `api:` node, for content's splice |
| `api-docs/specs/<api-name>.json` | The processed OpenAPI spec, for the guides and the Markdown exports |
| `api-docs/api-reference/<api-name>/<folder>.json` | The part of it that one docs folder is generated from |

All 581 spec-generated live URLs are produced, and nothing else:
`/docs/apis/rest/**` 320, `/docs/apis/relay/server/**` 78, `/docs/apis/relay/client/**` 98,
`/docs/compatibility-api/rest/**` 85. The other live URLs under those prefixes (`/docs/apis`,
`/docs/apis/authorization`, `/docs/apis/relay/server`, `.../authentication`, `.../events`,
`/docs/compatibility-api/rest`, `.../client-sdks`, `.../error-codes`, `.../paging`, and so on) are
ordinary MDX pages from the nav ymls, so content migrates them.

Check a build with `yarn verify:slugs` (every URL is built) and `yarn check:build` (canonical URLs).

## How Fern derives API reference URLs (reproduced exactly)

`/docs/<product slug>/<tab slug>/<variant slug>/<layout path>/<page slug>`

- Tab slug is `tabs.<id>.slug`, else the kebab-cased display name. Variant slug is the kebab-cased
  variant title (`server`, `client`). Every SignalWire `api:` node has `skip-slug: true`, so the API
  name adds no segment.
- OpenAPI: one package per tag. The package name is lodash `camelCase(tag)` (`cXML Scripts` becomes
  `cXmlScripts`), and that is the name the ymls' `referenced-packages` use. One endpoint per
  operation and per webhook. The page slug is lodash `kebabCase(operationId)` (`list_documents`
  becomes `list-documents`, `assign_e911_address` becomes `assign-e-911-address`). It is never
  derived from the summary.
- AsyncAPI (Relay): one package per channel (`camelCase('calling.play_and_collect.stop')`), with one
  page per channel whose slug is `kebabCase(channel key)`.
- Layout: `- calls` places a package as a group whose slug is `kebabCase(package)`. A `section`
  adds `slug:` or `kebabCase(title)`, or nothing with `skip-slug`. Its `contents` come first, then
  the endpoints of its `referenced-packages`, inlined. `subpackage_<pkg>.<operationId>` places one
  endpoint at the current path. `- calls: [ ... ]` is a package with extra layout. Packages the
  layout never mentions are appended as their own groups (relay-client `ai.manual_say` and
  `ai.response_heard` live at `/ai-manual-say/ai-manual-say`).
- `alphabetized: true` sorts the endpoints each package contributes, case-insensitively. Explicit
  item lists keep yml order. Leftover packages are sorted by title when alphabetized, otherwise
  they follow the spec's tag order.

The ymls reference two packages that the specs don't have: `signalwireDisconnect` in
relay-server and `aiPostPrompt` in relay-client. Fern ignores them, and so do we. The generator
prints them as notes.

## Sidebars (`generated/api-sidebars/<api-name>.json`)

- Sidebar entries use these customProps: `fernKind: 'section'` for yml sections and
  `fernKind: 'folder'` for packages. Pages get `fernKind: 'page'` plus `method` (`get`, `post`,
  ..., or `wss` for Relay channels) and `apiKind: 'webhook' | 'channel'` where it applies. Sections
  can also carry `hidden: true` (SIP Endpoints (Legacy)) and `availability` (`beta` on Phone Number
  Addresses, `deprecated` on SIP Endpoints).
- Top-level sections are non-collapsible headings, which is how Fern renders them on the REST tab.
  Inside tab variants (Relay), Fern makes every group collapsible, so the Relay JSON does too.
  Nested sections and packages are collapsible and start collapsed.
- Labels: operation `summary` and channel display name. Package groups without a yml title use
  Fern's display-name rule, observed on the live sidebar: words of the camelCase name, title-cased,
  with `AI`, `ID`, `SIP` and similar kept in capitals ("AI Chat", "Caller ID Name",
  "Multi Factor Authentication", "Cxml Scripts").

## OpenAPI pages (docusaurus-plugin-openapi-docs)

- **Upstream, not the legacy fork.** `~/projects/docs-legacy/packages/docusaurus-openapi-docs` is
  upstream 5.0.0 vendored with no SignalWire-specific source changes (no SignalWire strings in its
  `src/`, and its CHANGELOG matches upstream). Upstream 5.3.0 includes everything 5.0.0 had, plus
  later fixes.
- The plugin only adds the `gen-api-docs` CLI. It names a page after its operationId and writes all
  pages of a config entry to one folder, so `config/api-reference.ts` has an entry per folder of
  `docs/api-reference`, each with a spec of its own. `gen:api` writes those specs, stamping each
  operation with `x-sw-slug` (live URL), `x-sw-source`, `x-sw-availability` and `x-sw-description`,
  which our template (`scripts/api-reference/templates/api.mustache`) turns into front matter.
  `scripts/api-reference/api-page.ts` is the plugin's `createApiPageMD` hook: it writes the page body.
- **Unused components are pruned from the processed spec.** The REST spec carries the whole SWML
  model (1144 schemas, including a recursive 47-schema SWML cycle), and openapi-docs dereferences
  every component. That blows past V8's maximum string length. Only components that an operation
  or webhook reaches are kept, so rendered output is unchanged.
- **Descriptions are completed in the processed spec** (`lib/descriptions.mjs`). openapi-docs replaces
  each `$ref` with its type and keeps only the field's own description, so what the type's description
  says besides is appended first. Links for the old API explorer (`#tag/…/webhook/…`) become page links.
- **Schemas are JSON files next to each page** (`externalJsonProps`), which the page `require`s.
  Inline, MDX parses them as JavaScript: `call-commands` alone took about a minute. The option is on
  by default upstream, but the CLI reads the raw site config, so it has to be set.
- **The REST spec has a duplicate operationId**: `create_token` is used by both PubSub Tokens and
  Project Tokens. They are in different folders, so their pages don't clash.
- openapi-docs writes `description` as double-quoted YAML. It swaps `"` for `'`, but its regex misses
  the second of two adjacent quotes, so `""` in a description breaks the front matter
  (`update_message`). `x-sw-description` holds the description already quoted.
- Request samples: cURL only (`themeConfig.languageTabs`). The live Fern REST pages show only cURL.
- `docItemComponent: '@theme/ApiItem'` is required by the theme. Our `src/theme/ApiItem` swizzle
  sends only pages with `api`/`schema` frontmatter to the upstream ApiItem. Every other doc,
  including the Relay pages, renders through `@theme/DocItem`, so style's DocItem swizzles apply
  site-wide.
- **Server bundle size.** Docusaurus builds the SSG bundle with `splitChunks: false`, so each route
  chunk embeds its own copy of the theme's dependencies (react-markdown, parse5, postman code
  generators), about 2 MB per API page. That made the transient `build/__server` folder ~1 GB for
  the 405 OpenAPI pages, and it filled the disk on the dev machine. `config/api-reference.ts` adds
  a small plugin that turns on shared async chunks for the server build only. The transient peak
  for fixtures plus all API docs dropped to ~95 MB. The client bundle is unchanged.
- Look: `src/theme/ApiItem/api-reference.css` restyles the method line (Fern's method colors,
  bordered endpoint box), property rows and the sticky right panel. Everything else uses Infima
  variables, so it follows the style area's theme. No other openapi-theme component is swizzled.

## Relay pages (AsyncAPI generator)

`docusaurus-asyncapi` renders a whole spec as one page, in the browser only, so
`lib/asyncapi-gen.mjs` writes MDX with the Fern components the components area provides
(`ParamField`, `Indent`, `CodeBlock`). The page structure follows Fern's WebSocket page:

- H1 is the channel display name, then a **WSS** `wss://relay.signalwire.com/` line, then the
  channel description.
- **Handshake**: URL, method `GET`, status `101 Switching Protocols`, as on the live page.
- **Send** / **Receive**: one `###` entry per message, titled by its operation (for example
  "signalwire.connect response"). Messages carried by `action: send` operations go under Send.
  Messages from `action: receive` operations and from `reply` go under Receive, as do channel
  messages no operation mentions.
- Payloads render as nested `ParamField`s with dotted paths (`params.authentication.project`,
  arrays as `devices[]`, maps as `.*`). `allOf` is flattened. `oneOf`/`anyOf` object variants
  become one ParamField per variant (`path (VariantTitle)`) with its fields indented below.
  Recursive refs stop at the first repeat. Enum, const, range and pattern constraints are written
  as "Allowed values: ..." lines.
- Each message ends with an example frame in a `CodeBlock`, built the way Fern auto-generates
  them: the schema's own `examples`/`example`/`const`/`default`/first enum value. Otherwise a
  placeholder: a string's example is its property name (`"id": "id"`, as on the live page), and
  numbers are 1 / 1.1. Objects list their required properties.
- Frontmatter: `title`, `description` (first line of the channel description), `slug`,
  `toc_max_heading_level: 3`, `fern_source`, and a custom `api_kind: websocket` key. Style may use
  it, for example for a WSS badge.
- Fern hides the playground on these pages (`playground: hidden: true`), so there's nothing to
  port.
- Size: `calling.ai` is ~840 KB of MDX (3,900 fields). The schema really does enumerate
  per-language filler maps and nested SWML in SWAIG functions and prompt contexts, and Fern renders
  all of it too, lazily. It builds fine but is the slowest page. If it becomes a problem, collapse
  deep levels in the ParamField component, not by dropping fields.

## Gaps and items for reviewers

- **calling-rpc (OpenRPC) is not generated.** `fern/apis/calling-rpc/openrpc.yaml` exists, and
  `apis.yml` defines a `jsonrpc` tab (slug `json-rpc`), but no navigation entry uses that tab or
  that API. Fern publishes no pages for it, and the live sitemap has no `/json-rpc` URLs.
  `gen:api` throws if an OpenRPC `api:` node appears in the nav, so this can't be missed silently.
- **Broken same-page anchors that come from the spec**: three AI webhook descriptions link to
  Redoc-style anchors (`#tag/calls/webhook/bedrockPostPromptCallback`, `aiPostPromptCallback`,
  `aiSwaigToolWebhook`). They're broken on the live Fern site too. A fix belongs in the TypeSpec
  source (`specs/`).
- Fern's REST pages show a "Copy page / View as Markdown / Open in Claude" toolbar and per-page
  Markdown (`.md`). That's the page-actions toolbar (style) and llms-txt (platform). openapi-docs
  pages are mostly JSX props, so the llms-txt plugin's Markdown for them should be checked once
  platform wires it up.
- Relay `ParamField`s render as the Foundation pass-through until components ships the real
  component, so field names and types aren't visible in a build from this branch alone.
- Sidebar method badges: the JSON carries `customProps.method` only, per the contract. We don't
  add openapi-docs' `api-method <verb>` class names, so style renders the badges (including `wss`
  for Relay and webhooks via `apiKind`).
