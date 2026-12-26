/**
 * Relay (WebSocket) reference pages, written from the AsyncAPI specs the MDX is generated from.
 *
 * The page's own fields can't be used: they list a media or device object by its `type` alone, without
 * the parameters each type takes, and repeat every nested type in full (838 KB for calling.ai).
 */
import type {SourceContext} from '@signalwire/docusaurus-plugin-llms-txt/public';
import type {JsonSchema, LoadedApi} from '../../../lib/spec/types';
import {exampleFor, resolve} from '../../../lib/spec/schema';
import {channelMessages, serverUrl} from '../../../../scripts/api-reference/lib/asyncapi-gen.mjs';
import {unsaid} from '../../../../scripts/api-reference/lib/descriptions.mjs';
import {reference} from './api-page';
import {withOneOf} from './examples';
import {FieldRenderer} from './fields';
import {RELAY_SPECS, relayApi, type RelayApi} from './specs';
import {blocks, descriptionMarkdown, json} from './text';

interface Message {
  label: string;
  reply?: boolean;
  description?: string;
  message: {payload?: JsonSchema; description?: string; summary?: string};
}

/** SWML types reached from Relay parameters are listed this many steps from the fields. */
const SWML_LEVELS = 1;

const SWML_NOTE =
  'The [SWML reference](/docs/swml/reference/calling) describes the `SWML.Calling` types that are not listed here: ' +
  'a parameter takes the same value there and here.';

/** What a frame's own type says about it. Text that several types share describes frames in general. */
function frameNotes(api: LoadedApi, payload: JsonSchema | undefined, said: string): string {
  const {description} = resolve(api, payload).schema;
  const shared = Object.values(api.doc.components?.schemas ?? {}).filter((s) => s.description === description).length > 1;
  return shared ? '' : descriptionMarkdown(unsaid(description, said));
}

/** A frame to send has what is required; a received one has everything, except that `error` replaces `result`. */
function example(api: LoadedApi, payload: JsonSchema, sent: boolean): unknown {
  const value = exampleFor(api, payload, {requiredOnly: sent, documentedOnly: true}) as Record<string, unknown>;
  if (value.result && value.error) delete value.error;
  return sent ? withOneOf(api, payload, value) : value;
}

export function renderRelayPage(ctx: SourceContext): string | undefined {
  if (ctx.frontMatter.api_kind !== 'websocket') return undefined;
  const name = RELAY_SPECS.find((n) => String(ctx.frontMatter.fern_source).includes(`/${n}/`));
  if (!name) return undefined;
  return renderChannel(ctx, relayApi(name));
}

/** The export of one channel's page: the one whose title is the page's. */
export function renderChannel(ctx: SourceContext, {api, spec}: RelayApi): string {
  const {name} = api;
  const found = Object.entries(spec.channels).filter(([key, c]) => (c['x-fern-display-name'] ?? c.title ?? key) === ctx.title);
  if (found.length !== 1) throw new Error(`${ctx.sourcePath}: ${found.length} channels titled "${ctx.title}" in ${name}`);
  const [key, channel] = found[0]!;
  const {send, receive} = channelMessages(spec, key) as {send: Message[]; receive: Message[]};

  let left = false;
  const fields = new FieldRenderer(api, {
    types: 'section',
    elsewhere: {
      applies: (type, level) => {
        const applies = type.startsWith('SWML.') && level >= SWML_LEVELS;
        left ||= applies;
        return applies;
      },
      get note() {
        return left ? SWML_NOTE : '';
      },
    },
  });

  const errorsPage = `/docs/apis/relay/${name.replace('relay-', '')}/errors`;
  const section = (title: string, messages: Message[]) => {
    if (!messages.length) return '';
    const single = messages.length === 1;
    return blocks(
      `## ${title}`,
      ...messages.map((m) => {
        const about = m.description ?? m.message.description ?? m.message.summary;
        const {payload} = m.message;
        // Replies are titled "<method> response", which the section heading already says.
        const heading = single && (m.reply || m.label === ctx.title) ? '' : `### ${m.label}`;
        return blocks(
          heading,
          about !== m.label && about !== channel.description && descriptionMarkdown(about),
          frameNotes(api, payload, [about, channel.description, ctx.description].join('\n')),
          payload && fields.body(payload, {root: m.label}).replaceAll('See `JsonRpcErrorCode`', `See [JSON-RPC error codes](${errorsPage})`),
          payload && 'Example:',
          payload && json(example(api, payload, send.includes(m))),
        );
      }),
    );
  };
  const description = channel.description ?? channel.summary ?? '';
  const body = blocks(
    `Relay WebSocket method. Connect to \`${serverUrl(spec, channel)}\`, then exchange JSON-RPC 2.0 messages.`,
    description !== ctx.description && descriptionMarkdown(description),
    reference(ctx),
    section('Request (you send)', send),
    section('Response', receive.filter((m) => m.reply)),
    section(send.length ? 'Events (SignalWire sends)' : 'Event (SignalWire sends)', receive.filter((m) => !m.reply)),
  );
  return blocks(`# ${ctx.title}`, ctx.description && `> ${ctx.description}`, body.replace(/^Relay WebSocket method/, send.length ? 'Relay WebSocket method' : 'Relay WebSocket event'), fields.typesSection());
}
