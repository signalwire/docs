#!/usr/bin/env node
/**
 * Tests the docs server: provisioning/nginx/{nginx.conf,*.map} in front of a build.
 *
 *   yarn test:nginx                               start nginx on build/ (port 8090), test, stop it
 *   yarn test:nginx --url http://localhost:8080   test a server that is already running
 *
 * Options: --build <dir>, --port <n>, --context <docker context>, --image <nginx image>
 * (default: the serve stage of Dockerfile.docusaurus), --show <n failures per check>.
 *
 * Nothing follows redirects. Checks:
 *   1. every redirect source answers its 307/308 with the final URL as Location
 *   2. the same with a trailing slash, a query string, and ".md"
 *   3. every internal destination answers 200
 *   4. every URL in migration/live-urls.txt answers 200 with an HTML page
 *   5. every one of them has a Markdown export: <url>.md, and `Accept: text/markdown`
 *   6. single cases: homepage, llms.txt, feeds, 404s, headers, caching, negotiation, header injection
 *
 * Exit codes: 0 pass, 1 failures, 2 the server or Docker isn't available.
 */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {generate} from './generate.mjs';
import {PATHS, fromRepo, fromSite} from './lib/inputs.mjs';
import {isExternal} from './lib/rules.mjs';

const {values: opts} = parseArgs({
  options: {
    url: {type: 'string'},
    build: {type: 'string', default: 'build'},
    port: {type: 'string', default: '8090'},
    context: {type: 'string'},
    image: {type: 'string'},
    show: {type: 'string', default: '10'},
  },
});
const BUILD = fromSite(opts.build);
const CONTAINER = 'signalwire-docs-nginx-test';

// -----------------------------------------------------------------------------
// Server.
// -----------------------------------------------------------------------------
const docker = (...a) => spawnSync('docker', [...(opts.context ? ['--context', opts.context] : []), ...a], {encoding: 'utf8'});

function startContainer() {
  if (!fs.existsSync(path.join(BUILD, 'index.html'))) fail2(`no build at ${BUILD}: run \`yarn build:full\` first, or pass --url`);
  const image = opts.image ?? /^FROM (nginx:\S+)/m.exec(fs.readFileSync(fromRepo('Dockerfile.docusaurus'), 'utf8'))[1];
  const conf = ['nginx.conf', 'redirects.map', 'redirects-temporary.map'];
  docker('rm', '-f', CONTAINER);
  const run = docker(
    'run', '-d', '--name', CONTAINER, '-p', `127.0.0.1:${opts.port}:8080`,
    ...conf.flatMap((f) => ['-v', `${path.join(PATHS.nginxDir, f)}:/etc/nginx/${f}:ro`]),
    '-v', `${BUILD}:/usr/share/nginx/html/docs:ro`,
    image,
  );
  if (run.status !== 0) {
    docker('rm', '-f', CONTAINER);
    fail2(`docker run failed: ${run.stderr.trim()}`);
  }
  console.log(`started ${image} on ${path.relative(process.cwd(), BUILD) || '.'}/`);
  return `http://127.0.0.1:${opts.port}`;
}
const stopContainer = () => opts.url || docker('rm', '-f', CONTAINER);
function fail2(message) {
  console.error(message);
  process.exit(2);
}

const base = new URL(opts.url ?? startContainer());
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => (stopContainer(), process.exit(130)));

