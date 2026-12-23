model AIAgentCreateRequest {
  // agent_id is server-generated and ignored when supplied by clients.
  ...OmitProperties<AIAgent, "agent_id">;
  ...AIAgentPostPromptAuth;
}

model AIAgentUpdateRequest {
  // agent_id is server-generated and ignored when supplied by clients.
  // Partial update: every property is optional.
  ...OptionalProperties<OmitProperties<AIAgent, "agent_id">>;
  ...AIAgentPostPromptAuth;
}
