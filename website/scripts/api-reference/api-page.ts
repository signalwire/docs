/**
 * The body of an API page, for the plugin's `markdownGenerators.createApiPageMD` option.
 *
 * The plugin's own page with two changes. The title and the "Request" heading are left out: the page
 * header shows the title, and only the request body is called "Request". And callouts in a description
 * stay callouts. Our specs describe events as webhooks, so there is no `callbacks` section.
 *
 * The plugin has no public export for the parts of a page, hence the `lib/` imports.
 */
import type {ApiPageMetadata} from 'docusaurus-plugin-openapi-docs/src/types';
import {createDeprecationNotice} from 'docusaurus-plugin-openapi-docs/lib/markdown/createDeprecationNotice';
import {createDescription} from 'docusaurus-plugin-openapi-docs/lib/markdown/createDescription';
import {createMethodEndpoint} from 'docusaurus-plugin-openapi-docs/lib/markdown/createMethodEndpoint';
import {createParamsDetails} from 'docusaurus-plugin-openapi-docs/lib/markdown/createParamsDetails';
import {createRequestBodyDetails} from 'docusaurus-plugin-openapi-docs/lib/markdown/createRequestBodyDetails';
import {createStatusCodes} from 'docusaurus-plugin-openapi-docs/lib/markdown/createStatusCodes';
import {render, type MarkdownParser} from 'docusaurus-plugin-openapi-docs/lib/markdown/utils';

/** A callout tag on a line of its own, as the plugin escapes it. The callouts are global MDX components. */
const CALLOUT = /^&lt;(\/?(?:Warning|Note|Info|Tip|Check|Error|Success|Callout)(?: [^&\n]*)?)&gt;$/gm;

export function createApiPageMD({api}: ApiPageMetadata, parseMarkdown?: MarkdownParser): string {
  const {deprecated, 'x-deprecated-description': notice, description, method, path, parameters, requestBody, responses} = api;
  return render([
    'import MethodEndpoint from "@theme/ApiExplorer/MethodEndpoint";\n',
    'import ParamsDetails from "@theme/ParamsDetails";\n',
    'import RequestSchema from "@theme/RequestSchema";\n',
    'import StatusCodes from "@theme/StatusCodes";\n\n',
    createMethodEndpoint(method, path),
    createDeprecationNotice({deprecated, description: notice}, parseMarkdown),
    createDescription(description, parseMarkdown).replace(CALLOUT, '<$1>'),
    createParamsDetails({parameters}),
    // Also without a body, as the plugin does: the Markdown export has its example request here.
    createRequestBodyDetails({title: 'Request', body: requestBody!}),
    createStatusCodes({responses}),
  ]);
}
