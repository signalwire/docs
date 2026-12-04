import "@typespec/http";
import "@typespec/openapi";
import "./models/core.tsp";
import "./models/requests.tsp";
import "./models/responses.tsp";
import "./models/errors.tsp";
import "../../types";
import "../tags.tsp";
import "../../../_shared/alias/token-permissions.tsp";

using TypeSpec.Http;
using TypeSpec.OpenAPI;
using Types.StatusCodes;

@route("/resources/{id}/domain_applications")
namespace SignalWireAPI.Fabric.DomainApplications {
  @tag(FABRIC_DOMAIN_APPLICATIONS_TAG)
  interface DomainApplications {
    @operationId("assign_resource_domain_application")
    @summary("Assign domain application handler")
    @doc("""
      Assigns an existing resource as the calling handler for a SIP Domain Application, so inbound SIP calls to that Domain Application run the resource. Use it when the Domain Application already exists and its handler should be a Fabric resource such as an AI Agent, Call Flow, or SIP Gateway. Use [Create domain application](/docs/apis/rest/domain-applications/create-domain-application) to create and configure the SIP-facing Domain Application itself.
      
      The path `id` is the resource to assign, and `domain_application_id` in the body is the Domain Application that receives it. The resource's `type` must be one that can handle domain application calls: `ai_agent`, `call_flow`, `cxml_application`, `cxml_script`, `cxml_webhook`, `dialogflow_agent`, `relay_application`, `sip_gateway`, `subscriber`, `swml_script`, `swml_webhook`, or `video_room`. Any other resource type, such as `freeswitch_connector`, `remote_ai_agent`, or `sip_endpoint`, returns a `422` with the error code `invalid_resource_type`. If either ID doesn't match a resource or Domain Application in your project, the request returns a `404`.
      <Note>
      Currently only supports `calling` as a handler and automatically defaults to it.
      </Note>
      
      ${anyTokenPermissions<"_Calling_, _Messaging_, _Fax_, or _Video_">}
      """)
    @post
    assign(
      ...FabricDomainApplicationPathID,
      @body request: DomainApplicationAssignRequest,
    ):
      | {
          @statusCode statusCode: 201;
          @body domain_application: FabricDomainApplicationResponse;
        }
      | StatusCode401
      | StatusCode404
      | DomainApplicationCreateStatusCode422
      | StatusCode500;
  }
}
