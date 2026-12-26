import "@typespec/http";
import "@typespec/openapi3";
import "@typespec/json-schema";
import "../../../../swml/calling/Methods/ai_sidecar";
import "../../../../swml/calling/Methods/live_translate";
import "../../../fabric-api/_shared/const.tsp";
import "./core.tsp";

using TypeSpec.Http;
using TypeSpec.OpenAPI;
using TypeSpec.JsonSchema;

namespace SignalWireAPI.Calling;

using SWML.Calling;

const CallSWMLExample = "{'version': '1.0.0', 'sections': { 'main': [{ 'answer': { 'max_duration': 60 }},{ 'play': { 'urls': ['silence:2', 'say:Hello from SignalWire!']}}]}}";

const CallSWMLDocumentExample = SWML_CONTENTS_EXAMPLE;

const CallFallbackURLExample = "https://example.com/fallback";

const CallSWMLURLExample = "https://example.com/swml";

const CallIdExample = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

const updateCommandDescription = "The `update` command is used to update an existing call with a new dialplan.";

const uuidDescription = "The unique identifying ID of an existing call.";

const paramsDescription = "An object of parameters that will be utilized by the active command.";

alias CallCreateParamsAlias = CallCreateParamsURL | CallCreateParamsSWML;

alias CallUpdateParamsAlias = CallUpdateParamsStatus | CallUpdateParamsURL | CallUpdateParamsSWML;

@doc("The reason for hanging up the call.")
enum HangupReason {
  @doc("Normal hangup by the caller or system.")
  hangup,

  @doc("The call was canceled before being answered.")
  cancel,

  @doc("The destination was busy.")
  busy,

  @doc("The destination did not answer.")
  noAnswer,

  @doc("The call was declined by the destination.")
  decline,

  @doc("The call ended due to an error.")
  error,
}

@summary("calling.end")
@doc("""
  Ends the call. The optional `reason` selects the hangup cause reported for the call;
  omitted, the call ends as a normal hangup. To disconnect only the peer leg of a
  connected call and keep this leg up, use `calling.disconnect` instead.
  """)
model CallHangupRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.end` command is used to hang up a call.")
  @example("calling.end")
  command: "calling.end";

  @doc(paramsDescription)
  params: {
    @doc("Set the reason why the call was hung up.")
    @example(HangupReason.hangup)
    reason?: HangupReason;
  };
}
@summary("calling.ai_hold")
@doc("""
  Places a call that is on a live AI agent session on hold. The optional `prompt` is
  spoken to the caller before hold begins, and `timeout` limits how long the hold lasts.
  Requires an active AI agent on the call; resume with `calling.ai_unhold`.
  """)
model CallHoldRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_hold` command is used to hold a call.")
  @example("calling.ai_hold")
  command: "calling.ai_hold";

  @doc(paramsDescription)
  params: {
    @doc("""
      How long to hold the caller, in seconds. Accepts an integer, a string of digits such as
      `"120"`, or a `"M:SS"` or `"H:MM:SS"` string, where `"1:30"` is 90 seconds. Unit suffixes
      aren't supported: the letters `h`, `m`, and `s` are dropped and the remaining digits are read
      as seconds, so `"5m"` is 5 seconds and `"1h30m"` is 130 seconds. Any other letter, or a letter
      mixed with `:`, makes the string unparseable. The maximum and
      default is `300`: a value above `300`, a value of `0` or less, or a string that can't be
      parsed holds for `300` seconds.
      """)
    @example(300)
    timeout?: int32 | string;

    @doc("""
      A system message added to the AI conversation before placing the caller on hold.
      The AI will speak this message to the caller before hold music begins.
      """)
    @example("Please hold while I transfer you to a specialist.")
    prompt?: string = "Tell the user you are putting them on hold.";
  };
}

@summary("calling.ai_unhold")
@doc("""
  Takes a call off AI hold and resumes the conversation with the AI agent. The optional
  `prompt` is added to the conversation as the caller comes off hold.
  """)
model CallUnholdRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_unhold` command is used to unhold a call.")
  @example("calling.ai_unhold")
  command: "calling.ai_unhold";

  @doc(paramsDescription)
  params: {
    @doc("A system message added to the AI conversation when taking the caller off hold.")
    @example("The user has been taken off hold.")
    prompt?: string = "The user has been taken off hold.";
  };
}

@doc("Parameters for resetting the AI conversation state.")
model CallAIMessageResetParams {
  @doc("Whether to perform a full reset of the AI conversation, clearing all history.")
  @example(true)
  full_reset?: boolean;

  @doc("A new user prompt to set after resetting the conversation.")
  @example("You are a helpful assistant.")
  user_prompt?: string;

  @doc("A new system prompt to set after resetting the conversation.")
  @example("You are a customer support agent for SignalWire.")
  system_prompt?: string;
}

@summary("calling.ai_message")
@doc("""
  Injects a message into the conversation of the AI agent on the call — as the `system`,
  `user`, or `assistant` role — or resets the conversation state via `reset`.
  Requires an active AI agent session on the call.
  """)
model CallAIMessageRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_message` command is used to inject a message into the AI conversation.")
  @example("calling.ai_message")
  command: "calling.ai_message";

  @doc(paramsDescription)
  params: {
    @doc("""
      The role that the message is from. By convention pair with `message_text` (the validator itself does not enforce this).
      - `system`: Inject instructions or context that modify the AI's behavior mid-conversation without the caller hearing it.
      - `user`: Inject a message as if the caller said it. The AI will respond as if the caller spoke it.
      - `assistant`: Inject a message as if the AI said it. Appears as an AI response in the conversation history.
      """)
    @example("system")
    role?: "system" | "user" | "assistant";

    @doc("The text content sent to the AI. Typically required unless `reset` is provided.")
    @example("You are now in expert mode. Provide detailed technical responses.")
    message_text?: string;

    @doc("Parameters for resetting the AI conversation state.")
    @example(#{
      full_reset: true,
      system_prompt: "You are a helpful assistant.",
    })
    reset?: CallAIMessageResetParams;

    @doc("Arbitrary JSON data to merge into the AI session's global data store.")
    @example(#{ customer_tier: "premium", language: "en" })
    global_data?: TypeSpec.Record<unknown>;
  };
}

// ============================================
// Live Transcribe Commands
// ============================================

// TranscribeDirection, SpeechEngine, and SupportedAIModels are imported from the SWML module

@summary("start Action")
@doc("Starts a live transcription session on the call.")
model LiveTranscribeStartAction {
  @doc("Starts live transcription of the call.")
  start: {
    @doc("The language to transcribe (e.g., 'en-US', 'es-ES').")
    @example("en-US")
    lang: string;

    @doc("The direction(s) of the call to transcribe.")
    @example(#[
      TranscribeDirection.`local-caller`,
      TranscribeDirection.`remote-caller`
    ])
    direction: TranscribeDirection[];

    @doc("The webhook URL to receive transcription events.")
    @example("https://example.com/webhook")
    webhook?: string;

    @doc("Whether to send real-time utterance events as speech is recognized.")
    @example(true)
    live_events?: boolean;

    @doc("Whether to generate an AI summary when transcription ends.")
    @example(true)
    ai_summary?: boolean;

    @doc("The AI prompt that instructs how to summarize the conversation when `ai_summary` is enabled.")
    @example("Summarize the key points of this conversation.")
    ai_summary_prompt?: string;

    @doc("The speech recognition engine to use.")
    @example(SpeechEngine.deepgram)
    speech_engine?: SpeechEngine = SpeechEngine.deepgram;

    @doc("Speech timeout in milliseconds. Also accepts a duration string with units, such as `30s`; any other string is read by its leading integer.")
    @example(60000)
    speech_timeout?: int32 | string = 60000;

    @doc("Voice activity detection silence time in milliseconds. Default depends on speech engine: `700` for Deepgram, `500` for Google. Also accepts a duration string with units, such as `700ms`; any other string is read by its leading integer.")
    @example(700)
    vad_silence_ms?: int32 | string;

    @doc("Voice activity detection threshold (0-1800).")
    @example(400)
    vad_thresh?: int32 = 400;

    @doc("Debug level for logging (0-2).")
    @example(0)
    debug_level?: int32 = 0;
  };
}

@summary("summarize Action")
@doc("Requests an on-demand AI summary of the conversation transcribed so far.")
model LiveTranscribeSummarizeAction {
  @doc("Request an on-demand AI summary of the conversation.")
  summarize: {
    @doc("The webhook URL to receive the summary.")
    @example("https://example.com/webhook")
    webhook?: string;

    @doc("The AI prompt that instructs how to summarize the conversation.")
    @example("Provide a bullet-point summary of the main topics discussed.")
    prompt?: string;
  };
}

@summary("stop Action")
@doc("Stops the live transcription session.")
enum LiveTranscribeStopAction {
  stop,
}

