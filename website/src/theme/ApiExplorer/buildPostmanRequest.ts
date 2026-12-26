/**
 * Wraps docusaurus-theme-openapi-docs' ApiExplorer/buildPostmanRequest, which
 * builds the request for both the code samples and "Send". It adds what the
 * theme has no option for: lists in a form-encoded body, a Basic credential
 * with an empty username (a personal access token), and credential names in
 * the samples, which otherwise show base64 of `<username>:<password>`.
 */
import * as original from '@theme-original/ApiExplorer/buildPostmanRequest';
import {formEncode} from '@site/src/components/api/bodyForm/formEncoding';
import {credentialFields} from '@site/src/components/api/credentials';

export * from '@theme-original/ApiExplorer/buildPostmanRequest';

type Build = typeof original.tryBuildPostmanRequest;

export const tryBuildPostmanRequest: Build = (postman, options) => {
  const built = original.tryBuildPostmanRequest(postman, {...options, body: formEncode(options.body, options.contentType)});
  const {auth} = options;
  for (const scheme of auth.options[auth.selected ?? ''] ?? []) {
    if (scheme.type !== 'http' || scheme.scheme !== 'basic') continue;
    const {username = '', password} = auth.data[scheme.key];
    if (!password) continue;
    // `<password>` is what the theme's CodeSnippets puts in place of the reader's own credentials.
    const names = credentialFields(scheme).map((field) => `<${field.label}>`);
    const credentials = password === '<password>' ? `base64(${names.join(':')})` : btoa(`${username}:${password}`);
    built.request?.upsertHeader({key: 'Authorization', value: `Basic ${credentials}`});
  }
  return built;
};
