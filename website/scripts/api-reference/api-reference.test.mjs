/**
 * From a small made-up API to what `yarn gen:api` hands to
 * docusaurus-plugin-openapi-docs, the page that comes out, and the data of the spec components in
 * guides.
 *
 * Run with `yarn test:unit`. Needs no build, generated files or network.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {simplifyTypes} from './lib/descriptions.mjs';
import {pagesOf} from './index.mjs';
import {apiSpecs} from './lib/openapi-gen.mjs';

// These are TypeScript with extensionless imports. Docusaurus loads them through jiti too.
const require = createRequire(import.meta.url);
const load = require('jiti')(fileURLToPath(import.meta.url), {interopDefault: true, cache: false});
const {loadMarkdownParser} = require('docusaurus-plugin-openapi-docs/lib/markdown/utils');
const {loadAndResolveSpec} = require('docusaurus-plugin-openapi-docs/lib/openapi/utils/loadAndResolveSpec');
const {createApiPageMD} = load('./api-page.ts');
const {SpecIndex} = load('../../src/lib/spec/specIndex.ts');
const {specModules} = load('../../src/plugins/spec-data/data.ts');

const text = {type: 'string'};
const ref = (name) => ({$ref: `#/components/schemas/${name}`});
const jsonBody = (schema, examples) => ({content: {'application/json': {schema, examples}}});

const spec = {
  openapi: '3.1.0',
  info: {title: 'Widgets', version: '1'},
  servers: [{url: 'https://{space}.signalwire.com', variables: {space: {default: 'your_space'}}}],
  paths: {
    '/api/widgets': {
      post: {
        operationId: 'create_widget',
        tags: ['Widgets'],
        summary: 'Create widget',
        description: 'Makes a "small" widget.\n\nMore on widgets.',
        requestBody: jsonBody(ref('WidgetInput'), {small: {summary: 'A small one', value: {size: 1}}, large: {value: {size: 9}}}),
        responses: {201: {description: 'Made.', ...jsonBody(ref('Widget'))}},
      },
    },
    '/api/widgets/{id}': {
      parameters: [{name: 'id', in: 'path', required: true, schema: text}],
      delete: {operationId: 'delete_widget', tags: ['Widgets'], summary: 'Delete widget', responses: {204: {description: 'Gone.'}}},
    },
    '/api/tokens': {
      post: {
        operationId: 'create_token',
        tags: ['Access tokens'],
        summary: 'Create token',
        deprecated: true,
        requestBody: {content: {'application/x-www-form-urlencoded': {example: {Name: 'key', Scope: ['read', 'write']}}}},
        responses: {204: {description: 'Made.'}},
      },
    },
  },
  webhooks: {
    widgetReady: {
      post: {operationId: 'widget_ready', tags: ['Widgets'], summary: 'Widget ready', requestBody: jsonBody(ref('Widget')), responses: {200: {description: 'Received.'}}},
    },
  },
  components: {
    schemas: {
      WidgetInput: {type: 'object', properties: {size: {type: 'integer'}}},
      Widget: {type: 'object', properties: {id: text}, example: {id: 'widget-1'}},
      Unused: {type: 'object', properties: {id: text}},
    },
  },
};

const api = {
  name: 'shop',
  kind: 'openapi',
  docs: 'apis',
  dir: 'rest',
  sidebar: 'rest',
  folders: {'Access tokens': 'widgets/tokens', 'Old widgets': 'widgets'},
  webhooks: 'webhooks',
};
const pages = pagesOf(api, spec);
const files = apiSpecs(api, spec, pages);

test('the folder of a page is its tag, or what the table says, with webhooks below it', () => {
  assert.deepEqual(pages.map((page) => page.url), [
    '/apis/rest/widgets/create-widget',
    '/apis/rest/widgets/delete-widget',
    '/apis/rest/widgets/webhooks/widget-ready',
    '/apis/rest/widgets/tokens/create-token',
  ]);
});

test('pages of several tags in one folder are listed tag by tag, then by title', () => {
  const operation = (operationId, tag, summary) => ({get: {operationId, tags: [tag], summary}});
  const paths = {'/a': operation('a', 'Old widgets', 'A'), '/c': operation('c', 'Widgets', 'C'), '/b': operation('b', 'Widgets', 'B')};
  const listed = pagesOf(api, {paths}).sort((a, b) => a.position - b.position);
  assert.deepEqual(listed.map((page) => page.endpoint.label), ['B', 'C', 'A']);
});

test('each docs folder has a spec with its own operations and the components they use', () => {
  assert.deepEqual(Object.keys(files), [
    'api-docs/specs/shop.json',
    'api-docs/pages/apis/rest/widgets.json',
    'api-docs/pages/apis/rest/widgets/webhooks.json',
    'api-docs/pages/apis/rest/widgets/tokens.json',
  ]);
  const widgets = files['api-docs/pages/apis/rest/widgets.json'];
  assert.deepEqual(Object.keys(widgets.paths), ['/api/widgets', '/api/widgets/{id}']);
  assert.deepEqual(Object.keys(files['api-docs/pages/apis/rest/widgets/webhooks.json'].webhooks), ['widgetReady']);
  assert.deepEqual(Object.keys(widgets.components.schemas).sort(), ['Widget', 'WidgetInput']);
  assert.equal(widgets.paths['/api/widgets/{id}'].parameters[0].name, 'id');
});

test("an operation carries its page's URL, description and availability", () => {
  const {paths} = files['api-docs/specs/shop.json'];
  const create = paths['/api/widgets'].post;
  assert.equal(create['x-sw-slug'], '/apis/rest/widgets/create-widget');
  assert.equal(JSON.parse(create['x-sw-description']), 'Makes a "small" widget.');
  assert.equal(create['x-sw-availability'], undefined);
  assert.equal(paths['/api/tokens'].post['x-sw-availability'], 'deprecated');
  assert.equal(spec.paths['/api/widgets'].post['x-sw-slug'], undefined, 'the source spec is left as it is');
});

test('a page keeps callouts, escapes other tags, and leaves the title to the page header', async () => {
  const api = {
    method: 'post',
    path: '/api/widgets',
    description: 'Makes a widget with <size>.\n\n<Warning title="Careful">\nThis costs money.\n</Warning>',
    responses: {204: {description: 'Made.'}},
  };
  const page = createApiPageMD({title: 'Create widget', api}, await loadMarkdownParser());
  assert.match(page, /^<Warning title="Careful">\nThis costs money\.\n<\/Warning>$/m);
  assert.match(page, /&lt;size&gt;/);
  assert.doesNotMatch(page, /Create widget/);
});

const index = new SpecIndex([
  {name: 'other', doc: {paths: {}, components: {schemas: {Widget: {type: 'object', description: 'From the other API.'}}}}},
  {name: 'shop', doc: await loadAndResolveSpec(files['api-docs/specs/shop.json'])},
]);
/** The data of each lookup, as a page imports it. */
const lookUp = (...sources) => {
  const modules = specModules(index, sources);
  const loaders = [...modules.get('index.js').matchAll(/(".+"): \(\) => import\((".+")\)/g)];
  return Object.fromEntries(loaders.map(([, key, file]) => [JSON.parse(key), JSON.parse(modules.get(JSON.parse(file)))]));
};