alias LiveTranscribeAction = LiveTranscribeStartAction | LiveTranscribeSummarizeAction | LiveTranscribeStopAction;

@summary("calling.live_transcribe")
@doc("""
  Controls real-time transcription on the call. The `action` starts a session, requests an
  on-demand summary, or stops the session; transcription events and summaries are delivered
  to the webhook configured on the action. To transcribe the whole call in the background
  instead, use `calling.transcribe`.
  """)
model CallLiveTranscribeRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.live_transcribe` command is used to control live transcription on an active call.")
  @example("calling.live_transcribe")
  command: "calling.live_transcribe";

  @doc(paramsDescription)
  params: {
    @doc("The transcription action to perform: start, stop, or summarize.")
    action: LiveTranscribeAction;
  };
}

// ============================================
// Live Translate Commands
// ============================================

// TranslationFilterPreset, CustomTranslationFilter, and TranslationFilter are imported from the SWML module

@summary("start Action")
@doc("Starts a live translation session between the two configured languages.")
model LiveTranslateStartAction {
  @doc("Starts live translation of the call.")
  start: {
    @doc("The language to translate from (e.g., 'en-US').")
    @example("en-US")
    from_lang: string;

    @doc("The language to translate to (e.g., 'es-ES').")
    @example("es-ES")
    to_lang: string;

    @doc("The direction(s) of the call to translate.")
    @example(#[
      TranscribeDirection.`local-caller`,
      TranscribeDirection.`remote-caller`
    ])
    direction: TranscribeDirection[];

    @doc("""
      The TTS voice for the source language, as `<engine>.<voice>` or `<engine>.<voice>:<model>`.
      Supply an array of up to 8 voices to give it backups: the first speaks, and when it fails, the next voice
      that opens takes over and speaks the same text again, then the platform's last-resort voice.
      """)
    @example("elevenlabs.josh")
    @maxItems(8)
    from_voice?: string | string[];

    @doc("""
      The TTS voice for the target language, as `<engine>.<voice>` or `<engine>.<voice>:<model>`.
      Accepts an array of up to 8 voices, the same way as `from_voice`.
      """)
    @example("elevenlabs.josh")
    @maxItems(8)
    to_voice?: string | string[];

    @doc("Translation filter for the source language direction.")
    @example("professional")
    filter_from?: TranslationFilter;

    @doc("Translation filter for the target language direction.")
    @example("professional")
    filter_to?: TranslationFilter;

    @doc("The webhook URL to receive translation events.")
    @example("https://example.com/webhook")
    webhook?: string;

    @doc("Whether to send real-time translation events.")
    @example(true)
    live_events?: boolean;

    @doc("Whether to generate AI summaries in both languages when translation ends.")
    @example(true)
    ai_summary?: boolean;

    @doc("The AI prompt that instructs how to summarize the conversation when `ai_summary` is enabled.")
    @example("Summarize this translated conversation.")
    ai_summary_prompt?: string;

    @doc("The speech recognition engine to use.")
    @example(SpeechEngine.deepgram)
    speech_engine?: SpeechEngine = SpeechEngine.deepgram;

    @doc("Speech timeout in milliseconds. Also accepts a duration string with units, such as `30s`; any other string is read by its leading integer.")
    @example(60000)
    speech_timeout?: int32 | string = 60000;

    @doc("Voice activity detection silence time in milliseconds. Default depends on speech engine: `700` for Deepgram, `500` for Google. Also accepts a duration string with units, such as `700ms`; any other string is read by its leading integer.")
    @example(700)
    vad_silence_ms?: int32 | string;

    @doc("Voice activity detection threshold (0-1800).")
    @example(400)
    vad_thresh?: int32 = 400;

    @doc("Debug level for logging (0-2).")
    @example(0)
    debug_level?: int32 = 0;
  };
}

@summary("summarize Action")
@doc("Requests an on-demand AI summary of the translated conversation.")
model LiveTranslateSummarizeAction {
  @doc("Request an on-demand AI summary of the translated conversation.")
  summarize: {
    @doc("The webhook URL to receive the summary.")
    @example("https://example.com/webhook")
    webhook?: string;

    @doc("The AI prompt that instructs how to summarize the conversation.")
    @example("Summarize the key agreements reached in both languages.")
    prompt?: string;
  };
}

@summary("inject Action")
@doc("Injects a message into the conversation, translated and spoken in the chosen direction.")
model LiveTranslateInjectAction {
  @doc("Inject a message into the conversation to be translated and spoken.")
  inject: {
    @doc("The text message to inject and translate.")
    @example("Please hold while I transfer you to a specialist.")
    message: string;

    @doc("The direction to send the translated message.")
    @example(TranscribeDirection.`remote-caller`)
    direction: TranscribeDirection;
  };
}

@summary("stop Action")
@doc("Stops the live translation session.")
enum LiveTranslateStopAction {
  stop,
}

alias LiveTranslateAction =
  | LiveTranslateStartAction
  | LiveTranslateSummarizeAction
  | LiveTranslateInjectAction
  | LiveTranslateStopAction;

@summary("calling.live_translate")
@doc("""
  Controls real-time translation on the call. The `action` starts a session between two
  languages, requests an on-demand summary, injects a message to be translated and spoken,
  or stops the session; translation events are delivered to the configured webhook.
  """)
model CallLiveTranslateRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.live_translate` command is used to control live translation on an active call.")
  @example("calling.live_translate")
  command: "calling.live_translate";

  @doc(paramsDescription)
  params: {
    @doc("The translation action to perform: start, stop, summarize, or inject.")
    action: LiveTranslateAction;

    @doc("HTTP or HTTPS URL that receives translation-session webhooks.")
    @example("https://example.com/status_callback")
    status_url?: url;
  };
}

@summary("dial")
@doc("""
  Creates a new outbound call from `from` to `to`, handled by the SWML you supply — fetched
  from `url` or provided inline as `swml`. The response returns the new call immediately;
  the lifecycle events selected in `status_events` are delivered to `status_url` as the call
  progresses. This is the only command that does not take a call `id`.
  """)
model CallCreateRequest {
  @doc("The `dial` command is used to create a new call.")
  @example("dial")
  command: "dial";

  @doc(paramsDescription)
  params: CallCreateParamsAlias;
}

// Not SWML.Calling.ConnectHeaders: the REST API validates `dial` headers with its own
// name/value rules (pattern, reserved names, 1024-byte cap), so this is a separate contract.
@summary("SIP header")
@doc("A custom SIP header to add to the outbound call.")
model CallSipHeader {
  @doc("The header name. Must be a single SIP header token: letters, digits, and the symbols ``! # $ % & ' * + - . ^ _ ` | ~``, with no spaces. `Identity` and `X-ProjectID` are reserved and can't be set, in any letter case.")
  @example("X-Custom-Header")
  @minLength(1)
  @pattern("^[!#$%&'*+\\-.^_`|~0-9A-Za-z]+$")
  name: string;

  @doc("The header value. Must not be empty or contain line breaks (CR or LF) or null characters. At most 1024 bytes, which can be fewer than 1024 characters.")
  @example("custom-value")
  @minLength(1)
  @maxLength(1024)
  value: string;
}

