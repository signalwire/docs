/**
 * Wraps docusaurus-theme-openapi-docs ApiExplorer/Body (owner: api-reference).
 * A JSON or form-encoded body the form can edit is shown as a Fern-style form
 * (components/api/bodyForm), which reads and writes the theme's body slice;
 * any other body (binary, multipart, XML, plain text) keeps the theme's own
 * editor.
 */
import React, {type ReactNode} from 'react';
import OriginalBody from '@theme-original/ApiExplorer/Body';
import FormItem from '@theme/ApiExplorer/FormItem';
import {useTypedSelector} from '@theme/ApiItem/hooks';
import BodyForm, {formSupports} from '@site/src/components/api/bodyForm';

type Props = {requestBodyMetadata?: {content?: Record<string, any>}; [key: string]: unknown};

export default function Body(props: Props): ReactNode {
  const contentType = useTypedSelector((state: any) => state.contentType?.value) as string | undefined;
  const media = contentType ? props.requestBodyMetadata?.content?.[contentType] : undefined;
  if (!contentType || !media || !formSupports(contentType, media.schema)) return <OriginalBody {...props} />;
  return (
    <FormItem className="openapi-explorer__form-item-body-container">
      <BodyForm key={contentType} media={media} contentType={contentType} />
    </FormItem>
  );
}
