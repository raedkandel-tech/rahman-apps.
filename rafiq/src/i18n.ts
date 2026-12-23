// The language of the app (Arabic or English). The Quran text is always Arabic, right to left.
// Strings are written in both languages where they are used: L("…", "…"). A change of language reloads the app.
export type Lang = "ar" | "en";
export const LANG: Lang = (() => {
  try {
    return localStorage.getItem("rafiq:lang") === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
})();
export const EN = LANG === "en";
export const L = (a: string, e: string) => (EN ? e : a);
export const LOCALE = EN ? "en-GB" : "ar-SY-u-nu-latn";
export function setLang(l: Lang) {
  localStorage.setItem("rafiq:lang", l);
  location.reload();
}
/** apply the language to the document (direction, lang) */
export function applyLang() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = EN ? "ltr" : "rtl";
  document.documentElement.classList.toggle("en", EN);
}
export const PCT = EN ? "%" : "%";