@doc("Common `dial` parameters, shared by the URL and inline-SWML forms of the command.")
model CallCreateParamsBase {
  @doc("The address that initiates the call. For PSTN destinations, must be an E.164 number; for SIP/Verto destinations may also be a SIP URI (`sip:user@host`) or a short caller-id token.")
  @example("sip:from-sip@example--112233445566.sip.signalwire.com")
  from: string;

  @doc("Destination address. Accepts E.164 (`+xxxxxxxxxxx`), SIP URI (`sip:` / `sips:`), Verto URI (`verto:`), client address (`client:`), or a [resource address](/docs/platform/addresses) such as `/public/support`. Required unless `to_script` is provided.")
  @example("sip:from-sip@example--112233445567.sip.signalwire.com")
  to?: string;

  @doc("SIP authentication username, forwarded to the destination when `to` is a SIP URI. Ignored for PSTN and WebRTC/Verto destinations. Write-only — never returned in the call response.")
  @example("alice")
  username?: string;

  @doc("SIP authentication password, forwarded to the destination when `to` is a SIP URI. Ignored for PSTN and WebRTC/Verto destinations. Write-only — never returned in the call response.")
  @example("s3cr3t")
  password?: string;

  @doc("Inline [Calling SWML document](/docs/swml/reference/calling) (JSON or YAML string), or an `http(s)://` URL that returns one, executed at the destination end. Useful for directing the call to a RelayBin / external SWML handler. When present, `to` may be omitted.")
  @example("https://example.com/destination.swml.json")
  @example(CallSWMLDocumentExample)
  to_script?: string | TypeSpec.Record<unknown>;

  @doc("Caller ID displayed to the destination. E.164 for PSTN; short caller-id token or SIP URI for SIP/Verto.")
  @example("+1234567890")
  caller_id?: string;

  @doc("Fallback URL that returns SWML if the primary `url` fails.")
  @example(CallFallbackURLExample)
  fallback_url?: string;

  @doc("HTTP or HTTPS URL that receives [call state callbacks](/docs/apis/rest/webhooks/call-state-status-callback) for the states listed in `status_events`. A call that is never placed sends no callback; see `status_events`.")
  @example("https://example.com/status_callback")
  status_url?: url;

  @doc("""
    Call states that are delivered to `status_url` as [call state callbacks](/docs/apis/rest/webhooks/call-state-status-callback).
    Each value matches the `call_state` of the callback it selects.

    The `ended` callback is sent however the call ended, including when the destination was busy,
    didn't answer, or declined, and when you canceled a ringing call. Read its `end_reason` for the cause.

    A call that is never placed sends no callback at all, whatever you list here. That covers a
    call whose status becomes `failed`, and a call you cancel or complete with the `update` command
    while it is still `queued`.
    """)
  @example(#["answered", "ended"])
  status_events?: (
    | "created"
    | "ringing"
    | "answered"
    | "ending"
    | "ended")[] = #["ended"];

  @doc("HTTP method used when requesting the `url`. Defaults to `POST`.")
  @example("POST")
  url_method?: "GET" | "POST" = "POST";

  @doc("Codecs to offer on the outbound call. May be provided as an array of enum values or a comma-separated string of the same values. If the `to` value is a SIP URI containing `codecs=...`, those take precedence.")
  @example(#[
    OutboundCallCodec.OPUS,
    OutboundCallCodec.G729,
    OutboundCallCodec.VP8,
    OutboundCallCodec.PCMA
  ])
  codecs?: OutboundCallCodec[] | string;

  @doc("""
    Transport for SIP signaling to the destination. Only valid when `to` is a SIP URI (`sip:` or `sips:`) for a host outside SignalWire; for any other destination the request returns 422.
    
    Setting `transport` has the same effect as adding `;transport=` to the `to` URI. If `to` already sets a transport, either with `;transport=` or by being a `sips:` URI (which means `tls`), the two must match or the request returns 422. When neither sets one, SignalWire chooses the transport from the destination's DNS records (NAPTR, then SRV) and falls back to `udp`.
    
    The transport also decides media encryption. With `udp` or `tcp`, media is sent as unencrypted RTP. With `tls`, or with no transport set, SignalWire offers SRTP and accepts RTP if the destination declines it.
    """)
  @example("tls")
  transport?: "udp" | "tcp" | "tls";

  @doc("""
    Custom SIP headers to add to the outbound call's INVITE, for example to carry routing or tracing metadata to the destination. At most 20 headers.

    If any header breaks the rules for `name` or `value`, or there are more than 20, the request returns 422.
    """)
  @example(#[#{ name: "X-Custom-Header", value: "custom-value" }])
  @maxItems(20)
  headers?: CallSipHeader[];

  @doc("Ring timeout in seconds. Must be between 1 and 600.")
  @example(30)
  @minValue(1)
  @maxValue(600)
  timeout?: int32;

  @doc("Maximum per-minute price (in dollars). If the computed billing route exceeds this value, the call is rejected.")
  @example(0.05)
  @minValue(0)
  max_price_per_minute?: float64;

  @doc("DTMF digits to send after the call is answered, at most 98 characters. Allowed characters: `0-9`, `A-D`, `*`, `#`, and the pauses `w` (0.5 seconds), `W` (1 second), and `,` (0.5 seconds). SignalWire waits 0.5 seconds after answer before sending the first digit.")
  @example("1234#")
  @pattern("^[0-9A-Da-d*#wW,]{1,98}$")
  @maxLength(98)
  send_digits?: string;

  @doc("Preferred region(s) for routing the call. Must be drawn from the project's available regions. Accepts a single region or a priority-ordered array.")
  @example(#["us-east-1", "us-west-2"])
  region?: string | string[];

  @maxProperties(20)
  @doc("""
    Your own key/value string pairs to attach to the call. They become environment variables on the call's SWML document, where you can reference them as `\${envs.<key>}` — for example, to carry an order or case number through to your call logic. When SignalWire fetches your SWML document from a URL, the same pairs are also included in the `envs` object of that request.
    
    If a key here matches a variable you've already set at the account or project level, the value you pass on the request takes precedence — but only when the keys match exactly, including case. Keys are case-sensitive, so two keys that differ only in case are kept as separate variables.
    
    Each value must be a non-empty string of at most 1024 bytes. You can send at most 20 pairs. Each key must start with a letter or underscore and contain only letters, numbers, and underscores, and cannot begin with the reserved prefixes `signalwire_`, `sw_`, `rtc_`, or `internal_` (case-insensitive).
    """)
  @example(#{ id: "12345", case_number: "54321" })
  custom_variables?: TypeSpec.Record<string>;
}

@summary("dial (URL)")
@doc("`dial` parameters for a call whose handling SWML is fetched from `url`.")
model CallCreateParamsURL is CallCreateParamsBase {
  @doc("""
    The URL to handle the call. This parameter allows you to specify a webhook or different route in your code containing SWML instructions for handling the call.
    Either `url` or `swml` must be included for a new call.
    """)
  @example(CallSWMLURLExample)
  url: string;
}

@summary("dial (Inline SWML)")
@doc("`dial` parameters for a call whose handling SWML is provided inline in `swml`.")
model CallCreateParamsSWML is CallCreateParamsBase {
  @doc("Inline [Calling SWML document](/docs/swml/reference/calling) containing instructions for handling the call, as a JSON object or as a JSON or YAML string. Either `url` or `swml` must be included for a new call.")
  @example(CallSWMLDocumentExample)
  swml: string | TypeSpec.Record<unknown>;
}

@summary("update")
@doc("""
  Common `update` parameters: cancel or complete the call with `status`, or redirect it by
  supplying new SWML through the URL or inline form.
  """)
model CallUpdateParamsBase {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("""
    The Fallback URL to handle the call.
    This parameter allows you to specify a backup webhook or different route in your code containing SWML instructions for handling the call.
    """)
  @example(CallFallbackURLExample)
  fallback_url?: string;

  @doc("Either `canceled` (to cancel a not yet connected call) or `completed` (to end a call that is in progress).")
  @example("canceled")
  status?: "canceled" | "completed";

  @doc("A URL to receive call status update callbacks.")
  @example("https://example.com/status_callback")
  status_url?: url;
}

@summary("update (Status)")
@doc("`update` parameters that cancel or end the call with `status` alone, without new SWML.")
model CallUpdateParamsStatus {
  ...OmitProperties<CallUpdateParamsBase, "status">;

  @doc("Either `canceled` (to cancel a not yet connected call) or `completed` (to end a call that is in progress).")
  @example("completed")
  status: "canceled" | "completed";
}

@summary("update (Inline SWML)")
@doc("`update` parameters that redirect the call to SWML provided inline in `swml`.")
model CallUpdateParamsSWML is CallUpdateParamsBase {
  @doc("Inline [Calling SWML document](/docs/swml/reference/calling) containing the new instructions for handling the call, as a JSON object or as a JSON or YAML string.")
  @example(CallSWMLDocumentExample)
  swml: string | TypeSpec.Record<unknown>;
}

@summary("update (URL)")
@doc("`update` parameters that redirect the call to SWML fetched from `url`.")
model CallUpdateParamsURL is CallUpdateParamsBase {
  @doc("""
    The URL to handle the call. This parameter allows you to specify a webhook or different route in your code containing SWML instructions for handling the call.
    """)
  @example(CallSWMLURLExample)
  url: string;
}

/**
 * Update a call in progress — cancel, complete, or redirect the SWML flow.
 *
 * To cancel or end the call, send `status` on its own; no `url` or `swml` is needed.
 * To redirect the call, send `url` or `swml` with the new SWML.
 *
 * State-transition rules:
 * - `status: canceled` is only valid while the call is `queued`, `created`, or `ringing`.
 * - Canceling or completing a `queued` call stops it before it is placed: its status becomes
 *   `canceled` or `completed`, and no call state callback is sent. Canceling a `created` or
 *   `ringing` call, or completing a call that has been placed, hangs it up, and the call ends
 *   with status `ended`.
 * - Supplying `url` or `swml` (redirect) is only valid while the call is `answered`.
 * - A call whose status is `failed`, `canceled`, or `completed` cannot be updated.
 */
@summary("update")
model CallUpdateCurrentCallRequest {
  @doc(updateCommandDescription)
  @example("update")
  command: "update";

  @doc(paramsDescription)
  params: CallUpdateParamsAlias;
}

// ============================================
// Disconnect Command
// ============================================

@summary("calling.disconnect")
@doc("""
  Disconnects the peer leg of a connected call — for example, one joined by the SWML
  `connect` method — while keeping this call leg active. The call must currently be connected.
  Otherwise, the HTTP response is still `200`; the command failure is recorded asynchronously
  in the [call event log](/docs/apis/rest/voice-logs/list-voice-log-events) with error code `409`,
  rather than delivered to a status webhook. To end the call itself, use `calling.end`.
  """)
model CallDisconnectRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.disconnect` command is used to disconnect a call leg.")
  @example("calling.disconnect")
  command: "calling.disconnect";

  @doc(paramsDescription)
  params: {};
}

// ============================================
// Play Commands
// ============================================

@doc("The type of media to play.")
enum PlayMediaType {
  @doc("Play an audio file from a URL.")
  audio,

  @doc("Play text-to-speech.")
  tts,

  @doc("Play silence for a specified duration.")
  silence,

  @doc("Play a ringtone by country code.")
  ringtone,
}

@doc("The direction of audio playback relative to the call participants.")
enum PlayDirection {
  @doc("Play audio only to the caller (listen direction).")
  listen,

  @doc("Play audio only to the called party (speak direction).")
  speak,

  @doc("Play audio to both parties.")
  both,
}

@doc("Text-to-speech voice gender.")
enum TtsGender {
  male,
  female,
}

@doc("Ringtone name. Two-letter country code selects a country-specific ringtone cadence.")
enum PlayRingtoneName {
  au,
  be,
  ca,
  cn,
  cy,
  cz,
  de,
  dk,
  dz,
  eg,
  es,
  fi,
  fr,
  hu,
  il,
  in,
  jp,
  ko,
  pk,
  pl,
  ro,
  rs,
  ru,
  sa,
  tr,
  uk,
  us,
  at,
  bg,
  br,
  ch,
  cl,
  ee,
  gr,
  it,
  lt,
  mx,
  my,
  nl,
  no,
  nz,
  ph,
  pt,
  se,
  sg,
  th,
  za,
  tw,
  ve,
  bong,
}

@doc("Audio file playback parameters.")
model PlayAudioParams {
  @doc("HTTP or HTTPS URL of the audio file to play.")
  @example("https://example.com/audio.mp3")
  url: url;
}

@doc("Text-to-speech playback parameters.")
model PlayTtsParams {
  @doc("The text to speak.")
  @example("Hello from SignalWire.")
  text: string;

  @doc("BCP-47 language tag. Falls back to the request-level `language`, then `en-US`.")
  @example("en-US")
  language?: string;

  @doc("Voice gender. Falls back to the request-level `gender`, then `female`.")
  @example(TtsGender.female)
  gender?: TtsGender;

  @doc("Specific voice name (provider-dependent, no special characters except `.` and `-`). Falls back to the request-level `voice`, then to `gender`.")
  @example("en-US-Wavenet-C")
  voice?: string;
}

@doc("Silence playback parameters.")
model PlaySilenceParams {
  @doc("Duration of silence in seconds (must be positive).")
  @example(2.0)
  duration: float64;
}

@doc("Ringtone playback parameters.")
model PlayRingtoneParams {
  @doc("Country code identifying the ringtone cadence.")
  @example(PlayRingtoneName.us)
  name: PlayRingtoneName;

  @doc("Maximum ringtone duration in seconds. If omitted, the ringtone plays until stopped.")
  @example(10.0)
  duration?: float64;
}

@doc("Play an audio file from a URL.")
@summary("audio")
model PlayAudioItem {
  @doc("The type of media to play.")
  @example(PlayMediaType.audio)
  type: PlayMediaType.audio;

  @doc("Audio playback parameters.")
  @example(#{ url: "https://example.com/audio.mp3" })
  params: PlayAudioParams;
}

@doc("Play text-to-speech. Per-item `language`/`voice`/`gender` override the request-level fallbacks.")
@summary("tts")
model PlayTtsItem {
  @doc("The type of media to play.")
  @example(PlayMediaType.tts)
  type: PlayMediaType.tts;

  @doc("TTS parameters.")
  @example(#{
    text: "Hello from SignalWire.",
    language: "en-US",
    gender: TtsGender.female,
  })
  params: PlayTtsParams;
}

@doc("Play silence for a fixed duration.")
@summary("silence")
model PlaySilenceItem {
  @doc("The type of media to play.")
  @example(PlayMediaType.silence)
  type: PlayMediaType.silence;

  @doc("Silence parameters.")
  @example(#{ duration: 2.0 })
  params: PlaySilenceParams;
}

@doc("Play a country-coded ringtone cadence.")
@summary("ringtone")
model PlayRingtoneItem {
  @doc("The type of media to play.")
  @example(PlayMediaType.ringtone)
  type: PlayMediaType.ringtone;

  @doc("Ringtone parameters.")
  @example(#{ name: PlayRingtoneName.us, duration: 10.0 })
  params: PlayRingtoneParams;
}

// Discriminated unions rather than `@discriminator` on a base model (here and for
// DetectConfig and TapDevice): with the inheritance form, the variant first reached
// from the property was dropped from the emitted discriminator mapping.
@doc("A media item to play on the call. The shape of `params` is determined by `type`.")
@discriminated(#{ discriminatorPropertyName: "type", envelope: "none" })
union PlayMediaItem {
  audio: PlayAudioItem,
  tts: PlayTtsItem,
  silence: PlaySilenceItem,
  ringtone: PlayRingtoneItem,
}

/**
 * Play media (audio files, text-to-speech, silence, or ringtones) on an active call.
 *
 * The HTTP response confirms the command was accepted. Playback lifecycle
 * is delivered asynchronously via the `status_url` webhook, with payloads
 * of the form `{control_id, call_id, node_id, state}` where `state` is one
 * of `playing`, `paused`, `finished`, or `error`.
 */
@summary("calling.play")
model CallPlayRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.play` command is used to play media on an active call.")
  @example("calling.play")
  command: "calling.play";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this play operation, used to control it later. Must be unique per active play on this call.")
    @example("play-control-1")
    control_id: string;

    @doc("Ordered list of media items to play. Items play sequentially.")
    @example(#[
      #{
        type: PlayMediaType.audio,
        params: #{ url: "https://example.com/audio.mp3" },
      }
    ])
    play: PlayMediaItem[];

    @doc("Volume adjustment in dB. Must be between -40 and 40.")
    @example(0)
    @minValue(-40)
    @maxValue(40)
    volume?: float64 = 0;

    @doc("The direction of audio playback relative to the call participants.")
    @example(PlayDirection.listen)
    direction?: PlayDirection = PlayDirection.listen;

    @doc("Number of times the full `play` sequence is repeated. `0` loops forever; `N > 0` plays a total of N times.")
    @example(1)
    @minValue(0)
    loop?: int32 = 1;

    @doc("Default BCP-47 language tag applied to any TTS item that does not set its own `language`.")
    @example("en-US")
    language?: string = "en-US";

    @doc("Default voice applied to any TTS item that does not set its own `voice`. Defaults to the request-level `gender` when unset.")
    @example("en-US-Wavenet-C")
    voice?: string;

    @doc("Default voice gender applied to any TTS item that does not set its own `gender`.")
    @example(TtsGender.female)
    gender?: TtsGender = TtsGender.female;

    @doc("HTTP or HTTPS URL that receives [play status callbacks](/docs/apis/rest/webhooks/play-status-callback) as playback changes state (`playing`, `paused`, `finished`, `error`).")
    @example("https://example.com/status_callback")
    status_url?: url;
  };
}

