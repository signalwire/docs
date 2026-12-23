/**
 * The Markdown export of an API page, from a small made-up spec to the finished text.
 *
 * Run with `yarn test:unit`. Needs no build, generated files or network.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

// The exporter is TypeScript with extensionless imports. Docusaurus loads it through jiti too.
const load = createRequire(import.meta.url)('jiti')(fileURLToPath(import.meta.url), {interopDefault: true, cache: false});
const {renderOperation} = load('./api-page.ts');
const {renderChannel} = load('./relay-page.ts');
const {pageOperations, parseRelayApi} = load('./specs.ts');
const {descriptionMarkdown} = load('./text.ts');

const ref = (name) => ({$ref: `#/components/schemas/${name}`});
const jsonBody = (schema) => ({content: {'application/json': {schema}}});
const text = {type: 'string'};

/** A command of a union: `{command: <value>, ...properties}`. */
const command = (value, description, properties = {}) => ({
  type: 'object',
  description,
  required: ['command', 'id', ...Object.keys(properties)],
  properties: {command: {type: 'string', enum: [value]}, id: {...text, description: 'The call to control.', example: 'call-1'}, ...properties},
});

const doc = {
  openapi: '3.1.0',
  servers: [{url: 'https://{space}.signalwire.com', variables: {space: {default: 'your_space_name'}}}],
  security: [{Basic: []}],
  paths: {
    '/api/widgets/{id}': {
      parameters: [{name: 'id', in: 'path', required: true, description: 'The widget to update.', schema: text}],
      put: {
        'x-sw-slug': '/apis/rest/widgets/update-widget',
        summary: 'Update widget',
        description: 'Changes a widget.\n\n<Warning title="Careful">This cannot be undone.</Warning>',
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
        properties: {type: {type: 'string', enum: ['phone']}, number: {...text, description: 'The number to call.'}},
      },
      UrlTarget: {
        type: 'object',
        required: ['type', 'url'],
        properties: {type: {type: 'string', enum: ['url']}, url: {...text, description: 'The address to post to.'}},
      },
      Widget: {
        type: 'object',
        required: ['id', 'status'],
        properties: {
          id: {...text, description: 'The ID of the widget.', example: 'w-1'},
          status: {allOf: [ref('Status')], description: 'Where the widget is.'},
          note: {type: ['string', 'null'], description: 'A note, if there is one.'},
        },
      },
      Status: {type: 'string', enum: ['queued', 'shipped'], description: 'The status of a widget. A lost widget stays `queued`.'},
      AuthError: {type: 'object', properties: {error: {...text, description: 'What went wrong.'}}},
      Command: {oneOf: ['Dial', 'Play', 'Pause', 'End'].map(ref)},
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

const operations = pageOperations({name: 'widgets', doc, referenceBase: '/docs/apis/rest'});

/** What the generated MDX page of an operation holds: its description, then components. */
function page(slug, extra = '') {
  const found = operations.get(slug);
  const {summary: title, description} = found.kind === 'endpoint' ? found.match.operation : found.operation;
  const ctx = {title, content: `${description}\n\n${extra}`, frontMatter: {slug}, sourcePath: `${slug}.mdx`, routePath: `/docs${slug}`};
  return renderOperation(ctx, found);
}

/** The text under a heading, up to the next one of the same level or above. */
function section(markdown, heading) {
  const level = heading.match(/^#+/)[0].length;
  const [, rest] = markdown.split(`\n${heading}\n`);
  assert.ok(rest !== undefined, `no "${heading}" in:\n${markdown}`);
  return rest.split(new RegExp(`\n#{1,${level}} `))[0].trim();
}

test('an endpoint page has every part of the operation', () => {
  const md = page('/apis/rest/widgets/update-widget');
  assert.match(md, /^# Update widget\n\n```http\nPUT https:\/\/\S+\.signalwire\.com\/api\/widgets\/\{id\}\nContent-Type: application\/json\n```/);
  assert.match(md, /\nReference: https:\/\/signalwire\.com\/docs\/apis\/rest\/widgets\/update-widget\n/);
  assert.match(section(md, '## Authentication'), /basic auth, required\) — Project ID and API token\./);
  assert.equal(section(md, '### Path parameters'), '- `id` (string, required) — The widget to update.');
  assert.equal(section(md, '### Query parameters'), '- `notify` (boolean, optional, default: `false`) — Whether to send an email.');
  assert.match(section(md, '## Examples'), /curl -X PUT [\s\S]*"name": "Blue widget"[\s\S]*\*\*Response\*\*[\s\S]*"id": "w-1"/);
});

test('fields keep their type, flags, limits and description', () => {
  const body = section(page('/apis/rest/widgets/update-widget'), '### Body (application/json)');
  assert.match(body, /^- `name` \(string, required, max length: 20\) — The new name\.$/m);
  assert.match(body, /^- `size` \(integer, optional, default: `5`, min: 1\) — How big it is\.$/m);
});

test('a named type is defined on the page, and the branches of a union where it is used', () => {
  const md = page('/apis/rest/widgets/update-widget');
  assert.match(md, /^- `parts` \(list of Part, optional\) — What it is made of\.$/m);
  assert.equal(section(md, '### Part'), '- `sku` (string, required) — The stock number.');
  assert.match(
    md,
    /- `target` .*\n  - One of:\n    - `type`: `phone`\n      - `number` .* The number to call\.\n    - `type`: `url`\n      - `url` .* The address to post to\./,
  );
});

test('a response has its fields, allowed values and what the shared type says about them', () => {
  const ok = section(page('/apis/rest/widgets/update-widget'), '### 200');
  assert.match(ok, /^The widget was updated\.$/m);
  assert.match(ok, /- `status` \(enum, required\) — Where the widget is\. A lost widget stays `queued`\.\n  - Allowed values: `queued`, `shipped`/);
  assert.match(ok, /- `note` \(string, optional, nullable\)/);
});

test('an error lists its JSON fields and its plain text form', () => {
  const error = section(page('/apis/rest/widgets/update-widget'), '### 401 Unauthorized Error');
  assert.match(error, /- `error` \(string, optional\) — What went wrong\./);
  assert.match(error, /Or plain text: `Unauthorized`\./);
});

test('callouts in a description become blockquotes, on one line or several', () => {
  assert.match(page('/apis/rest/widgets/update-widget'), /^> \*\*Warning: Careful\*\*\n>\n> This cannot be undone\.$/m);
  assert.equal(descriptionMarkdown('<Note>\nRead this.\n</Note>'), '> **Note**\n>\n> Read this.');
});

test('a body with many alternatives has a section for each', () => {
  const md = page('/apis/rest/commands/send');
  assert.match(md, /These fields go with every `command`:\n\n- `id` \(string, required\) — The call to control\./);
  for (const name of ['dial', 'play', 'pause', 'end']) assert.match(section(md, `#### ${name}`), new RegExp(`- \`command\`: \`${name}\``));
  const dial = section(md, '#### dial');
  assert.match(dial, /^Calls a number\./);
  assert.match(dial, /- `to` \(string, required\) — Who to call\./);
  assert.match(dial, /"to": "\+15551230000"/);
});

test('a webhook page has its payload and an example', () => {
  const md = page('/apis/rest/widgets/webhooks/widget-status');
  assert.match(md, /SignalWire sends this request to your URL \(`POST`, `application\/json`\)\./);
  assert.match(section(md, '### Payload'), /- `id` \(string, required\) — The ID of the widget\./);
  assert.match(section(md, '## Examples'), /"status": "queued"/);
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

test('text on the page that the spec does not have is an error, not a silent loss', () => {
  assert.throws(() => page('/apis/rest/widgets/update-widget', 'A paragraph someone added by hand.'), /not in its OpenAPI operation/);
});
