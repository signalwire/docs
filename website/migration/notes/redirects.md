# Redirects: notes

What the redirects area built, what it couldn't port exactly, and how to test it. The source of
truth stays `fern/redirects.yml` until cutover. Everything below is regenerated from it with
`yarn --cwd website gen:redirects` and verified with `yarn --cwd website check:redirects`.

## How it works

nginx is the only thing that redirects, as on the legacy Docusaurus site. The build contains no
redirect pages, and there is no Netlify `_redirects` file.

| File | Role |
|---|---|
| `provisioning/nginx/nginx.conf` | Hand-written. The whole server config: maps, redirects, page lookup, headers, 404. |
| `provisioning/nginx/redirects.map` | Generated. 308 rules, one `from to;` per line, in `fern/redirects.yml` order under that file's own comments. |
| `provisioning/nginx/redirects-temporary.map` | Generated. 307 rules: Fern's section and product roots. |
| `generated/redirects.json` (gitignored) | The same rules as data. `scripts/redirects/remark-redirect-links.ts` reads it at build time to point links at the final page. |

The maps are committed so they can be reviewed. `check:redirects` fails when they drift from
`fern/redirects.yml` (check 7).

The pattern is the legacy one (`~/projects/docs-legacy`): a `Dockerfile` with a Node build stage
and an nginx stage, `map $uri ... { include redirects.map; }`, then `if (...) { return ...; }`.
Two things differ. Fern answers 308 and 307 where legacy had 301 for everything, hence two maps.
And the lookup key has the trailing slash stripped, so the map doesn't list every path twice.

## Rule counts

`fern/redirects.yml` holds **408 rules** (the file is 910 lines; the brief's "~900" counted
lines):

| Class | Count | Ported as |
|---|---|---|
| exact source | 399 | exact map key |
| `:param` source (one segment) | 0 | supported by the generator; none in the file today |
| `:slug*` wildcard source | 9 | regex map key, in Fern order |
| external destination (included above) | 2 | `/docs/platform/swsh`, `/docs/platform/wirestarter` → GitHub |

The generator also ports two Fern behaviors that redirects.yml doesn't list. Both were checked
against the live site (`scripts/redirects/data/fern-live.json`):

| Implicit behavior | Count | Live Fern | New site |
|---|---|---|---|
| Section / product / API-tag roots that aren't pages (`/docs/platform`, `/docs/apis/rest/calls`, ...) | 117 | 307 to the first page under them | 307 to that page (flattened) |
| Default Browser SDK version under its version segment (`/docs/browser-sdk/v4/...`) | 484 | 200: Fern serves a second copy of every v4 page | 308 to the unversioned page |

Emitted: 1,012 exact keys (890 permanent, 122 temporary), 11 regex rules (2 of them derived, see
"Chains"), 0 live-page exclusions.

## Semantics, and how each one is kept

All of these were confirmed on the live site:

- **First match wins.** nginx looks up exact map keys before regex keys, whatever the file order.
  So every exact key stores the result of a full first-match evaluation over all rules. A later
  exact rule that an earlier wildcard shadows still gets the wildcard's answer. Regex keys keep
  Fern order.
- **`:slug*` matches zero or more segments**, so `/a/:slug*` also matches `/a`. In nginx the
  capture includes its leading slash (`(?<r_slug>/[!-~]+)?` → `/dest$r_slug`). It matches printable
  ASCII only: `$uri` is decoded and `return` doesn't re-encode, so a `%0d%0a` in the slug would
  otherwise reach the `Location` header. A slug with a space or a non-ASCII character is a 404 (no
  page has one).
- **A trailing slash is ignored.** nginx strips it into `$redirect_from` before the lookup.
- **`.md` follows the page.** Fern redirects `/docs/<old>.md` to `/docs/<new>.md` (checked live),
  and so does nginx: `.md` is stripped with the slash and put back on the target. A rule with an
  external destination drops it.
- **The query string is kept.** nginx uses `return 30x <target>$is_args$args`.
- **Matching is case-sensitive.** `/docs/PLATFORM/...` is a 404 on Fern too.
- **Status.** Fern answers 308 for redirects.yml rules and 307 for landings. nginx sends the same.
  A flattened chain that passes through a 307 stays 307.
- **`$` in paths.** 131 live URLs end in `$`. nginx expands `$` in map values, so a literal `$`
  comes from `geo $dollar { default "$"; }` (`...audio-input-devices${dollar}`).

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
   in the file path, so for `/docs/apis/...` landings only check 8 (run against a real build)
   catches a collision.
3. **43 non-page prefixes are 404 on Fern too** (changelog year/month folders, some reference
   folders, `/docs/platform/freeswitch`, ...). They aren't ported and stay 404.