@summary("calling.play.pause")
@doc("""
  Pauses playback started by `calling.play`, addressed by its `control_id`.
  Resume it with `calling.play.resume`.
  """)
model CallPlayPauseRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.play.pause` command pauses an active play operation.")
  @example("calling.play.pause")
  command: "calling.play.pause";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the play operation to pause.")
    @example("play-control-1")
    control_id: string;
  };
}

@summary("calling.play.resume")
@doc("Resumes playback previously paused with `calling.play.pause`, addressed by its `control_id`.")
model CallPlayResumeRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.play.resume` command resumes a paused play operation.")
  @example("calling.play.resume")
  command: "calling.play.resume";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the play operation to resume.")
    @example("play-control-1")
    control_id: string;
  };
}

@summary("calling.play.stop")
@doc("""
  Stops playback started by `calling.play`, addressed by its `control_id`. A `finished`
  state is delivered to the play operation's `status_url` webhook.
  """)
model CallPlayStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.play.stop` command stops an active play operation.")
  @example("calling.play.stop")
  command: "calling.play.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the play operation to stop.")
    @example("play-control-1")
    control_id: string;
  };
}

@summary("calling.play.volume")
@doc("Adjusts the volume of an active play operation, in dB, addressed by its `control_id`.")
model CallPlayVolumeRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.play.volume` command adjusts the volume of an active play operation.")
  @example("calling.play.volume")
  command: "calling.play.volume";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the play operation to adjust.")
    @example("play-control-1")
    control_id: string;

    @doc("Volume adjustment in dB. Must be between -40 and 40.")
    @example(5)
    @minValue(-40)
    @maxValue(40)
    volume: float64;
  };
}

