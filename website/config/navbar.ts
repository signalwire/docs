import type * as Preset from '@docusaurus/preset-classic';

/** themeConfig.navbar. */
export const navbar: Preset.ThemeConfig['navbar'] = {
  title: 'SignalWire Docs',
  logo: {src: 'assets/logo-no-text.svg'},
  items: [
    {type: 'custom-productSwitcher', position: 'left'},
    {type: 'custom-versionDropdown', position: 'left'},
    {type: 'search', position: 'left', className: 'sw-navbar__search'},
    // `html`, not `label`: Docusaurus adds an external-link icon to labels.
    {html: 'llms.txt', href: 'pathname:///docs/llms.txt', position: 'right', target: '_self', className: 'sw-navbar-btn'},
    {label: 'Changelog', to: '/platform/changelog', position: 'right', className: 'sw-navbar-btn'},
    {html: 'Log in', href: 'https://signalwire.com/signin', position: 'right', target: '_self', className: 'sw-navbar-btn'},
    {
      // `cta` names this button in the signup attribution payload.
      html: 'Sign up',
      href: 'https://signalwire.com/signup?cta=docs-navbar',
      position: 'right',
      target: '_self',
      className: 'sw-navbar-btn sw-navbar-btn--outlined',
    },
    {
      type: 'dropdown',
      label: 'Support',
      position: 'right',
      className: 'sw-navbar-btn',
      items: [
        {html: 'Create a ticket', href: 'https://signalwire.zohodesk.com/portal/en/newticket'},
        {html: 'My tickets', href: 'https://signalwire.zohodesk.com/portal/en/myarea'},
        {html: 'Status', href: 'https://status.signalwire.com/'},
      ],
    },
  ],
};
