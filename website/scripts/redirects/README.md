# Redirects

nginx sends every redirect. To add one, edit `redirects.yml` (in `fern/` until cutover), run
`yarn gen:redirects`, and commit the maps it writes to `provisioning/nginx/`. When you move or delete
a page, do that first: a rule whose source is still a page is an error.

```sh
cd website
yarn gen:api              # the generator reads the site's pages
yarn gen:redirects
yarn check:redirects      # no Docker, a second or two; --build build also checks against a build
yarn test:nginx           # real nginx in Docker on build/
```

| File | |
|---|---|
| `redirects.map` | 308s: the rules, and the `/browser-sdk/v4/…` copies that Fern served |
| `redirects-temporary.map` | 307s: section and product roots without a page, to their first page. From `data/fern-live.json`, a record of Fern's answers in December 2026 |

## How rules work

- **The first match wins.** nginx looks up exact paths before patterns, whatever their order, so
  every exact line in the map already holds the result of trying the rules in order. An exact rule
  below a wildcard that covers it never applies.
- **`:slug*` matches zero or more segments**: `/a/:slug*` also matches `/a`.
- **One hop.** When a destination is redirected again, the map goes straight to the end. That
  includes rules below a renamed folder: each gets a copy under the old name.
- **A trailing slash is ignored, the query string is kept**, and `<old>.md` goes to `<new>.md`.
- **Paths are case-sensitive.**
- **`$` in a path** is `${dollar}` in the map, because nginx expands `$`.
- **A slug matches printable ASCII only.** nginx decodes the path, and a `%0d%0a` in it would
  otherwise reach the `Location` header.

`data/old-url-candidates.txt` is test data: real old paths for the wildcards.
