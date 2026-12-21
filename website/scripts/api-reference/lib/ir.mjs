/**
 * Turns a spec into the package/endpoint model Fern builds before it lays out
 * the API reference.
 *
 * OpenAPI: one package per tag (name = camelCase(tag), in order of first use),
 * one endpoint per operation and per webhook. Fern's endpoint name is the
 * operationId, and its URL slug is kebabCase(operationId).
 *
 * AsyncAPI (Relay): one package per channel (name = camelCase(channel key)),
 * holding a single WebSocket page whose slug is kebabCase(channel key).
 */
import {camelCase, humanizePackageName, kebabCase} from './util.mjs';

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

/**
 * @typedef {{key: string, uid: string, slug: string, label: string, method: string,
 *   kind: 'operation'|'webhook'|'channel', source: object}} Endpoint
 * @typedef {{name: string, displayName: string, endpoints: Endpoint[]}} Package
 */

function getPackage(packages, name, displaySource) {
  if (!packages.has(name)) {
    packages.set(name, {name, displayName: humanizePackageName(name), source: displaySource, endpoints: []});
  }
  return packages.get(name);
}

/** @returns {Map<string, Package>} in Fern's package order */
export function openapiPackages(spec) {
  const packages = new Map();
  const add = (op, method, source, kind) => {
    if (!op.operationId) throw new Error(`Operation without operationId: ${method.toUpperCase()} ${source.path ?? source.webhook}`);
    const tag = op.tags?.[0];
    if (!tag) throw new Error(`Operation ${op.operationId} has no tag`);
    const pkgName = camelCase(tag);
    getPackage(packages, pkgName, tag).endpoints.push({
      key: op.operationId,
      // operationIds are not unique in the REST spec (two `create_token`s), but
      // Fern scopes endpoints by package, and so do we.
      uid: `${pkgName}.${op.operationId}`,
      slug: kebabCase(op.operationId),
      label: op.summary ?? op.operationId,
      // openapi-docs' frontmatter description: the first line of the description.
      description: (op.description ?? op.summary ?? '').split(/\r?\n/).find((l) => l.trim())?.trim() ?? '',
      method,
      kind,
      deprecated: Boolean(op.deprecated),
      availability: op['x-fern-availability'],
      source: {...source, method, operationId: op.operationId, tag},
    });
  };
  for (const [p, item] of Object.entries(spec.paths ?? {})) {
    for (const method of HTTP_METHODS) if (item[method]) add(item[method], method, {path: p}, 'operation');
  }
  for (const [name, item] of Object.entries(spec.webhooks ?? {})) {
    for (const method of HTTP_METHODS) if (item[method]) add(item[method], method, {webhook: name}, 'webhook');
  }
  return packages;
}

/** @returns {Map<string, Package>} one package per channel, in spec order */
export function asyncapiPackages(spec) {
  const packages = new Map();
  for (const [key, channel] of Object.entries(spec.channels ?? {})) {
    const pkg = getPackage(packages, camelCase(key), key);
    pkg.endpoints.push({
      key,
      uid: key,
      slug: kebabCase(key),
      label: channel['x-fern-display-name'] ?? channel.title ?? key,
      method: 'wss',
      kind: 'channel',
      deprecated: Boolean(channel.deprecated),
      source: {channel: key},
    });
  }
  return packages;
}
