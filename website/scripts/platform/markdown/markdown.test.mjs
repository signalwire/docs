/**
 * The Markdown export of an API page, from a small made-up spec to the finished text: the spec is
 * completed as in `yarn gen:api`, docusaurus-plugin-openapi-docs writes the MDX page, and the llms-txt
 * plugin turns that into Markdown with our rules.
 *
 * Run with `yarn test:unit`. Needs no build, generated files or network.
 */
import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {deflateSync} from 'node:zlib';
import {fixExplorerLinks, shareTypeDescriptions} from '../../api-reference/lib/descriptions.mjs';
import {dropBodyTitle, unescapeCallouts} from '../../api-reference/lib/openapi-gen.mjs';

// The exporter is TypeScript with extensionless imports. Docusaurus loads it through jiti too.
const require = createRequire(import.meta.url);
const load = require('jiti')(fileURLToPath(import.meta.url), {interopDefault: true, cache: false});
const {default: components} = load('./components.ts');
const {renderChannel} = load('./relay-page.ts');
const {parseRelayApi} = load('./specs.ts');
const {descriptionMarkdown} = load('./text.ts');

const ref = (name) => ({$ref: `#/components/schemas/${name}`});
const jsonBody = (schema) => ({content: {'application/json': {schema}}});
const text = {type: 'string'};
const literal = (value) => ({type: 'string', enum: [value]});

/** A command of a union: `{command: <value>, ...properties}`. */
const command = (value, description, properties = {}) => ({
  type: 'object',
  description,
  required: ['command', 'id', ...Object.keys(properties)],
  properties: {command: literal(value), id: {...text, description: 'The call to control.', example: 'call-1'}, ...properties},
});

const doc = {
  openapi: '3.1.0',
  info: {title: 'Widgets', version: '1'},
  servers: [{url: 'https://{space}.signalwire.com', variables: {space: {default: 'your_space_name'}}}],
  security: [{Basic: []}],
  paths: {
    '/api/widgets/{id}': {
      parameters: [{name: 'id', in: 'path', required: true, description: 'The widget to update.', schema: text}],
      put: {
        'x-sw-slug': '/apis/rest/widgets/update-widget',
        operationId: 'update_widget',
        tags: ['Widgets'],
        summary: 'Update widget',
        description: 'Changes a widget. See [the callback](#tag/widgets/webhook/widgetStatus).\n\n<Warning title="Careful">\nThis cannot be undone.\n</Warning>',
        parameters: [{name: 'notify', in: 'query', description: 'Whether to send an email.', schema: {type: 'boolean', default: false}}],
        requestBody: jsonBody(ref('WidgetUpdate')),
        responses: {
          200: {description: 'The widget was updated.', ...jsonBody(ref('Widget'))},
          401: {
            description: 'Access is unauthorized.',
            content: {'application/json': {schema: ref('AuthError')}, 'text/plain': {schema: {type: 'string', enum: ['Unauthorized']}}},
          },
        },
      },
    },
    '/api/commands': {
      post: {
        'x-sw-slug': '/apis/rest/commands/send',
        operationId: 'send',
        tags: ['Commands'],
        summary: 'Send a command',
        description: 'Controls a call.',
        requestBody: jsonBody(ref('Command')),
        responses: {204: {description: 'Sent.'}},
      },
    },
  },
  webhooks: {
    widgetStatus: {
      post: {
        'x-sw-slug': '/apis/rest/widgets/webhooks/widget-status',
        operationId: 'widget_status',
        tags: ['Widgets'],
        summary: 'Widget status',
        description: 'Sent when a widget changes.',
        requestBody: jsonBody(ref('Widget')),
        responses: {200: {description: 'Received.'}},
      },
    },
  },
  components: {
    securitySchemes: {Basic: {type: 'http', scheme: 'basic', description: 'Project ID and API token.'}},
    schemas: {
      WidgetUpdate: {
        type: 'object',
        required: ['name'],
        properties: {
          name: {...text, description: 'The new name.', maxLength: 20, example: 'Blue widget'},
          size: {type: 'integer', description: 'How big it is.', default: 5, minimum: 1},
          parts: {type: 'array', description: 'What it is made of.', items: ref('Part')},
          target: {description: 'Where it goes.', oneOf: [ref('PhoneTarget'), ref('UrlTarget')]},
        },
      },
      Part: {type: 'object', required: ['sku'], properties: {sku: {...text, description: 'The stock number.'}}},
      PhoneTarget: {
        type: 'object',
        required: ['type', 'number'],
        properties: {type: literal('phone'), number: {...text, description: 'The number to call.'}},
      },
      UrlTarget: {
        type: 'object',
        required: ['type', 'url'],
        properties: {type: literal('url'), url: {...text, description: 'The address to post to.'}},
      },
      Widget: {
        type: 'object',
        required: ['id', 'status'],
        properties: {
          id: {...text, description: 'The ID of the widget.', example: 'w-1'},
          status: {allOf: [ref('Status')], description: 'Where the widget is.'},
          note: {anyOf: [{...text, maxLength: 9}, {type: 'null'}], description: 'A note, if there is one.'},
          related: {type: 'array', description: 'Widgets like it.', items: ref('Widget')},
        },
      },
      Status: {type: 'string', enum: ['queued', 'shipped'], description: 'The status of a widget. A lost widget stays `queued`.'},
      AuthError: {type: 'object', properties: {error: {...text, description: 'What went wrong.'}}},
      Command: {description: 'One of the commands.', oneOf: ['Dial', 'Play', 'Pause', 'End'].map(ref)},
      Dial: command('dial', 'Calls a number.', {to: {...text, description: 'Who to call.', example: '+15551230000'}}),
      Play: command('play', 'Plays a file.', {url: {...text, description: 'The file to play.', example: 'https://example.com/a.mp3'}}),
      Pause: command('pause', 'Pauses playback.'),
      End: command('end', 'Hangs up.'),
    },
  },
};

