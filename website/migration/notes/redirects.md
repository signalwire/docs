# Redirects: notes

What the redirects area built, what it couldn't port exactly, and how to test it. The source of
truth stays `fern/redirects.yml` until cutover. Everything below is regenerated from it with
`yarn --cwd website gen:redirects` and verified with `yarn --cwd website check:redirects`.

## Layers

| Layer | File | Role |
|---|---|---|
| Server, nginx | `deploy/redirects/nginx.conf` (http context) + `deploy/redirects/redirects-server.conf` (server context) | **Authoritative.** Every rule: exact, wildcard, external. Real 307/308 status, query string kept. |
| Server, `_redirects` | `deploy/redirects/_redirects` | Same rules in Netlify / Cloudflare Pages format, for when the site is hosted there. |
| Client | `config/redirects.ts` → `@docusaurus/plugin-client-redirects` | Fallback for hosts without server rules. Writes meta-refresh pages for concrete old URLs only. |
| Data | `generated/redirects.json` (gitignored) | Normalized rules in Fern order, each with its resolved destination, plus the flattened server and client sets. |

The `deploy/redirects/*` files are committed so they can be reviewed and shipped. `check:redirects`
fails when they drift from `fern/redirects.yml` (check 8).

### How the legacy site was hosted

The old Docusaurus site (`~/projects/docs-legacy`, served at `developer.signalwire.com` with
`baseUrl: /`) shipped as a Docker image. The root `Dockerfile` built the site and copied it into
`FROM nginx`, with `website/provisioning/nginx/nginx.conf` and a ~3,100-line `redirects.map`.
Redirects were an nginx `map $uri $new_uri { include redirects.map; }` plus
`if ($new_uri) { return 301 $new_uri$args_suffix; }`, which keeps the query string. Netlify
(`netlify.toml`, the "netlify bot" in `CONTRIBUTING.md`) built a preview for each PR. Production
was the nginx image. The new `nginx.conf` follows the same `map` + `if/return` pattern, which is
why nginx is the authoritative layer here.

## Rule counts

`fern/redirects.yml` holds **408 rules** (the file is 910 lines; the brief's "~900" counted
lines):

| Class | Count | Ported as |
|---|---|---|
| exact source | 399 | nginx exact map key; `_redirects` line; client redirect |
| `:param` source (one segment) | 0 | supported by the generator; none in the file today |
| `:slug*` wildcard source | 9 | nginx regex in Fern order; `_redirects` splat; client redirects for known old URLs only |
| external destination (included above) | 2 | `/docs/platform/swsh`, `/docs/platform/wirestarter` → GitHub |

The generator also ports two Fern behaviors that redirects.yml doesn't list. Both were checked
against the live site (`scripts/redirects/data/fern-live.json`):

| Implicit behavior | Count | Live Fern | New site |
|---|---|---|---|
| Section / product / API-tag roots that aren't pages (`/docs/platform`, `/docs/apis/rest/calls`, ...) | 117 | 307 to the first page under them | 307 to that page (flattened) |
| Default Browser SDK version under its version segment (`/docs/browser-sdk/v4/...`) | 484 | 200: Fern serves a second copy of every v4 page | 308 to the unversioned page |

Emitted (as of this commit):

- nginx: 1,012 exact keys (890 permanent, 122 temporary), 11 regex rules (2 of them derived,
  see "Chains"), 0 live-page exclusions.
- `_redirects`: 1,023 lines.
- client redirects: 3,356. The breakdown: 399 Fern exact rules, 484 v4 aliases, 116 landings,
  13 derived, 240 wildcard expansions of old URLs from git history and the legacy map, and 2,104
  wildcard mirrors (`/docs/server-sdk/<x>` for every live `/docs/server-sdks/<x>`, and the same
  for the other renamed trees).

## Semantics, and how each one is kept

All of these were confirmed on the live site:

- **First match wins.** nginx looks up exact map keys before regex keys, whatever the file order.
  So every exact key stores the result of a full first-match evaluation over all rules. A later
  exact rule that an earlier wildcard shadows still gets the wildcard's answer. Regex keys keep
  Fern order. `_redirects` is first-match in file order, like Fern: the exact lines come first,
  each already holding Fern's answer, then the patterns in Fern order.
