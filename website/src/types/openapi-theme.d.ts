/**
 * Types for the docusaurus-theme-openapi-docs modules our API swizzles import
 * (`yarn typecheck` only). The theme ships no declarations for its @theme
 * aliases, so these describe just what src/theme/{ParamsItem,SchemaItem,
 * StatusCodes,ParamsDetails,ApiItem/Layout} and src/components/api use.
 */
declare module '@theme/ApiExplorer/TryItDrawer/events' {
  export const TRY_IT_EVENT: string;
  export function openTryIt(): void;
}

declare module '@theme/utils/fieldAnchors' {
  import type {ReactNode} from 'react';
  export function useFieldAnchor(name?: string): string | undefined;
  export function FieldAnchorScope(props: {prefix?: string; name?: string; disabled?: boolean; children: ReactNode}): ReactNode;
  export function FieldAnchorLink(props: {id?: string; name?: string}): ReactNode;
}

declare module '@theme/utils/qualifierMessage' {
  export type QualifierMessageBuilder = (schema?: any, options?: {includeItems?: boolean}) => string | undefined;
  export function useQualifierMessage(): QualifierMessageBuilder;
}

declare module '@theme/utils/schemaParents' {
  import type {ReactNode} from 'react';
  export function FieldName(props: {name?: string; anchorId?: string; deprecated?: boolean; className?: string}): ReactNode;
}

declare module '@theme/utils/SchemaRendering' {
  import type {ReactNode} from 'react';
  export default function SchemaRendering(props: {size?: string; children: () => ReactNode}): ReactNode;
}

declare module '@theme/Markdown' {
  import type {ReactNode} from 'react';
  export default function Markdown(props: {children?: string; className?: string}): ReactNode;
}

declare module '@theme/ResponseSchema' {
  import type {ReactNode} from 'react';
  export default function ResponseSchema(props: {title?: string; body: unknown; style?: unknown}): ReactNode;
}

declare module '@theme/ResponseHeaders' {
  import type {ReactNode} from 'react';
  export default function ResponseHeaders(props: {responseHeaders: unknown}): ReactNode;
}

declare module '@theme/ParamsItem' {
  import type {ReactNode} from 'react';
  export default function ParamsItem(props: {param: any; className?: string}): ReactNode;
}

declare module 'docusaurus-theme-openapi-docs/lib/markdown/schema' {
  export function getSchemaName(schema: any, circular?: boolean): string;
}

// theme/ApiExplorer and theme/ApiExplorer/ResponsePreview.
declare module '@theme/ApiExplorer/CodeSnippets' {
  import type {ReactNode} from 'react';
  export default function CodeSnippets(props: {
    pathTemplate: string;
    postman: unknown;
    codeSamples: unknown[];
    maskCredentials?: boolean;
    requestBody?: unknown;
  }): ReactNode;
}

declare module '@theme/ApiExplorer/ResponsePreview' {
  import type {ReactNode} from 'react';
  export default function ResponsePreview(props: {responses?: Record<string, unknown>; exampleLabel?: string; method?: string}): ReactNode;
}

declare module '@theme/ApiExplorer/TryItDrawer' {
  import type {ReactNode} from 'react';
  export default function TryItDrawer(props: {item: any; infoPath?: string; snippets: ReactNode}): ReactNode;
}

declare module '@theme/ApiExplorer/useCanSendRequest' {
  export default function useCanSendRequest(method: string): boolean;
}

declare module '@theme-original/ApiExplorer/Body' {
  import type {ReactNode} from 'react';
  export default function Body(props: Record<string, unknown>): ReactNode;
}

declare module '@theme/ApiItem/hooks' {
  export function useTypedDispatch(): (action: unknown) => void;
  export function useTypedSelector<T>(selector: (state: any) => T): T;
}

declare module '@theme/ApiExplorer/CompactSelect' {
  import type {ReactNode} from 'react';
  export default function CompactSelect(props: {
    label: string;
    value: string;
    options: {value: string; label: string}[];
    onChange: (value: string) => void;
    className?: string;
    selectClassName?: string;
  }): ReactNode;
}

declare module '@theme/ApiExplorer/useMimeSelection' {
  export default function useMimeSelection(
    mimeTypes: string[],
    kind: 'request' | 'response',
  ): [string | undefined, (value: string) => void];
}

declare module '@theme/ExternalExample' {
  import type {ReactNode} from 'react';
  export function externalOnlyValue(example: unknown): string | undefined;
  export default function ExternalExample(props: {url: string}): ReactNode;
}

declare module '@theme/ResponseExamples' {
  export function json2xml(value: unknown, tab: string): string;
}

declare module 'docusaurus-plugin-openapi-docs/lib/openapi/createResponseExample' {
  export function sampleResponseFromSchema(schema: unknown): unknown;
}

declare module 'postman-collection';

declare module '@theme/ApiExplorer/FormItem' {
  import type {ReactNode} from 'react';
  export default function FormItem(props: {label?: string; type?: string; required?: boolean; children?: ReactNode; className?: string}): ReactNode;
}

declare module '@theme/ApiExplorer/FormSelect' {
  import type {ChangeEventHandler, ReactNode} from 'react';
  export default function FormSelect(props: {
    value?: string;
    options?: string[];
    onChange?: ChangeEventHandler<HTMLSelectElement>;
    label?: string;
    ariaLabelledBy?: string;
  }): ReactNode;
}

declare module '@theme-original/ApiExplorer/TryItDrawer' {
  import type {ReactNode} from 'react';
  export default function TryItDrawer(props: {item: any; infoPath?: string; snippets?: ReactNode}): ReactNode;
}

// Modules whose own declarations, shipped with the theme, serve as they are.
declare module '@theme/ApiExplorer/Authorization/slice' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/Authorization/slice';
}

declare module '@theme/ApiExplorer/Body/slice' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/Body/slice';
}

declare module '@theme/ApiExplorer/FormTextInput' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/FormTextInput';
  export {default} from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/FormTextInput';
}

declare module '@theme/ApiExplorer/Server/slice' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/Server/slice';
}

declare module '@theme/ApiExplorer/utils/mediaType' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/utils/mediaType';
}

declare module '@theme/Schema/normalize' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/Schema/normalize';
}

declare module '@theme/SkeletonLoader' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/SkeletonLoader';
  export {default} from 'docusaurus-theme-openapi-docs/lib/theme/SkeletonLoader';
}

declare module '@theme-original/ApiExplorer/buildPostmanRequest' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/buildPostmanRequest';
}

declare module '@theme-original/ApiExplorer/utils/endpoint' {
  export * from 'docusaurus-theme-openapi-docs/lib/theme/ApiExplorer/utils/endpoint';
}