// ============================================
// Record Commands
// ============================================

@doc("Audio recording parameters.")
model RecordAudioParams {
  @doc("Whether to play a beep before recording starts.")
  @example(false)
  beep?: boolean = false;

  @doc("The audio format for the recording.")
  @example("mp3")
  format?: "mp3" | "wav" | "mp4" = "mp3";

  @doc("Whether to record in stereo (separate channels for each direction).")
  @example(false)
  stereo?: boolean = false;

  @doc("The direction of audio to record.")
  @example(PlayDirection.speak)
  direction?: PlayDirection = PlayDirection.speak;

  @doc("Maximum time in seconds to wait for initial speech before stopping.")
  @example(5)
  @minValue(0)
  initial_timeout?: float64 = 4.0;

  @doc("Time in seconds of silence after speech to stop recording.")
  @example(3)
  @minValue(0)
  end_silence_timeout?: float64 = 0.5;

  @doc("Maximum recording duration in seconds. Set to `0` for no limit.")
  @example(0)
  @minValue(0)
  max_length?: int32 = 0;

  @doc("DTMF digits that terminate the recording when pressed. Accepts `0-9`, `A-D` (case insensitive), `*`, and `#`.")
  @example("#")
  terminators?: string = "#";

  @doc("Input sensitivity for voice detection (0.0-100.0).")
  @example(50)
  @minValue(0)
  @maxValue(100)
  input_sensitivity?: float64 = 44.0;
}

@doc("Recording configuration wrapper. Currently only audio recording is supported.")
model RecordParams {
  @doc("Audio recording configuration parameters.")
  @example(#{ format: "mp3", direction: PlayDirection.speak, stereo: false })
  audio: RecordAudioParams;
}

@summary("calling.record")
@doc("""
  Starts recording an active call. The HTTP response returns the call leg — the recording URL
  is not included. Recording runs asynchronously; provide `status_url` to receive a webhook when
  the recording finishes (with the final URL), or query the call's events endpoint.
  """)
model CallRecordRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.record` command starts recording an active call.")
  @example("calling.record")
  command: "calling.record";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this record operation, used to control it later. Must be unique among active recordings on the call.")
    @example("record-control-1")
    control_id: string;

    @doc("Recording configuration. Wraps the media-type-specific parameters (currently only `audio`).")
    @example(#{
      audio: #{ format: "mp3", direction: PlayDirection.speak, stereo: false },
    })
    record: RecordParams;

    @doc("Webhook URL that receives [record status callbacks](/docs/apis/rest/webhooks/record-status-callback) — including a `finished` event that contains the final recording URL. Must begin with `http://` or `https://`.")
    @example("https://example.com/status_callback")
    status_url?: url;
  };
}

@summary("calling.record.pause")
@doc("""
  Pauses an active recording, addressed by its `control_id`. `behavior` selects whether the
  paused span is omitted from the file or kept as silence. Resume with `calling.record.resume`.
  """)
model CallRecordPauseRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.record.pause` command pauses an active recording.")
  @example("calling.record.pause")
  command: "calling.record.pause";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the recording to pause.")
    @example("record-control-1")
    control_id: string;

    @doc("How the paused audio is handled. `skip` omits paused audio from the output file; `silence` replaces it with silence, preserving timing.")
    @example("skip")
    behavior?: "skip" | "silence" = "skip";
  };
}

@summary("calling.record.resume")
@doc("Resumes a recording previously paused with `calling.record.pause`, addressed by its `control_id`.")
model CallRecordResumeRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.record.resume` command resumes a paused recording.")
  @example("calling.record.resume")
  command: "calling.record.resume";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the recording to resume.")
    @example("record-control-1")
    control_id: string;
  };
}

@summary("calling.record.stop")
@doc("""
  Stops an active recording, addressed by its `control_id`. The finished recording's URL is
  delivered to the record operation's `status_url` webhook.
  """)
model CallRecordStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.record.stop` command stops an active recording.")
  @example("calling.record.stop")
  command: "calling.record.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the recording to stop.")
    @example("record-control-1")
    control_id: string;
  };
}

// ============================================
// Collect Commands
// ============================================

@doc("Speech recognition engine for `calling.collect`. Note: values are case-sensitive.")
enum CollectSpeechEngine {
  Google: "Google",
  `Google.V2`: "Google.V2",
  Deepgram: "Deepgram",
}

@doc("Parameters for collecting DTMF digit input.")
model CollectDigitsParams {
  @doc("Maximum number of digits to collect. Must be positive.")
  @example(4)
  max: int32;

  @doc("DTMF digits that terminate input when pressed. Allowed: `0-9`, `A-D` (case insensitive), `*`, `#`. Empty string disables terminators.")
  @example("#")
  terminators?: string;

  @doc("Time in seconds to wait between digit presses. Must be positive. Defaults to the server-configured digit timeout when omitted.")
  @example(5)
  digit_timeout?: float64;
}

@doc("Parameters for collecting speech input.")
model CollectSpeechParams {
  @doc("Time in seconds of silence after speech to consider input complete. Must be positive.")
  @example(3)
  end_silence_timeout?: float64;

  @doc("Maximum time in seconds to wait for speech input. Must be positive.")
  @example(30)
  speech_timeout?: float64;

  @doc("Speech recognition language. Accepts a BCP-47 tag (e.g. `en-US`) or an `engine:tag` override (e.g. `Deepgram:en-US`) to pick a specific engine. Defaults to the server-configured ASR language when omitted.")
  @example("en-US")
  language?: string;

  @doc("Array of words or phrases to bias the speech recognition.")
  @example(#["yes", "no", "maybe"])
  hints?: string[];

  @doc("Provider-specific ASR model name (e.g. Deepgram `nova-3`). Freeform string; validation is performed by the selected engine.")
  @example("nova-3")
  `model`?: string;

  @doc("Speech recognition engine to use.")
  @example(CollectSpeechEngine.Deepgram)
  engine?: CollectSpeechEngine;
}

/**
 * Collect user input (DTMF digits, speech, or both) on an active call.
 *
 * At least one of `digits` or `speech` must be provided. Results are delivered asynchronously via the `status_url`
 * webhook. Digit events have the shape `{control_id, call_id, node_id, result: {type:"digit", params: {digits, terminator}}}`
 * and speech events `{..., result: {type:"speech", params: {text, confidence}}}`.
 *
 * When `start_input_timers` is `false`, the `initial_timeout` clock does not
 * start until you send `calling.collect.start_input_timers` for the same
 * `control_id`.
 */
@summary("calling.collect")
model CallCollectRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.collect` command collects user input (digits or speech) during a call.")
  @example("calling.collect")
  command: "calling.collect";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this collect operation, used to control it later. Must be unique per active collect on this call.")
    @example("collect-control-1")
    control_id: string;

    @doc("Maximum time in seconds to wait for initial input. Must be positive. Defaults to the server-configured no-input timeout when omitted.")
    @example(5)
    initial_timeout?: float64;

    @doc("Configuration for collecting DTMF digit input. Provide `digits`, `speech`, or both.")
    @example(#{ max: 4, terminators: "#" })
    digits?: CollectDigitsParams;

    @doc("Configuration for collecting speech input. Provide `digits`, `speech`, or both.")
    @example(#{ end_silence_timeout: 3, language: "en-US" })
    speech?: CollectSpeechParams;

    @doc("If `true`, the collect restarts after each result until `calling.collect.stop` is called. Continuous events include a `state` field indicating collect state.")
    @example(false)
    continuous?: boolean = false;

    @doc("If `true`, partial results are delivered as they are recognized, and events include a `final` field (`false` for partial, `true` for final).")
    @example(false)
    partial_results?: boolean = false;

    @doc("If `true`, a `start_of_input` webhook event is fired when input is first detected.")
    @example(false)
    send_start_of_input?: boolean = false;

    @doc("If `false`, the initial-timeout clock does not start until `calling.collect.start_input_timers` is called for this `control_id`.")
    @example(false)
    start_input_timers?: boolean = false;

    @doc("HTTP or HTTPS URL that receives [collect status callbacks](/docs/apis/rest/webhooks/collect-status-callback) with each result.")
    @example("https://example.com/collect_callback")
    status_url?: url;
  };
}

@summary("calling.collect.stop")
@doc("""
  Stops an active collect operation, addressed by its `control_id` — including a
  `continuous` collect, which otherwise restarts after each result.
  """)
model CallCollectStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.collect.stop` command stops an active collect operation.")
  @example("calling.collect.stop")
  command: "calling.collect.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the collect operation to stop.")
    @example("collect-control-1")
    control_id: string;
  };
}

