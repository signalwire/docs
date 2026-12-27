import useBrokenLinks from '@docusaurus/useBrokenLinks';

/**
 * Registers an element id with Docusaurus's broken-anchor checker, the way <Heading> does, so
 * links such as `/docs/x#give-the-connector-a-public-url` that target a Step, ParamField or
 * Accordion id don't count as broken when `onBrokenAnchors` is `throw`.
 */
export function useAnchor(id: string | undefined): void {
  const brokenLinks = useBrokenLinks();
  if (id) brokenLinks.collectAnchor(id);
}
