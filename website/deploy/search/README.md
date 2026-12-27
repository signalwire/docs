# Search index

`typesense-scraper.json` says what to index. `scrape.py` runs the stock DocSearch scraper
(`typesense/docsearch-scraper:0.12.2`) with it. `../github/search-index.yml` runs it daily and by
hand, once it is in `.github/workflows/`.

The collection is on `typesense.signalwire.cloud`. `signalwire-docs` is an alias: each run fills a new
collection, points the alias at it, and deletes the one before. If a run finds fewer than 30,000
records, it keeps the old index. A run takes about 100 seconds for 71,000 records.

**Run it after each release that changes the page markup, a docs instance or a version.** The
selectors use Docusaurus' `docs-doc-id-…` classes, and the version filter its `docusaurus_tag`.

## Keys

- **Search-only key:** in `config/search.ts`. It ships to browsers, so it isn't a secret.
- **Indexing key:** the repository secret `TYPESENSE_API_KEY`. It can only read and write
  `signalwire-docs` collections. Typesense doesn't limit aliases by collection, though, so treat it as
  sensitive.

## Index a site that isn't live

The records store `https://signalwire.com` URLs wherever the site runs. From the repo root:

```bash
docker run --rm -v "$PWD/website/deploy/search:/search:ro" \
  -e TYPESENSE_API_KEY -e TYPESENSE_HOST=typesense.signalwire.cloud \
  -e TYPESENSE_PORT=443 -e TYPESENSE_PROTOCOL=https \
  -e SCRAPE_ORIGIN=https://staging.example.com \
  --entrypoint pipenv typesense/docsearch-scraper:0.12.2 run python /search/scrape.py
```

To try a change to this folder first, index `website/build` into a local server (about 3 minutes),
then query it at `http://localhost:8108` with the API key `local-dev-api-key`:

```bash
docker compose -f docker-compose.docusaurus.yml --profile local --profile search \
  run --rm docs-scraper
```

## Ranking

Tuned with 42 queries. Change one thing at a time and compare.

- **Text match first, then page rank.** The theme's default sorts by `item_priority` alone, so any
  weak match in a favored section beat an exact title. Matches are put in 20 buckets, and `page_rank`
  in the scraper config decides within a bucket: guides, SWML and SDK overviews first, then v4 of the
  Browser SDK and the API reference, then per-language SDK reference, then the Compatibility API and
  the changelog, then Browser SDK v2 and v3.
- **Where the reader is counts.** On a Python or TypeScript reference page, or in Browser SDK v2 or
  v3, results from the same one win ties (`src/theme/SearchBar`).
- **The record's own heading outweighs its parents.** `hierarchy_radio.*` holds only the former.
- **`_`, `-`, `.` and `/` split words**, so "record call" finds `record_call`.
- **`page_rank`, not `priority`.** The scraper ignores `priority` without a word.
- **Results are grouped by `page`**, a hash `scrape.py` adds. Grouping by URL took over a second.
- **No code blocks, no response schemas.** They tripled the index and matched everything.
