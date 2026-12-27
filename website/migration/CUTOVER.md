# Cutover: `website/` becomes the source

One pull request, made with `fern/` frozen: merge or close the open pull requests that touch `fern/`
first. Run the commands from the repo root, in this order. `cutover.patch` has the code edits; if it
no longer applies, use `git apply --3way` or make them by hand.

## 1. Write the files one last time

```bash
yarn --cwd website migrate:content
yarn --cwd website gen:api
yarn --cwd website build && yarn --cwd website verify
mv website/build /tmp/before-cutover
```

`migrate:content` must not report anything as unresolved that it didn't before.

## 2. Switch the site over

The patch makes these edits:

| File | Edit |
|---|---|
| `config/sitemap.ts` | A page's date is its own, not its `fern/` file's |
| `package.json`, `deploy/github/docs-site.yml` | No `migrate:content` |
| `scripts/redirects/lib/inputs.mjs` | Reads `website/redirects.yml` |
| `scripts/redirects/check.mjs`, `scripts/verify/build.mjs`, `scripts/verify/markdown.mjs` | No comparison with what Fern served, or every later edit to those pages would fail |
| READMEs and comments | No "until cutover" |

```bash
git apply --whitespace=nowarn website/migration/cutover.patch

# The converter's output becomes tracked. The last section of .gitignore is what it writes.
perl -0pi -e 's/\n# Written by `yarn migrate:content`.*//s' website/.gitignore
git rm -rq website/scripts/migrate website/scripts/verify/golden.mjs website/scripts/verify/golden.json
rm -r website/generated

# What stays of fern/: the specs, the redirects, and the SDK sync state.
git rm -q 'fern/apis/*/generators.yml'
git mv fern/apis apis
git mv fern/redirects.yml website/redirects.yml
perl -pi -e 's/, loaded by `redirects:` in docs.yml\././' website/redirects.yml
git mv fern/products/server-sdks/sdk-*.json website/docs/server-sdks/
git mv fern/products/browser-sdk/sdk-*.json website/docs/browser-sdk/
git rm -rq fern

# CI and images.
git rm -q .github/workflows/check.yml .github/workflows/preview-docs.yml .github/workflows/publish-docs.yml
git mv website/deploy/github/docs-site.yml website/deploy/github/search-index.yml .github/workflows/
git rm -q Dockerfile Dockerfile.dev docker-compose.yml docker-compose.dev.yml

# The specs' new home, wherever it is named.
git grep -lz 'fern/apis' -- . ':!website/migration' | xargs -0 perl -pi -e 's#fern/apis#apis#g'

git rm -rq website/MIGRATION.md website/migration/live-llms-indexes.txt
git rm -q website/migration/CUTOVER.md website/migration/cutover.patch
git add -A
```

`migration/live-urls.txt` stays: `verify:slugs` checks that each URL of the Fern site is a page or a
redirect.

## 3. Check that nothing changed

```bash
yarn --cwd website gen:api
yarn --cwd website gen:redirects
git diff --exit-code -- website/provisioning
yarn --cwd website typecheck
yarn --cwd website test:unit
yarn --cwd website build && yarn --cwd website verify
diff -rq /tmp/before-cutover website/build
```

Only `sitemap.xml` may differ, in its `<lastmod>` dates: git sees every page as new, so pages get the
date of the cutover commit.

## 4. Edit by hand, in the same pull request

| File | Edit |
|---|---|
| Root `package.json` | Delete `dev`, `dev:stop`, `start:dev`, `start`, `build`, `fern-check`, `fern-md-check` and the `fern-api` dependency |
| `website/package.json` | Delete `unified`, `remark-parse`, `remark-mdx`, `remark-gfm` and `unist-util-visit`, which only the converter used. Then run `yarn install` |
| `.github/workflows/docs-site.yml` | Add the step that tested the Relay emitter in `check.yml`, and the step that pushes and deploys the image. Pull requests lose Fern's preview link unless this workflow deploys one |
| `.github/workflows/check-links.yml` | Production sitemap: `https://signalwire.com/docs/sitemap.xml` instead of the URL in `fern/docs.yml`. Rewrite the instructions in the pull request text |
| `scripts/check-links.js` | Scan `website/docs`, `website/browser-sdk_versioned_docs` and `website/changelog`; use `https://signalwire.com` instead of `custom-domain` |
| `scripts/check-md-exports.js`, its test | `SOURCE_PATH_RE` and the two `fern/products` paths; count a 404 as a missing export |
| `scripts/export-rag-corpus.js`, its test, `scripts/README.md` | Count a 404 as a missing export; drop the Fern labels and preview URLs |
| `lychee.toml` | Delete the two Fern excludes |
| `README.md`, `CONTRIBUTING.md` | Folder table, image paths (`website/static/assets/`), commands |
| `CLAUDE.md` | Paths: pages `website/docs/**`, changelog `website/changelog/`, `website/llms.txt`, `website/redirects.yml`, `website/config/nav.ts` and `website/sidebars/`. Verify table: `yarn build:site`, then `yarn verify:site`. The `## Products` list in `llms.txt` is still kept by hand |
| `.claude/rules/*.md` | `paths:` globs `website/{docs,browser-sdk_versioned_docs,changelog}/**/*.mdx`; the folder table in `docs-conventions.md`; in `mdx-mechanics.md` the sidebar files, `sidebar_label`, `keywords` as a YAML list, and `<Snippet />` imports instead of `<Markdown src>` |
| `.claude/docs/mdx-style-reference.md` | The "Fern platform notes" section |

## 5. Release

1. Deploy the image. Purge the CDN, and make its cache key include `Accept`.
2. Run the `search-index` workflow. The index has to be built again: the site's docs instances and
   Browser SDK versions have other tags than the ones in it.
3. Add a History Change trigger to the GTM container.

## Redirects after cutover

Edit `website/redirects.yml`, run `yarn gen:redirects`, and commit the maps with it
([how](../scripts/redirects/README.md)). `check:redirects` fails when they are out of date.

## What a trial run showed

Steps 1 to 3 were run on a copy of the repo on 26 December 2026, with both builds under
`SITEMAP_LASTMOD=off` and without `yarn test:nginx`. The build without `fern/` had the same files as
the one before it, and the same bytes once the folder name, which Docusaurus puts in `main.*.js`, was
set equal: 3,594 pages, 3,579 Markdown exports, 322 indexes. The redirect maps did not change, and compiling the
four specs wrote the same files to `apis/`. Step 4 was not tried.
