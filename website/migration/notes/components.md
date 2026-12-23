# Components notes

Decisions, inventory, and open questions for the Fern component layer. Class names and markup
for styling are in `website/src/components/fern/README.md`.

## Inventory

Every capitalized JSX tag in `fern/products/**` and `fern/snippets/**`: 3032 `.md`/`.mdx` files,
all of which parse as MDX 3. Regenerate with `node src/components/fern/tools/inventory.mjs`
(from `website/`).

"Inline" counts uses written inside a paragraph (`mdxJsxTextElement`).

| Tag | Uses | Files | Props (uses) and value forms | Parents |
|---|---:|---:|---|---|
| ParamField | 8153 | 1403 | `path` 8153 (4057 distinct); `type` 8153, string or expression (`{"Record<string, string>"}`); `toc` 8133, always `{true}`; `default` 2083, string or expression, 152 empty; `required` 2042: `{true}` 1484, bare 506, `{false}` 52; `deprecated` 14, `{true}` | root 5847, Indent 2046, Tab 158, Accordion 102 |
| Card | 2923 | 360 | `title` 2923; `href` 2891; `icon` 422 (168 distinct); `horizontal` 8, bare; `iconSize` 5, `{4}`. 3 inline | CardGroup 2896, root 13, Cards 8, Accordion 3, Steps 3 |
| CodeBlock | 1157 | 130 | `title` 1157 (44 distinct: YAML 346, JSON 344, "Python — Relay client" 56…) | CodeBlocks 1155, root 2 |
| CodeBlocks | 609 | 166 | none | root 516, Tab 58, Step 19, ParamField 8, Steps 4, Accordion 4 |
| CardGroup | 474 | 354 | `cols` 455: `{3}` 235, `{2}` 217, `{1}` 2, `{4}` 1 | root 469, llms-ignore 3, section 1, Steps 1 |
| EndpointSchemaSnippet | 428 | 428 | `endpoint` 428 (214 distinct; GET 210, POST 98, DELETE 62, PUT 40, PATCH 18) | root |
| Indent | 390 | 211 | none | root 258, Indent 99, Accordion 18, Tab 15 |
| EndpointResponseSnippet | 376 | 374 | `endpoint` 376; `example` 1 (`WhatsApp call`); `highlight` 1 (`{20}`) | root 374, Step 1, Tab 1 |
| Note | 323 | 291 | `title` 7. 8 inline | root 313, ParamField 7, Tab 2, Indent 1 |
| Tab | 283 | 81 | `title` 283 | Tabs |
| Warning | 249 | 208 | `title` 109. 2 inline | root 232, ParamField 8, Accordion 3, Steps 3… |
| Info | 195 | 154 | `title` 17; `icon` 1 (`comment`). 1 inline | root 185, ParamField 5, Tab 4, Steps 1 |
| Icon | 172 | 8 | `icon` 172: `regular circle-xmark` 83, `regular circle-check` 77, `regular arrow-right` 10, `regular video` 1, `arrow-right` 1; `color` 160 (`var(--status-error)`, `var(--status-success)`); `size` 11 (`3`, `4`). 171 inline | root 160, a 10, span 2 |
| Accordion | 163 | 28 | `title` 163; `defaultOpen` 6: `{true}` 2, `"true"` 2, `{false}` 2 | AccordionGroup 123, root 33, Steps 3, Step 3, Tab 1 |
| Frame | 162 | 93 | `caption` 118; `ogImage` 18, bare | llms-ignore 114, root 48 |
| Schema | 153 | 78 | `type` 153 (43 distinct; `Calling.CallResponse` 74); `api` 153, always `signalwire-rest`; `exclude` 74, `{["command"]}`; `showDescription` 5, bare | root |
| Markdown | 128 | 104 | `src` 128 (27 distinct) | root 104, Step 11, Indent 6, Steps 3, Accordion 3, llms-ignore 1 |
| Tabs | 115 | 81 | `groupId` 5 (`swml-delivery` 2, `Stream`, `cxml-api`, `outbound-api`) | root 101, Step 4, Accordion 4, div 2, Steps 2, Indent 2 |
| Tip | 96 | 86 | `title` 16; `icon` 1 (`lock`). 1 inline | root 88, Steps 3, Tab 3, ParamField 2 |
| Step | 88 | 17 | `title` 88; `id` 68 | Steps |
| Steps | 60 | 43 | none | root |
| EndpointRequestSnippet | 37 | 20 | `endpoint` 37 (22 distinct); `example` 10 | root 31, Accordion 3, Steps 3 |
| WebhookPayloadSnippet | 27 | 23 | `webhook` 27 (18 distinct, by operationId) | llms-ignore |
| VoiceWidget | 17 | 17 | `provider` 16; `groupBy` 1 (`none`); `excludeProviders` 1 (`{["minimax", "speechify"]}`) | llms-ignore |
| AccordionGroup | 12 | 11 | none | root 10, Steps 2 |
| SigmondWidget | 2 | 2 | none | div 1, llms-ignore 1 |
| Cards | 2 | 2 | none | root |
| Tooltip | 2 | 2 | `tip` 2 (inline Markdown: code, a link). 2 inline | llms-ignore 1, root 1 |

