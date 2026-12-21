#!/usr/bin/env node
/**
 * `docusaurus build` that fails on broken links: the replacement for Fern's
 * `broken-links` / `valid-local-references` check rules.
 *
 * docusaurus.config.ts keeps onBrokenLinks, onBrokenAnchors and the Markdown
 * link/image hooks at 'warn' while the migration lands (Foundation flips them
 * to 'throw' before cutover). Until then this wrapper runs the build, streams
 * its output, and exits 1 when Docusaurus reported any of them. Once the
 * config throws, it is a plain build.
 *
 * Usage (from website/):
 *   node scripts/platform/build-strict.mjs [docusaurus build args...]
 *   node scripts/platform/build-strict.mjs --allow-anchors    # don't fail on broken #anchors
 *
 * Exit codes: the build's own code if it failed, 1 if it passed with broken
 * links, anchors, Markdown links or images, else 0.
 */
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const CHECKS = [
  {name: 'broken links', re: /Docusaurus found broken links/},
  {name: 'broken anchors', re: /Docusaurus found broken anchors/, flag: '--allow-anchors'},
  {name: 'broken Markdown links', re: /Markdown link with URL .* couldn't be resolved/},
  {name: 'broken Markdown images', re: /Markdown image with (URL .* couldn't be resolved|empty URL)/},
];

const args = process.argv.slice(2);
const allowed = new Set(args.filter((a) => a.startsWith('--allow-')));
const buildArgs = args.filter((a) => !a.startsWith('--allow-'));

const child = spawn('yarn', ['docusaurus', 'build', ...buildArgs], {
  cwd: SITE_DIR,
  env: process.env,
  stdio: ['inherit', 'pipe', 'pipe'],
});

const found = new Map();
const scan = (chunk) => {
  const text = chunk.toString();
  for (const c of CHECKS) if (c.re.test(text)) found.set(c.name, c);
};
let tail = '';
const onData = (stream) => (chunk) => {
  stream.write(chunk);
  // Scan with a little overlap so a pattern split across chunks is still seen.
  scan(tail + chunk.toString());
  tail = chunk.toString().slice(-200);
};
child.stdout.on('data', onData(process.stdout));
child.stderr.on('data', onData(process.stderr));

child.on('close', (code) => {
  if (code !== 0) process.exit(code ?? 1);
  const failing = [...found.values()].filter((c) => !c.flag || !allowed.has(c.flag));
  if (failing.length) {
    console.error(`\nbuild-strict: the build reported ${failing.map((c) => c.name).join(', ')}. See the warnings above.`);
    process.exit(1);
  }
  console.log('\nbuild-strict: no broken links, anchors, Markdown links or images.');
});
