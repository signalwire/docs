/** Swizzled: adds the `custom-` navbar item types that config/navbar.ts uses. */
import React from 'react';
import ComponentTypes from '@theme-original/NavbarItem/ComponentTypes';
import MobileMenu from '@site/src/theme/SignalWire/MobileMenu';
import ProductSwitcher from '@site/src/theme/SignalWire/ProductSwitcher';
import VersionDropdown from '@site/src/theme/SignalWire/VersionDropdown';

type ItemProps = {mobile?: boolean; onClick?: () => void};

export default {
  ...ComponentTypes,
  'custom-productSwitcher': ({mobile, onClick}: ItemProps) => (mobile ? <MobileMenu close={onClick} /> : <ProductSwitcher />),
  // MobileMenu lists the versions too.
  'custom-versionDropdown': ({mobile}: ItemProps) => (mobile ? null : <VersionDropdown />),
};
