#!/usr/bin/env node
/**
 * Run the generated nginx rules in a real nginx (Docker, nginx:alpine) and
 * compare every response with the expected Location.
 *
 * Nothing is mounted and no port is published: the config, the cases and a
 * runner script are streamed into a throwaway `docker run --rm -i` container as
 * a tar archive; curl runs inside the container against 127.0.0.1.
 *
 * Cases (from the same model check.mjs uses):
 *   - every exact source in nginx.conf, plus a trailing-slash and a query-string variant of a sample
 *   - two synthetic children under every pattern rule
 *   - every old-URL candidate and wildcard expansion
 *   - every live page (must NOT redirect; with no files on disk nginx answers 404)
 * Expected: status 307/308 + Location == flattened Fern result (+ "?query" when sent), or no redirect.
 *
 * Usage (from website/): node scripts/redirects/test-nginx.mjs [--context <docker context>]
 *                          [--image nginx:alpine] [--cases-out file.tsv] [--limit N]
 * Exit 1 on any mismatch, 2 when Docker is unavailable.
 */
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {generate} from './generate.mjs';
import {PATHS} from './lib/inputs.mjs';
import {isExternal} from './lib/rules.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const CONTEXT = opt('--context', null);
const IMAGE = opt('--image', 'nginx:alpine');
const LIMIT = Number(opt('--limit', 0));
const CASES_OUT = opt('--cases-out', null);

const {model, flat, live} = generate();

// -----------------------------------------------------------------------------
// Cases: path \t expected status (0 = no redirect) \t expected Location
// -----------------------------------------------------------------------------
const cases = new Map();
const expect = (p, query = '') => {
  const r = model.resolve(p);
  if (r.live || !r.hops.length) return [0, ''];
  return [r.status, r.to + (query && !isExternal(r.to) ? query : query)];
};
const add = (p, query = '') => {
  const key = p + query;
  if (cases.has(key)) return;
  const [status, loc] = expect(p, query);
  cases.set(key, {path: key, status, loc});
};
for (const e of flat.exact) add(e.from);
flat.exact.forEach((e, i) => {
  if (i % 10 === 0) add(e.from + '/');
  if (i % 25 === 0) add(e.from, '?utm_source=test&a=1');
});
for (const p of flat.patterns) {
  const prefix = p.source.split('/:')[0];
  add(prefix + '/zz-test');
  add(prefix + '/zz-test/deeper/child', '?q=1');
}
for (const p of model.expansions.keys()) add(p);
for (const u of live) add(u);
let list = [...cases.values()];
if (LIMIT) list = list.slice(0, LIMIT);

// -----------------------------------------------------------------------------
// Container payload.
// -----------------------------------------------------------------------------
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-redirects-nginx-'));
fs.copyFileSync(path.join(PATHS.deployDir, 'nginx.conf'), path.join(work, 'redirects.conf'));
fs.copyFileSync(path.join(PATHS.deployDir, 'redirects-server.conf'), path.join(work, 'redirects-server.conf'));
fs.writeFileSync(
  path.join(work, 'main.conf'),
  `worker_processes 1;
error_log /dev/stderr warn;
pid /tmp/nginx.pid;
events { worker_connections 256; }
http {
  access_log off;
  include /t/redirects.conf;
  server {
    listen 127.0.0.1:8080;
    root /t/empty;
    include /t/redirects-server.conf;
    location / { try_files $uri $uri.html $uri/index.html =404; }
  }
}
`,
);
fs.mkdirSync(path.join(work, 'empty'));
fs.writeFileSync(path.join(work, 'cases.tsv'), list.map((c) => `${c.path}\t${c.status}\t${c.loc}`).join('\n') + '\n');
// curl prints "<status> <location>" per path; comparison happens back in Node.
fs.writeFileSync(
  path.join(work, 'run.sh'),
  `set -e
nginx -t -c /t/main.conf 2>&1 | sed 's/^/nginx -t: /' >&2
nginx -c /t/main.conf
cut -f1 /t/cases.tsv | while IFS= read -r p; do
  curl -s -o /dev/null -w '%{http_code}\\t%header{location}\\n' "http://127.0.0.1:8080$p"
done
`,
);
if (CASES_OUT) fs.copyFileSync(path.join(work, 'cases.tsv'), CASES_OUT);

const docker = (a, input) =>
  spawnSync('docker', [...(CONTEXT ? ['--context', CONTEXT] : []), ...a], {input, encoding: 'utf8', maxBuffer: 1 << 28});

const ping = docker(['version', '--format', '{{.Server.Version}}']);
if (ping.status !== 0 || !ping.stdout.trim()) {
  console.error(`Docker is not available${CONTEXT ? ` (context ${CONTEXT})` : ''}: ${ping.stderr.trim()}`);
  process.exit(2);
}
const tar = execFileSync('tar', ['-C', work, '-cf', '-', '.'], {maxBuffer: 1 << 28});
const res = spawnSync(
  'docker',
  [...(CONTEXT ? ['--context', CONTEXT] : []), 'run', '--rm', '-i', '--network', 'none', IMAGE, 'sh', '-c', 'mkdir -p /t && tar -x -C /t && sh /t/run.sh'],
  {input: tar, maxBuffer: 1 << 28},
);
fs.rmSync(work, {recursive: true, force: true});
const stderr = res.stderr.toString();
if (res.status !== 0) {
  console.error(stderr);
  console.error(`container exited ${res.status}`);
  process.exit(1);
}
process.stderr.write(stderr.split('\n').filter((l) => l.startsWith('nginx -t')).join('\n') + '\n');

const lines = res.stdout.toString().trim().split('\n');
const failures = [];
const tally = {redirect307: 0, redirect308: 0, none: 0};
list.forEach((c, i) => {
  const [status, location = ''] = (lines[i] ?? '').split('\t');
  const st = Number(status);
  const isRedirect = st >= 300 && st < 400;
  if (c.status === 0) {
    if (isRedirect) failures.push({...c, got: `${st} ${location}`});
    else tally.none++;
  } else if (st !== c.status || location !== c.loc) failures.push({...c, got: `${st} ${location}`});
  else tally[`redirect${st}`]++;
});
console.log(`nginx ${IMAGE}: ${list.length} requests; ${tally.redirect308} x 308 and ${tally.redirect307} x 307 as expected, ${tally.none} correctly not redirected`);
for (const f of failures.slice(0, 25)) console.log(`  MISMATCH ${f.path}: expected ${f.status ? `${f.status} ${f.loc}` : 'no redirect'}, got ${f.got}`);
if (failures.length > 25) console.log(`  ... ${failures.length - 25} more`);
console.log(failures.length ? `test-nginx: FAILED (${failures.length})` : 'test-nginx: OK');
process.exit(failures.length ? 1 : 0);