const relayYaml = `
asyncapi: 3.0.0
servers: {production: {host: relay.signalwire.com, protocol: wss}}
channels:
  ping:
    title: widget.ping
    address: /
    description: Checks on a widget.
    messages: {request: {$ref: '#/components/messages/request'}, response: {$ref: '#/components/messages/response'}}
operations:
  ping:
    action: send
    title: widget.ping
    channel: {$ref: '#/channels/ping'}
    messages: [{$ref: '#/channels/ping/messages/request'}]
    reply: {messages: [{$ref: '#/channels/ping/messages/response'}]}
components:
  messages:
    request: {payload: {$ref: '#/components/schemas/PingRequest'}}
    response: {payload: {$ref: '#/components/schemas/PingResponse'}}
  schemas:
    PingRequest:
      type: object
      description: A ping. Send at most one a second.
      required: [method, params]
      properties:
        method: {type: string, const: widget.ping}
        params:
          type: object
          required: [device]
          properties: {device: {$ref: '#/components/schemas/Device'}}
    Device:
      type: object
      discriminator: type
      required: [type]
      properties: {type: {type: string}}
    PhoneDevice:
      allOf: [{$ref: '#/components/schemas/Device'}]
      required: [number]
      properties: {type: {type: string, const: phone}, number: {type: string, description: The number to reach.}}
    SipDevice:
      allOf: [{$ref: '#/components/schemas/Device'}]
      required: [address]
      properties: {type: {type: string, const: sip}, address: {type: string, description: The SIP address to reach.}}
    PingResponse:
      type: object
      required: [result]
      properties: {result: {type: string, description: Always \`pong\`., example: pong}}
`;

// --- the pages, as `yarn gen:api` and the build make them -----------------------------------------

const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'markdown-test-'));
after(() => fs.rmSync(siteDir, {recursive: true}));

