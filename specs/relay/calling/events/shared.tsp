import "@signalwire/typespec-asyncapi";
import "../../common/frames.tsp";
import "@typespec/openapi";

import "../models/core.tsp";
import "../models/devices.tsp";

using TypeSpec.OpenAPI;

namespace Relay.Calling;

@doc("The call that created this one, when it was spawned by another call.")
@summary("Parent call reference")
model CallParentRef {
  @doc("Opaque identifier that, paired with `call_id`, addresses the parent call. Echo back the value you received; treat it as opaque.")
  @example("a3f1c2d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d")
  node_id?: string;

  @doc("The parent call's `call_id`.")
  @example("e5c3f2b1-8d0a-4b4c-9f3e-2a1b0c9d8e7f")
  call_id?: string;

  @doc("The parent's device type, such as `sip`.")
  @example("sip")
  device_type?: string;
}

@doc("The other call this one is bridged to.")
@summary("Peer call reference")
model CallPeerRef {
  @doc("Opaque identifier that, paired with `call_id`, addresses the peer call. Echo back the value you received; treat it as opaque.")
  @example("a3f1c2d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d")
  node_id?: string;

  @doc("The peer call's `call_id`.")
  @example("e5c3f2b1-8d0a-4b4c-9f3e-2a1b0c9d8e7f")
  call_id?: string;
}

@doc("Whether a call is inbound or outbound.")
@summary("Call direction")
union CallDirection {
  "inbound",
  "outbound",
}

@doc("Why a call ended. Includes the `calling.end` reasons plus values that occur when a call ends on its own (`abandoned`, `maxDuration`, `notFound`).")
@summary("Call state end reason")
union CallStateEndReason {
  "hangup",
  "cancel",
  "busy",
  "noAnswer",
  "decline",
  "error",
  "abandoned",
  "maxDuration",
  "notFound",
}

@doc("Which side (leg direction) ended the call: `inbound` or `outbound`, or `none` when not applicable. Mirrors the call's `direction`.")
@summary("Call state end source")
union CallStateEndSource {
  "inbound",
  "outbound",
  "none",
}

@doc("Present only for SIP calls (`device.type == \"sip\"`). SIP addressing/header detail extracted from the inbound INVITE. Every sub-field is optional and appears only when the corresponding SIP header was present.")
@summary("Call SIP data")
model CallSipData {
  @doc("Request-URI user part.")
  @example("bob")
  sip_req_user?: string;

  @doc("Request-URI user@host.")
  @example("bob@example.com")
  sip_req_uri?: string;

  @doc("Request-URI host.")
  @example("example.com")
  sip_req_host?: string;

  @doc("From-header user part.")
  @example("alice")
  sip_from_user?: string;

  @doc("From-header user@host.")
  @example("alice@example.com")
  sip_from_uri?: string;

  @doc("From-header host.")
  @example("example.com")
  sip_from_host?: string;

  @doc("To-header user part.")
  @example("bob")
  sip_to_user?: string;

  @doc("To-header user@host.")
  @example("bob@example.com")
  sip_to_uri?: string;

  @doc("To-header host.")
  @example("example.com")
  sip_to_host?: string;

  @doc("Contact-header user part.")
  @example("alice")
  sip_contact_user?: string;

  @doc("Contact-header port.")
  @example("5060")
  sip_contact_port?: string;

  @doc("Contact-header user@host[:port].")
  @example("alice@203.0.113.10:5060")
  sip_contact_uri?: string;

  @doc("Contact-header host.")
  @example("203.0.113.10")
  sip_contact_host?: string;

  @doc("Parsed From-URI parameters (`key=value` pairs).")
  sip_from_params?: Record<string>;

  @doc("Parsed To-URI parameters (`key=value` pairs).")
  sip_to_params?: Record<string>;

  @doc("Parsed Contact-URI parameters (`key=value` pairs).")
  sip_contact_params?: Record<string>;

  @doc("Parsed Request-URI parameters (`key=value` pairs).")
  sip_req_params?: Record<string>;

  @doc("The `P-Asserted-Identity` header value, when present.")
  @example("\"Alice\" <sip:alice@example.com>")
  sip_p_asserted_identity?: string;
}

