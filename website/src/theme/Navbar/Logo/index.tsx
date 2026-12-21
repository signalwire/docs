/**
 * Swizzled (eject) from @docusaurus/theme-classic Navbar/Logo.
 *
 * Fern logo: the SignalWire mark (fern/assets/logo-no-text.svg, 25px, same
 * file in light and dark) and the right text "SignalWire Docs", linking to
 * the docs home.
 */
import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import LogoMark from '@site/src/theme/SignalWire/assets/signalwire-logo-mark.svg';

export default function NavbarLogo(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  const home = useBaseUrl('/');
  return (
    <Link to={home} className="sw-logo navbar__brand" aria-label={siteConfig.title}>
      <LogoMark className="sw-logo__mark" aria-hidden="true" />
      <span className="sw-logo__text">SignalWire Docs</span>
    </Link>
  );
}
