import "@typespec/json-schema";

using TypeSpec.JsonSchema;

namespace SWML.Calling;

// Media items for `pay.prompts[].play`: the same shape as the REST Calling API
// `play` command's media items. The SWML schema can't reference the REST models,
// so keep the two in step until they share a definition.

@doc("Ringtone name. Most names are the country's two-letter code and select its ringtone cadence; Korea is `ko` and the United Kingdom is `uk`.")
enum PayPromptRingtoneName {
  au,
  be,
  ca,
  cn,
  cy,
  cz,
  de,
  dk,
  dz,
  eg,
  es,
  fi,
  fr,
  hu,
  il,
  in,
  jp,
  ko,
  pk,
  pl,
  ro,
  rs,
  ru,
  sa,
  tr,
  uk,
  us,
  at,
  bg,
  br,
  ch,
  cl,
  ee,
  gr,
  it,
  lt,
  mx,
  my,
  nl,
  no,
  nz,
  ph,
  pt,
  se,
  sg,
  th,
  za,
  tw,
  ve,
  bong,
}

model PayPromptPlayAudioParams {
  @doc("HTTP or HTTPS URL of the audio file to play.")
  @pattern("^(http|https)://")
  @example("https://example.com/audio/enter-card-number.mp3")
  url: url;
}

model PayPromptPlayTTSParams {
  @doc("The text to speak.")
  @example("Please enter your card number.")
  text: string;

  @doc("Language code for the speech, such as `en-US`. Falls back to the `pay` method's `language`.")
  @example("en-US")
  language?: string;

  @doc("Voice gender, used when no voice is set here or on the `pay` method. Defaults to `female`.")
  @example("female")
  gender?: "male" | "female";

  @doc("Text-to-speech voice. Falls back to the `pay` method's voice.")
  @example("woman")
  voice?: string;
}

model PayPromptPlaySilenceParams {
  @doc("Duration of silence in seconds. Must be a positive number.")
  @example(1.5)
  duration: float;
}

model PayPromptPlayRingtoneParams {
  @doc("The ringtone to play.")
  @example(PayPromptRingtoneName.us)
  name: PayPromptRingtoneName;

  @doc("Maximum ringtone duration in seconds. Must be a positive number.")
  @example(5)
  duration?: float;
}

@summary("Audio file")
model PayPromptPlayAudio {
  @doc("The type of media to play.")
  type: "audio";

  @doc("Audio file parameters.")
  params: PayPromptPlayAudioParams;
}

@summary("Text-to-speech")
model PayPromptPlayTTS {
  @doc("The type of media to play.")
  type: "tts";

  @doc("Text-to-speech parameters.")
  params: PayPromptPlayTTSParams;
}

@summary("Silence")
model PayPromptPlaySilence {
  @doc("The type of media to play.")
  type: "silence";

  @doc("Silence parameters.")
  params: PayPromptPlaySilenceParams;
}

@summary("Ringtone")
model PayPromptPlayRingtone {
  @doc("The type of media to play.")
  type: "ringtone";

  @doc("Ringtone parameters.")
  params: PayPromptPlayRingtoneParams;
}

union PayPromptPlayItem {
  PayPromptPlayAudio,
  PayPromptPlayTTS,
  PayPromptPlaySilence,
  PayPromptPlayRingtone,
}
