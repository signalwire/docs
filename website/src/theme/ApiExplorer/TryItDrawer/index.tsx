/**
 * Wraps docusaurus-theme-openapi-docs' TryItDrawer (owner: api-reference) to
 * mark its subtree, so the title renders the full live URL
 * (theme/ApiExplorer/utils/endpoint, src/components/api/DrawerUrl). Context
 * crosses the drawer's portal; the drawer itself is the theme's.
 */
import React, {type ComponentProps, type ReactNode} from 'react';
import OriginalTryItDrawer from '@theme-original/ApiExplorer/TryItDrawer';
import {InDrawer} from '@site/src/components/api/DrawerUrl';

export default function TryItDrawer(props: ComponentProps<typeof OriginalTryItDrawer>): ReactNode {
  return (
    <InDrawer.Provider value>
      <OriginalTryItDrawer {...props} />
    </InDrawer.Provider>
  );
}
