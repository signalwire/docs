import "@typespec/http";
import "@typespec/openapi";
import "../../types/status-codes/main.tsp";
import "../tags.tsp";
import "./models/core.tsp";
import "../../_globally_shared/log-list-query.tsp";
import "./models/responses.tsp";
import "./models/errors.tsp";
import "./models/examples.tsp";
import "../../../_shared/alias/token-permissions.tsp";

using TypeSpec.Http;
using TypeSpec.OpenAPI;
using Types.StatusCodes;

@route("/logs")
namespace SignalWireAPI.Voice.Logs {
  @tag(VOICE_LOGS_TAG)
  @friendlyName("Logs")
  interface Logs {
    @operationId("list_voice_logs")
    @summary("List voice logs")
    @opExample(
      #{
        returnType: #{
          links: VOICE_LOG_LINKS_EXAMPLE,
          data: #[VOICE_LOG_WHATSAPP_CALL_EXAMPLE],
        },
      },
      #{
        title: "WhatsApp call",
        description: "An inbound WhatsApp call. `to` is the business number with its `whatsapp:` prefix.",
      }
    )
    @opExample(
      #{
        returnType: #{
          links: VOICE_LOG_LINKS_EXAMPLE,
          data: #[VOICE_LOG_PHONE_CALL_EXAMPLE],
        },
      },
      #{ title: "Phone call", description: "An inbound call to one of your phone numbers." }
    )
    @opExample(
      #{
        returnType: #{
          links: VOICE_LOG_LINKS_EXAMPLE,
          data: #[VOICE_LOG_CXML_CALL_EXAMPLE],
        },
      },
      #{
        title: "cXML call",
        description: "An inbound call handled by cXML, with its audio quality statistics.",
      }
    )
    @doc("""
      Lists historical voice activity in the project across supported call types. It includes calls handled by cXML, by SWML, and through the Calling API; SWML and Calling API calls aren't in the [Compatibility Calls list](/docs/compatibility-api/rest/calls/list-all-calls). Use it for usage reporting, billing review, and troubleshooting, not live call control. Place or control calls through [Send call commands](/docs/apis/rest/calls/call-commands) or the Compatibility Calls API instead.
      
      ${logListBehavior}

      ${tokenPermissions<"_Calling_">}
      """)
    list(...LogListQuery):
      | LogListResponse
      | StatusCode400
      | StatusCode401
      | VoiceLogsListStatusCode422
      | StatusCode500;

    @operationId("get_voice_log")
    @summary("Get voice log")
    @doc("""
      Retrieves one historical voice activity record by log ID for reporting or troubleshooting a known call segment. This read-only endpoint does not retrieve or control a live call; use [Send call commands](/docs/apis/rest/calls/call-commands) for live control.
      
      ${tokenPermissions<"_Calling_">}
      """)
    retrieve(...LogPathID):
      | LogRetrieveResponse
      | StatusCode400
      | StatusCode401
      | StatusCode404
      | StatusCode422
      | StatusCode500;

    @operationId("list_voice_log_events")
    @summary("List voice log events")
    @doc("""
      Returns the recorded event timeline for one historical voice log. Use it to troubleshoot the sequence of events for a known call segment; use [Get voice log](/docs/apis/rest/voice-logs/get-voice-log) for the log summary. This endpoint reports history and does not subscribe to or control live call events.

      Events are sorted oldest first and paged, 50 per page by default. Follow `links.next` to read the rest.

      ${tokenPermissions<"_Calling_">}
      """)
    @route("/{id}/events")
    listEvents(...LogPathID, ...LogEventListQuery):
      | LogEventsListResponse
      | StatusCode400
      | StatusCode401
      | StatusCode404
      | VoiceLogsListStatusCode422
      | StatusCode500;
  }
}