@summary("calling.collect.start_input_timers")
@doc("""
  Starts the initial-timeout clock for a collect that was started with
  `start_input_timers: false` — for example, once a prompt has finished playing and the
  caller should now respond.
  """)
model CallCollectStartInputTimersRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.collect.start_input_timers` command starts input timers for an active collect operation.")
  @example("calling.collect.start_input_timers")
  command: "calling.collect.start_input_timers";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the collect operation to start input timers for.")
    @example("collect-control-1")
    control_id: string;
  };
}

// ============================================
// Detect Commands
// ============================================

@doc("The type of detection to perform.")
enum DetectType {
  @doc("Detect answering machines vs. humans.")
  machine,

  @doc("Detect fax tones.")
  fax,

  @doc("Detect DTMF digits.")
  digit,
}

@doc("Answering-machine detection parameters. Applies only when `detect.type` is `machine`.")
model DetectMachineParams {
  @doc("Maximum time in seconds to wait for initial speech/voice.")
  @example(4.5)
  initial_timeout?: float64 = 4.5;

  @doc("Time in seconds of silence after voice ends to finalize the result.")
  @example(1.0)
  end_silence_timeout?: float64 = 1.0;

  @doc("Time in seconds to wait for the machine greeting to be ready. Defaults to `end_silence_timeout`.")
  @example(1.0)
  machine_ready_timeout?: float64;

  @doc("Voice duration threshold in seconds distinguishing machine from human.")
  @example(1.25)
  machine_voice_threshold?: float64 = 1.25;

  @doc("Word-count threshold distinguishing machine greetings from human speech.")
  @example(6)
  machine_words_threshold?: int32 = 6;

  @doc("If `true`, detect the caller interrupting during the machine greeting playback.")
  @example(false)
  detect_interruptions?: boolean = false;

  @doc("If `true`, detect when a machine message has finished.")
  @example(true)
  detect_message_end?: boolean = true;
}

@doc("Fax tone to detect.")
enum DetectFaxTone {
  CNG: "CNG",
  CED: "CED",
  cng: "cng",
  ced: "ced",
}

@doc("Fax-tone detection parameters. Applies only when `detect.type` is `fax`.")
model DetectFaxParams {
  @doc("The fax tone to detect. Omitted means either tone matches.")
  @example(DetectFaxTone.CNG)
  tone?: DetectFaxTone;
}

@doc("DTMF-digit detection parameters. Applies only when `detect.type` is `digit`.")
model DetectDigitParams {
  @doc("Set of DTMF digits to match. Allowed: `0-9`, `A-D` (case insensitive), `*`, `#`. Empty string matches any digit.")
  @example("0123456789#*")
  digits?: string;
}

@doc("Answering-machine detection configuration.")
model DetectMachineConfig {
  @doc("The type of detection to perform.")
  @example(DetectType.machine)
  type: DetectType.machine;

  @doc("Machine-detection parameters.")
  @example(#{ initial_timeout: 4.5, end_silence_timeout: 1.0 })
  params?: DetectMachineParams;
}

@doc("Fax-tone detection configuration.")
model DetectFaxConfig {
  @doc("The type of detection to perform.")
  @example(DetectType.fax)
  type: DetectType.fax;

  @doc("Fax-detection parameters.")
  @example(#{ tone: DetectFaxTone.CNG })
  params?: DetectFaxParams;
}

@doc("DTMF-digit detection configuration.")
model DetectDigitConfig {
  @doc("The type of detection to perform.")
  @example(DetectType.digit)
  type: DetectType.digit;

  @doc("Digit-detection parameters.")
  @example(#{ digits: "0123456789#*" })
  params?: DetectDigitParams;
}

@doc("Detection configuration. The shape of `params` depends on `type`.")
@discriminated(#{ discriminatorPropertyName: "type", envelope: "none" })
union DetectConfig {
  machine: DetectMachineConfig,
  fax: DetectFaxConfig,
  digit: DetectDigitConfig,
}

/**
 * Start detection (answering machine, fax tone, or DTMF digits) on an active call.
 *
 * Detection runs asynchronously up to `timeout` seconds. Results are delivered
 * via the `status_url` webhook.
 */
@summary("calling.detect")
model CallDetectRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.detect` command starts detection (machine, fax, or digit) on an active call.")
  @example("calling.detect")
  command: "calling.detect";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this detect operation, used to control it later. Must be unique per active detect on this call.")
    @example("detect-control-1")
    control_id: string;

    @doc("Detection configuration specifying what to detect.")
    @example(#{ type: DetectType.machine })
    detect: DetectConfig;

    @doc("Maximum time in seconds the detection may run before timing out.")
    @example(30)
    @minValue(0)
    timeout?: float64 = 30;

    @doc("HTTP or HTTPS URL that receives [detect status callbacks](/docs/apis/rest/webhooks/detect-status-callback) with each detection result.")
    @example("https://example.com/detect_callback")
    status_url?: url;
  };
}

@summary("calling.detect.stop")
@doc("Stops an active detect operation before its `timeout` elapses, addressed by its `control_id`.")
model CallDetectStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.detect.stop` command stops an active detection operation.")
  @example("calling.detect.stop")
  command: "calling.detect.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the detect operation to stop.")
    @example("detect-control-1")
    control_id: string;
  };
}

// ============================================
// Tap Commands
// ============================================

@doc("Tap configuration — specifies what audio to capture.")
model TapConfig {
  @doc("Currently only `audio` is supported.")
  @example("audio")
  type: "audio";

  @doc("Audio tap parameters.")
  @example(#{ direction: PlayDirection.both })
  params: {
    @doc("The direction of audio to tap.")
    @example(PlayDirection.both)
    direction: PlayDirection;
  };
}

@doc("RTP tap target parameters.")
model TapRtpParams {
  @doc("Public IPv4 address of the RTP target. Private/reserved ranges are rejected.")
  @example("198.51.100.42")
  addr: string;

  @doc("UDP port of the RTP target (1-65535).")
  @example(5060)
  @minValue(1)
  @maxValue(65535)
  port: int32;

  @doc("Audio codec to request. Defaults to the call's negotiated codec.")
  @example(TapCodec.PCMU)
  codec?: TapCodec;

  @doc("Packetization time in milliseconds. Defaults to the call's negotiated ptime.")
  @example(TapPtime.`20`)
  ptime?: TapPtime;
}

@doc("WebSocket tap target parameters.")
model TapWsParams {
  @doc("WebSocket URI of the tap target. Must start with `ws://` or `wss://`.")
  @example("wss://example.com/tap")
  uri: string;

  @doc("Audio codec to request. Defaults to the call's negotiated codec.")
  @example(TapCodec.PCMU)
  codec?: TapCodec;
}

@doc("RTP tap device configuration.")
model TapDeviceRtp {
  @doc("The type of tap device.")
  @example(TapDeviceType.rtp)
  type: TapDeviceType.rtp;

  @doc("RTP connection parameters.")
  @example(#{ addr: "198.51.100.42", port: 5060 })
  params: TapRtpParams;
}

@doc("WebSocket tap device configuration.")
model TapDeviceWs {
  @doc("The type of tap device.")
  @example(TapDeviceType.ws)
  type: TapDeviceType.ws;

  @doc("WebSocket connection parameters.")
  @example(#{ uri: "wss://example.com/tap" })
  params: TapWsParams;
}

@doc("Tap device configuration — specifies where to stream captured audio. The shape of `params` is determined by `type`.")
@discriminated(#{ discriminatorPropertyName: "type", envelope: "none" })
union TapDevice {
  rtp: TapDeviceRtp,
  ws: TapDeviceWs,
}

/**
 * Capture audio from an active call and stream it to an external destination.
 *
 * Audio is streamed via RTP (to a public IP/port) or WebSocket (to a `ws://`/`wss://` URI).
 * Stop the tap with `calling.tap.stop` using the same `control_id`.
 */
@summary("calling.tap")
model CallTapRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.tap` command starts tapping (capturing audio) on an active call.")
  @example("calling.tap")
  command: "calling.tap";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this tap operation, used to control it later. Must be unique per active tap on this call.")
    @example("tap-control-1")
    control_id: string;

    @doc("Tap configuration specifying what audio to capture.")
    @example(#{ type: "audio", params: #{ direction: PlayDirection.both } })
    tap: TapConfig;

    @doc("Device configuration specifying where to stream captured audio.")
    @example(#{
      type: TapDeviceType.rtp,
      params: #{ addr: "198.51.100.42", port: 5060 },
    })
    device: TapDevice;

    @doc("HTTP or HTTPS URL that receives [tap status callbacks](/docs/apis/rest/webhooks/tap-status-callback) when the tap starts and ends.")
    @example("https://example.com/tap_callback")
    status_url?: url;
  };
}

@summary("calling.tap.stop")
@doc("""
  Stops an active tap, addressed by its `control_id`, ending delivery of the call's audio to
  the external RTP or WebSocket destination.
  """)
model CallTapStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.tap.stop` command stops an active tap operation.")
  @example("calling.tap.stop")
  command: "calling.tap.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the tap operation to stop.")
    @example("tap-control-1")
    control_id: string;
  };
}

// ============================================
// Transcribe Commands
// ============================================

/**
 * Transcribe the entire call in the background.
 *
 * The transcription covers the whole call and completes when the call ends. For real-time
 * transcription, use `calling.live_transcribe`. Only one transcription can be active on a call
 * at a time. Stop it with `calling.transcribe.stop` using the same `control_id` before starting
 * another.
 */
@summary("calling.transcribe")
model CallTranscribeRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.transcribe` command starts transcribing an active call in the background.")
  @example("calling.transcribe")
  command: "calling.transcribe";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this transcription operation, used to control it later.")
    @example("transcribe-control-1")
    control_id: string;

    @doc("An HTTP or HTTPS URL that receives [transcribe state callbacks](/docs/apis/rest/webhooks/transcribe-state-callback) as the transcription starts and finishes, and the [transcript status callback](/docs/apis/rest/webhooks/transcribe-status-callback) when the transcript is ready.")
    @example("https://example.com/transcribe-status")
    status_url?: url;
  };
}

@summary("calling.transcribe.stop")
@doc("""
  Stops the background transcription started by `calling.transcribe`, addressed by its
  `control_id`, without waiting for the call to end.
  """)
model CallTranscribeStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.transcribe.stop` command stops an active transcription operation.")
  @example("calling.transcribe.stop")
  command: "calling.transcribe.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the transcription operation to stop.")
    @example("transcribe-control-1")
    control_id: string;
  };
}

