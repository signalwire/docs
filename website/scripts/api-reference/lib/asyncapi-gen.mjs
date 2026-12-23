/**
 * Relay (AsyncAPI 3) pages: one MDX page per channel, at its live URL.
 *
 * Page structure follows Fern's WebSocket reference page:
 *   H1 channel title, the WSS endpoint, the channel description,
 *   "Handshake" (URL, method, status), then "Send" and "Receive" with one
 *   entry per message: its operation title, the payload as ParamFields and an
 *   example frame in a CodeBlock.
 * Messages land in Send when an operation with `action: send` carries them,
 * and in Receive for `action: receive` operations and `reply` messages.
 */
import path from 'node:path';
import {SchemaRenderer, jsxAttr, mdxText} from './schema-mdx.mjs';
import {resolvePointer, writeText} from './util.mjs';

function yamlString(s) {
  return JSON.stringify(String(s ?? ''));
}

export function serverUrl(spec, channel) {
  const ref = channel.servers?.[0]?.$ref;
  const server = ref ? resolvePointer(spec, ref) : Object.values(spec.servers ?? {})[0];
  if (!server) return null;
  const address = channel.address && channel.address !== '/' ? channel.address : '/';
  return `${server.protocol}://${server.host}${server.pathname ?? ''}${address}`;
}

/**
 * Messages of a channel grouped into send / receive, with Fern's labels. `reply` marks a received
 * message as the answer to a sent one. Also used by the Markdown exports (scripts/platform/markdown).
 */
export function channelMessages(spec, key) {
  const channel = spec.channels[key];
  const chRef = `#/channels/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`;
  const msgKey = (ref) => ref.split('/').pop();
  const send = new Map();
  const receive = new Map();
  for (const op of Object.values(spec.operations ?? {})) {
    if (op.channel?.$ref !== chRef) continue;
    const label = op['x-fern-display-name'] ?? op.title;
    const target = op.action === 'send' ? send : receive;
    for (const m of op.messages ?? []) {
      const k = msgKey(m.$ref);
      if (!target.has(k)) target.set(k, {label, summary: op.summary, description: op.description});
    }
    for (const m of op.reply?.messages ?? []) {
      const k = msgKey(m.$ref);
      if (!receive.has(k)) receive.set(k, {label: null, reply: true});
    }
  }
  // Messages no operation mentions are still part of the channel: Fern lists
  // them as received.
  for (const k of Object.keys(channel.messages ?? {})) {
    if (!send.has(k) && !receive.has(k)) receive.set(k, {label: null});
  }
  const resolve = (k, meta) => {
    const message = spec.channels[key].messages[k];
    const msg = message.$ref ? resolvePointer(spec, message.$ref) : message;
    return {...meta, key: k, message: msg, label: meta.label ?? msg.title ?? msg.name ?? k};
  };
  return {
    send: [...send].map(([k, meta]) => resolve(k, meta)),
    receive: [...receive].map(([k, meta]) => resolve(k, meta)),
  };
}

function renderMessage(renderer, entry) {
  const {message} = entry;
  const parts = [`### ${mdxText(entry.label)}`];
  const blurb = entry.description ?? message.description ?? message.summary;
  if (blurb && blurb !== entry.label) parts.push(mdxText(blurb));
  if (message.payload) {
    const fields = renderer.renderProperties(message.payload, '', [], 0);
    if (fields) parts.push(fields);
    const example = renderer.example(message.payload, 'payload');
    parts.push(`<CodeBlock ${jsxAttr('title', entry.label)}>\n\n\`\`\`json\n${JSON.stringify(example, null, 2)}\n\`\`\`\n\n</CodeBlock>`);
  }
  return parts.join('\n\n');
}

export function renderChannelPage({spec, specFile, key, url}) {
  const channel = spec.channels[key];
  const renderer = new SchemaRenderer(spec);
  const title = channel['x-fern-display-name'] ?? channel.title ?? key;
  const description = channel.description ?? channel.summary ?? '';
  const wss = serverUrl(spec, channel);
  const {send, receive} = channelMessages(spec, key);

  const fm = [
    '---',
    `title: ${yamlString(title)}`,
    description ? `description: ${yamlString(description.split('\n')[0])}` : null,
    `slug: ${url}`,
    'toc_max_heading_level: 3',
    `fern_source: ${specFile}`,
    `api_kind: websocket`,
    '---',
  ].filter(Boolean);

  const body = [];
  if (wss) body.push(`**WSS** \`${wss}\``);
  if (description) body.push(mdxText(description));
  if (wss) {
    body.push(
      ['## Handshake', '', '| | |', '|---|---|', `| URL | \`${wss}\` |`, '| Method | `GET` |', '| Status | `101 Switching Protocols` |'].join('\n'),
    );
  }
  if (send.length) body.push('## Send', ...send.map((e) => renderMessage(renderer, e)));
  if (receive.length) body.push('## Receive', ...receive.map((e) => renderMessage(renderer, e)));

  return `${fm.join('\n')}\n\n${body.join('\n\n')}\n`;
}

/**
 * Write every Relay page for one API.
 * @returns {Map<string, string>} channel key -> doc id
 */
export function writeRelayPages({apiName, apiNode, spec, specFile, pages, docsRoot}) {
  const docIds = new Map();
  for (const page of pages) {
    const rel = page.url.slice(apiNode.baseUrl.length).replace(/^\//, '');
    const file = path.join(docsRoot, apiName, `${rel}.mdx`);
    writeText(file, renderChannelPage({spec, specFile, key: page.endpoint.key, url: page.url}));
    docIds.set(page.endpoint.uid, ['api-reference', apiName, rel].join('/'));
  }
  return docIds;
}
