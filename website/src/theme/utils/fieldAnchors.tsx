/**
 * Wraps the theme's field anchors for the fields in guides, whose ids are Fern's: joined with dots
 * throughout (`request.body.name`), where the theme puts a hyphen after the prefix.
 */
import React, {createContext, useContext, type ReactNode} from 'react';
import useBrokenLinks from '@docusaurus/useBrokenLinks';
import {FieldAnchorScope, useFieldAnchor as useThemeFieldAnchor} from '@theme-original/utils/fieldAnchors';

export * from '@theme-original/utils/fieldAnchors';

const DottedPrefix = createContext('');

export function DottedAnchorScope({prefix, children}: {prefix: string; children: ReactNode}): ReactNode {
  return (
    <DottedPrefix.Provider value={prefix}>
      <FieldAnchorScope prefix={prefix}>{children}</FieldAnchorScope>
    </DottedPrefix.Provider>
  );
}

export function useFieldAnchor(name?: string): string | undefined {
  const id = useThemeFieldAnchor(name);
  const prefix = useContext(DottedPrefix);
  const {collectAnchor} = useBrokenLinks();
  if (!id || !prefix) return id;
  const dotted = `${prefix}.${id.slice(prefix.length + 1)}`;
  collectAnchor(dotted);
  return dotted;
}
