/**
 * Swizzled (eject, presentation only) from docusaurus-theme-openapi-docs
 * ApiExplorer/ResponsePreview (owner: api-reference).
 *
 * Fern's response card: one menu in the header instead of a row of status
 * tabs. Each entry is a status badge (green for success, red for errors) and
 * a name: for a success, the chosen request example's name (from
 * theme/ApiExplorer) or else Fern's name for it ("Retrieved", "Created"); for
 * an error, Fern's error name ("Bad Request Error"). A response with several
 * named examples gets one entry per example. A copy button sits on the right.
 *
 * The example bodies are built as the theme builds them: the media type's
 * `example` and named `examples`, else a sample generated from the schema.
 */
import React, {useMemo, useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import CodeBlock from '@theme/CodeBlock';
import CompactSelect from '@theme/ApiExplorer/CompactSelect';
import useMimeSelection from '@theme/ApiExplorer/useMimeSelection';
import ExternalExample, {externalOnlyValue} from '@theme/ExternalExample';
import {json2xml} from '@theme/ResponseExamples';
import {sampleResponseFromSchema} from 'docusaurus-plugin-openapi-docs/lib/openapi/createResponseExample';
import SelectMenu from '@site/src/components/api/SelectMenu';
import {errorName, isErrorStatus, successName} from '@site/src/components/api/statusName';
import CopyCodeButton from '@site/src/components/api/CopyCodeButton';

type Example = {key: string; label?: string; value?: unknown; externalValue?: string; schema?: unknown};
type Media = {mimeType: string; examples: Example[]};
type Entry = {code: string; description?: string; media: Media[]};

function serialize(value: unknown, mimeType: string): {text: string; language: string} {
  if (typeof value === 'string') {
    const language = mimeType.includes('xml')
      ? 'xml'
      : mimeType.includes('json')
        ? 'json'
        : mimeType.includes('yaml')
          ? 'yaml'
          : mimeType.includes('html')
            ? 'html'
            : 'text';
    return {text: value, language};
  }
  if (mimeType.includes('xml') && value !== null && typeof value === 'object') {
    try {
      return {text: json2xml(JSON.parse(JSON.stringify(value)), ''), language: 'xml'};
    } catch {
      // Fall back to JSON below.
    }
  }
  try {
    return {text: JSON.stringify(value, null, 2), language: 'json'};
  } catch {
    return {text: String(value), language: 'text'};
  }
}

function exampleText(example: Example | undefined, mimeType: string) {
  if (!example) return undefined;
  let value = example.value;
  if (example.schema) {
    try {
      value = sampleResponseFromSchema(example.schema);
    } catch {
      value = undefined;
    }
  }
  return value === undefined ? undefined : serialize(value, mimeType);
}

function buildMedia(mimeType: string, media: any): Media {
  const examples: Example[] = [];
  if (media?.example != null) examples.push({key: '#example', value: media.example});
  if (media?.examples && typeof media.examples === 'object') {
    for (const [key, example] of Object.entries<any>(media.examples)) {
      const externalValue = externalOnlyValue(example);
      if (example?.value === undefined && !externalValue) continue;
      examples.push({key: `named:${key}`, label: example.summary ?? key, value: example.value, externalValue});
    }
  }
  if (!examples.some((e) => e.externalValue === undefined) && media?.schema) {
    examples.unshift({key: '#schema', schema: media.schema});
  }
  return {mimeType, examples};
}

function buildEntry(code: string, response: any): Entry {
  const content = response?.content ?? {};
  return {
    code,
    description: response?.description?.split('\n')[0],
    media: Object.keys(content).map((type) => buildMedia(type, content[type])),
  };
}

function StatusLabel({code, name}: {code: string; name?: string}): ReactNode {
  const error = isErrorStatus(code);
  return (
    <span className={clsx('sw-status-option', error ? 'sw-status-option--error' : 'sw-status-option--success')}>
      <span className="fern-docs-badge sw-status-option__code">{code}</span>
      {name && <span className="sw-status-option__name">{name}</span>}
    </span>
  );
}

export default function ResponsePreview({
  responses,
  exampleLabel,
  method,
}: {
  responses?: Record<string, unknown>;
  exampleLabel?: string;
  method?: string;
}): ReactNode {
  const entries = useMemo(
    () =>
      Object.entries(responses ?? {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([code, response]) => buildEntry(code, response)),
    [responses],
  );
  const [selected, setSelected] = useState(0);
  const [exampleKey, setExampleKey] = useState<string>();
  const bodyRef = useRef<HTMLDivElement>(null);
  const current = entries[Math.min(selected, entries.length - 1)];
  const [mimeType, selectMime] = useMimeSelection(current?.media.map((m) => m.mimeType) ?? [], 'response');
  const media = current?.media.find((m) => m.mimeType === mimeType);
  const example = media?.examples.find((e) => e.key === exampleKey) ?? media?.examples[0];
  const preview = useMemo(() => (media ? exampleText(example, media.mimeType) : undefined), [example, media]);

  // One menu entry per status, or per named example of a status.
  const options = useMemo(
    () =>
      entries.flatMap((entry, index) => {
        const baseName = isErrorStatus(entry.code)
          ? (errorName(entry.code) ?? entry.description)
          : (exampleLabel ?? successName(entry.code, method));
        const named = (entry.media[0]?.examples ?? []).filter((e) => e.key.startsWith('named:'));
        if (named.length > 1) {
          return named.map((e) => ({
            value: `${index}|${e.key}`,
            text: `${entry.code} ${e.label}`,
            label: <StatusLabel code={entry.code} name={e.label} />,
          }));
        }
        return [{value: `${index}|`, text: `${entry.code} ${baseName ?? ''}`, label: <StatusLabel code={entry.code} name={baseName} />}];
      }),
    [entries, exampleLabel, method],
  );

  if (!current) return null;
  const value = options.find((o) => o.value === `${selected}|${exampleKey ?? ''}`)?.value ?? options.find((o) => o.value.startsWith(`${selected}|`))?.value ?? options[0].value;

  return (
    <div className="openapi-response-preview">
      <div className="openapi-response-preview__header">
        <SelectMenu
          className="sw-response-picker"
          variant="minimal"
          label="Response"
          value={value}
          options={options}
          onChange={(next) => {
            const [index, key] = next.split('|');
            setSelected(Number(index));
            setExampleKey(key || undefined);
          }}
        />
        <span className="openapi-response-preview__meta">
          {current.media.length > 1 && media && (
            <CompactSelect
              selectClassName="openapi-response-preview__mime"
              label="Content type"
              value={media.mimeType}
              options={current.media.map((m) => ({value: m.mimeType, label: m.mimeType}))}
              onChange={(next) => {
                selectMime(next);
                setExampleKey(undefined);
              }}
            />
          )}
          {preview?.text && <CopyCodeButton scope={bodyRef} />}
        </span>
      </div>
      <div ref={bodyRef} className="openapi-response-preview__body">
        {preview?.text ? (
          <CodeBlock language={preview.language} className="openapi-response-preview__code">
            {preview.text}
          </CodeBlock>
        ) : example?.externalValue ? (
          <ExternalExample url={example.externalValue} />
        ) : (
          <p className="openapi-response-preview__empty">{current.description ?? 'No response body'}</p>
        )}
      </div>
    </div>
  );
}
