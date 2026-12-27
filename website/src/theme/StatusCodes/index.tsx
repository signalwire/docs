/**
 * Swizzled (eject, presentation only) from docusaurus-theme-openapi-docs
 * StatusCodes (owner: api-reference).
 *
 * Fern splits responses into two sections instead of one tab per status:
 * - "Response": the success (1xx-3xx) response, its description and its
 *   fields, rendered by the theme's ResponseSchema. An operation with more
 *   than one gets one section each, the later ones titled with their code;
 * - "Errors": every 4xx, 5xx and default status as a row in one bordered
 *   box: the status code as a red badge and Fern's error name ("Bad Request
 *   Error") as the name. The row expands to the response description and body.
 * Response headers stay in the theme's ResponseHeaders list.
 */
import React, {type ReactNode} from 'react';
import Details from '@theme/Details';
import Markdown from '@theme/Markdown';
import ResponseHeaders from '@theme/ResponseHeaders';
import ResponseSchema from '@theme/ResponseSchema';
import {FieldAnchorScope} from '@theme/utils/fieldAnchors';
import {errorName} from '@site/src/components/api/statusName';

type Response = {description?: string; content?: Record<string, unknown>; headers?: unknown};

function hasContent(response: Response): boolean {
  return Boolean(response.content && Object.keys(response.content).length > 0);
}

function Headers({response}: {response: Response}): ReactNode {
  if (!response.headers) return null;
  return (
    <Details className="openapi-markdown__details sw-api-response-headers" summary={<summary>Response headers</summary>}>
      <ResponseHeaders responseHeaders={response.headers} />
    </Details>
  );
}

function SuccessResponse({code, response, title}: {code: string; response: Response; title: string}): ReactNode {
  return (
    <FieldAnchorScope prefix={`response-${code}`}>
      {hasContent(response) ? (
        <ResponseSchema title={title} body={{content: response.content, description: response.description}} />
      ) : (
        <section className="openapi-body">
          <div className="openapi-body__header">
            <h3 className="openapi-body__title">{title}</h3>
          </div>
          {response.description && (
            <div className="openapi-body__description">
              <Markdown>{response.description}</Markdown>
            </div>
          )}
        </section>
      )}
      <Headers response={response} />
    </FieldAnchorScope>
  );
}

function ErrorRow({code, response}: {code: string; response: Response}): ReactNode {
  const head = (
    <span className="fern-endpoint-error__head">
      <span className="fern-docs-badge small sw-status-badge--error">{code}</span>
      <span className="fern-endpoint-error-name">{errorName(code) ?? response.description}</span>
    </span>
  );
  if (!response.description && !hasContent(response) && !response.headers) {
    return <div className="fern-endpoint-error">{head}</div>;
  }
  return (
    <Details className="fern-endpoint-error fern-endpoint-error--expandable" summary={<summary>{head}</summary>}>
      <div className="fern-endpoint-error__body">
        {response.description && (
          <div className="fern-endpoint-error__description">
            <Markdown>{response.description}</Markdown>
          </div>
        )}
        <FieldAnchorScope prefix={`response-${code}`}>
          {hasContent(response) && <ResponseSchema title={code} body={{content: response.content}} />}
          <Headers response={response} />
        </FieldAnchorScope>
      </div>
    </Details>
  );
}

export default function StatusCodes({responses}: {id?: string; label?: string; responses?: Record<string, Response>}): ReactNode {
  if (!responses) return null;
  const codes = Object.keys(responses);
  if (codes.length === 0) return null;
  const successes = codes.filter((code) => /^[123]/.test(code));
  const errors = codes.filter((code) => !successes.includes(code));

  return (
    <>
      {successes.map((code, i) => (
        <section key={code} className="sw-api-section sw-api-section--response" id={i === 0 ? 'response' : `response-${code}`}>
          <SuccessResponse code={code} response={responses[code]!} title={i === 0 ? 'Response' : `Response ${code}`} />
        </section>
      ))}
      {errors.length > 0 && (
        <section className="sw-api-section sw-api-section--errors" id="errors">
          <h3 className="fern-endpoint-section-title">Errors</h3>
          <div className="fern-endpoint-errors">
            {errors.map((code) => (
              <ErrorRow key={code} code={code} response={responses[code]!} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
