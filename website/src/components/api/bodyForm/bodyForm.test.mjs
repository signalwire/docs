/**
 * The request bodies the Try-it drawer and the code samples start with, for every operation of the
 * published specs: each must satisfy the schema the spec gives for it.
 *
 * Run with `yarn test:unit`. Needs no build, generated files or network.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {load as parseYaml} from 'js-yaml';
import {simplifyTypes} from '../../../../scripts/api-reference/lib/descriptions.mjs';

const require = createRequire(import.meta.url);
const theme = path.join(path.dirname(require.resolve('docusaurus-theme-openapi-docs/package.json')), 'lib/theme');
const site = fileURLToPath(new URL('../../../..', import.meta.url));
const load = require('jiti')(fileURLToPath(import.meta.url), {
  interopDefault: true,
  cache: false,
  alias: {'@theme-original': theme, '@theme': theme, '@site': site},
});
const {bodySchema, canonical, shownVariant, startingBody, typeLabel, variantValue, variantsOf} = load('./schema.ts');
const {formEncode} = load('./formEncoding.ts');
const {tryBuildPostmanRequest} = load('../../../theme/ApiExplorer/buildPostmanRequest.ts');
const {Request} = require('postman-collection');
globalThis.window = {location: {origin: ''}, btoa}; // What the theme's request builder reads from the browser.

const FORM = 'application/x-www-form-urlencoded';
const specs = Object.fromEntries(
  ['signalwire-rest', 'compatibility'].map((name) => [
    name,
    parseYaml(fs.readFileSync(fileURLToPath(new URL(`../../../../../fern/apis/${name}/openapi.yaml`, import.meta.url)), 'utf8')),
  ]),
);

Object.values(specs).forEach(simplifyTypes); // As `yarn gen:api` does.

/** `$ref`s replaced as docusaurus-plugin-openapi-docs does: a schema inside itself becomes `circular(Name)`. */
function dereference(node, spec, open = []) {
  if (Array.isArray(node)) return node.map((item) => dereference(item, spec, open));
  if (!node || typeof node !== 'object') return node;
  if (typeof node.$ref !== 'string') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, dereference(v, spec, open)]));
  const name = node.$ref.split('/').pop();
  if (open.includes(name)) return `circular(${name})`;
  const {$ref, ...siblings} = node;
  return {...dereference(spec.components.schemas[name], spec, [...open, name]), ...dereference(siblings, spec, open)};
}

const bodies = Object.values(specs).flatMap((spec) => {
  const ajv = new Ajv({strict: false, validateSchema: false, logger: false});
  addFormats(ajv);
  return Object.entries(spec.paths).flatMap(([route, item]) =>
    Object.entries(item).flatMap(([method, operation]) =>
      Object.entries(operation.requestBody?.content ?? {}).map(([contentType, media]) => ({
        name: `${method.toUpperCase()} ${route}`,
        contentType,
        media: dereference(media, spec),
        validate: ajv.compile({...media.schema, components: spec.components}),
      })),
    ),
  );
});

/** The JSON body as the request carries it, back as `[key, value]` pairs. */
function sentFields(value, contentType = FORM) {
  const body = formEncode({type: 'raw', content: {type: 'string', value: JSON.stringify(value)}}, contentType);
  return body.type === 'raw' ? [...new URLSearchParams(body.content.value)] : Object.entries(body.content).map(([k, c]) => [k, c.value]);
}

const operation = (name) => bodies.find((body) => body.name === name);
const formSchema = ({media, contentType}) => bodySchema(media.schema, contentType);

test('every operation starts from a body its schema accepts', () => {
  assert.ok(bodies.length > 100, `only ${bodies.length} request bodies found`);
  for (const {name, contentType, media, validate} of bodies) {
    // `permissions[]` is how a form-encoded body spells the property `permissions`.
    const body = Object.fromEntries(Object.entries(startingBody(media, contentType)).map(([key, value]) => [key.replace(/\[\]$/, ''), value]));
    assert.ok(validate(body), `${name}: ${JSON.stringify(body)} ${JSON.stringify(validate.errors)}`);
  }
});