- **`:slug*` matches zero or more segments**, so `/a/:slug*` also matches `/a`. In nginx the
  capture includes its leading slash (`(?<x>/.+)?` → `/dest$x`). `_redirects` gets an extra
  exact line for the bare prefix, because Netlify's `/a/*` doesn't match `/a`.
- **A trailing slash is ignored.** nginx strips it into `$sw_redirect_key` before lookup.
  Netlify and Cloudflare normalize it themselves.
- **The query string is kept.** nginx uses `return 30x <target>$is_args$args`. The client pages
  forward `location.search` and `location.hash` through JavaScript.
- **Matching is case-sensitive.** `/docs/PLATFORM/...` is a 404 on Fern too.
- **Status.** Fern answers 308 for redirects.yml rules and 307 for landings. nginx sends the same.
  A flattened chain that passes through a 307 stays 307. `_redirects` uses 301/302, the two
  codes every `_redirects` host accepts.
- **`$` in paths.** 131 live URLs end in `$`. nginx expands `$` in map values, so a literal `$`
  comes from `geo $sw_dollar { default "$"; }` (`...audio-input-devices${sw_dollar}`).

## Chains (flattened)

Every emitted redirect lands in one hop. The `to` of an emitted redirect is never itself
redirected (check 2b).

- 3 Fern rules point at another redirect. They are flattened, and check 2a lists them:
  - `/docs/browser-sdk/v4/reference/{participant,self-participant}/is-audience` → the `/v4/`
    class page → the unversioned class page.
  - `/docs/platform/tools` → `/docs/platform` → `/docs/platform/getting-started` (307, because the
    last hop is a landing).
- Wildcard-into-rule chains are flattened symbolically. `/docs/server-sdk/:slug*` sends
  everything to `/docs/server-sdks/...`, where other rules apply. So each rule under the
  destination prefix gets a one-hop twin under the source prefix, placed just before the wildcard:
  - an exact twin when the inner rule is exact, for example `/docs/server-sdk/guides/call-recording`
    → `/docs/platform/voice/record-calls`. There are 13 of these, including landings under
    server-sdks.
  - a regex twin when the inner rule is a wildcard: `/docs/server-sdk/reference/{python,typescript}/rest/compat/:slug*`
    → the REST overview page. There are 2.
- No cycles (check 1).

## Lossy or changed behavior

1. **`/docs/browser-sdk/v4/...` now redirects instead of serving a copy.** Fern serves every
   default-version page twice, at `/docs/browser-sdk/<x>` (in the sitemap) and at
   `/docs/browser-sdk/v4/<x>` (200, not in the sitemap). The new site builds only the
   unversioned page and 308s the `/v4/` copy to it. The aliases are enumerated, not a wildcard:
   there is one for each live unversioned page and each redirecting landing, 484 in total.
   Anything else under `/v4/` stays a 404, as on Fern. The two version roots go to the same page
   as on Fern (`/docs/browser-sdk/guides/overview`), but by a different first hop (check 6a).
   Fern MDX also links to `/v4/` URLs; the fixture homepage links
   `/docs/browser-sdk/v4/guides/overview`. Those links now cost one redirect hop.
2. **Landing redirects are a snapshot.** The 117 section-root redirects come from probing the
   live site on 2026-12-21 (`data/fern-live.json`), not from a nav calculation. If the nav
   changes before cutover, rerun `node scripts/redirects/probe-live.mjs` while Fern is still
   live. Once Fern is gone the snapshot can't be refreshed: change it by hand or derive it from
   the generated sidebars. A landing is dropped automatically when `website/docs/<path>.mdx`
   exists, because content now serves a page there. API-reference pages don't mirror their URL
   in the file path, so for `/docs/apis/...` landings only check 9 (run against a real build)
   catches a collision.
3. **43 non-page prefixes are 404 on Fern too** (changelog year/month folders, some reference
   folders, `/docs/platform/freeswitch`, ...). They aren't ported and stay 404.
