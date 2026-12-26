/**
 * The APIs of the reference: where each spec is, and where `yarn gen:api` writes its pages.
 *
 * A page is docs/<docs>/<dir>/<folder>/<operation>. Everything in a subfolder of <docs>/<dir> is
 * generated; pages written by hand sit directly in <dir>. The sidebars in sidebars/ list the folders.
 *
 * @typedef {object} Api
 * @property {string} name
 * @property {'openapi' | 'asyncapi'} kind
 * @property {string} spec  Relative to the repo root.
 * @property {string} docs  Docs instance (config/docs.ts).
 * @property {string} dir  Folder in that instance.
 * @property {string} sidebar
 * @property {Record<string, string>} folders
 *   Folder of a tag or Relay channel: by its full name, by the channel's first word, or `*` for all
 *   others. Anything else gets the kebab-cased tag or first word.
 * @property {string} [webhooks]  Subfolder for the webhooks of a tag.
 * @property {boolean} [specOrder]  List pages in the order of the spec instead of by title.
 * @property {Record<string, string>} [labels]
 *   Sidebar labels of folders inside another folder that aren't the tag without its "Group: ". They
 *   come in the order of `folders`.
 * @property {Record<string, string>} [availability]  Badge on every page of a folder.
 */
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import kebabCase from 'lodash/kebabCase.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** @type {Api[]} A guide's spec component without an `api` prop takes the first match in this order. */
export const APIS = [
  {
    name: 'signalwire-rest',
    kind: 'openapi',
    spec: 'fern/apis/signalwire-rest/openapi.yaml',
    docs: 'apis',
    dir: 'rest',
    sidebar: 'rest',
    folders: {
      'AI Agents: Custom': 'ai-agents/ai-agents-custom',
      'AI Agents: Dialogflow': 'ai-agents/ai-agents-dialogflow',
      'AI Webhooks': 'webhooks',
      'Calling Webhooks': 'webhooks',
      'Campaign Registry: Brands': 'campaign-registry/brands',
      'Campaign Registry: Campaigns': 'campaign-registry/campaigns',
      'Campaign Registry: Phone Number Assignments': 'campaign-registry/phone-number-assignments',
      'Conference Tokens': 'video/conference-tokens',
      'cXML Applications': 'cxml-applications',
      'cXML Scripts': 'cxml-scripts',
      'cXML Webhook': 'cxml-webhook',
      'FreeSWITCH Connector': 'freeswitch-connector',
      'Imported Phone Numbers': 'phone-numbers',
      'Messaging Webhooks': 'webhooks',
      'Number Group Membership': 'number-groups',
      'PubSub Tokens': 'pubsub',
      Rooms: 'video/rooms',
      'Room Recordings': 'video/room-recordings',
      'Room Sessions': 'video/room-sessions',
      'Room Tokens': 'video/room-tokens',
      'SIP Endpoints (Legacy)': 'sip-endpoints',
      'Space Balance': 'space/balance',
      'Space Billing': 'space/billing',
      'Space Domain Applications': 'domain-applications',
      'Space Members': 'space/members',
      Streams: 'video/streams',
      'Subscriber SIP Credentials': 'subscribers/sip-credentials',
      'Subscriber Tokens': 'subscribers/tokens',
      'Video Conferences': 'video/video-conferences',
      'WhatsApp Businesses': 'whatsapp',
      'WhatsApp Numbers': 'whatsapp',
      'WhatsApp Routes': 'whatsapp-routes',
      'WhatsApp Templates': 'whatsapp',
    },
    labels: {
      'ai-agents/ai-agents-custom': 'AI Agents Custom',
      'ai-agents/ai-agents-dialogflow': 'AI Agents Dialogflow',
      'space/balance': 'Balance',
      'space/billing': 'Billing',
      'space/members': 'Members',
    },
    availability: {'phone-number-addresses': 'beta', 'sip-endpoints': 'deprecated'},
  },
  {
    name: 'compatibility',
    kind: 'openapi',
    spec: 'fern/apis/compatibility/openapi.yaml',
    docs: 'default',
    dir: 'compatibility-api/rest',
    sidebar: 'compatibility-rest',
    folders: {'cXML Scripts': 'cxml-scripts'},
    webhooks: 'webhooks',
    specOrder: true,
  },
  {
    name: 'relay-server',
    kind: 'asyncapi',
    spec: 'fern/apis/relay-server/relay-server.yaml',
    docs: 'apis',
    dir: 'relay/server',
    sidebar: 'relay-server',
    folders: {'signalwire.provision': 'provisioning'},
  },
  {
    name: 'relay-client',
    kind: 'asyncapi',
    spec: 'fern/apis/relay-client/relay-client.yaml',
    docs: 'apis',
    dir: 'relay/client',
    sidebar: 'relay-client',
    folders: {
      'ai.manual_say': 'ai-manual-say',
      'ai.response_heard': 'ai-response-heard',
      signalwire: 'signalwire',
      webrtc: 'webrtc',
      '*': 'fabric',
    },
  },
];

/** @param {Api} api @returns {string} absolute path of the spec */
export const specFile = (api) => path.join(REPO_ROOT, api.spec);

/** @param {string} name @returns {Api} */
export const apiNamed = (name) => APIS.find((api) => api.name === name);

/** The folder of a tag or channel. @param {Api} api @param {string} name @param {boolean} [webhook] */
export function folderOf({folders, webhooks}, name, webhook = false) {
  const group = name.split('.')[0];
  const folder = folders[name] ?? folders[group] ?? folders['*'] ?? kebabCase(group);
  return webhook && webhooks ? `${folder}/${webhooks}` : folder;
}

/** The API whose generated pages include `file`, a path with docs/<instance>/... in it. @returns {Api | undefined} */
export const apiOfPage = (file) => APIS.find(({docs, dir}) => file.split(`docs/${docs}/${dir}/`)[1]?.includes('/'));