@doc("Payload of the `calling.call.state` event: the call's address, state, timing, and leg detail.")
@summary("Call state event payload")
model CallStateParams {
  ...CallEventAddress;

  @doc("The device handling this call. Always present, but may be an empty object until the device type is determined.")
  device?: CallDevice;

  @doc("Present when this call was created by another call, describing that originating call.")
  parent?: CallParentRef;

  @doc("Present when this call is bridged to another, describing the other call.")
  peer?: CallPeerRef;

  @doc("The state the call has just moved into.")
  @example("ended")
  call_state: CallState;

  @doc("Whether the call is inbound or outbound.")
  @example("outbound")
  direction: CallDirection;

  @doc("When the call started, in epoch milliseconds. Always emitted; `0` until known.")
  @example(1712345678123)
  start_time: int64;

  @doc("When the call was answered, in epoch milliseconds. Always emitted; `0` until known.")
  @example(1712345680456)
  answer_time: int64;

  @doc("When the call ended, in epoch milliseconds. Always emitted; `0` until known.")
  @example(1712345695789)
  end_time: int64;

  @doc("Why the call ended. Present once the call has ended.")
  @example("hangup")
  end_reason?: CallStateEndReason;

  @doc("Which side ended the call — `inbound` or `outbound` — or `none` when not applicable. Present once the call has ended.")
  @example("outbound")
  end_source?: CallStateEndSource;

  @doc("Set to the string `\"true\"` on the call that won a `calling.dial` race. Absent otherwise. Note the value is the string `\"true\"`, not a JSON boolean.")
  @example("true")
  dial_winner?: "true";

  @doc("SIP addressing/header detail. Present only for SIP calls (`device.type == \"sip\"`).")
  sip_data?: CallSipData;

  @doc("Inbound-audio Mean Opinion Score (voice quality, from about 1 to 4.5, where 4.5 is the best score). Present when media (RTP) quality stats are available.")
  @example(4.4)
  audio_in_mos?: float64;

  @doc("For a call placed by or to a Subscriber, the ID of the Resource Address involved in the call. Absent otherwise.")
  @example("f1e2d3c4-b5a6-4978-8a9b-0c1d2e3f4a5b")
  address_id?: string;

  @doc("For a call placed by or to a Subscriber, the Subscriber's ID. Absent otherwise.")
  @example("0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d")
  subscriber_id?: string;

  @doc("For a call placed by or to a Subscriber, the Subscriber's display name, when one is set. Absent otherwise.")
  @example("Alice")
  subscriber_name?: string;
}

const callingCallState = "calling.call.state";
@doc("Fires every time one of your calls changes state. Use the `call_state` field to track the call through its lifecycle, and `tag` to match the event back to the call you placed.")
@summary(callingCallState)
@extension("x-fern-display-name", callingCallState)
model CallStateEvent
  is SignalwireEvent<typeof callingCallState, CallStateParams>;

@doc("Payload of the `calling.call.receive` event: who is calling and on which context.")
@summary("Call receive event payload")
model CallReceiveParams {
  ...CallEventAddress;

  @doc("The current state of the inbound call.")
  @example("created")
  call_state: CallState;

  @doc("Whether the call is inbound or outbound. Always present on the receive event.")
  @example("inbound")
  direction: CallDirection;

  @doc("The context the call arrived on, such as `pbx`. Always present on the receive event. The same value is also set as `context` at the top level of the event envelope, so you can read it from either place.")
  @example("pbx")
  context: string;

  @doc("The device the call is coming in on, including the caller's number.")
  device: CallDevice;
}

const callingCallReceive = "calling.call.receive";
@doc("Fires when a new call comes in that your application can answer and control. The payload tells you who is calling and on which context.")
@summary(callingCallReceive)
@extension("x-fern-display-name", callingCallReceive)
model CallReceiveEvent
  is SignalwireContextEvent<typeof callingCallReceive, CallReceiveParams>;

