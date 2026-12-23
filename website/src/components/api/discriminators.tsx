/**
 * The discriminators of a request or response body, for Fern's union layout.
 *
 * The theme shows a discriminator (`command`) once, as a parent row with the
 * variants under it, and strips it from every variant. Fern shows it inside
 * each variant instead, with that variant's value (`command: "dial"`). The
 * theme's DiscriminatorTabs only receives the variants' labels, so the
 * Request/ResponseSchema wrappers index the body's discriminators here, keyed
 * by their variant labels, and the DiscriminatorTabs wrapper looks its own up.
 *
 * Read-only over the schema the theme renders; discriminator resolution
 * (allOf included) and property lookup are the theme's own helpers.
 */
import React, {createContext, useContext, useMemo, type ReactNode} from 'react';
import {findPropertyDeep, getDiscriminator} from '@theme/Schema/normalize';

export type DiscriminatorInfo = {
  /** The discriminator property, `command`. */
  name: string;
  /** The property as the variant labelled `key` defines it, pinned to `key`. */
  property: (key: string) => any;
};

type Index = Map<string, DiscriminatorInfo>;

const Discriminators = createContext<Index | undefined>(undefined);

const signature = (labels: string[]) => labels.join('\u0000');

function pinned(def: any, key: string): any {
  const base = def && typeof def === 'object' ? def : {type: 'string'};
  if (base.enum !== undefined || base.const !== undefined) return base;
  return {...base, enum: [key]};
}

function build(roots: unknown[]): Index {
  const index: Index = new Map();
  const seen = new WeakSet<object>();
  const visit = (node: any) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const discriminator = getDiscriminator(node);
    if (discriminator?.propertyName) {
      const name = discriminator.propertyName;
      // As the theme labels the variants: mapping keys, else titles.
      const listed: [string, any][] = discriminator.mapping
        ? Object.entries(discriminator.mapping)
        : (node.oneOf ?? node.anyOf ?? []).map((v: any, i: number) => [v?.title ?? `PROP${i}`, v]);
      const host = node.properties?.[name] ?? findPropertyDeep(node, name);
      const byKey = new Map(listed.map(([key, variant]) => [key, variant]));
      index.set(signature(listed.map(([key]) => key)), {
        name,
        property: (key) => {
          const variant = byKey.get(key);
          const own = variant && typeof variant === 'object' ? findPropertyDeep(variant, name) : undefined;
          return pinned(own ?? host, key);
        },
      });
      listed.forEach(([, variant]) => visit(variant));
    }
    for (const key of ['properties', 'patternProperties']) {
      if (node[key] && typeof node[key] === 'object') Object.values(node[key]).forEach(visit);
    }
    for (const key of ['items', 'additionalProperties', 'not', 'oneOf', 'anyOf', 'allOf']) visit(node[key]);
  };
  roots.forEach(visit);
  return index;
}

/** Indexes the discriminators of a body (`{content: {[type]: {schema}}}`). */
export function DiscriminatorIndex({body, children}: {body: any; children: ReactNode}): ReactNode {
  const index = useMemo(
    () => build(Object.values(body?.content ?? {}).map((media: any) => media?.schema)),
    [body],
  );
  return <Discriminators.Provider value={index}>{children}</Discriminators.Provider>;
}

/** The discriminator whose variants carry these labels, if indexed. */
export function useDiscriminator(labels: string[]): DiscriminatorInfo | undefined {
  const index = useContext(Discriminators);
  return index?.get(signature(labels));
}
