/** The exact text that is recorded for a sentence (asides in brackets are not read aloud). */
export function audioText(text: string): string {
  return text.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
}
/** Short file name for a text's recording (FNV-1a hash; the same function is used in make_audio.py). */
export function audioKey(text: string): string {
  const t = audioText(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