4. **Destinations Fern serves outside the sitemap.** `/docs/browser-sdk/v3/js` and
   `/docs/browser-sdk/v2/js` answer 200 on Fern but aren't in `live-urls.txt`. They are the
   destinations of `/docs/browser-sdk/js` (Fern rule), `/docs/browser-sdk/v3` and
   `/docs/browser-sdk/v2` (landings). If content doesn't build those two pages, the redirects end
   on a 404. The client plugin simply skips them, since `createRedirects` only fires for built
   routes. Check 4b lists them.
5. **Client redirects can't do wildcards.** They cover only concrete old URLs:
   - old URLs found in git history, from links in `fern/` at 51 sampled commits;
   - the legacy nginx map's `signalwire.com/docs` destinations;
   - mirrors of live pages under each renamed tree.

   An unknown path under a wildcard is redirected only by the server layer. Client pages also
   answer 200 with a meta refresh, not a 3xx.
6. **`_redirects` caveats.**
   - It uses 301/302 instead of 308/307.
   - It assumes the published root is the site root with the build under `/docs`.
   - Cloudflare Pages caps a `_redirects` file at 2,000 static and 100 dynamic rules. This file
     has 1,012 + 11.
   - Live pages are protected by the host's "existing file wins" behavior, not by explicit
     exclusions.
7. **The live list wins over rules.** A rule whose source is a live page would shadow it,
   because nginx runs these rules before `try_files`. The generator never emits such a rule and
   check 3 reports one. Today there are none. If a pattern rule ever matches a live page, the
   generator adds an exact `"<path>" "";` exclusion ahead of the regexes.

## How to test

```sh
cd website
yarn gen:redirects        # regenerate (config/redirects.ts also runs it if generated/redirects.json is missing)
yarn check:redirects      # checks 1-9 below
node scripts/redirects/test-nginx.mjs [--context <docker context>]   # real nginx in Docker
```

What `check:redirects` verifies. It parses the emitted files rather than trusting the model, then
compares them with Fern's multi-hop semantics:

1. no circular redirects
2. Fern chains are flattened (2a is informational), and no emitted redirect lands on another
   redirect (2b)
3. no source equals a live page (3), and the emitted nginx / `_redirects` rules never redirect
   any of the 3,568 live pages (3b)
4. every internal destination resolves to a live URL (4b lists Fern pages outside the sitemap)
5. an nginx emulator (exact keys before regex keys, regexes in order) and a `_redirects` emulator
   (file order) both give Fern's final answer for a 7,789-path corpus. The corpus covers live
   pages, every source, old-URL candidates, wildcard expansions, synthetic children under each
   pattern, and trailing-slash variants.
6. each first hop recorded from the live site matches the model: 470 rule probes, 117 landings,
   v4 aliases, and query/trailing-slash extras
7. client redirects never start at a live page and always end on a live, unlisted or external URL
8. the committed `deploy/redirects/*` files and `generated/redirects.json` are current
9. with a build present, no server redirect source is a built page

I mutation-tested the checker by swapping two regex lines and deleting one exact key in
`nginx.conf`. Checks 2b, 5 and 8 failed as expected.

### Real nginx run

Docker was available locally (colima). `node scripts/redirects/test-nginx.mjs --context
colima-bunker-dev` streams the two generated files, a minimal `main.conf`, and the cases into a
`docker run --rm -i --network none nginx:alpine` container (nginx 1.31.11), then curls each path
from inside it. Nothing is mounted and no port is published. Result on this commit:

```
nginx -t: the configuration file /t/main.conf syntax is ok
nginx nginx:alpine: 7532 requests; 3824 x 308 and 140 x 307 as expected, 3568 correctly not redirected
test-nginx: OK
```

Representative cases. Each was expected and observed with real nginx; Fern ground truth comes
from `data/fern-live.json`:

