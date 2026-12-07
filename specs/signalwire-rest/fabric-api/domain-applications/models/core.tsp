import "@typespec/http";
import "../../_shared/enums.tsp";

using TypeSpec.Http;

model FabricDomainApplicationPathID {
  @doc("The ID of the Fabric resource to set as the domain application's call handler. Identify the domain application with `domain_application_id` in the request body.")
  @example("3fa85f64-5717-4562-b3fc-2c963f66afa6")
  @path
  id: uuid;
}
