namespace SWML.Calling;

@summary("wait_for_user Action")
model WaitForUserAction {
  @doc("""
    Whether the agent waits for the caller to speak before it takes its turn. Set after the caller
    has spoken, the agent waits up to
    [`attention_timeout`](/docs/swml/reference/calling/ai/params#paramsattention_timeout), and when
    that runs out it takes its turn as after any silence. Set before the caller's first words, it
    waits up to
    [`outbound_attention_timeout`](/docs/swml/reference/calling/ai/params#paramsoutbound_attention_timeout)
    and ends the call when that runs out.

    A number counts turns: each caller turn lowers it by one, as does a silence that runs out
    `attention_timeout`, and the agent waits while it is `1`. So `1` is the same as `true`, and `2`,
    or `"answer_first"`, starts the wait after the caller's next turn. `0` cancels an earlier wait;
    `false` doesn't.
    """)
  @summary("wait_for_user")
  @example(true)
  wait_for_user: boolean | integer | "answer_first";
}
