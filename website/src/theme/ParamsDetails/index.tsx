/**
 * Swizzled (eject, presentation only) from docusaurus-theme-openapi-docs
 * ParamsDetails (owner: api-reference).
 *
 * Fern lists each parameter kind as an always-open section ("Path
 * parameters", "Query parameters", "Headers", "Cookies") with a section title
 * and hairlines between rows, not as a collapsible <details>. Rows render through
 * ParamsItem; the grouping, the anchor scope and the enum-description
 * plumbing are the theme's.
 */
import React, {type ReactNode} from 'react';
import ParamsItem from '@theme/ParamsItem';
import {FieldAnchorScope} from '@theme/utils/fieldAnchors';
import SchemaRendering from '@theme/utils/SchemaRendering';

const SECTIONS: [string, string][] = [
  ['path', 'Path parameters'],
  ['query', 'Query parameters'],
  ['header', 'Headers'],
  ['cookie', 'Cookies'],
];

function ParamsSections({parameters}: {parameters: any[]}): ReactNode {
  return (
    <>
      {SECTIONS.map(([type, title]) => {
        const params = parameters?.filter((param) => param?.in === type);
        if (!params?.length) return null;
        return (
          <section key={type} className="sw-api-section" id={`request.${type}`}>
            <h3 className="fern-endpoint-section-title">{title}</h3>
            <FieldAnchorScope prefix={`param-${type}`}>
              {params.map((param, index) => (
                <ParamsItem
                  key={index}
                  param={{
                    ...param,
                    enumDescriptions: Object.entries(
                      param?.schema?.['x-enumDescriptions'] ?? param?.schema?.items?.['x-enumDescriptions'] ?? {},
                    ),
                  }}
                />
              ))}
            </FieldAnchorScope>
          </section>
        );
      })}
    </>
  );
}

export default function ParamsDetails(props: {parameters: any[]}): ReactNode {
  return <SchemaRendering size="sm">{() => <ParamsSections {...props} />}</SchemaRendering>;
}
