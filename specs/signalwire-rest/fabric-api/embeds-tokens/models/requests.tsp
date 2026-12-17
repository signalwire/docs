import "@typespec/http";

using TypeSpec.Http;

model EmbedsTokensRequest {
  @doc("Click to Call Token")
  @example("c2c_7acc0e5e968706a032983cd80cdca219")
  token: string;

  @doc("The visitor's name. Other members of a video room see it, and it's the caller ID name on calls the guest places. Control characters and leading and trailing spaces are removed, and the name is cut to 100 characters. A value that isn't a string is ignored. Without a name, the guest is identified by an ID.")
  @example("Ada")
  name?: string;
}
