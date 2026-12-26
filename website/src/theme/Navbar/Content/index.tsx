/** Swizzled (wrap): the current product's header tabs go under the header row. */
import React, {type ReactNode} from 'react';
import Content from '@theme-original/Navbar/Content';
import HeaderTabs from '@site/src/theme/SignalWire/HeaderTabs';

export default function NavbarContent(): ReactNode {
  return (
    <>
      <Content />
      <HeaderTabs />
    </>
  );
}