4. **Destinations Fern serves outside the sitemap.** `/docs/browser-sdk/v3/js` and
   `/docs/browser-sdk/v2/js` answer 200 on Fern but aren't in `live-urls.txt`. They are the
   destinations of `/docs/browser-sdk/js` (Fern rule), `/docs/browser-sdk/v3` and
   `/docs/browser-sdk/v2` (landings). The new site builds both
   pages, and check 4b lists them.
5. **The live list wins over rules.** A rule whose source is a live page would shadow it,
   because nginx runs these rules before `try_files`. The generator never emits such a rule and
   check 3 reports one. Today there are none. If a pattern rule ever matches a live page, the
   generator adds an exact `"<path>" "";` exclusion ahead of the regexes.

## How to test

```sh
cd website
yarn gen:redirects        # regenerate the maps
yarn check:redirects      # the checks below; no Docker, a second or two
yarn test:nginx           # real nginx in Docker on build/, port 8090; under 10 seconds
yarn test:nginx --url http://localhost:8080   # the same tests on a server that's already running
```

`test:nginx` uses the current Docker context; `--context <name>` or `DOCKER_CONTEXT` picks another.

What `check:redirects` verifies. It parses the emitted maps rather than trusting the model, then
compares them with Fern's multi-hop semantics:

1. no circular redirects
2. Fern chains are flattened (2a is informational), and no emitted redirect lands on another
   redirect (2b)
3. no source equals a live page (3), and the emitted maps never redirect any of the 3,568 live
   pages (3b)
4. every internal destination resolves to a live URL (4b lists Fern pages outside the sitemap)
5. an nginx emulator (exact keys before regex keys, regexes in order) gives Fern's final answer
   and status for a 7,789-path corpus: live pages, every source, old-URL candidates, wildcard
   expansions, synthetic children under each pattern, and trailing-slash variants
6. each first hop recorded from the live site matches the model: 470 rule probes, 117 landings,
   v4 aliases, and query/trailing-slash extras
7. the committed maps and `generated/redirects.json` are current
8. with a build present, no redirect source is a built page

### Real nginx run

`test:nginx` starts the nginx image named in `Dockerfile.docusaurus` with the config and `build/`
bind-mounted, and never follows a redirect. Result on 2026-12-22:

```
PASS  1a. exact redirects: status and Location: 1012/1012
PASS  1b. wildcard redirects: status and Location: 2809/2809
PASS  2a. redirects with a trailing slash: 3821/3821
PASS  2b. redirects keep the query string: 3821/3821
PASS  2c. a redirected page's .md goes to the new export: 3335/3335
PASS  3. internal destinations answer 200: 2800/2800
PASS  4a. live URLs answer 200 with the page: 3568/3568
PASS  4b. live URLs with a trailing slash go to the page: 3567/3567
PASS  5a. live URLs + .md answer the Markdown export: 3568/3568
PASS  5b. live URLs with Accept: text/markdown answer the export: 3568/3568
PASS  6. single cases: 37/37
PASS  7. redirect pages in build/ are answered by nginx, not served: 3356/3356
```

That build still had the 3,356 redirect pages written by `@docusaurus/plugin-client-redirects`,
which is now removed. Check 7 proves nginx answers each of those URLs with the same destination,
so dropping the pages loses nothing. The serve stage of `Dockerfile.docusaurus` was also built,
with the finished build standing in for the build stage, and passed the same tests.

I mutation-tested it with a config that serves directory indexes and a map with one rule deleted,
one target changed and one wildcard removed. Checks 1, 2 and 7 failed, including "expected 308,
got 200" where the old redirect page was served.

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

Without Docker, run `yarn check:redirects`. Its emulator covers the same rules, but it doesn't
prove nginx itself parses the maps.

## Inputs kept in `scripts/redirects/data/` (committed)

| File | What | Regenerate |
|---|---|---|
| `fern-live.json` | 657 live Fern responses (`redirect: manual`): landings, rule sources, wildcard samples, v4 aliases, query and trailing-slash extras | `node scripts/redirects/probe-live.mjs` (only while Fern serves the site) |
| `old-url-candidates.txt` | 2,094 old `/docs` paths that aren't live, from git history plus the legacy map. Not every one was ever a page. | `node scripts/redirects/collect-candidates.mjs [--legacy ~/projects/docs-legacy]` |

## Notes for the integrator

- `config/redirects.ts` runs the generator if `generated/redirects.json` is missing, because the
  link rewriting needs it. `yarn build:full` runs `gen:redirects` after `migrate:content`, which
  lets the landing rules see content's pages.
- `old-url-candidates.txt` is test data now: real old paths for the wildcard rules.