test('every variant of a body starts from a body its schema accepts', () => {
  for (const {name, contentType, media, validate} of bodies) {
    for (const variant of variantsOf(bodySchema(media.schema, contentType)) ?? []) {
      const body = variantValue(variant, true);
      assert.ok(validate(body), `${name}, ${variant.title}: ${JSON.stringify(body)} ${JSON.stringify(validate.errors)}`);
    }
  }
});

test('a form-encoded list is sent as one field per item, under the key the API reads', () => {
  const token = operation('POST /Accounts/{AccountSid}/tokens');
  assert.deepEqual(
    sentFields(startingBody(token.media, token.contentType)).filter(([key]) => key.startsWith('permissions')),
    [['permissions[]', 'calling'], ['permissions[]', 'fax'], ['permissions[]', 'messaging']],
  );
  assert.ok('StatusCallbackEvent' in formSchema(operation('POST /Accounts/{AccountSid}/Calls')).properties);
  assert.deepEqual(sentFields({To: '+15551234567', MediaUrl: ['https://a.example/1', 'https://a.example/2']}), [
    ['To', '+15551234567'],
    ['MediaUrl', 'https://a.example/1'],
    ['MediaUrl', 'https://a.example/2'],
  ]);
  assert.deepEqual(sentFields({MediaUrl: ['https://a.example/1'], Body: '', Ttl: 5, Record: false}), [
    ['MediaUrl', 'https://a.example/1'],
    ['Ttl', '5'],
    ['Record', 'false'],
  ]);
});

test('a nullable field offers null', () => {
  const maxSize = formSchema(operation('POST /api/relay/rest/queues')).properties.max_size;
  assert.equal(typeLabel(maxSize), 'integer or null');
  assert.deepEqual(variantsOf(maxSize).map((variant) => variantValue(variant)), [1, null]);
  assert.equal(shownVariant(maxSize, null, null), 1);
  assert.equal(shownVariant(maxSize, 5, null), 0);
});

test('a number added to the form starts in its range', () => {
  const objects = bodies.map(formSchema).flatMap((schema) => variantsOf(schema) ?? [schema]);
  for (const [name, schema] of objects.flatMap((object) => Object.entries(object.properties ?? {}))) {
    for (const value of (variantsOf(schema) ?? [schema]).map((variant) => variantValue(variant))) {
      if (typeof value !== 'number') continue;
      assert.ok(value >= (schema.minimum ?? value) && value > (schema.exclusiveMinimum ?? -Infinity), `${name} starts at ${value}`);
    }
  }
});

test('the picked variant holds while its fields are edited, and gives way to a body from elsewhere', () => {
  const message = formSchema(operation('POST /api/messaging/messages'));
  const rcs = variantsOf(message).findIndex((variant) => variant.title === 'Message.RcsMessageRequest');
  const edited = {to: '+15551230000', from: ''};
  assert.equal(shownVariant(message, edited, {index: rcs, value: canonical(edited)}), rcs);
  assert.notEqual(shownVariant(message, {to: '', from: '', body: 'hi'}, {index: rcs, value: canonical(edited)}), rcs);
});

test('a personal access token is sent with an empty username', () => {
  const {components} = specs['signalwire-rest'];
  const key = 'SignalWirePersonalAccessTokenAuth';
  const authorization = (data) => {
    const auth = {selected: key, options: {[key]: [{...components.securitySchemes[key], scheme: 'basic', key}]}, data: {[key]: data}};
    const options = {server: {url: 'https://demo.signalwire.com'}, queryParams: [], pathParams: [], cookieParams: [], headerParams: [], body: {type: 'empty'}, auth};
    const {request} = tryBuildPostmanRequest(new Request('/api/space'), options);
    return request.headers.get('Authorization');
  };
  assert.equal(authorization({password: 'swpat_x'}), `Basic ${btoa(':swpat_x')}`);
  assert.equal(authorization({}), undefined);
});
