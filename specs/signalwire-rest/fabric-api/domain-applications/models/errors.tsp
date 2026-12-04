import "../../../types";

using Types.StatusCodes;

@doc("The resource can't handle domain application calls. The error code is `invalid_resource_type` and the attribute is `resource_id`.")
@example(#{
  statusCode: 422,
  errors: #[
    #{
      type: "validation_error",
      code: "invalid_resource_type",
      message: "RelaySipEndpoint is not a valid resource type",
      attribute: "resource_id",
      url: "https://signalwire.com/docs/apis/error-codes#invalid_resource_type",
    }
  ],
})
model DomainApplicationCreateStatusCode422 is StatusCode422;
