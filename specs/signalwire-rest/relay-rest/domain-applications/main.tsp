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

alias DOMAIN_APPLICATION_WRITE_ONLY_FIELDS = "The response doesn't include `call_relay_application`, `call_dialogflow_agent_id`, `call_ai_agent_id`, `call_flow_id`, or `call_flow_version`. A Relay Application name comes back in `call_relay_topic`, and a Call Flow or AI Agent handler is reported through `call_relay_script_url`.";

@route("/domain_applications")
namespace SignalWireAPI.RelayRest.DomainApplications {
  @tag(SPACE_DOMAIN_APPLICATIONS_TAG)
  @friendlyName("Domain Applications")
  interface DomainApplications {
    @operationId("list_domain_applications")
    @summary("List domain applications")
    @doc("""
      Lists the SIP Domain Applications in your SignalWire project. A Domain Application gives inbound SIP traffic a project-specific domain and routes its calls to a configured handler. Use [Assign domain application handler](/docs/apis/rest/domain-applications/assign-resource-domain-application) when that handler is an existing Fabric resource. Results are sorted by creation date, most recent first.
      
      ${tokenPermissions<"_Calling_">}
      """)
    list(...ListDomainApplicationsQuery):
      | DomainApplicationListResponse
      | StatusCode401
      | ValidationError
      | StatusCode500;

    @operationId("create_domain_application")
    @summary("Create domain application")
    @doc("""
      Creates a SIP Domain Application that accepts inbound SIP traffic on its generated domain and routes calls to the configured handler. Use it for inbound bring-your-own-carrier or other custom SIP-domain routing. If the handler is an already-created Fabric resource, create the Domain Application first, then use [Assign domain application handler](/docs/apis/rest/domain-applications/assign-resource-domain-application).
      
      ${DOMAIN_APPLICATION_WRITE_ONLY_FIELDS}
      
      ${tokenPermissions<"_Calling_">}
      """)
    @post
    create(@body body: CreateDomainApplicationRequest):
      | {
          @statusCode statusCode: 201;
          @body domain_application: DomainApplicationResponse;
        }
      | StatusCode401
      | DomainApplicationStatusCode422
      | StatusCode500;

    @operationId("retrieve_domain_application")
    @summary("Get domain application")
    @doc("""
      Retrieves one SIP Domain Application from your SignalWire project. Use [List domain applications](/docs/apis/rest/domain-applications/list-domain-applications) to find applications, or the Fabric assignment operation when you only need to attach an existing resource as its call handler.
      
      ${tokenPermissions<"_Calling_">}
      """)
    read(...DomainApplicationPathID):
      | DomainApplicationResponse
      | StatusCode401
      | StatusCode404
      | ValidationError
      | StatusCode500;

    @operationId("update_domain_application")
    @summary("Update domain application")
    @doc("""
      Changes how a project SIP domain authenticates endpoints, handles media, or routes inbound calls. Send only the fields you want to change; the others keep their current values. There is one exception: while `call_handler` is `relay_application`, include `call_relay_application` in every update, or the request returns a `422`. Use [Assign domain application handler](/docs/apis/rest/domain-applications/assign-resource-domain-application) when assigning an existing Fabric resource as the calling handler.
      
      ${DOMAIN_APPLICATION_WRITE_ONLY_FIELDS}
      
      ${tokenPermissions<"_Calling_">}
      """)
    @opExample(
      #{
        parameters: #{
          id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
          body: #{ name: "Front desk" },
        },
      },
      #{
        title: "Rename a domain application",
        description: "Change only the domain application's name.",
      }
    )
    @put
    update(
      ...DomainApplicationPathID,
      @body body: UpdateDomainApplicationRequest,
    ):
      | DomainApplicationResponse
      | StatusCode401
      | StatusCode404
      | DomainApplicationStatusCode422
      | StatusCode500;

    @operationId("delete_domain_application")
    @summary("Delete domain application")
    @doc("""
      Permanently deletes a SIP Domain Application by ID, stopping inbound SIP traffic to its domain. This does not delete a Fabric resource that was assigned as its handler; delete that resource through its typed endpoint if it is also no longer needed.
      
      ${tokenPermissions<"_Calling_">}
      """)
    @delete
    delete(...DomainApplicationPathID):
      | {
          @statusCode statusCode: 204;
        }
      | StatusCode400
      | StatusCode401
      | StatusCode404
      | StatusCode500;
  }
}
