/**
 * Answers the lookups the spec components make, over parsed OpenAPI documents:
 *
 *   endpoint="POST /api/calling/calls"   → operation (method + literal path, as Fern matches it)
 *   type="Calling.CallResponse"          → components.schemas["Calling.CallResponse"]
 *   webhook="recording_status_callback"  → the webhook whose operationId matches
 *
 * Fern searches its APIs in docs.yml order and takes the first hit; signalwire-rest comes first,
 * then compatibility. An API name pins one of them.
 */
import type {EndpointMatch, JsonSchema, LoadedApi, OperationObject, ParameterObject} from './types';

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace'];

export class SpecIndex {
  constructor(private readonly apis: LoadedApi[]) {}

  private pick(apiName?: string): LoadedApi[] {
    return apiName ? this.apis.filter((a) => a.name === apiName) : this.apis;
  }

  /** "POST /api/x/{id}" */
  findEndpoint(endpoint: string, apiName?: string): EndpointMatch | null {
    const m = /^([A-Za-z]+)\s+(\S+)$/.exec(endpoint);
    if (!m) return null;
    const method = m[1].toLowerCase();
    const wanted = m[2];
    // Path params may be written with different names than the spec (`{id}` vs `{queue_id}`).
    const shape = (p: string) => p.replace(/\{[^}]+\}/g, '{}').replace(/\/$/, '');
    for (const api of this.pick(apiName)) {
      const paths = api.doc.paths ?? {};
      const key = paths[wanted] ? wanted : Object.keys(paths).find((p) => shape(p) === shape(wanted));
      const item = key ? paths[key] : undefined;
      const op = item?.[method] as OperationObject | undefined;
      if (key && item && op) {
        const pathParameters = ((item.parameters as ParameterObject[] | undefined) ?? []).map((p) => this.param(api, p));
        return {api, method: method.toUpperCase(), path: key, operation: op, pathParameters};
      }
    }
    return null;
  }

  findSchema(name: string, apiName?: string): {api: LoadedApi; schema: JsonSchema} | null {
    for (const api of this.pick(apiName)) {
      const schemas = api.doc.components?.schemas ?? {};
      const schema = schemas[name] ?? Object.values(schemas).find((s) => s.title === name);
      if (schema) return {api, schema};
    }
    return null;
  }

  findWebhook(wanted: string, apiName?: string): {api: LoadedApi; name: string; operation: OperationObject} | null {
    for (const api of this.pick(apiName)) {
      for (const [name, item] of Object.entries(api.doc.webhooks ?? {})) {
        for (const method of METHODS) {
          const op = item[method];
          if (op && (op.operationId === wanted || name === wanted)) return {api, name, operation: op};
        }
      }
    }
    return null;
  }

  /** Resolve a parameter $ref. */
  param(api: LoadedApi, p: ParameterObject): ParameterObject {
    if (p.$ref) {
      const name = p.$ref.split('/').pop()!;
      return api.doc.components?.parameters?.[name] ?? p;
    }
    return p;
  }

  /** Every parameter of an operation (path-item level first), $refs resolved. */
  parameters(match: EndpointMatch): ParameterObject[] {
    const own = (match.operation.parameters ?? []).map((p) => this.param(match.api, p));
    const merged = new Map<string, ParameterObject>();
    for (const p of [...match.pathParameters, ...own]) merged.set(`${p.in}:${p.name}`, p);
    return [...merged.values()];
  }
}
