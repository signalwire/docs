/**
 * The spec components, loaded on demand: they need the OpenAPI theme's schema components, which
 * the other pages don't use. The server waits for them, so their content is in the HTML.
 */
import {lazy, type ComponentType} from 'react';

const load = () => import('./SpecSnippets');

function onDemand<K extends keyof Awaited<ReturnType<typeof load>>>(name: K) {
  return lazy(async () => ({default: (await load())[name] as ComponentType<any>}));
}

export const EndpointSchemaSnippet = onDemand('EndpointSchemaSnippet');
export const EndpointRequestSnippet = onDemand('EndpointRequestSnippet');
export const EndpointResponseSnippet = onDemand('EndpointResponseSnippet');
export const WebhookPayloadSnippet = onDemand('WebhookPayloadSnippet');
export const Schema = onDemand('Schema');