@doc("""
  Payload of the `calling.error` event. Its shape is not fixed: beyond the call address
  and the fields below, additional fields vary by the error source (for example
  `httpErrorCode`, `tool`, or `schema_errors`). The fields below are present only on the
  error shapes that use them. The AI agent sends these shapes, among others:

  - **Voice replaced.** When a voice fails and the next voice of its succession takes over,
    `error_reason` is `voice_config_error` (the voice failed to open at startup, or failed
    while reading or ending an utterance), `voice_runtime_error` (the engine failed while
    being sent text), or `tts_stream_stall` (the voice went silent mid-utterance). `error` is
    `"ai: Invalid speech options\\n"` at startup and `"ai: Speech error\\n"` during the call;
    match on `error_reason`, not `error`. `engine`, `language_code`, `voice`, and `model`
    describe the voice that failed, and the `fallback_*` fields describe the voice that took
    over. A stall adds `stall_ms`, `expected_ms`, and `transport`, and on a streaming voice
    `recovery`.
  - **No usable voice.** When the call ends for lack of a voice, `fatal` is `true` and
    `error_reason` is `voice_open_failed` (no voice of the succession would open) or
    `voice_unrecoverable` (voices kept being replaced without producing audio). `engine` and
    `voice` name the voice that failed, and `fallback_engine` and `fallback_voice` the last
    voice tried. There is no `fallback_index` or `fallback_source`.
  - **Model substituted.** A model that isn't on the supported list runs as the platform
    default, with a non-fatal error: `error` is `model_substituted` with `requested_model`,
    `substitute_model`, and `reason`, or `post_model_substituted` with
    `requested_post_model`, `substitute_post_model`, and `reason` for the post-prompt model.
  - **Invalid semantic gate.** A function whose gates break the rules is not registered;
    `error_reason` is `invalid_semantic_gate`, with `function` and `reason`.
  - **Event webhook posts dropped.** Posts to the agent's `event_webhook_url` that are still
    queued 20 seconds after the AI session ends are given up, and reported once with
    `error_type` `webhook_drain_timeout`, `dropped`, `waited_ms`, and `webhook_url`.
  """)
@summary("Call error event payload")
model CallErrorParams {
  ...CallEventAddress;
  ...Record<unknown>;

  @doc("""
    What went wrong. Usually a human-readable string; some sources place a structured
    object here instead, such as the error body returned by an AI provider. Absent on
    error types that describe the failure with other fields.
    """)
  @example("SWAIG function call failed")
  error?: string | Record<unknown>;

  @doc("A short category for the error, when the source sets one — for example `webhook_fail`, `event_webhook_fail`, or `webhook_drain_timeout`.")
  @example("webhook_fail")
  error_type?: string;

  @doc("""
    A machine-readable reason for the error, when the source sets one — for example
    `voice_config_error`, `voice_runtime_error`, `tts_stream_stall`, `voice_open_failed`,
    `voice_unrecoverable`, or `invalid_semantic_gate`.
    """)
  @example("voice_config_error")
  error_reason?: string;

  @doc("Whether the error was fatal to the operation in progress — for example, one that ended the AI session. Absent when not reported.")
  @example(true)
  fatal?: boolean;

  @doc("The engine of the voice that failed. At startup, the configured voice; during the call, the voice that was speaking.")
  @example("elevenlabs")
  engine?: string;

  @doc("The language the failed voice spoke.")
  @example("en-US")
  language_code?: string;

  @doc("The voice that failed.")
  @example("rachel")
  voice?: string;

  @doc("The failed voice's model. An empty string when none was named.")
  @example("eleven_flash_v2_5")
  `model`?: string;

  @doc("The engine of the voice that took over.")
  @example("cartesia")
  fallback_engine?: string;

  @doc("The language the voice that took over speaks.")
  @example("en-US")
  fallback_language_code?: string;

  @doc("The voice that took over.")
  @example("efa653e5-314d-46ca-9f90-70ac7d6ca71e")
  fallback_voice?: string;

  @doc("The model of the voice that took over. An empty string when none.")
  @example("")
  fallback_model?: string;

  @doc("""
    The position of the voice that took over in the voice succession. The speaking voice is
    `0`, so a replacement is `1` or more.
    """)
  @example(1)
  fallback_index?: int32;

  @doc("""
    Where the voice that took over came from: `voice` (the language's own voice array, or the
    top-level voice array), `fallback_voice`, or `platform` (the platform's last-resort voice).
    """)
  @example("voice")
  fallback_source?: "voice" | "fallback_voice" | "platform";

  @doc("How long the voice was silent, in milliseconds. `tts_stream_stall` only.")
  @example(1580)
  stall_ms?: int64;

  @doc("How much speech was expected, in milliseconds. `tts_stream_stall` only.")
  @example(3100)
  expected_ms?: int64;

  @doc("How the stalled voice was connected: `websocket-stream` or `rest`. `tts_stream_stall` only.")
  @example("websocket-stream")
  transport?: "websocket-stream" | "rest";

  @doc("""
    How a stalled streaming voice was recovered: `streaming_disabled` (the same voice, reopened
    without streaming, with no `fallback_*` fields) or `voice_fallback` (the next voice of the
    succession). `tts_stream_stall` on a streaming voice only.
    """)
  @example("voice_fallback")
  recovery?: "streaming_disabled" | "voice_fallback";

  @doc("The model the agent asked for. On `model_substituted` errors.")
  @example("gpt-4.1-nano")
  requested_model?: string;

  @doc("The model the agent runs instead. On `model_substituted` errors.")
  @example("gpt-4o-mini")
  substitute_model?: string;

  @doc("The post-prompt model the agent asked for. On `post_model_substituted` errors.")
  @example("gpt-4.1-nano")
  requested_post_model?: string;

  @doc("The post-prompt model the agent runs instead. On `post_model_substituted` errors.")
  @example("gpt-4o-mini")
  substitute_post_model?: string;

  @doc("""
    Why the error happened, in words. For example `requested model not in allowed list` on a
    model substitution, or the rule a semantic gate broke on `invalid_semantic_gate`.
    """)
  @example("requested model not in allowed list")
  reason?: string;

  @doc("The SWAIG function the error concerns, such as the function an invalid semantic gate removed.")
  @example("confirm_change")
  function?: string;

  @doc("How many event webhook posts were given up. On `webhook_drain_timeout` errors.")
  @example(3)
  dropped?: int32;

  @doc("How long the platform waited for queued event webhook posts, in milliseconds. On `webhook_drain_timeout` errors.")
  @example(20000)
  waited_ms?: int64;

  @doc("""
    The webhook URL the error concerns. On `webhook_drain_timeout`, the URL of the first post
    that was not sent, with any credentials removed.
    """)
  @example("https://example.com/ai-events")
  webhook_url?: string;
}

