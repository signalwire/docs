import "@typespec/json-schema";

using TypeSpec.JsonSchema;

namespace SWML.Calling;

// The language-keyed filler map, shared by every filler setting that is keyed by language code.
// `Entry` is what one array element may be: a phrase, or for function fillers also a wait script.
// Every filler map resolves its keys the same way, so only the element type differs between them.
model LanguageFillerMap<Entry> {
  @doc("Played when no entry matches the language being spoken and no `auto` entry is set.")
  @example(#["one moment please", "let me check"])
  default?: Entry[];

  @doc("""
    Phrases to translate into whichever language is being spoken, used when no entry
    matches that language. Takes precedence over `default`.
    """)
  @example(#["one moment please", "let me check"])
  auto?: Entry[];

  @doc("Bulgarian")
  @example(#["един момент", "нека проверя"])
  bg?: Entry[];

  @doc("Catalan")
  @example(#["un moment", "deixa'm comprovar"])
  ca?: Entry[];

  @doc("Chinese (Simplified)")
  @example(#["请稍等", "让我查一下"])
  zh?: Entry[];

  @doc("Chinese (Simplified, China)")
  @example(#["请稍等", "让我查一下"])
  `zh-CN`?: Entry[];

  @doc("Chinese (Simplified Han)")
  @example(#["请稍等", "让我查一下"])
  `zh-Hans`?: Entry[];

  @doc("Chinese (Traditional, Taiwan)")
  @example(#["請稍等", "讓我查一下"])
  `zh-TW`?: Entry[];

  @doc("Chinese (Traditional Han)")
  @example(#["請稍等", "讓我查一下"])
  `zh-Hant`?: Entry[];

  @doc("Chinese (Traditional, Hong Kong)")
  @example(#["請稍等", "讓我查一下"])
  `zh-HK`?: Entry[];

  @doc("Czech")
  @example(#["moment prosím", "nechte mě zkontrolovat"])
  cs?: Entry[];

  @doc("Danish")
  @example(#["et øjeblik", "lad mig tjekke"])
  da?: Entry[];

  @doc("Danish (Denmark)")
  @example(#["et øjeblik", "lad mig tjekke"])
  `da-DK`?: Entry[];

  @doc("Dutch")
  @example(#["een moment", "laat me even kijken"])
  nl?: Entry[];

  @doc("English")
  @example(#["one moment please", "let me check"])
  en?: Entry[];

  @doc("English (United States)")
  @example(#["one moment please", "let me check"])
  `en-US`?: Entry[];

  @doc("English (United Kingdom)")
  @example(#["one moment please", "let me check"])
  `en-GB`?: Entry[];

  @doc("English (New Zealand)")
  @example(#["one moment please", "let me check"])
  `en-NZ`?: Entry[];

  @doc("English (India)")
  @example(#["one moment please", "let me check"])
  `en-IN`?: Entry[];

  @doc("English (Australia)")
  @example(#["one moment please", "let me check"])
  `en-AU`?: Entry[];

  @doc("Estonian")
  @example(#["üks hetk", "las ma kontrollin"])
  et?: Entry[];

  @doc("Finnish")
  @example(#["hetkinen", "annas kun tarkistan"])
  fi?: Entry[];

  @doc("Flemish (Belgian Dutch)")
  @example(#["een moment", "laat me even kijken"])
  `nl-BE`?: Entry[];

  @doc("French")
  @example(#["un instant", "laissez-moi vérifier"])
  fr?: Entry[];

  @doc("French (Canada)")
  @example(#["un instant", "laissez-moi vérifier"])
  `fr-CA`?: Entry[];

  @doc("German")
  @example(#["einen Moment bitte", "lassen Sie mich nachsehen"])
  de?: Entry[];

  @doc("German (Switzerland)")
  @example(#["einen Moment bitte", "lassen Sie mich nachsehen"])
  `de-CH`?: Entry[];

  @doc("Greek")
  @example(#["μια στιγμή", "επιτρέψτε μου να ελέγξω"])
  el?: Entry[];

  @doc("Hindi")
  @example(#["एक पल रुकिए", "मुझे जांचने दीजिए"])
  hi?: Entry[];

  @doc("Hungarian")
  @example(#["egy pillanat", "hadd ellenőrizzem"])
  hu?: Entry[];

  @doc("Indonesian")
  @example(#["sebentar", "biar saya periksa"])
  id?: Entry[];

  @doc("Italian")
  @example(#["un momento", "lasciami controllare"])
  it?: Entry[];

  @doc("Japanese")
  @example(#["少々お待ちください", "確認いたします"])
  ja?: Entry[];

  @doc("Korean")
  @example(#["잠시만요", "확인해 보겠습니다"])
  ko?: Entry[];

  @doc("Korean (South Korea)")
  @example(#["잠시만요", "확인해 보겠습니다"])
  `ko-KR`?: Entry[];

  @doc("Latvian")
  @example(#["vienu brīdi", "ļaujiet man pārbaudīt"])
  lv?: Entry[];

  @doc("Lithuanian")
  @example(#["vieną akimirką", "leiskite patikrinti"])
  lt?: Entry[];

  @doc("Malay")
  @example(#["sebentar", "biar saya semak"])
  ms?: Entry[];

  @doc("Used when the agent's language code is set to `multi`, which lets the speech recognition engine transcribe whichever of its supported languages the caller speaks. `auto` is skipped while the code is `multi`, because there is no single language to translate into, so the lookup goes from this key straight to `default`.")
  @example(#["one moment", "un momento"])
  multi?: Entry[];

  @doc("Norwegian")
  @example(#["et øyeblikk", "la meg sjekke"])
  no?: Entry[];

  @doc("Polish")
  @example(#["chwileczkę", "pozwól mi sprawdzić"])
  pl?: Entry[];

  @doc("Portuguese")
  @example(#["um momento", "deixe-me verificar"])
  pt?: Entry[];

  @doc("Portuguese (Brazil)")
  @example(#["um momento", "deixa eu verificar"])
  `pt-BR`?: Entry[];

  @doc("Portuguese (Portugal)")
  @example(#["um momento", "deixe-me verificar"])
  `pt-PT`?: Entry[];

  @doc("Romanian")
  @example(#["un moment", "să verific"])
  ro?: Entry[];

  @doc("Russian")
  @example(#["одну минуту", "позвольте проверить"])
  ru?: Entry[];

  @doc("Slovak")
  @example(#["moment prosím", "dovoľte mi skontrolovať"])
  sk?: Entry[];

  @doc("Spanish")
  @example(#["un momento", "déjame verificar"])
  es?: Entry[];

  @doc("Spanish (Latin America)")
  @example(#["un momento", "déjame verificar"])
  `es-419`?: Entry[];

  @doc("Swedish")
  @example(#["ett ögonblick", "låt mig kolla"])
  sv?: Entry[];

  @doc("Swedish (Sweden)")
  @example(#["ett ögonblick", "låt mig kolla"])
  `sv-SE`?: Entry[];

  @doc("Thai")
  @example(#["สักครู่", "ให้ผมตรวจสอบ"])
  th?: Entry[];

  @doc("Thai (Thailand)")
  @example(#["สักครู่", "ให้ผมตรวจสอบ"])
  `th-TH`?: Entry[];

  @doc("Turkish")
  @example(#["bir dakika", "kontrol edeyim"])
  tr?: Entry[];

  @doc("Ukrainian")
  @example(#["одну хвилину", "дозвольте перевірити"])
  uk?: Entry[];

  @doc("Vietnamese")
  @example(#["xin chờ một chút", "để tôi kiểm tra"])
  vi?: Entry[];

  // Open by design: under `ai.multilingual` the key is whatever the ASR engine reports,
  // and the engine matches keys by string compare against nothing but the current
  // language. The named properties above carry the docs; this keeps unlisted codes valid.
  ...TypeSpec.Record<Entry[]>;
}

@doc("""
  A wait script: phrases spoken one after another, in order, for as long as the function runs.
  On realtime models, only the first phrase is spoken.
  Every element has to be a non-empty string. A list with any other element is ignored.
  """)
@minItems(1)
model FillerWaitScript is string[];

// Function fillers are the only maps whose entries may be wait scripts. The function-filler
// picker (SWAIG function `fillers`, `gate_fillers`, `internal_fillers`, and the language-level
// `function_fillers`) accepts a list entry; the context-filler and speech-filler pickers take
// plain strings only and pass over a list, so those settings use FillerPhrases instead.
@doc("""
  Filler phrases keyed by language code, one array per language. One entry is picked from
  the matching array at random, never the same entry twice in a row, so a two-entry array
  alternates.

  An entry is either a phrase or a wait script, which is a list of phrases. A phrase is said
  once, when the function is called. A wait script covers a long-running function: its first
  phrase is said when the function is called, and each later one once the call has been quiet
  for `params.function_filler_sequence_gap_ms`. The script stops after its last phrase, or
  sooner when the function returns. On realtime models, only the first phrase of a wait script
  is spoken.

  The agent looks for an entry matching the language being spoken, then `auto`, then
  `default` (`auto` is skipped while the code is `multi`), and plays nothing when none of the three is set. Under `ai.multilingual` the
  key is whichever code the speech recognition engine reports for the turn, so any code it
  returns works. Under `ai.languages` the key has to match the `code` set on the entry.
  The codes listed here are the ones in common use, not a closed list.
  """)
@example(#{
  default: #["one moment please", #["let me look that up", "still searching", "almost there"]],
})
model FunctionFillers is LanguageFillerMap<string | FillerWaitScript>;

@doc("""
  Filler phrases keyed by language code, one array per language. A single phrase is
  picked from the matching array at random, never the same phrase twice in a row, so a
  two-phrase array alternates.

  The agent looks for an entry matching the language being spoken, then `auto`, then
  `default` (`auto` is skipped while the code is `multi`), and plays nothing when none of the three is set. Under `ai.multilingual` the
  key is whichever code the speech recognition engine reports for the turn, so any code it
  returns works. Under `ai.languages` the key has to match the `code` set on the entry.
  The codes listed here are the ones in common use, not a closed list.
  """)
model FillerPhrases is LanguageFillerMap<string>;

// Turn fillers read the same language-keyed map, minus `auto`. The turn-filler lookup tries
// the exact language and then `default`, and deliberately never `auto`: resolving `auto`
// means translating on the fly, and a backchannel has to be ready to play the instant the
// wait opens. Reusing FillerPhrases directly would advertise a key the engine never reads.
// `default` is re-declared because its FillerPhrases description refers to `auto`.
@doc("""
  Backchannel phrases keyed by language code, one array per language. A single phrase is
  picked from the matching array at random, never the same phrase twice in a row, so a
  two-phrase array alternates.

  The agent looks for an entry matching the language being spoken, then `default`, and plays
  nothing when neither is set. There is no `auto` key here: these phrases are never
  translated on the fly, because they have to be ready to play immediately.
  The codes listed here are the ones in common use, not a closed list.
  """)
model TurnFillers {
  @doc("Played when no entry matches the language being spoken.")
  @example(#["mhm", "go on"])
  default?: string[];

  ...OmitProperties<FillerPhrases, "default" | "auto">;
}