test('a request snippet has the command, its examples and the link to the reference page', () => {
  const data = lookUp('<EndpointRequestSnippet endpoint="POST /api/widgets" example="large" />')['POST /api/widgets'];
  assert.equal(data.href, '/docs/apis/rest/widgets/create-widget');
  assert.deepEqual(data.requests.map(({name, summary}) => [name, summary]), [['small', 'A small one'], ['large', undefined]]);
  assert.match(data.requests[1].code, /^curl -X POST https:\/\/\{your_space\}\.signalwire\.com\/api\/widgets /);
  assert.match(data.requests[1].code, /"size": 9/);
});

test('a form-encoded list is sent as one field per item', () => {
  const [{code}] = lookUp('<EndpointRequestSnippet endpoint="POST /api/tokens" />')['POST /api/tokens'].requests;
  assert.deepEqual(code.match(/-d \S+/g), ['-d Name=key', '-d Scope=read', '-d Scope=write']);
});

test('components for the same endpoint share one file, which has only what they show', () => {
  const page = '<EndpointResponseSnippet endpoint="POST /api/widgets" />';
  const other = 'Text.\n\n<EndpointSchemaSnippet\n  endpoint="POST /api/widgets"\n  selector="request.body"\n/>';
  const data = lookUp(page, other);
  assert.deepEqual(Object.keys(data), ['POST /api/widgets']);
  assert.deepEqual(Object.keys(data['POST /api/widgets']).sort(), ['parameters', 'request', 'response', 'responses']);
  assert.deepEqual(JSON.parse(data['POST /api/widgets'].responses[0].code), {id: 'widget-1'});
});

test('a path parameter may have another name in the page than in the spec', () => {
  const data = lookUp('<EndpointSchemaSnippet endpoint="DELETE /api/widgets/{widget_id}" />');
  assert.equal(data['DELETE /api/widgets/{widget_id}'].parameters[0].name, 'id');
});

test('a webhook is found by its operationId, and `api` picks between two APIs', () => {
  const data = lookUp('<WebhookPayloadSnippet webhook="widget_ready" />', '<Schema type="Widget" /><Schema type="Widget" api="shop" />');
  assert.deepEqual(JSON.parse(data.widget_ready.payload), {id: 'widget-1'});
  assert.equal(data.Widget.schema.description, 'From the other API.');
  assert.deepEqual(Object.keys(data['shop::Widget'].schema.properties), ['id']);
});

test('a target that is not in the specs stops the build', () => {
  assert.throws(() => lookUp('<EndpointSchemaSnippet endpoint="GET /api/nothing" />'), /GET \/api\/nothing.*not in the OpenAPI specs/);
  assert.throws(() => lookUp('<Schema type="Nothing" />'), /Nothing.*not in the OpenAPI specs/);
});

test('a type is drawn as what a value is, not as its name in the spec', () => {
  const nullable = (schema, own) => ({anyOf: [schema, {type: 'null'}], ...own});
  const status = {type: 'string', enum: ['on', 'off'], description: 'The state.'};
  const properties = {
    id: nullable({type: 'string', format: 'uuid'}, {description: 'The parent.'}),
    status: nullable(ref('Status')),
    size: nullable({type: 'integer'}, {minimum: 1}),
    either: {anyOf: [text, {type: 'integer'}]},
    now: ref('Status'),
    next: {allOf: [ref('Status')], description: 'What comes next.', default: 'on'},
    part: ref('Part'),
  };
  const doc = {components: {schemas: {Widget: {properties}, Status: status, Part: {type: 'object', properties: {id: text}}}}};
  simplifyTypes(doc);
  assert.deepEqual(doc.components.schemas.Widget.properties, {
    id: {type: 'string', format: 'uuid', description: 'The parent.', nullable: true},
    status: {...status, nullable: true},
    size: {type: 'integer', minimum: 1, nullable: true},
    either: {anyOf: [text, {type: 'integer'}]},
    now: status,
    next: {...status, description: 'What comes next.', default: 'on'},
    part: ref('Part'),
  });
});
