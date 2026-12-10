import "../../../types";

using TypeSpec.Http;
using Types;

@doc("SIP profile model.")
model SipProfile {
  @doc("""
    The fully qualified domain name for this profile: your Space name, two hyphens (`--`), the
    `domain_identifier`, and `.sip.signalwire.com`. Projects created before November 30, 2026 use a
    single hyphen until their `domain_identifier` changes. Read the domain from this field instead of
    building it.
    """)
  @example("your-space--example.sip.signalwire.com")
  domain?: string;

  @doc("""
    The part of `domain` after your Space name and separator: 1 to 20 letters and digits, plus single
    hyphens when `domain` uses `--`. Unique across the projects in your Space.
    """)
  @example("example")
  domain_identifier?: string;

  @doc("A list of codecs this profile will support. Currently supported values are: OPUS, G722, PCMU, PCMA, VP8, H264.")
  default_codecs?: string[];

  @doc("A list of encryption ciphers this profile will support. Currently supported values are: AEAD_AES_256_GCM_8, AES_256_CM_HMAC_SHA1_80, AES_CM_128_HMAC_SHA1_80, AES_256_CM_HMAC_SHA1_32, AES_CM_128_HMAC_SHA1_32.")
  default_ciphers?: string[];

  @doc("A string representing whether connections to an endpoint that uses this profile require encryption or if encryption is optional. Encryption will always be used if possible. Possible values are required or optional.")
  @example("optional")
  default_encryption?: "required" | "optional";

  @doc("""
    How calls placed by a SIP endpoint whose `call_handler` is `default` are handled. `passthrough`
    connects the call to the dialed destination, including PSTN numbers, and `block-pstn` does the same
    but blocks calls to PSTN numbers.
    """)
  @example(SipProfileOutboundPolicy.passthrough)
  default_outbound_policy?: SipProfileOutboundPolicy;

  @doc("""
    The E.164 number SIP endpoints that use this profile send as their From number when dialing PSTN
    phone numbers. Returns `random` when no number is set, meaning a purchased or verified number from
    the project is chosen. `random` is only a response value: to clear the number with
    [Update SIP profile](/docs/apis/rest/sip-profile/update-sip-profile), send `null` or an empty string.
    """)
  @example("+15551234567")
  default_send_as?: string;
}

@doc("Default outbound policy for SIP endpoints that use the profile.")
enum SipProfileOutboundPolicy {
  passthrough: "passthrough",
  block_pstn: "block-pstn",
}