const callingError = "calling.error";
@doc("""
  Fires when an error occurs in the AI features running on a call (`calling.ai`,
  `calling.amazon_bedrock`, or live transcription/translation). It reports problems such
  as a failed SWAIG webhook, a missing or invalid SWAIG function, a model or voice
  fallback, or a speech-processing failure. The payload always identifies the call;
  the other fields vary by the error source.

  A failed call command (for example a `calling.play` or `calling.connect` that returns a
  non-`"200"` `code`) is not reported on your connection through this event; check the
  command's result instead.
  """)
@summary(callingError)
@extension("x-fern-display-name", callingError)
model CallErrorEvent is SignalwireEvent<typeof callingError, CallErrorParams>;

@doc("""
  One turn in a conversation log. Shared by the summary and conversation-log events of
  `calling.live_transcribe` and `calling.live_translate`. This is a slimmer record than a
  per-utterance result — it carries the turn's text and speaker, not the low-level speech-recognition metadata.
  """)
@summary("Conversation log entry")
model ConversationLogEntry {
  @doc("Who spoke this turn: `remote-caller` (the far end) or `local-caller` (your side). Tool/function turns use the `tool` role.")
  @example("remote-caller")
  role: string;

  @doc("The text of this turn.")
  @example("I'd like to check my balance.")
  content: string;

  @doc("Recognition confidence for this turn, roughly 0.0-1.0. Absent for non-speech turns.")
  @example(0.94)
  confidence?: float64;

  @doc("BCP-47 language code of this turn (e.g. `en`, `es-ES`).")
  @example("en")
  language?: string;

  @doc("""
    In a `calling.live_translate` session, set on each turn that holds a translation: `preset` or `custom` when a
    tone filter rewrote it, or `none` when no filter ran. Absent on turns that hold what the person said, and in
    `calling.live_transcribe` sessions.
    """)
  filter_type?: "preset" | "custom" | "none";

  @doc("The preset name, or the instruction of a custom filter. Present only when `filter_type` is `preset` or `custom`.")
  filter_value?: string;

  @doc("Correlation id for a tool/function-call turn. Present only on `tool`-role entries.")
  tool_call_id?: string;
}