Imports: `import { VoiceWidget } from "@/components/index"` (17 files) and
`import { SigmondWidget } from "@/components/index"` (2). Both resolve through the `@/components`
alias to `src/components/custom/index.ts`.

Not in the inventory: `Response`, `Prompt`, `Badge`, `Check`, `Error`, `Success`, `Button`. The
first two appear only inside code fences (cXML). The rest are Fern components the content doesn't
use today. `Check`, `Error`, `Success`, `Badge`, and `Button` are implemented anyway so a new page
that uses them builds.

Code fence meta (after the language): `{N}` 2107, `title="…"` 206, `title="…" {N}` 60, bare words
25 (`Browser`, `Request body example`…), `{N} startLine={N} maxLines=N` 18, `npm2yarn` 1.

## Decisions

- **Same markup as Fern.** Class names, ids, and element nesting come from the live site
  (signalwire.com/docs, captured December 2026), so anchors and selectors carry over. Ids
  that match live:
  - ParamField: the slug of `path` (`questions[].key_name` → `questionskey_name`)
  - Accordion: the slug of the title, deduped on a page (`assign-the-number-in-code-1`)
  - Step: `id` or the slug of the title
  - EndpointSchemaSnippet fields: `path.id`, `response.body.url`
  - Schema fields: `Calling.CallTransferRequest.id`
  - Union branches: `Calling.CallResponse.Call-Leg`, `Message.RcsAction.reply`
- **ParamField TOC.** Fern lists every `toc` ParamField in the TOC, one level below the heading
  before it. remark-fern gives each one a real heading (`h2`–`h6`, the Docusaurus `anchor` class).
  The Docusaurus TOC, hash links, and broken-anchor check then work without changes. A field
  before the page's first heading sits at the page's top TOC level.
- **Spec components are expanded at build time,** not rendered from JSON in the browser. The
  remark plugin reads `fern/apis/signalwire-rest/openapi.yaml` and
  `fern/apis/compatibility/openapi.yaml` and writes plain MDX. Schema fields become `ParamField`s
  and examples become fenced code, so the fields are in the HTML, in search, and in llms.txt. All
  1021 spec components in the content resolve. The corpus run warned on none, and none rendered
  empty.
- **cURL output matches Fern byte for byte** on the call-queues page: the request line, header
  order, 5-space continuation indent, `-u "<project_id>:<api_token>"`, path params written as
  bare names, request bodies with required properties only (`-d '{}'` when none are required),
  and response JSON with generated values (`"string"`) for fields with no example.
  EndpointSchemaSnippet output on `video/streams/get` matches field by field (ids, types,
  `Required`, `format: "uuid"`).
- **API reference links** in request snippets are found by matching the kebab-cased operationId
  (`retrieve_queue_member` → `/docs/apis/rest/queue-members/retrieve-queue-member`) against
  `migration/live-urls.txt`. This avoids re-deriving Fern's API navigation.
- **`<Markdown src>` is inlined by remark-fern,** recursively, with the snippet's imports
  hoisted. It is not compiled as a separate module, because Docusaurus's MDX fallback loader
  (used for files outside the content dirs) applies no remark plugins.
- **Language selection is site-wide and persistent,** as on Fern. `CodeBlocks` and `Tabs` share
  the `language` key, `?language=` sets it, and `Tabs groupId` syncs its own group.
- **Raw `<img src="/assets/…">`** (63 in the content) is rewritten to `FernImg`, which adds
  `baseUrl`. Fern serves site paths from the domain root, and MDX never routes literal JSX tags
  through MDXComponents.
- **Block components inside a paragraph** (a callout on the line after text, Cards with no blank
  line between them: 2 files) are split out of the paragraph, so React never puts a `<div>` in a
  `<p>`.

## Icons

Font Awesome Free 7 is installed. Fern uses Font Awesome Pro, and most content icons are
`regular`, a style Free covers only partly. The `signalwire-fern-icons` plugin resolves every icon
string in the content, the Fern nav yml, `nav.json`, and `sidebars.js` at build time, in this
order:

1. Pro package in the same style, if one is installed
2. Free, same style
3. The substitute table (`SUBSTITUTES` in `icons/plugin.ts`) for Pro-only names
4. Free solid

158 icons are in use: 70 exact, 67 solid fallback, 21 substituted, 0 missing. An icon string
the plugin never saw renders an empty, outlined placeholder in dev and logs a console warning.

**Substituted** (Pro-only name → Free stand-in):

