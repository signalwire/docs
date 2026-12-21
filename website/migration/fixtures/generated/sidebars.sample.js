// Hand-written sample of website/generated/sidebars.js for the fixture build.
// Shape: website/MIGRATION.md ("sidebars.js"). Abridged: each sidebar keeps a few
// real Fern nav entries so every item kind appears once; the full trees come from
// `yarn migrate:content`. Doc ids are fixture file paths (URL path minus /docs/).
//
// Sidebar ids: <product>[-<version>][-<tab>][-<variant>]; the default version is
// omitted, so Browser SDK v4 is "browser-sdk-reference" and v3 is "browser-sdk-v3-reference".

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
module.exports = {
  'home-home': [{type: 'doc', id: 'index', label: 'Home'}],

  'platform-platform': [
    {type: 'doc', id: 'platform/getting-started', label: 'Get started', customProps: {icon: 'fa-regular fa-rocket'}},
    {type: 'link', label: 'Pick a product', href: '/docs/platform/pick-a-product', customProps: {icon: 'fa-regular fa-compass'}},
    {type: 'link', label: 'MCP server', href: '/docs/platform/mcp-server', customProps: {icon: 'fa-regular fa-plug'}},
    // Fern `changelog:` node -> link to the changelog blog instance.
    {type: 'link', label: 'Changelog', href: '/docs/platform/changelog', customProps: {icon: 'fa-regular fa-clock', fernKind: 'changelog'}},
    {
      // Fern `section:` -> non-collapsible category.
      type: 'category',
      label: 'Core',
      collapsible: false,
      collapsed: false,
      customProps: {fernKind: 'section'},
      items: [
        {type: 'link', label: 'Projects and Subprojects', href: '/docs/platform/projects'},
        {type: 'doc', id: 'platform/rate-limits', label: 'Default limits'},
      ],
    },
  ],

  'platform-calling': [
    {type: 'link', label: 'Overview', href: '/docs/platform/calling'},
    {
      // Fern `folder:` with an index page -> category whose link is that page.
      type: 'category',
      label: 'Voice',
      collapsible: true,
      collapsed: true,
      customProps: {fernKind: 'folder'},
      link: {type: 'doc', id: 'platform/voice/take-payments'},
      items: [
        {type: 'doc', id: 'platform/voice/take-payments'},
        {type: 'doc', id: 'platform/voice/transcribe-calls'},
        {
          type: 'category',
          label: 'TTS',
          collapsible: true,
          collapsed: true,
          customProps: {fernKind: 'folder'},
          items: [
            {type: 'doc', id: 'platform/voice/tts/rime'},
            // Fern page with `hidden: true`: built and routable, kept in the sidebar
            // (so the page still shows it) but not displayed. Style hides it.
            {type: 'link', label: 'Smallest.ai', href: '/docs/platform/voice/tts/smallest', customProps: {hidden: true}},
          ],
        },
      ],
    },
  ],

  'platform-ai': [{type: 'link', label: 'Overview', href: '/docs/platform/ai'}],

  'platform-messaging': [{type: 'link', label: 'Overview', href: '/docs/platform/messaging'}],

  'server-sdks-guides': [{type: 'link', label: 'Overview', href: '/docs/server-sdks'}],

  'server-sdks-reference-python': [
    {
      type: 'category',
      label: 'Agents',
      collapsible: true,
      collapsed: false,
      customProps: {fernKind: 'folder'},
      items: [{type: 'doc', id: 'server-sdks/reference/python/agents/prefabs/info-gatherer-agent'}],
    },
    {
      type: 'category',
      label: 'REST Client',
      collapsible: true,
      collapsed: false,
      customProps: {fernKind: 'folder'},
      items: [{type: 'doc', id: 'server-sdks/reference/python/rest/video/streams/get', customProps: {method: 'get'}}],
    },
  ],

  'server-sdks-reference-typescript': [
    {type: 'link', label: 'InfoGathererAgent', href: '/docs/server-sdks/reference/typescript/agents/prefabs/info-gatherer-agent'},
  ],

  'browser-sdk-guides': [{type: 'link', label: 'Overview', href: '/docs/browser-sdk/guides/overview'}],

  'browser-sdk-reference': [
    {
      type: 'category',
      label: 'SignalWire',
      collapsible: true,
      collapsed: false,
      customProps: {fernKind: 'folder', icon: 'fa-regular fa-folder'},
      items: [{type: 'doc', id: 'browser-sdk/reference/signalwire/audio-input-devices$'}],
    },
  ],

  'browser-sdk-v3-reference': [{type: 'link', label: 'Chat', href: '/docs/browser-sdk/v3/js/reference/chat'}],

  'browser-sdk-v3-click-to-call': [{type: 'doc', id: 'browser-sdk/v3/click-to-call', label: 'Overview'}],

  'browser-sdk-v2-reference': [
    {
      type: 'category',
      label: 'Core',
      collapsible: true,
      collapsed: false,
      customProps: {fernKind: 'folder'},
      items: [{type: 'doc', id: 'browser-sdk/v2/js/reference/v2-vs-v3'}],
    },
  ],

  'apis-rest': [
    {
      type: 'category',
      label: 'Core',
      collapsible: false,
      collapsed: false,
      customProps: {fernKind: 'section'},
      items: [
        {type: 'link', label: 'Overview', href: '/docs/apis'},
        {type: 'doc', id: 'apis/authorization', label: 'Authorization'},
      ],
    },
    {
      // Fern `api:` node. Content inlines website/generated/api-sidebars/signalwire-rest.json
      // here when it exists; this sample shows one spliced endpoint item.
      type: 'category',
      label: 'SignalWire REST API',
      collapsible: false,
      collapsed: false,
      customProps: {fernKind: 'api', apiName: 'signalwire-rest'},
      items: [
        {
          type: 'category',
          label: 'Calling',
          collapsible: true,
          collapsed: true,
          customProps: {fernKind: 'section'},
          items: [
            {
              type: 'link',
              label: 'Get stream',
              href: '/docs/apis/rest/video/streams/get-stream',
              customProps: {method: 'get'},
            },
          ],
        },
        {
          // Fern `availability: beta` on a section -> badge.
          type: 'category',
          label: 'Phone Number Addresses',
          collapsible: true,
          collapsed: true,
          customProps: {fernKind: 'section', availability: 'beta'},
          items: [
            {
              type: 'link',
              label: 'List phone number addresses',
              href: '/docs/apis/rest/phone-number-addresses/list-phone-number-addresses',
              customProps: {method: 'get'},
            },
          ],
        },
      ],
    },
  ],

  'apis-relay-server': [{type: 'link', label: 'Overview', href: '/docs/apis/relay/server'}],

  'apis-relay-client': [{type: 'link', label: 'Overview', href: '/docs/apis/relay/client'}],
};
