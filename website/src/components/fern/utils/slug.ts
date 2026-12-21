/**
 * GitHub-style slug, the same algorithm as `github-slugger` (which Fern and the Docusaurus
 * heading plugin both use): lowercase, drop everything that isn't a letter, mark, number,
 * connector punctuation, space or hyphen, then turn spaces into hyphens.
 *
 *   slugify("questions[].key_name") === "questionskey_name"   // Fern ParamField anchor
 *   slugify("rawData.call")         === "rawdatacall"
 *   slugify("AI Application")       === "ai-application"      // Fern Accordion id
 *
 * Shared by the client components and the remark plugin (runs in Node too).
 */
const DISALLOWED = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;

export function slugify(value: string, maintainCase = false): string {
  const base = maintainCase ? value : value.toLowerCase();
  return base.replace(DISALLOWED, '').replace(/ /g, '-');
}

/** Per-page de-duplication, mirroring github-slugger's `-1`, `-2` suffixes. */
export class Slugger {
  private seen = new Map<string, number>();

  slug(value: string, maintainCase = false): string {
    let result = slugify(value, maintainCase);
    const original = result;
    while (this.seen.has(result)) {
      const n = (this.seen.get(original) ?? 0) + 1;
      this.seen.set(original, n);
      result = `${original}-${n}`;
    }
    this.seen.set(result, 0);
    return result;
  }
}