/** The generated MDX of every operation, with its props in JSON files next to it. Returns them by slug. */
async function writePages() {
  const {readOpenapiFiles, processOpenapiFiles} = require('docusaurus-plugin-openapi-docs/lib/openapi/openapi');
  const {createApiPageMD} = require('docusaurus-plugin-openapi-docs/lib/markdown');
  const {loadMarkdownParser, runWithExternalization} = require('docusaurus-plugin-openapi-docs/lib/markdown/utils');
  shareTypeDescriptions(doc);
  fixExplorerLinks(doc);
  const specFile = path.join(siteDir, 'spec.json');
  fs.writeFileSync(specFile, JSON.stringify(doc));
  const [items] = await processOpenapiFiles(await readOpenapiFiles(specFile), {}, {});
  const parser = await loadMarkdownParser();
  const pages = items.filter((item) => item.type === 'api').map((item) => {
    const {result, files} = runWithExternalization(item.id, () => createApiPageMD(item, parser));
    for (const {filename, content} of files) fs.writeFileSync(path.join(siteDir, filename), content);
    const frontMatter = {title: item.title, api_method: item.api.method, api: deflateSync(JSON.stringify(item.api)).toString('base64')};
    fs.writeFileSync(path.join(siteDir, `${item.id}.mdx`), `---\n${JSON.stringify(frontMatter)}\n---\n\n${unescapeCallouts(dropBodyTitle(result))}`);
    return [item.api['x-sw-slug'], `${item.id}.mdx`];
  });
  return new Map(pages);
}

/** Exports pages with the plugin, as during a build, with our component rules. */
function createExporter(pages) {
  const plugin = path.dirname(require.resolve('@signalwire/docusaurus-plugin-llms-txt'));
  const {createSourceProcessor} = load(`${plugin}/transformation/source-file-processor.js`);
  const {getConfig} = load(`${plugin}/config/index.js`);
  const routes = [...pages].map(([slug, file]) => ({path: `/docs${slug}`, htmlPath: `${slug}.html`, contentType: 'docs', isUnlisted: false, contentSelectors: [], sourceFilePath: file}));
  const ignore = () => {};
  const processor = createSourceProcessor({
    config: getConfig({markdown: {contentSource: 'source', source: {components}}}),
    siteConfig: {baseUrl: '/docs/'},
    siteDir,
    outDir: path.join(siteDir, 'build'),
    siteUrl: 'https://signalwire.com/docs/',
    logger: {reportRouteError: ignore, error: ignore, warn: ignore, info: ignore, debug: ignore, success: ignore, report: ignore},
    routeLookup: new Map(routes.map((r) => [r.path, r])),
    sourceLookup: new Map(routes.map((r) => [path.join(siteDir, r.sourceFilePath), r])),
  });
  return async (slug) => {
    const result = await processor.process(routes.find((r) => r.path === `/docs${slug}`));
    assert.equal(result.kind, 'source', JSON.stringify(result));
    return fs.readFileSync(path.join(siteDir, 'build', result.doc.markdownFile), 'utf8');
  };
}

const exported = writePages().then(createExporter);
const page = async (slug) => (await exported)(slug);

