import "./common.tsp";

namespace SignalWireAPI.Webhooks.AI;

model SwaigSignatureRequestPayload {
  @doc("What the request is asking of you. Always `get_signature`.")
  @example("get_signature")
  action: string;

  @doc("""
    The function names the `includes` entry asked for. This list can be empty, and it does not limit
    your reply: every definition you return is registered, whether or not it is named here.
    """)
  @example(#["get_weather"])
  functions: string[];

  @doc("The `meta_data` you set on the `includes` entry. Omitted when you set none.")
  @example(#{ store_id: "sf-01" })
  meta_data?: Record<unknown>;

  @doc("""
    The token scoping `meta_data`. Present on the check your endpoint can receive outside of a call,
    where it is a fixed value with nothing to interpret, and absent during a call.
    """)
  @example("my-token")
  meta_data_token?: string;

  @doc("The content type of the request body. Always `text/swaig`.")
  @example("text/swaig")
  content_type: string;

  @doc("How the body is delivered. Always `function signature request`.")
  @example("function signature request")
  content_disposition: string;

  @doc("The SWAIG protocol version.")
  @example("2.0")
  version: string;

  @doc("Your project ID, when available.")
  @example("4d0d6f16-5881-4fcc-92a4-02c51a91954d")
  project_id?: string;

  @doc("Your Space ID, when available.")
  @example("451ed9ff-e568-4222-8af9-4f9ab7428d09")
  space_id?: string;
}

model AiSwaigToolWebhookPayload {
  @doc("The name of the function the AI is calling.")
  @example("get_weather")
  function: string;

  @doc("The arguments the AI passed to your function.")
  argument: {
    @doc("The arguments parsed into objects. Usually a single-element array.")
    @example(#[#{ city: "San Francisco" }])
    parsed: Record<unknown>[];

    @doc("The raw argument string, exactly as the AI produced it.")
    @example("{\"city\":\"San Francisco\"}")
    raw: string;

    @doc("""
      Any text that surrounded the JSON, with the JSON itself removed. Omitted when the whole
      argument was JSON, which is the usual case.
      """)
    @example("")
    substituted?: string;
  };

  @doc("The function's parameter definition, as you declared it in `parameters`.")
  @example(#{
    type: "object",
    properties: #{ city: #{ type: "string", description: "Name of the city" } },
    required: #["city"],
  })
  argument_desc: Record<unknown>;

  @doc("""
    The description you gave the function in
    [`SWAIG.functions`](/docs/swml/reference/calling/ai/swaig/functions#properties).
    """)
  @example("Look up the current weather for a city.")
  description: string;

  @doc("The ID of the call. On a chat conversation this carries the conversation id instead.")
  @example("2e1e66e5-5d07-413d-9668-55542992eec0")
  call_id: string;

  @doc("The ID of the AI session on the call.")
  @example("a0d4e6e5-5d07-413d-9668-55542992eec0")
  ai_session_id: string;

  @doc("""
    The model provider's id for this tool call. A request the platform sends again after a
    connection error or a `5xx` response carries the same id, so your endpoint can tell a resend
    from a new call; each call the model makes has its own. Omitted when the provider gave no id,
    and on requests the platform makes on its own, such as `startup_hook` and `hangup_hook`.
    """)
  @example("call_Xz8Rq0vB3nTfKp5wLm2Yd7Ha")
  tool_call_id?: string;

  @doc("""
    The conversation ID, when the AI session has one. A text conversation held over the
    [AI chat endpoint](/docs/apis/rest/ai-chat/chat-methods) always has one, and it matches
    `call_id`.
    """)
  conversation_id?: string;

  @doc("""
    The name of the current step. Included when the agent has
    [steps](/docs/swml/reference/calling/ai/prompt).
    """)
  @example("lookup")
  step?: string;

  @doc("""
    The name of the current context. Included when the agent has
    [contexts](/docs/swml/reference/calling/ai/prompt).
    """)
  @example("orders")
  context?: string;

  @doc("""
    The language being spoken: the caller's detected language under
    [`multilingual`](/docs/swml/reference/calling/ai/multilingual), otherwise the current voice's
    language code.
    """)
  @example("en-US")
  language?: string;

  @doc("The model the agent's requests go to.")
  @example("gpt-4o-mini")
  `model`: string;

  @doc("The number of the agent's turn, counted once per model turn the caller triggered.")
  @example(4)
  turn: integer;

  @doc("The name of your AI application.")
  @example("ai")
  app_name: string;

  @doc("The AI session's current `global_data`, when it has any.")
  @example(#{
    customer_tier: "premium",
    pickup_address: "123 Main St, Springfield",
  })
  global_data?: Record<unknown>;

  @doc("""
    The token that scopes `meta_data`. This is the `meta_data_token` you set on the function, or a
    value derived from the function's `web_hook_url` and credentials when you did not set one.
    """)
  @example("my-token")
  meta_data_token: string;

  @doc("""
    The metadata stored under `meta_data_token`, sent on every call because every function has a
    token. It starts as the AI session's initial `global_data` merged with the `meta_data` set for the
    function in SWAIG `defaults`, an `includes` entry, or the function itself, and changes as
    `set_meta_data` and `unset_meta_data` actions update it.
    """)
  @example(#{ order_number: "12345" })
  meta_data: Record<unknown>;

  @doc("The caller's name, when available.")
  @example("Jane Doe")
  caller_id_name?: string;

  @doc("The caller's number, when available.")
  @example("+15555550100")
  caller_id_num?: string;

  @doc("Whether the call is still up.")
  @example(true)
  channel_active: boolean;

  @doc("Whether the call is answered.")
  @example(true)
  channel_offhook: boolean;

  @doc("Whether the AI session is ready to take actions.")
  @example(true)
  channel_ready: boolean;

  @doc("The content type of the request body. Always `text/swaig`.")
  @example("text/swaig")
  content_type: string;

  @doc("The SWAIG protocol version.")
  @example("2.0")
  version: string;

  @doc("How the body is delivered. Always `SWAIG Function`.")
  @example("SWAIG Function")
  content_disposition: string;

  @doc("""
    The kind of conversation the agent is running: a call, or a text conversation held over the
    [AI chat endpoint](/docs/apis/rest/ai-chat/chat-methods). Not included on function calls made
    during a call.
    """)
  @example("chat")
  conversation_type?: "voice" | "chat";

  @doc("Your project ID, when available.")
  @example("4d0d6f16-5881-4fcc-92a4-02c51a91954d")
  project_id?: string;

  @doc("Your Space ID, when available.")
  @example("451ed9ff-e568-4222-8af9-4f9ab7428d09")
  space_id?: string;

  @doc("`true` when the AI session has hit an unrecoverable error. Included only in that case.")
  fatal_error?: boolean;

  @doc("A description of the error. Included only when `fatal_error` is set.")
  error_reason?: string;

  @doc("SWML variables for the call. Included when you enable `swaig_post_swml_vars`.")
  SWMLVars?: Record<unknown>;

  @doc("SWML call state. Included when you enable `swaig_post_swml_vars`.")
  SWMLCall?: Record<unknown>;

  @doc("The conversation so far, with sensitive values redacted. Included when you enable `swaig_post_conversation`.")
  call_log?: AICallLogEntry[];

  @doc("The full, unredacted conversation so far. Included when you enable `swaig_post_conversation`.")
  raw_call_log?: AICallLogEntry[];

  @doc("""
    The caller's newest video frames, oldest first, up to the function's
    [`visual_input`](/docs/swml/reference/calling/ai/swaig/functions#functionsvisual_input) count.
    Included only for a function that sets `visual_input`; an empty array when the call has no video,
    and for functions called after the call ends. On a gated function, the frames are taken when its
    gates are checked, never later.
    """)
  visual_input?: AIVisualInputFrame[];

  @doc("""
    The `evaluation_id` of the semantic gate check that judged the frames in `visual_input`. Included
    when one of the function's gates looked at them.
    """)
  @example("d7b5c0f2-6a1e-4c8b-9f3d-2b7e1a0c5d44")
  visual_input_evaluation_id?: string;
}

@doc("""
  One video frame from the caller, as a JPEG at most 640 pixels on its longer side. Frames are taken
  at most one per second, and none is older than 8 seconds.
  """)
model AIVisualInputFrame {
  @doc("The frame's media type.")
  @example("image/jpeg")
  mime: string;

  @doc("The frame's width, in pixels.")
  @example(640)
  width: integer;

  @doc("The frame's height, in pixels.")
  @example(360)
  height: integer;

  @doc("When the frame was captured, as a Unix timestamp in microseconds.")
  @example(1694541297950440)
  captured_at: int64;

  @doc("The image, base64-encoded.")
  @example("/9j/4AAQSkZJRgABAQAAAQABAAD...")
  data: string;
}

model BedrockSwaigToolWebhookPayload {
  @doc("The name of the function the agent is calling.")
  @example("get_weather")
  function: string;

  @doc("The arguments the agent passed to your function.")
  argument: {
    @doc("The arguments parsed into objects. Usually a single-element array.")
    @example(#[#{ city: "San Francisco" }])
    parsed: Record<unknown>[];

    @doc("The raw argument string, exactly as the agent produced it.")
    @example("{\"city\":\"San Francisco\"}")
    raw: string;
  };

  @doc("The ID of the call.")
  @example("2e1e66e5-5d07-413d-9668-55542992eec0")
  call_id: string;

  @doc("The ID of the AI session on the call. Matches `call_id` for Bedrock agents.")
  @example("2e1e66e5-5d07-413d-9668-55542992eec0")
  ai_session_id: string;

  @doc("The name of your Bedrock application. Defaults to `bedrock`.")
  @example("bedrock")
  app_name: string;

  @doc("The caller's number. An empty string when the call has none.")
  @example("+15555550100")
  caller_id: string;

  @doc("""
    The agent's current `global_data`. Alongside anything you seeded, the session adds
    `caller_id_name` and `caller_id_number` when the call carries them.
    """)
  @example(#{
    customer_tier: "premium",
    pickup_address: "123 Main St, Springfield",
  })
  global_data: Record<unknown>;

  @doc("The content type of the request body. Always `text/json`.")
  @example("text/json")
  content_type: string;

  @doc("How the body is delivered. Always `agent.function` for a function call.")
  @example("agent.function")
  content_disposition: string;

  @doc("The kind of conversation the agent is running. Always `voice`.")
  @example("voice")
  conversation_type: string;

  @doc("""
    What the request is asking of you. Always `fetch_conversation` for a function call; the
    end-of-call conversation report sends `post_conversation` instead.
    """)
  @example("fetch_conversation")
  action: string;

  @doc("Your project ID, when available.")
  @example("4d0d6f16-5881-4fcc-92a4-02c51a91954d")
  project_id?: string;

  @doc("Your Space ID, when available.")
  @example("451ed9ff-e568-4222-8af9-4f9ab7428d09")
  space_id?: string;

  @doc("The conversation ID, when the agent was configured with one.")
  conversation_id?: string;

  @doc("The caller's name, when available.")
  @example("Jane Doe")
  caller_id_name?: string;

  @doc("The caller's number, when available.")
  @example("+15555550100")
  caller_id_number?: string;

  @doc("When the call was created, as a Unix timestamp in microseconds.")
  call_start_date?: int64;

  @doc("When the call was answered, as a Unix timestamp in microseconds. `0` when it never was.")
  call_answer_date?: int64;

  @doc("When the call ended, as a Unix timestamp in microseconds. `0` while the call is still up.")
  call_end_date?: int64;

  @doc("When the agent started, as a Unix timestamp in microseconds.")
  ai_start_date?: int64;

  @doc("When the agent stopped, as a Unix timestamp in microseconds. Omitted while it is still running.")
  ai_end_date?: int64;

  @doc("Per-response performance metrics for the session so far. Included once the agent has any.")
  times?: AIResponseTiming[];

  @doc("SWML variables for the call. Included when the call carries SWML state.")
  SWMLVars?: Record<unknown>;

  @doc("SWML call state. Included when the call carries SWML state.")
  SWMLCall?: Record<unknown>;

  @doc("""
    The token that scopes `meta_data`. This is the `meta_data_token` you set on the function, or an
    MD5 of the function's name when you did not set one.
    """)
  @example("d742c5d1d969d9fdbbd9bd1c52499f2d")
  meta_data_token: string;

  @doc("""
    The metadata stored under `meta_data_token`, sent on every call because every function has a
    token. It starts as the function's `meta_data` and changes as `set_meta_data` and
    `unset_meta_data` actions update it. An empty object when nothing is stored.
    """)
  @example(#{ order_number: "12345" })
  meta_data: Record<unknown>;
}
