import "@typespec/http";

using TypeSpec.Http;

// Not Types.StatusCodes.StatusCode400: this response has no body.
@doc("The queue still has callers waiting in it, or the API token doesn't have the _Calling_ scope. The response has no body, so it doesn't say which.")
@error
model QueueDeleteStatusCode400 {
  @statusCode statusCode: 400;
}