@doc("""
  Aggregate metrics for a transcription session, included on the final
  `calling.ai.transcribe.conversation_log` event. When an AI sidecar is attached, the
  per-side keys are reported as `customer_*` / `agent_*` instead of
  `remote_caller_*` / `local_caller_*`.
  """)
@summary("Transcription metrics")
model TranscriptionMetrics {
  @doc("Total number of utterances recognized during the session.")
  @example(42)
  total_utterances?: int32;

  @doc("When the first utterance was recognized, as a Unix timestamp in microseconds.")
  @example(1712345678123456)
  first_utterance_ts?: float64;

  @doc("When the last utterance was recognized, as a Unix timestamp in microseconds.")
  @example(1712345799123456)
  last_utterance_ts?: float64;

  @doc("Number of speaking turns from the far end.")
  @example(20)
  remote_caller_turns?: int32;

  @doc("Number of speaking turns from your side.")
  @example(22)
  local_caller_turns?: int32;

  @doc("Total words spoken by the far end.")
  remote_caller_words?: int32;

  @doc("Total words spoken by your side.")
  local_caller_words?: int32;

  @doc("Average recognition confidence across the far end's turns, roughly 0.0-1.0.")
  remote_caller_avg_confidence?: float64;

  @doc("Average recognition confidence across your side's turns, roughly 0.0-1.0.")
  local_caller_avg_confidence?: float64;

  @doc("Number of speaking turns from the customer. Sidecar mode only.")
  customer_turns?: int32;

  @doc("Number of speaking turns from the agent. Sidecar mode only.")
  agent_turns?: int32;

  @doc("Total words spoken by the customer. Sidecar mode only.")
  customer_words?: int32;

  @doc("Total words spoken by the agent. Sidecar mode only.")
  agent_words?: int32;

  @doc("Average recognition confidence across the customer's turns, roughly 0.0-1.0. Sidecar mode only.")
  customer_avg_confidence?: float64;

  @doc("Average recognition confidence across the agent's turns, roughly 0.0-1.0. Sidecar mode only.")
  agent_avg_confidence?: float64;
}

@doc("""
  Call/session context attached to AI transcribe, translate, and sidecar webhook deliveries, as a
  sibling of the documented event fields. Added on every delivery.
  """)
@summary("AI call info")
model AiCallInfo {
  @doc("Your project ID.")
  project_id?: string;

  @doc("Your space ID.")
  space_id?: string;

  @doc("The content type of the delivery.")
  content_type: string;

  @doc("The content disposition of the delivery.")
  content_disposition: string;

  @doc("The kind of conversation this delivery describes.")
  conversation_type: string;

  @doc("The call ID.")
  call_id: string;
}

@doc("""
  Extended call/channel context attached to AI transcribe and translate deliveries — a superset of
  `AiCallInfo` with call timing and caller-ID detail.
  """)
@summary("AI channel data")
model AiChannelData {
  @doc("Your project ID.")
  project_id?: string;

  @doc("Your space ID.")
  space_id?: string;

  @doc("The content type of the delivery.")
  content_type: string;

  @doc("The content disposition of the delivery.")
  content_disposition: string;

  @doc("The call ID.")
  call_id: string;

  @doc("When the call started, as a Unix timestamp in microseconds.")
  @example(1712345670000000)
  call_start_date?: int64;

  @doc("When the call was answered, as a Unix timestamp in microseconds. `0` if not answered yet.")
  @example(1712345675000000)
  call_answer_date?: int64;

  @doc("When the call ended, as a Unix timestamp in microseconds. `0` while the call is still up.")
  @example(0)
  call_end_date?: int64;

  @doc("The caller's name.")
  caller_id_name?: string;

  @doc("The caller's number.")
  caller_id_number?: string;

  @doc("Custom variables set on the call during its SWML execution, as name/value pairs.")
  SWMLVars?: Record<unknown>;

  @doc("The SWML `call` object for this call — the call metadata (direction, from/to, headers, timing) available to your SWML document. See the SWML reference for its fields.")
  SWMLCall?: Record<unknown>;
}