/** The text under a heading, up to the next one of the same level or above. */
function section(markdown, heading) {
  const level = heading.match(/^#+/)[0].length;
  const [, rest] = markdown.split(`\n${heading}\n`);
  assert.ok(rest !== undefined, `no "${heading}" in:\n${markdown}`);
  return rest.split(new RegExp(`\n#{1,${level}} `))[0].trim();
}

test('an endpoint page has every part of the operation', async () => {
  const md = await page('/apis/rest/widgets/update-widget');
  assert.match(md, /^# Update widget\n\n```http\nPUT https:\/\/\S+\.signalwire\.com\/api\/widgets\/\{id\}\nContent-Type: application\/json\n```/);
  assert.match(md, /\nReference: https:\/\/signalwire\.com\/docs\/apis\/rest\/widgets\/update-widget\n/);
  assert.match(section(md, '## Authentication'), /basic auth, required\): Project ID and API token\./);
  assert.equal(section(md, '## Path parameters'), '- `id` (string, required)\n  The widget to update.');
  assert.equal(section(md, '## Query parameters'), '- `notify` (boolean, default: `false`)\n  Whether to send an email.');
  assert.match(section(md, '## Example request'), /curl -X PUT [\s\S]*"name": "Blue widget"/);
  assert.match(section(md, '### 200'), /Example:\n\n```json\n\{\n {2}"id": "w-1"/);
});

test('fields keep their type, flags, limits and description, at every level', async () => {
  const body = section(await page('/apis/rest/widgets/update-widget'), '## Request body');
  assert.match(body, /^- `name` \(string, required, max length: 20, example: `Blue widget`\)\n {2}The new name\.$/m);
  assert.match(body, /^- `size` \(integer, >= 1, default: `5`\)\n {2}How big it is\.$/m);
  assert.match(body, /^- `parts` \(object\[\]\)\n {2}What it is made of\.\n {2}- `parts\[\]\.sku` \(string, required\)\n {4}The stock number\.$/m);
  assert.match(body, /`target\.number` \(string, required\)\n\s+The number to call\.[\s\S]*`target\.url` \(string, required\)\n\s+The address to post to\./);
});

test('a response has its fields, allowed values and what the shared type says about them', async () => {
  const ok = section(await page('/apis/rest/widgets/update-widget'), '### 200');
  assert.match(ok, /^The widget was updated\.$/m);
  assert.match(ok, /- `status` \(Status \(string\), required, possible values: `queued`, `shipped`\)\n {2}Where the widget is\.\n\n {2}A lost widget stays `queued`\./);
  assert.match(ok, /- `note` \(string, nullable, max length: 9\)\n {2}A note, if there is one\./);
  assert.match(ok, /`related\[\]` \(circular reference to Widget\)/);
});

test('an error lists its JSON fields and its plain text form', async () => {
  const error = section(await page('/apis/rest/widgets/update-widget'), '### 401 Unauthorized');
  assert.match(error, /- `error` \(string\)\n {2}What went wrong\./);
  assert.match(error, /`text\/plain` body: `string` \(possible values: `Unauthorized`\)/);
});

test('callouts become blockquotes, and links for the old API explorer go to the page', async () => {
  const md = await page('/apis/rest/widgets/update-widget');
  assert.match(md, /^> \*\*Warning: Careful\*\*\n>\n> This cannot be undone\.$/m);
  assert.match(md, /\[the callback\]\(\/docs\/apis\/rest\/widgets\/webhooks\/widget-status\.md\)/);
  assert.equal(descriptionMarkdown('<Note>Read this.</Note>'), '> **Note**\n>\n> Read this.');
});

test('a body with many alternatives has a section for each', async () => {
  const md = await page('/apis/rest/commands/send');
  assert.match(md, /One of the commands\.\n\nThese fields go with every `command`:\n\n- `id` \(string, required, example: `call-1`\)\n {2}The call to control\./);
  for (const name of ['dial', 'play', 'pause', 'end']) assert.match(section(md, `### ${name}`), new RegExp(`- \`command\`: \`${name}\``));
  assert.match(section(md, '### dial'), /^Calls a number\.\n\nFields:\n\n- `command`: `dial`\n- `to` \(string, required, example: `\+15551230000`\)\n {2}Who to call\./);
  assert.match(section(md, '## Example request'), /curl -X POST [\s\S]*"command": "dial"[\s\S]*"to": "\+15551230000"/);
});

test('a webhook page has its payload and an example', async () => {
  const md = await page('/apis/rest/widgets/webhooks/widget-status');
  assert.match(md, /SignalWire sends this request to your URL \(`POST`, `application\/json`\)\./);
  assert.match(section(md, '## Payload'), /- `id` \(string, required, example: `w-1`\)\n {2}The ID of the widget\.[\s\S]*"status": "queued"/);
  assert.match(section(md, '### 200'), /^Received\./);
});

test('a Relay page has the request, the response and the types they use', () => {
  const ctx = {title: 'widget.ping', description: 'Checks on a widget.', frontMatter: {}, sourcePath: 'ping.mdx', routePath: '/docs/apis/relay/server/widget-ping'};
  const md = renderChannel(ctx, parseRelayApi('relay-server', relayYaml));
  assert.match(md, /Connect to `wss:\/\/relay\.signalwire\.com\/`/);
  const request = section(md, '## Request (you send)');
  assert.match(request, /^Send at most one a second\./);
  assert.match(request, /- `params` \(object, required\)\n  - `device` \(Device, required\)/);
  assert.match(request, /"method": "widget\.ping"/);
  assert.match(section(md, '## Response'), /- `result` \(string, required\) — Always `pong`\./);
  const device = section(md, '### Device');
  assert.match(device, /`type`: `phone`\n  - `number` .* The number to reach\./);
  assert.match(device, /`type`: `sip`\n  - `address` .* The SIP address to reach\./);
});