| Fern | Rendered |
|---|---|
| `regular planet-ringed` | solid `earth-americas` |
| `regular waveform-lines`, `solid waveform-lines` | solid `wave-square` |
| `regular rectangle-api`, `regular brackets-curly` | solid `code` |
| `regular scroll-old` | solid `scroll` |
| `regular browser` | regular `window-maximize` |
| `regular message-dots` | regular `comment-dots` |
| `regular message-lines` | regular `message` |
| `regular messages` | regular `comments` |
| `regular comment-smile` | regular `face-smile` |
| `regular books` | solid `book` |
| `regular bullseye-arrow` | solid `bullseye` |
| `regular camera-web` | solid `video` |
| `regular phone-arrow-down-left`, `regular phone-arrow-right`, `regular phone-arrow-up-right`, `solid phone-arrow-up-right` | solid `phone` |
| `regular sparkles` | solid `wand-magic-sparkles` |
| `regular user-headset` | solid `headset` |
| `regular webhook` | solid `link` |

**Solid fallback** (Fern asks for `regular`, Free has only `solid`): arrow-pointer, arrow-right,
arrow-right-arrow-left, arrow-trend-up, arrows-rotate, arrows-turn-to-dots, at, bolt, book,
book-open, clipboard-check, code, code-branch, cubes, diagram-project, ear-listen,
envelope-open-text, fax, fingerprint, gauge-high, gear, globe, hashtag, headset, inbox, key,
language, list, list-check, location-dot, lock, microphone, money-check, paperclip, pen-nib,
pen-ruler, phone, phone-volume, plug, receipt, robot, rocket, screwdriver-wrench, server,
share-nodes, shield, shield-halved, signs-post, sliders, stopwatch, table-cells, terminal,
text-width, tower-broadcast, triangle-exclamation (also for the alias `warning`), user-check,
user-clock, user-minus, user-pen, user-plus, users, video, voicemail, volume-high, wave-square,
wrench.

**To get exact icons,** install `@fortawesome/pro-regular-svg-icons` and
`@fortawesome/pro-solid-svg-icons`. That needs a Font Awesome Pro token in `.npmrc`/CI. The plugin
picks them up with no code change, and every icon becomes exact. Fern's live HTML has the Pro
SVGs inline, but copying them out of the page would breach the Pro license, so they aren't
vendored.

Callout default icons are Lucide, as on Fern: note → pin, info → info, tip → star,
warning → bell. They are inlined in `icons/lucide.tsx`. The defaults for `Check`, `Error`, and
`Success` (circle-check, circle-alert, circle-check) are guesses: no page uses those callouts,
so they couldn't be checked live.

## Gaps

- **API explorer.** Fern's request snippet header has a "Try it" link to its API explorer
  (`?explorer=true`). There is no explorer here, so the link is left out.
- **"Show property path" button.** Fern's spec field headers have a small popover with the
  field's full path. It is not ported.
- **One reference link missing.** `POST /api/relay/rest/phone_numbers/{id}/e911_address` (on
  `platform/phone-numbers/e911`) has no page in `live-urls.txt`, so its snippet renders without
  the link. The link appears once api-reference's URL list includes the page.
- **`showDescription` on an object `<Schema>`** prints the schema description above the fields.
  Live, all five uses are unions or schemas with no description, and Fern shows none. So the
  object case is unverified.
- **Fence options left to the theme CodeBlock:** Fern's line numbers on by default, the
  20-line `maxLines` default, and `startLine` (in Fern, the line the block opens scrolled to; it
  does not renumber lines). remark-fern keeps `maxLines`, `startLine`, and the other flags in
  the fence meta for style to read.
- **Image zoom only inside `<Frame>`.** Fern zooms every content image. Markdown images outside a
  Frame don't zoom yet. A theme `img` override would cover them.
- **`ogImage` on Frame** is a Fern hint for social cards. It is accepted and ignored.
- **Duplicate ids across spec components.** Two EndpointSchemaSnippets on one page would both
  produce `response.body.*`. No content page has two, but the kitchen-sink fixture does.
- **Fern heading ids `### Title [#custom-id]`** (13 files) are content's to convert to
  Docusaurus `{#custom-id}`. Components doesn't handle that syntax.
- **`llms-ignore` / `llms-only`** are parents in the inventory (Frame 114, WebhookPayloadSnippet
  27, VoiceWidget 17). They belong to the llms-txt plugin, not to this layer.

## Verification

- Fixture build: `DOCS_PATH=migration/fixtures/docs npx docusaurus build` passes with no
  component warnings and no SSG HTML diagnostics. The remaining warnings belong to the fixtures:
  one missing image, and links to pages outside the fixture set.
- `website/migration/fixtures/docs/components-kitchen-sink.mdx` renders every tag and prop form
  in the inventory. The built HTML was checked element by element against the markup above.
- Corpus run: remark-fern over every content file with spec components (37 request snippets, and
  every schema, response, webhook, and Schema use). It produced 0 warnings and 0 unresolved
  components.
- `npx tsc --noEmit` is clean.
