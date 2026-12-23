# Fern MDX components

Docusaurus versions of every component the Fern content uses, under the same names and props.
They are registered globally in `src/theme/MDXComponents.tsx`, so MDX pages use them without
imports. The inventory with counts is in `website/migration/notes/components.md`.

Each component renders Fern's own class names (`fern-*`), plus a CSS-module class that carries a
small base style. The base styles in `styles.module.css` only lay things out and fall back to
Infima variables, so the pages read well without the theme. **Style the `fern-*` classes and the
`data-*` attributes, not the CSS-module classes**, whose names are hashed.

## Layout

| Path | What |
|---|---|
| `index.ts` | `fernComponents` (the MDX map), plus `FernIcon`, `useIconRegistry`, `parseIcon`, `InlineMarkdown`, `MdxLink` |
| `Accordion.tsx`, `Callout.tsx`, `Card.tsx`, `CodeBlocks.tsx`, `Frame.tsx`, `Icon.tsx`, `Misc.tsx`, `ParamField.tsx`, `Steps.tsx`, `Tabs.tsx` | The components |
| `spec/` | The five spec components: `SpecSnippets.tsx` (the exports), `render.tsx` (fields and examples from the spec), `frames.tsx` (sections, "Show N properties", "OR", snippet frames), `data.ts` (loads the spec on demand) |
| `icons/` | `parse.ts` (Fern icon strings), `plugin.ts` (build-time Font Awesome registry), `lucide.tsx` (Fern's default callout and UI icons) |
| `utils/` | `slug.ts` (github-slugger-compatible ids), `InlineMarkdown.tsx`, `MdxLink.tsx`, `selectionSync.ts`, `useAnchor.ts` |
| `tools/inventory.mjs` | Regenerates the tag and prop inventory: `node src/components/fern/tools/inventory.mjs` |
| `../custom/` | Ported `fern/components`: VoiceWidget, Skeleton, SigmondWidget (`@/components/index`) |
| `../../plugins/spec-data/`, `../../lib/spec/` | Loads the OpenAPI specs into one JSON module per API; the pure lookup and schema helpers the spec components use |

## No build-time conversion

There are no remark plugins: each Fern tag is a component of the same name that does its own
work when it renders. The few things that are not component behavior happen once, in the
content migration (`scripts/migrate`): `<Markdown src>` snippets are inlined, Fern fence meta
becomes Docusaurus meta (`title="…"`), raw asset paths get the `/docs` base, and a multi-line
`<p>`/heading tag is joined onto one line.

- **Block components written inline.** MDX parses `<Note>text</Note>` on one line (or Cards with
  no blank line between them) as inline content of a paragraph. The `p` override in
  `src/theme/MDXComponents.tsx` renders such block children on their own, so no `<div>` lands
  inside a `<p>`.
- **Spec components** look their target up in the OpenAPI specs while rendering. The spec loads
  on demand with React's `use()` inside `<Suspense>`; the server render waits for it, so the HTML
  holds every field. A failed lookup logs a warning and renders nothing.
- **Code blocks.** `<CodeBlocks>` labels each tab with the `<CodeBlock>` title, else the fence's
  `title="…"`, else its language, and hides the fence's own title bar. A standalone
  `<CodeBlock title>` hands its title to the fence.
- **`<ParamField toc>`** is accepted and ignored: Fern's "On this page" never lists fields.
- **`<llms-only>` / `<llms-ignore>`** need no component: the llms-txt plugin applies them before
  MDX runs, so the page never sees the tags.
- **A new component needs a Markdown rule** in `scripts/platform/markdown/components.ts`, or the full
  build stops at the first page that uses it.

## Classes and attributes

### Callouts: `Note`, `Info`, `Tip`, `Warning`, `Check`, `Error`, `Success`, `Callout`

```
div.fern-callout[data-intent=note|info|tip|warning|check|error|success|launch]
  div.fern-callout-icon            Lucide default icon, or span.callout-icon > svg.fern-icon when `icon` is set
  div.fern-callout-content
    div.fern-callout-title         only when `title` is set
    …body
```

Base styles color the callout from `--fern-callout-accent`, which is set per intent.

### Cards: `Card`, `CardGroup`, `Cards`

```
div.fern-card-group[data-cols]     style="--fern-card-cols: N"
  a.fern-card.interactive          a div.fern-card when there is no href
    div.fern-card-icon-row         style="--card-icon-size: 32px" (iconSize × 4px)
      span.card-icon > svg.fern-icon | img.fern-file-icon
      div.fern-card-text
        div.fern-card-title        inline Markdown (~~x~~ → <del>)
        div.fern-card-body
```

A link inside a linked card renders as `span[role=link].fern-mdx-link`, since nested `<a>` is
invalid. `horizontal` puts the icon beside the text.

### Code: `CodeBlocks`, `CodeBlock`, fences

```
div.fern-code.fern-code-group
  div.fern-code-header.fern-code-group-header
    div.fern-x-overflow.fern-code-group-tabs[role=tablist]
      button.fern-code-group-tab[data-state=active|inactive]
        span.fern-code-label.fern-code-group-tab-label
  div.fern-code-group-content[role=tabpanel]    inactive panels are `hidden`
    div.fern-code-block[data-language][data-title]
      div.theme-code-block …                    the theme CodeBlock
```

An untitled tab is labeled by language (`C#`, `XML`, `Python`). The selected language syncs
across every group and `Tabs` on the site, persists in localStorage (`fern-selection:language`),
and honors `?language=`.

**Left to style:** the code-group restyling of `.theme-code-block` inside a group (one shared
header). Also Fern's fence defaults: line numbers on, and a 20-line `maxLines` limit with
scrolling. In Fern, `startLine={N}` is the line the block starts **scrolled to**, not a line
number offset, and `{N}` highlights count from the top of the full code.

### Tabs: `Tabs`, `Tab`

```
div.fern-tabs
  div.fern-tabs-list[role=tablist]
    button.fern-tab[data-state=active|inactive] > span.fern-tab-title
  div.fern-tab-panel[role=tabpanel]   inactive panels are `hidden`
    div.fern-tab-content
```

Tabs sync by `language` when tabs set it, otherwise by `groupId` (`fern-selection:group:<id>`).
A URL hash matching a tab's `id` or the slug of its title selects it.

### Accordions: `Accordion`, `AccordionGroup`

```
div.fern-accordion-group
  details.fern-accordion-item#<slug(title)>[data-state=open|closed]
    summary.fern-accordion-trigger
      svg.fern-accordion-trigger-arrow
      h6.fern-accordion-trigger-title
    div.fern-accordion-content
```

Opens when the URL hash matches its id.

### Steps: `Steps`, `Step`

```
div.fern-steps
  div.fern-step#<id or slug(title)>
    a.fern-anchor > span.fern-anchor-icon > span   the step number
    h3.fern-step-title                              not a TOC entry, as on Fern
    div.fern-step-content
```

### Frame

```
figure.fern-card.fern-frame
  div.fern-frame-content
  figcaption.fern-frame-caption        inline Markdown
  dialog.fern-image-zoom[data-rmiz-modal-content]   click-to-zoom for images in the frame
```

`ogImage` is accepted and ignored.

### Parameters: `ParamField`, `Indent`

```
div.fern-api-property.fern-param-field[data-fern-param-field]
  div.fern-api-property-header
    h6.fern-api-property-key#<slug(path)>   or #<anchorId> for spec fields (`request.body.name`)
    div.fern-api-property-meta
      span.fern-api-property-type
      span.fern-api-property-required        "Required"
      span.fern-api-property-default         "Defaults to X" (omitted for an empty default)
      span.fern-api-property-deprecated      "Deprecated"
      span.fern-api-property-availability
      span.fern-api-property-constraint      spec-generated: `format: "uuid"`, `>=1`
  div.fern-api-property-description
    div.fern-api-property-enum               spec-generated "Allowed values:"
div.fern-indent
```

Fields are not TOC entries, as on Fern.

### Spec components

```
div.fern-endpoint-schema-snippet                     EndpointSchemaSnippet
  div.fern-endpoint-section#path|query|headers|request|response
    h3.fern-endpoint-section-title                   "Path parameters", "Request", "Response"…
    div.fern-api-property …                          ids like path.id, response.body.url

div.fern-schema-snippet#<Type.Name>                  Schema
  div.fern-api-property …                            ids like Calling.CallTransferRequest.id
  div.fern-schema-variants                           top-level union
    div.fern-api-property …
    div.fern-schema-variant-divider[role=separator] > span   "OR"

div.fern-api-property-children                       nested properties
  button.fern-expand-button                          "Show N properties" / "Hide N properties"
  div.fern-api-property-children-body                `hidden` when collapsed; still in the HTML

div.fern-endpoint-snippet.fern-endpoint-request-snippet | .fern-endpoint-response-snippet | .fern-webhook-payload-snippet
  div.fern-endpoint-snippet-header
    span.fern-endpoint-method[data-method=GET|POST|PUT|PATCH|DELETE]
    span.fern-endpoint-url                           /api/…/:id
    span.fern-endpoint-language                      "cURL"
    a.fern-endpoint-reference-link                   API reference page (when known)
    — or the label "Response" / "Payload"
  div.fern-endpoint-snippet-body > theme CodeBlock
```

### Inline pieces

| Element | Markup |
|---|---|
| `Icon` | `svg.fern-icon.fern-mdx-icon.svg-inline--fa.fa-<name>[data-prefix][data-icon][data-fern-icon][data-icon-status]`. `size` is in 4px units, `color` sets `color` |
| File icon | `img.fern-file-icon` |
| Unmapped icon | `span.fern-icon.fern-icon--missing` (outlined in dev, warns in the console) |
| `Tooltip` | `span.fern-tooltip > span.fern-tooltip-trigger + span[role=tooltip].fern-tooltip-content`, shown on hover and focus by the base CSS |
| `Badge` | `span.fern-docs-badge[data-intent]` |
| `Button` | `a.fern-button[data-intent]` (a `button` without `href`) `> span.fern-button-content > span.fern-button-text` |
| Links | Markdown links render `a.fern-mdx-link` |

`data-icon-status` is `exact`, `substituted` (a Free icon standing in for a Pro one), or
`solid-fallback` (the Free solid version of a regular icon). See the notes for the table.

## Icons for the theme

Nav and product icons use the same registry:

```tsx
import {FernIcon, useIconRegistry, parseIcon} from '@site/src/components/fern';

<FernIcon icon="fa-regular fa-planet-ringed" size={4} />   // 16px
```

`signalwire-fern-icons` scans the MDX dirs, `nav.json`, `sidebars.js` and the Fern yml for icon
strings at build time and ships only the SVG paths in use (global data,
`usePluginData('signalwire-fern-icons')`). An icon string the scan did not see renders the
missing placeholder. Pass any new source of icon strings to `iconOptions` in
`config/components.ts`.

## CSS variables

The base styles read these and fall back to Infima: `--border-default`, `--bg-surface-raised`,
`--fg-muted`, `--grayscale-a11`, `--radius-lg`, `--radius-xl`. The component sets
`--fern-card-cols`, `--card-icon-size`, and `--fern-callout-accent`.

`src/components/custom/**` (copied from `fern/components`) uses Fern's and the brand's tokens
directly, with no fallback. The theme must define: `--accent`, `--accent-a11`,
`--accent-contrast`, `--grayscale-4`, `--grayscale-12`, `--grayscale-a3`, `--grayscale-a4`,
`--grayscale-a11`, `--header-height`, `--typography-body-font-family`, `--bg-page`,
`--bg-surface`, `--bg-surface-raised`, `--border-default`, `--card-shadow`,
`--card-hover-shadow`, `--card-hover-border`, `--card-inset`, `--card-inset-hover`, `--code-bg`,
`--error-text`, `--fg-default`, `--fg-muted`, `--fg-secondary`, `--fg-subtle`,
`--interactive-link-default`, `--interactive-link-hover`, `--radius-xl`, `--status-success`,
`--sw-fuchsia-rgb`, `--table-row-hover`, `--type-letter-spacing-eyebrow`. Content also uses
`--status-success` and `--status-error` as `<Icon color>`.
