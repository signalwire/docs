"""Runs the stock DocSearch scraper with a few additions. Use it inside the
typesense/docsearch-scraper image (see docker-compose.docusaurus.yml and
deploy/github/search-index.yml):

    pipenv run python /search/scrape.py

SCRAPE_ORIGIN   Crawl this origin instead of the public site (a local container,
                a staging host). The records still store the public URLs, so an
                index built before cutover is right after it. The sitemap's URLs
                are rewritten the same way; without that the scraper would crawl
                the public site through it.
INDEX_NAME      Overrides `index_name` in the config.
MIN_RECORDS     Below this many records the new index is thrown away and the live
                one stays (default 30000; the full site has about 70,000). The
                stock scraper swaps in whatever it got, even from a half-failed crawl.

It also adds a `page` field to each record, a short hash of the page URL. The site
groups results by it: grouping by the URL itself is about 80 times slower
(Typesense splits each URL into tokens), more than a second for common words.

TYPESENSE_HOST, TYPESENSE_PORT, TYPESENSE_PROTOCOL and TYPESENSE_API_KEY (an admin
key) are the scraper's own variables. CONFIG defaults to typesense-scraper.json
next to this file.
"""
import hashlib
import json
import os
import runpy
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, os.getcwd())

from src.documentation_spider import DocumentationSpider  # noqa: E402
from src.typesense_helper import TypesenseHelper  # noqa: E402

PUBLIC_ORIGIN = 'https://signalwire.com'
origin = os.environ.get('SCRAPE_ORIGIN', '').rstrip('/') or PUBLIC_ORIGIN
min_records = int(os.environ.get('MIN_RECORDS') or 30000)

source = os.environ.get('CONFIG') or Path(__file__).with_name('typesense-scraper.json')
config = json.loads(Path(source).read_text().replace(PUBLIC_ORIGIN, origin))
config['index_name'] = os.environ.get('INDEX_NAME') or config['index_name']


def sitemap_filter(self, entries):
    """Scrapy's hook for sitemap entries: point them at the crawled origin."""
    for entry in entries:
        entry['loc'] = entry['loc'].replace(PUBLIC_ORIGIN, origin, 1)
        yield entry


start_requests = DocumentationSpider.start_requests


def start_from_sitemap_only(self):
    """The start URLs only assign tags and page ranks here. Crawling them would also
    follow every link of every page, and the sitemap already lists all the pages."""
    self.start_urls = []
    yield from start_requests(self)


transform_record = TypesenseHelper.transform_record


def site_record(record):
    result = transform_record(record)
    for field in ('url', 'url_without_anchor'):
        if result.get(field):
            result[field] = result[field].replace(origin, PUBLIC_ORIGIN, 1)
    result['page'] = hashlib.sha1(result['url_without_anchor'].encode()).hexdigest()[:12]
    # Algolia leftovers: copies of fields the record already has.
    for field in ('hierarchy_camel', 'hierarchy_radio_camel', 'content_camel', 'url_without_variables', 'no_variables'):
        result.pop(field, None)
    return result


commit = TypesenseHelper.commit_tmp_collection


def commit_if_complete(self):
    found = DocumentationSpider.NB_INDEXED
    if found < min_records:
        self.typesense_client.collections[self.collection_name_tmp].delete()
        sys.exit(f'Only {found} records (expected at least {min_records}): kept the previous index.')
    commit(self)
    print(f'{self.alias_name} -> {self.collection_name_tmp}')


DocumentationSpider.sitemap_filter = sitemap_filter
DocumentationSpider.start_requests = start_from_sitemap_only
TypesenseHelper.transform_record = staticmethod(site_record)
TypesenseHelper.commit_tmp_collection = commit_if_complete

# A temp copy: the scraper writes the record count back into its config file.
with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as file:
    json.dump(config, file)
os.environ['CONFIG'] = file.name

# A Typesense started together with this container needs a few seconds.
health = '{TYPESENSE_PROTOCOL}://{TYPESENSE_HOST}:{TYPESENSE_PORT}/health'.format(**os.environ)
for attempt in range(30):
    try:
        urllib.request.urlopen(health, timeout=5)
        break
    except OSError as error:
        print(f'Waiting for {health}: {error}', flush=True)
        time.sleep(2)

runpy.run_module('src.index', run_name='__main__')
