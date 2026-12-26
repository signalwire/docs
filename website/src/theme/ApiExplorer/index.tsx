/**
 * Replaces docusaurus-theme-openapi-docs' ApiExplorer, the right-hand panel of
 * an API page, with ours (components/api/ExplorerPanel). Every doc goes through
 * the theme's ApiItem, so the panel, with its code generators for every
 * language, loads on its own and only when an API page shows it. The theme
 * renders it in the browser only, so no prerendered text depends on it.
 */
import React, {lazy, Suspense, type ComponentProps, type ReactNode} from 'react';
import SkeletonLoader from '@theme/SkeletonLoader';

const ExplorerPanel = lazy(() => import('@site/src/components/api/ExplorerPanel'));

export default function ApiExplorer(props: ComponentProps<typeof ExplorerPanel>): ReactNode {
  return (
    <Suspense fallback={<SkeletonLoader size="lg" />}>
      <ExplorerPanel {...props} />
    </Suspense>
  );
}