| Class | Request | Expected status and `Location` |
|---|---|---|
| exact | `/docs/platform/voice/outbound-calling` | 308 `/docs/platform/voice/make-and-receive-calls` |
| exact, trailing slash | `/docs/platform/voice/outbound-calling/` | 308 `/docs/platform/voice/make-and-receive-calls` |
| exact, query kept | `/docs/platform/voice/outbound-calling?utm_source=x` | 308 `/docs/platform/voice/make-and-receive-calls?utm_source=x` |
| exact, after an earlier wildcard | `/docs/swml/reference/calling/ai/swaig/defaults` | 308 `/docs/swml/reference/calling/ai/swaig` |
| wildcard, zero segments | `/docs/server-sdk` | 308 `/docs/server-sdks` |
| wildcard, slug kept | `/docs/server-sdk/guides/quickstart` | 308 `/docs/server-sdks/guides/quickstart` |
| wildcard, slug kept | `/docs/swml/reference/ai/prompt` | 308 `/docs/swml/reference/calling/ai/prompt` |
| wildcard, fixed destination | `/docs/browser-sdk/v3/js/guides/anything` | 308 `/docs/browser-sdk/guides/migrate-from-v3` |
| wildcard order (`js/guides/:slug*` before `js/:slug*`) | `/docs/browser-sdk/js/guides/build-a-video-app` | 308 `/docs/browser-sdk/guides/migrate-from-v3` |
| wildcard order, fallthrough | `/docs/browser-sdk/js/reference/chat/client` | 308 `/docs/browser-sdk/v3/js/reference/chat/client` |
| wildcard into exact (flattened) | `/docs/server-sdk/guides/call-recording` | 308 `/docs/platform/voice/record-calls` |
| wildcard into wildcard (flattened) | `/docs/server-sdk/reference/typescript/rest/compat/foo` | 308 `/docs/server-sdks/reference/typescript/rest` |
| external | `/docs/platform/swsh` | 308 `https://github.com/signalwire/swsh` |
| exact into landing (flattened, temporary) | `/docs/platform/tools` | 307 `/docs/platform/getting-started` |
| landing | `/docs/platform` | 307 `/docs/platform/getting-started` |
| landing (API tag) | `/docs/apis/rest/calls` | 307 `/docs/apis/rest/calls/call-commands` |
| landing through v4 alias | `/docs/browser-sdk` | 307 `/docs/browser-sdk/guides/overview` |
| v4 alias | `/docs/browser-sdk/v4/reference/signalwire/audio-input-devices$` | 308 `/docs/browser-sdk/reference/signalwire/audio-input-devices$` |
| v4 alias after a Fern rule | `/docs/browser-sdk/v4/reference/participant/is-audience` | 308 `/docs/browser-sdk/reference/participant` |
| live page | `/docs/platform/getting-started` | no redirect (served by `try_files`) |
| live page under a wildcard's target | `/docs/swml/reference/calling/ai` | no redirect |

Without Docker, run `yarn check:redirects`. Its nginx emulator covers the same cases, but it
doesn't prove nginx itself parses the file. The real run caught exactly that once: an unescaped
`$` in map values, now fixed with `$sw_dollar`.

## Inputs kept in `scripts/redirects/data/` (committed)

| File | What | Regenerate |
|---|---|---|
| `fern-live.json` | 657 live Fern responses (`redirect: manual`): landings, rule sources, wildcard samples, v4 aliases, query and trailing-slash extras | `node scripts/redirects/probe-live.mjs` (only while Fern serves the site) |
| `old-url-candidates.txt` | 2,094 old `/docs` paths that aren't live, from git history plus the legacy map. Not every one was ever a page. | `node scripts/redirects/collect-candidates.mjs [--legacy ~/projects/docs-legacy]` |

## For the integrator and platform

- `deploy/redirects/nginx.conf` goes in the **http** context and `redirects-server.conf` inside
  the `server` block that serves `/docs`, before any `location` that serves files. The server
  file sets `absolute_redirect off`, so `Location` stays relative behind a proxy or load
  balancer.
- File lookup should be `try_files $uri $uri.html $uri/index.html =404`, with `<path>.html`
  before `<path>/index.html`. A client redirect page for `/docs/x` is written to
  `build/x/index.html`, and the real page for `/docs/x` is `build/x.html`.
- `config/redirects.ts` runs the generator if `generated/redirects.json` is missing, so a plain
  `yarn build` still gets client redirects. `yarn build:full` runs `gen:redirects` after
  `migrate:content`, which lets the landing rules see content's pages.
