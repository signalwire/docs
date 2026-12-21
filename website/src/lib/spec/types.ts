/**
 * Types shared by the spec-data build step (src/plugins/spec-data) and anything else that wants
 * to read the Fern OpenAPI specs. Node-only data; nothing here ships to the browser.
 */
export type JsonSchema = {
  $ref?: string;
  type?: string | string[];
  format?: string;
  title?: string;
  description?: string;
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  example?: unknown;
  examples?: unknown[];
  deprecated?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  nullable?: boolean;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  allOf?: JsonSchema[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string;
  discriminator?: {propertyName: string; mapping?: Record<string, string>};
  [key: string]: unknown;
};

export type ParameterObject = {
  $ref?: string;
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  description?: string;
  required?: boolean;
  deprecated?: boolean;
  schema?: JsonSchema;
  example?: unknown;
};

export type MediaType = {
  schema?: JsonSchema;
  example?: unknown;
  examples?: Record<string, {summary?: string; description?: string; value?: unknown; $ref?: string}>;
};

export type OperationObject = {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  deprecated?: boolean;
  parameters?: ParameterObject[];
  requestBody?: {$ref?: string; required?: boolean; description?: string; content?: Record<string, MediaType>};
  responses?: Record<string, {$ref?: string; description?: string; content?: Record<string, MediaType>}>;
  security?: Record<string, string[]>[];
};

export type OpenApiDoc = {
  openapi: string;
  servers?: {url: string; variables?: Record<string, {default?: string}>}[];
  security?: Record<string, string[]>[];
  paths?: Record<string, Record<string, OperationObject | ParameterObject[]>>;
  webhooks?: Record<string, Record<string, OperationObject>>;
  components?: {
    schemas?: Record<string, JsonSchema>;
    parameters?: Record<string, ParameterObject>;
    securitySchemes?: Record<string, {type: string; scheme?: string; 'x-fern-basic'?: {username?: {name?: string}; password?: {name?: string}}}>;
    requestBodies?: Record<string, unknown>;
    responses?: Record<string, unknown>;
    examples?: Record<string, unknown>;
  };
};

/** One API the snippets can resolve against, in Fern's lookup order. */
export interface LoadedApi {
  /** Fern api name: the folder under fern/apis (`signalwire-rest`, `compatibility`). */
  name: string;
  doc: OpenApiDoc;
  /** Live URL prefix of this API's reference pages, e.g. /docs/apis/rest */
  referenceBase: string;
}

export interface EndpointMatch {
  api: LoadedApi;
  method: string;
  path: string;
  operation: OperationObject;
  pathParameters: ParameterObject[];
}