// ============================================
// Stream Commands
// ============================================

@doc("The audio track to stream.")
enum StreamTrack {
  @doc("Stream the inbound (caller) audio track.")
  inbound_track,

  @doc("Stream the outbound (called party) audio track.")
  outbound_track,

  @doc("Stream both audio tracks.")
  both_tracks,
}

@doc("HTTP method used when invoking the `status_url` webhook.")
enum StreamStatusUrlMethod {
  GET,
  POST,
}

/**
 * Stream call audio to an external WebSocket endpoint.
 *
 * Audio is sent to a `wss://` URL; `custom_parameters` pass through to the
 * endpoint as connection metadata. Stream lifecycle webhooks are delivered to
 * `status_url` (default method `POST`). Stop the stream with
 * `calling.stream.stop` using the same `control_id`.
 */
@summary("calling.stream")
model CallStreamRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.stream` command starts streaming call audio to a WebSocket endpoint.")
  @example("calling.stream")
  command: "calling.stream";

  @doc(paramsDescription)
  params: {
    @doc("Unique identifier for this stream operation, used to control it later. Must be unique per active stream on this call.")
    @example("stream-control-1")
    control_id: string;

    @doc("WebSocket URL to stream audio to. Must start with `wss://`. A plain `ws://` URL is rejected when the command runs on the call: the request still returns `200`, but the stream does not start.")
    @example("wss://example.com/stream")
    @format("uri")
    url: string;

    @doc("Optional human-readable name to identify the stream at the endpoint.")
    @example("customer-support-recording")
    name?: string;

    @doc("Audio codec to request. Freeform; endpoint-specific. Common values include `PCMU`, `PCMA`, `OPUS`.")
    @example("PCMU")
    codec?: string;

    @doc("The audio track to stream.")
    @example(StreamTrack.inbound_track)
    track?: StreamTrack = StreamTrack.inbound_track;

    @doc("Bearer token included as `Authorization: Bearer <token>` when establishing the WebSocket connection.")
    @example("my-secret-token")
    authorization_bearer_token?: string;

    @doc("Arbitrary JSON object passed through to the WebSocket endpoint as connection metadata.")
    @example(#{ session_id: "abc123" })
    custom_parameters?: TypeSpec.Record<unknown>;

    @doc("HTTP or HTTPS URL that receives [stream status callbacks](/docs/apis/rest/webhooks/stream-status-callback) when the stream starts and ends.")
    @example("https://example.com/stream_callback")
    status_url?: url;

    @doc("HTTP method used for the `status_url` webhook.")
    @example(StreamStatusUrlMethod.POST)
    status_url_method?: StreamStatusUrlMethod = StreamStatusUrlMethod.POST;
  };
}

@summary("calling.stream.stop")
@doc("""
  Stops an active audio stream, addressed by its `control_id`, closing delivery to the
  WebSocket endpoint. The call itself continues.
  """)
model CallStreamStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.stream.stop` command stops an active audio stream.")
  @example("calling.stream.stop")
  command: "calling.stream.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the stream operation to stop.")
    @example("stream-control-1")
    control_id: string;
  };
}

// ============================================
// Denoise Commands
// ============================================

/**
 * Enable noise reduction on an active call. Denoise is per-call (no
 * `control_id`); a call has at most one active denoise filter. Use
 * `calling.denoise.stop` to disable it.
 */
@summary("calling.denoise")
model CallDenoiseRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.denoise` command enables noise reduction on an active call.")
  @example("calling.denoise")
  command: "calling.denoise";

  @doc(paramsDescription)
  params: {};
}

@summary("calling.denoise.stop")
@doc("""
  Disables the noise-reduction filter enabled by `calling.denoise`. Takes no parameters;
  denoise is per-call, addressed by `id` alone.
  """)
model CallDenoiseStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.denoise.stop` command disables noise reduction on an active call.")
  @example("calling.denoise.stop")
  command: "calling.denoise.stop";

  @doc(paramsDescription)
  params: {};
}

// ============================================
// AI Stop Command
// ============================================

@summary("calling.ai.stop")
@doc("""
  Stops the AI agent running on the call. The call itself stays up — use it to take over
  with other call commands, or `calling.end` to hang up entirely.
  
  The command name is `calling.ai.stop`, with a dot, unlike the other AI commands such as
  `calling.ai_hold`. `calling.ai_stop` is not a supported command.
  """)
model CallAIStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai.stop` command stops an active AI session on the call.")
  @example("calling.ai.stop")
  command: "calling.ai.stop";

  @doc(paramsDescription)
  params: {
    @doc("Reserved field. The handler stops AI on the active session for this call; this value is currently ignored.")
    @example("ai-control-1")
    control_id?: string;
  };
}

// ============================================
// AI Sidecar Commands
// ============================================

// The AI Sidecar attaches a real-time AI observer to a live call. Sidecar methods are
// addressed by `id` (the call ID) alone — there is no `control_id`, since a call has at
// most one sidecar attached at a time. The full configuration field catalog and the
// webhook callback details live on the SWML ai_sidecar reference:
// /docs/swml/reference/calling/ai-sidecar

@summary("calling.ai_sidecar")
@doc("""
  Attaches a real-time AI observer (a sidecar) to an answered call. The sidecar listens to
  the conversation and streams advice to your application as webhook callbacks; it never
  speaks on the call. A call has at most one sidecar, addressed by `id` alone.
  """)
model CallAISidecarRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_sidecar` command attaches a real-time AI observer (a sidecar) to an answered call. The sidecar listens to the conversation and streams advice for the agent to your application as webhook callbacks; it never speaks on the call.")
  @example("calling.ai_sidecar")
  command: "calling.ai_sidecar";

  @doc("""
    The sidecar configuration. Identical to the SWML `ai_sidecar` instruction body — see the
    [SWML ai_sidecar reference](/docs/swml/reference/calling/ai-sidecar) for the full field catalog.
    When `action.summarize` is present, the request summarizes the conversation instead of starting a sidecar.
    """)
  params: AISidecarObject | AISidecarSummarizeRequest;
}

@summary("calling.ai_sidecar.poke")
@doc("""
  Sends a message to the attached sidecar and prompts it to respond right away, without
  waiting for the next customer turn.
  """)
model CallAISidecarPokeRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_sidecar.poke` command sends a message to the sidecar and prompts it to respond right away, without waiting for the next customer turn.")
  @example("calling.ai_sidecar.poke")
  command: "calling.ai_sidecar.poke";

  @doc(paramsDescription)
  params: {
    @doc("The message to send to the sidecar.")
    @example("The customer just mentioned a competitor — suggest a comparison.")
    text: string;
  };
}

@summary("calling.ai_sidecar.ask")
@doc("""
  Asks the attached sidecar a one-off question without affecting the live conversation.
  The HTTP response returns the call object and does not include an `ask_id`. If the sidecar was
  started with a callback `url`, the first callback for the request is `ask_request`, which carries
  the generated `ask_id`. The later `ask_answer` callback and any `request`, `thought`, `tool_call`,
  or `tool_result` callbacks triggered by the ask repeat that ID.
  """)
model CallAISidecarAskRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_sidecar.ask` command asks the sidecar a one-off question without affecting the live conversation. The REST response does not include an `ask_id`; when a callback `url` is configured, the `ask_request` callback supplies it and later callbacks for that ask repeat it.")
  @example("calling.ai_sidecar.ask")
  command: "calling.ai_sidecar.ask";

  @doc(paramsDescription)
  params: {
    @doc("The question for the sidecar to answer.")
    @example("What objections has the customer raised so far?")
    text: string;
  };
}

@summary("calling.ai_sidecar.stop")
@doc("Stops and detaches the AI sidecar from the call. The call and its conversation continue.")
model CallAISidecarStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_sidecar.stop` command stops and detaches the AI sidecar from the call.")
  @example("calling.ai_sidecar.stop")
  command: "calling.ai_sidecar.stop";

  @doc("The `calling.ai_sidecar.stop` command takes no parameters — the sidecar is addressed by `id` (the call ID) alone.")
  params: {};
}

@summary("calling.ai_sidecar.status")
@doc("""
  Requests an internal snapshot of the attached sidecar's activity counters. The HTTP response
  returns the call object and does not expose the requested snapshot. If the sidecar was started
  with a callback `url`, its `final` callback provides end-of-session totals such as tool calls,
  insights, and token usage; see the [SWML `ai_sidecar` callback types](/docs/swml/reference/calling/ai-sidecar#callback-types).
  """)
model CallAISidecarStatusRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.ai_sidecar.status` command requests a snapshot of the sidecar's activity counters.")
  @example("calling.ai_sidecar.status")
  command: "calling.ai_sidecar.status";

  @doc("The `calling.ai_sidecar.status` command takes no parameters — the sidecar is addressed by `id` (the call ID) alone.")
  params: {};
}

// ============================================
// Fax Stop Commands
// ============================================

@summary("calling.send_fax.stop")
@doc("Stops an in-progress fax send on the call, addressed by its `control_id`.")
model CallSendFaxStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.send_fax.stop` command stops an active fax send operation.")
  @example("calling.send_fax.stop")
  command: "calling.send_fax.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the fax send operation to stop.")
    @example("fax-send-control-1")
    control_id: string;
  };
}

@summary("calling.receive_fax.stop")
@doc("Stops an in-progress fax receive on the call, addressed by its `control_id`.")
model CallReceiveFaxStopRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.receive_fax.stop` command stops an active fax receive operation.")
  @example("calling.receive_fax.stop")
  command: "calling.receive_fax.stop";

  @doc(paramsDescription)
  params: {
    @doc("The control ID of the fax receive operation to stop.")
    @example("fax-receive-control-1")
    control_id: string;
  };
}

// ============================================
// Refer (SIP) Command
// ============================================

@doc("SIP REFER device parameters.")
model ReferSipParams {
  @doc("SIP URI to refer the call to (must start with `sip:`).")
  @example("sip:destination@example.com")
  to: string;

  @doc("Optional SIP From URI (must start with `sip:` when provided).")
  @example("sip:operator@example.com")
  from?: string;

  @doc("Optional SIP authentication username.")
  @example("user")
  username?: string;

  @doc("Optional SIP authentication password.")
  @example("password")
  password?: string;
}

@doc("Device configuration for SIP REFER.")
model ReferDevice {
  @doc("The device type. Currently only 'sip' is supported.")
  @example("sip")
  type: "sip";

  @doc("SIP REFER parameters.")
  @example(#{ to: "sip:destination@example.com" })
  params: ReferSipParams;
}

@summary("calling.refer")
@doc("""
  Sends a SIP REFER on the call, asking the remote SIP endpoint to take the call to a new
  SIP destination. Available only on SIP calls, with one REFER in progress at a time;
  refer lifecycle events are delivered to `status_url`.
  """)
model CallReferRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.refer` command performs a SIP REFER on an active call.")
  @example("calling.refer")
  command: "calling.refer";

  @doc(paramsDescription)
  params: {
    @doc("The SIP device to refer the call to.")
    @example(#{ type: "sip", params: #{ to: "sip:destination@example.com" } })
    device: ReferDevice;

    @doc("HTTP or HTTPS URL that receives refer lifecycle webhooks.")
    @example("https://example.com/status_callback")
    status_url?: url;
  };
}

// ============================================
// Transfer and User Event Commands
// ============================================

@summary("calling.transfer")
@doc("""
  Transfers the call to a new destination. Whatever the call is doing stops immediately and
  the destination's SWML takes over; the call keeps the same `id`, and further commands can
  still be sent while it remains active.
  """)
model CallTransferRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.transfer` command is used to transfer an active call to a new destination.")
  @example("calling.transfer")
  command: "calling.transfer";

  @doc(paramsDescription)
  params: {
    @doc("The destination to transfer the call to: a SWML URL or an inline [Calling SWML document](/docs/swml/reference/calling). To send the caller to a phone number or SIP endpoint, transfer to a document that uses `connect`.")
    @example("https://example.com/swml")
    @example(CallSWMLDocumentExample)
    dest: string | TypeSpec.Record<unknown>;
  };
}

@summary("calling.user_event")
@doc("""
  Fires a custom JSON event on the call, delivered to the connected client — for example, a
  Browser SDK client on the call. Use it to trigger client-side behavior; the client-side
  contract matches the [SWML user_event method](/docs/swml/reference/calling/user-event).
  """)
model CallUserEventRequest {
  @doc(uuidDescription)
  @example(CallIdExample)
  id: uuid;

  @doc("The `calling.user_event` command is used to fire a custom user event on the call.")
  @example("calling.user_event")
  command: "calling.user_event";

  @doc(paramsDescription)
  params: {
    @doc("Arbitrary JSON event data to fire on the call.")
    @example(#{ action: "custom_action", data: "example" })
    event: TypeSpec.Record<unknown>;
  };
}

@discriminated(#{ discriminatorPropertyName: "command", envelope: "none" })
@doc("""
  Call request union for JSON-RPC style method dispatch. Use the `command` field to specify which call method to invoke.
  Only the commands listed here are supported. Most operate on an already-active call; `dial` creates a new one. Commands return immediately; operations that continue asynchronously deliver their results to your `status_url` webhooks.
  """)
union CallRequest {
  dial: CallCreateRequest,
  update: CallUpdateCurrentCallRequest,
  `calling.end`: CallHangupRequest,
  `calling.disconnect`: CallDisconnectRequest,
  `calling.ai_hold`: CallHoldRequest,
  `calling.ai_unhold`: CallUnholdRequest,
  `calling.ai_message`: CallAIMessageRequest,
  `calling.ai.stop`: CallAIStopRequest,
  `calling.ai_sidecar`: CallAISidecarRequest,
  `calling.ai_sidecar.poke`: CallAISidecarPokeRequest,
  `calling.ai_sidecar.ask`: CallAISidecarAskRequest,
  `calling.ai_sidecar.stop`: CallAISidecarStopRequest,
  `calling.ai_sidecar.status`: CallAISidecarStatusRequest,
  `calling.play`: CallPlayRequest,
  `calling.play.pause`: CallPlayPauseRequest,
  `calling.play.resume`: CallPlayResumeRequest,
  `calling.play.stop`: CallPlayStopRequest,
  `calling.play.volume`: CallPlayVolumeRequest,
  `calling.record`: CallRecordRequest,
  `calling.record.pause`: CallRecordPauseRequest,
  `calling.record.resume`: CallRecordResumeRequest,
  `calling.record.stop`: CallRecordStopRequest,
  `calling.collect`: CallCollectRequest,
  `calling.collect.stop`: CallCollectStopRequest,
  `calling.collect.start_input_timers`: CallCollectStartInputTimersRequest,
  `calling.detect`: CallDetectRequest,
  `calling.detect.stop`: CallDetectStopRequest,
  `calling.tap`: CallTapRequest,
  `calling.tap.stop`: CallTapStopRequest,
  `calling.transcribe`: CallTranscribeRequest,
  `calling.transcribe.stop`: CallTranscribeStopRequest,
  `calling.stream`: CallStreamRequest,
  `calling.stream.stop`: CallStreamStopRequest,
  `calling.denoise`: CallDenoiseRequest,
  `calling.denoise.stop`: CallDenoiseStopRequest,
  `calling.live_transcribe`: CallLiveTranscribeRequest,
  `calling.live_translate`: CallLiveTranslateRequest,
  `calling.transfer`: CallTransferRequest,
  `calling.send_fax.stop`: CallSendFaxStopRequest,
  `calling.receive_fax.stop`: CallReceiveFaxStopRequest,
  `calling.refer`: CallReferRequest,
  `calling.user_event`: CallUserEventRequest,
}