const client = base.protocol === 'https:' ? https : http;
const agent = new client.Agent({keepAlive: true, maxSockets: 24});
/** GET without following redirects. `target` goes on the request line as is. */
function get(target, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = client.get({host: base.hostname, port: base.port, path: target, headers, agent, timeout: 20000}, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8')}));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      return await get('/docs');
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  if (!opts.url) console.error(docker('logs', CONTAINER).stderr);
  stopContainer();
  return fail2(`no answer from ${base.origin}`);
}

// -----------------------------------------------------------------------------
// Checks.
// -----------------------------------------------------------------------------
let failures = 0;
/** Run `test(item)` for every item, 24 at a time; it returns a problem string or nothing. */
async function check(name, items, test) {
  const list = [...items];
  const problems = [];
  let next = 0;
  await Promise.all(
    Array.from({length: 24}, async () => {
      while (next < list.length) {
        const item = list[next++];
        let problem;
        try {
          problem = await test(item);
        } catch (err) {
          problem = `${JSON.stringify(item)}: ${err.message}`;
        }
        if (problem) problems.push(problem);
      }
    }),
  );
  failures += problems.length;
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${name}: ${list.length - problems.length}/${list.length}`);
  for (const p of problems.slice(0, Number(opts.show))) console.log(`        ${p}`);
  if (problems.length > Number(opts.show)) console.log(`        ... ${problems.length - Number(opts.show)} more`);
}

const expectRedirect = async (from, status, to) => {
  const r = await get(from);
  // A server that sends absolute Location headers is fine as long as it names itself.
  const location = (r.headers.location ?? '').replace(base.origin, '');
  if (r.status !== status || location !== to) return `${from}: expected ${status} ${to}, got ${r.status} ${location}`;
};
const isType = (r, type) => (r.headers['content-type'] ?? '').startsWith(type);

const {model, flat, live} = generate();
await waitForServer();
console.log(`testing ${base.origin}\n`);

// 1. Every source, and what Fern's rules resolve it to. The corpus adds old URLs that only
//    the wildcards cover, so patterns are tested on real paths too.
const redirects = new Map();
const add = (from) => {
  const r = model.resolve(from);
  if (!r.live && r.hops.length) redirects.set(from, {from, to: r.to, status: r.status});
};
for (const e of flat.exact) add(e.from);
const ruleCount = redirects.size;
for (const p of flat.patterns) for (const rest of ['', '/zz-test', '/zz-test/deeper/child$']) add(p.source.split('/:')[0] + rest);
for (const p of model.expansions.keys()) add(p);
const all = [...redirects.values()];
await check('1a. exact redirects: status and Location', all.slice(0, ruleCount), (r) => expectRedirect(r.from, r.status, r.to));
await check('1b. wildcard redirects: status and Location', all.slice(ruleCount), (r) => expectRedirect(r.from, r.status, r.to));

// 2. Variants.
await check('2a. redirects with a trailing slash', all, (r) => expectRedirect(`${r.from}/`, r.status, r.to));
await check('2b. redirects keep the query string', all, (r) => expectRedirect(`${r.from}?utm_source=x&a=%20b`, r.status, `${r.to}?utm_source=x&a=%20b`));
await check(
  '2c. a redirected page\'s .md goes to the new export',
  // Exports under /browser-sdk/v4/ are served in place, as Fern does (checked in 6).
  all.filter((r) => !/^\/docs\/browser-sdk\/v4\/./.test(r.from)),
  (r) => expectRedirect(`${r.from}.md`, r.status, isExternal(r.to) ? r.to : `${r.to}.md`),
);

// 3. Destinations. Synthetic children of a wildcard have no page to land on.
const destinations = new Set(all.filter((r) => !isExternal(r.to) && model.resolve(r.from).resolved).map((r) => r.to));
for (const e of flat.exact) if (!isExternal(e.to)) destinations.add(e.to);
await check('3. internal destinations answer 200', destinations, async (to) => {
  const r = await get(to);
  if (r.status !== 200) return `${to}: ${r.status}`;
});

// 4 + 5. Live URLs.
await check('4a. live URLs answer 200 with the page', live, async (u) => {
  const r = await get(u);
  if (r.status !== 200 || !isType(r, 'text/html')) return `${u}: ${r.status} ${r.headers['content-type']} ${r.headers.location ?? ''}`;
});
await check('4b. live URLs with a trailing slash go to the page', [...live].filter((u) => u !== '/docs'), (u) => expectRedirect(`${u}/?q=1`, 301, `${u}?q=1`));
const isExport = (r) => r.status === 200 && isType(r, 'text/markdown') && r.body.startsWith('> ');
await check('5a. live URLs + .md answer the Markdown export', live, async (u) => {
  const r = await get(`${u}.md`);
  if (!isExport(r)) return `${u}.md: ${r.status} ${r.headers['content-type']}`;
});
await check('5b. live URLs with Accept: text/markdown answer the export', live, async (u) => {
  const r = await get(u, {accept: 'text/markdown, */*;q=0.1'});
  if (!isExport(r) || !/accept/i.test(r.headers.vary ?? '')) return `${u}: ${r.status} ${r.headers['content-type']} vary=${r.headers.vary}`;
});

// 6. Single cases: [path, status, expectations].
const page = '/docs/platform/getting-started';
const bundle = (await get(page)).body.match(/\/docs\/assets\/js\/[^"'\s>]+\.js/)?.[0] ?? '/docs/assets/js/none.js';
const image = (await get('/docs/platform/freepbx')).body.match(/\/docs\/assets\/images\/[^/"'\s>]+-[0-9a-f]{32}\.\w+/)?.[0] ?? '/docs/assets/images/none.png';
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': /camera/,
  'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
  'content-security-policy': /frame-ancestors 'self'; object-src 'none'/,
};
const NO_CACHE = {'cache-control': 'no-cache'};
const link = (md, index) => ({
  link: `<${md}>; rel="alternate"; type="text/markdown", <${index}>; rel="describedby", </docs/.well-known/api-catalog>; rel="api-catalog"`,
});
const accept = (value, type) => [page, 200, {'content-type': `text/${type}; charset=utf-8`}, undefined, {accept: value}];
// Paths are case-sensitive in the image, but not on files bind-mounted from a macOS disk.
const caseSensitive = (await get('/docs/LLMS.txt')).status === 404;
if (!caseSensitive) console.log('SKIP  6. path case: the files are on a case-insensitive disk (macOS bind mount)');
const cases = [
  ['/', 302, {location: '/docs'}],
  ['/docs/', 200, {'content-type': /text\/html/}],
  [page, 200, {...SECURITY, ...NO_CACHE, vary: /Accept(,|$)/, 'content-type': 'text/html; charset=utf-8'}],
  [`${page}?utm_source=x`, 200, {}],
  [bundle, 200, {...SECURITY, link: undefined, 'cache-control': /immutable/, 'content-type': /javascript/, 'content-encoding': 'gzip'}, undefined, {'accept-encoding': 'gzip'}],
  // Images are immutable only when their name has a content hash.
  [image, 200, {'cache-control': /immutable/, 'content-type': /image/}],
  ['/docs/assets/images/sigmond-thumbnail.jpg', 200, NO_CACHE],
  // The page's export, the product's index and the API specs, for agents.
  ['/docs', 200, link('/docs.md', '/docs/llms.txt')],
  [page, 200, link(`${page}.md`, '/docs/platform/llms.txt')],
  [`${page}.md`, 200, link(`${page}.md`, '/docs/platform/llms.txt')],
  ['/docs/swml', 200, link('/docs/swml.md', '/docs/swml/llms.txt')],
  ['/docs/browser-sdk/v2/js', 200, link('/docs/browser-sdk/v2/js.md', '/docs/browser-sdk/v2/llms.txt')],
  ['/docs/search', 200, {link: undefined}],
  ['/docs/.well-known/llms.txt', 301, {location: '/docs/llms.txt'}],
  ['/docs/.well-known/api-catalog', 200, {'content-type': /^application\/linkset\+json; profile="[^"]+rfc9727"$/}, /signalwire-rest-api\.yaml/],
  // Content negotiation.
  accept('text/markdown', 'markdown'),
  accept('TEXT/MARKDOWN;charset=utf-8', 'markdown'),
  accept('text/markdown, text/html, */*', 'markdown'),
  accept('text/markdown;q=1.0, text/html;q=0.7, */*;q=0.1', 'markdown'),
  accept('text/html;q=0.9, text/markdown', 'markdown'),
  accept('text/*;q=0.5, text/markdown', 'markdown'),
  accept('text/markdown;q=0.5', 'markdown'),
  accept('text/markdown;q=0.9, */*;q=0.1', 'markdown'),
  accept('text/markdown;q=0.5, text/html;q=0.4', 'markdown'),
  accept('text/html, text/markdown', 'html'),
  accept('*/*, text/markdown', 'html'),
  accept('text/html, text/markdown;q=0.1', 'html'),
  accept('text/markdown;q=0.1, */*', 'html'),
  accept('text/html;q=0.8,text/markdown;q=0.8', 'html'),
  accept('text/markdown;q=0', 'html'),
  accept('text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8', 'html'),
  ['/docs/llms.txt', 200, {'content-type': 'text/plain; charset=utf-8'}],
  ['/docs/platform/llms.txt', 200, {'content-type': /text\/plain/}],
  ['/docs/browser-sdk/v4/llms.txt', 200, {'content-type': /text\/plain/}],
  ['/docs/llms-full.txt', 301, {location: '/docs/llms.txt'}],
  ['/docs/platform/llms-full.txt', 301, {location: '/docs/platform/llms.txt'}],
  ['/docs/sitemap.xml', 200, {'content-type': /xml/}],
  ['/docs/robots.txt', 200, {}],
  ['/docs.md', 200, {'content-type': /text\/markdown/}],
  ['/docs.mdx', 200, {'content-type': /text\/markdown/}],
  [`${page}.mdx`, 200, {'content-type': /text\/markdown/}],
  ['/docs/browser-sdk/v4/guides/overview.md', 200, {'content-type': /text\/markdown/}],
  ['/docs/browser-sdk/v4/guides/overview.mdx', 200, {'content-type': /text\/markdown/}],
  ['/docs/browser-sdk/v4.md', 307, {location: '/docs/browser-sdk/guides/overview.md'}],
  ['/docs/openapi.json', 302, {location: '/docs/openapi/signalwire-rest-api.json'}],
  ['/docs/asyncapi.yaml', 302, {location: '/docs/asyncapi/signalwire-relay-server.yaml'}],
  ['/docs/openapi/compatibility-rest-api.json', 200, {'content-type': 'application/json; charset=utf-8'}, /"openapi"/],
  ['/docs/asyncapi/signalwire-relay-client.yaml', 200, {'content-type': 'application/yaml; charset=utf-8'}, /^asyncapi:/],
  ['/docs/platform/changelog.rss', 200, {'content-type': 'application/rss+xml; charset=utf-8'}, /<rss /],
  ['/docs/platform/changelog.atom', 200, {'content-type': 'application/atom+xml; charset=utf-8'}, /<feed /],
  // 404s are real, and get the site's 404 page.
  ['/docs/zz-no-such-page', 404, {...SECURITY, ...NO_CACHE, link: undefined, 'content-type': /text\/html/}, /<html/],
  ['/docs/zz-no-such-page.md', 404, {}],
  ['/docs/browser-sdk/v4/zz-no-such-page', 308, {location: '/docs/browser-sdk/zz-no-such-page'}],
  ['/docs/browser-sdk/v4/zz-no-such-section/llms.txt', 404, {}],
  ...(caseSensitive ? [['/docs/PLATFORM/getting-started', 404, {}]] : []),
  ['/docs/assets/js/zz.js', 404, NO_CACHE],
  ['/docs/404', 404, {}, /<html/],
  ['/docs/404.html', 404, {}, /<html/],
  ['/docsx', 404, {}],
  // Encoded and hostile paths: never a foreign host, never a second header.
  ['/docs/browser-sdk/v4/reference/address/activity%24', 308, {location: '/docs/browser-sdk/reference/address/activity$'}],
  ['/docs/browser-sdk/reference/address/activity%24', 200, {}],
  ['/docs/server-sdk//evil.example/x', 308, {location: '/docs/server-sdks/evil.example/x'}],
  ['//evil.example/', 404, {location: undefined}],
  ['//evil.example/docs/platform/', 404, {location: undefined}],
  ['/docs/server-sdk/a%0d%0aSet-Cookie:%20x=1', 404, {location: undefined, 'set-cookie': undefined}],
  ['/docs/server-sdk/a%0dx', 404, {location: undefined}],
  ['/docs/a%0d%0aSet-Cookie:%20x=1/', 404, {location: undefined, 'set-cookie': undefined}],
  ['/docs/a%0dx/', 301, {location: '/docs/a%0Dx'}],
  ['/docs/a%0dx/llms-full.txt', 301, {location: '/docs/a%0Dx/llms.txt'}],
];
await check('6. single cases', cases, async ([target, status, headers, body, sent]) => {
  const r = await get(target, sent);
  if (r.status !== status) return `${target}: expected ${status}, got ${r.status} ${r.headers.location ?? ''}`;
  for (const [name, want] of Object.entries(headers)) {
    const got = r.headers[name];
    if (want instanceof RegExp ? !want.test(got ?? '') : got !== want) return `${target}${sent ? ` ${JSON.stringify(sent)}` : ''}: ${name} is ${JSON.stringify(got)}, expected ${want}`;
  }
  if (body && !body.test(r.body)) return `${target}: unexpected body`;
});

agent.destroy();
stopContainer();
console.log(failures ? `\ntest:nginx: FAILED (${failures})` : '\ntest:nginx: OK');
process.exit(failures ? 1 : 0);
