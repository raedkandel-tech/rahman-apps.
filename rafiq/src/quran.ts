import { EN } from "./i18n";
import { SURAS_EN } from "./suras-en";
// The Quran data (built by scripts/build_quran.py from verified sources) and small helpers.
export type QuranData = {
  v: number;
  /** [name, ayah count, "m" | "d", index of first ayah] */
  suras: [string, number, "m" | "d", number][];
  ayat: string[];
  keys: string[];
  /** first ayah index of each of the 604 pages */
  pages: number[];
  /** first ayah index of each of the 30 juz */
  juz: number[];
  sajda: number[];
};

let data: QuranData | null = null;
let loading: Promise<QuranData> | null = null;

export function loadQuran(): Promise<QuranData> {
  if (data) return Promise.resolve(data);
  if (!loading)
    loading = fetch("./quran.json")
      .then((r) => {
        if (!r.ok) throw new Error("quran.json " + r.status);
        return r.json();
      })
      .then((d: QuranData) => (data = d))
      .catch((e) => {
        loading = null;
        throw e;
      });
  return loading;
}
export const Q = () => data!;

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
/** a number for the interface: Arabic-Indic digits in Arabic, Western digits in English */
export const ar = (n: number | string) => (EN ? String(n) : String(n).replace(/\d/g, (d) => AR_DIGITS[+d]));
/** a number in Arabic-Indic digits (ayah marks inside the Quran text) */
export const arQ = (n: number | string) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d]);

export function suraOf(ayah: number) {
  const s = Q().suras;
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (s[m][3] <= ayah) lo = m;
    else hi = m - 1;
  }
  return lo; // 0-based
}
export const ayahNo = (ayah: number) => ayah - Q().suras[suraOf(ayah)][3] + 1;
export const ayahIndex = (sura: number, no: number) => Q().suras[sura][3] + no - 1;
/** the sura's name for the interface (in English: its name in Latin letters) */
export const suraName = (sura: number) => (EN ? SURAS_EN[sura] : Q().suras[sura][0]);
/** the sura's Arabic name (for the page margins and titles in Arabic script) */
export const suraNameAr = (sura: number) => Q().suras[sura][0];
/** "سورة البقرة" / "Al-Baqara" */
export const suraTitle = (sura: number) => (EN ? SURAS_EN[sura] : "سورة " + Q().suras[sura][0]);
export const suraLen = (sura: number) => Q().suras[sura][1];

function lastLE(arr: number[], v: number) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (arr[m] <= v) lo = m;
    else hi = m - 1;
  }
  return lo;
}
export const pageOf = (ayah: number) => lastLE(Q().pages, ayah) + 1;
export const juzOf = (ayah: number) => lastLE(Q().juz, ayah) + 1;
export function pageRange(page: number): [number, number] {
  const p = Q().pages;
  return [p[page - 1], page < 604 ? p[page] : Q().ayat.length];
}
export const suraFirstPage = (sura: number) => pageOf(Q().suras[sura][3]);

/** a sura starts with the basmala printed above it (not a verse), except al-Fatiha (it is verse 1) and at-Tawba */
export const hasBasmalaHeader = (sura: number) => sura !== 0 && sura !== 8;
export const BASMALA_AYAH = 0; // al-Fatiha 1:1 is the basmala

export const words = (ayah: number) => Q().ayat[ayah].split(" ");
export const keysOf = (ayah: number) => Q().keys[ayah].split(" ").map((k) => (k === "-" ? [] : k.split("|")));

/** search with the same normalization as recitation matching */
export function search(query: string, normWord: (s: string) => string, limit = 100) {
  const qs = query.split(/\s+/).map(normWord).filter(Boolean);
  if (!qs.length) return [];
  const out: number[] = [];
  const K = Q().keys;
  for (let a = 0; a < K.length && out.length < limit; a++) {
    const ks = K[a].split(" ").map((x) => x.split("|"));
    // all query words appear in order, each as the start of a word key (one after another)
    for (let s = 0; s < ks.length; s++) {
      let ok = true;
      for (let j = 0; j < qs.length && ok; j++) {
        const w = ks[s + j];
        if (!w) ok = false;
        else if (j === qs.length - 1) ok = w.some((k) => k.startsWith(qs[j]));
        else ok = w.some((k) => k === qs[j]);
      }
      if (ok) {
        out.push(a);
        break;
      }
    }
  }
  return out;
}

/** the mushaf pages a sura is written on */
export function suraPages(sura: number): number[] {
  const [, n, , st] = Q().suras[sura];
  const a = pageOf(st);
  const b = pageOf(st + n - 1);
  return Array.from({ length: b - a + 1 }, (_, k) => a + k);
}
/** pages of a juz (1..30) */
export function juzPages(j: number): number[] {
  const J = Q().juz;
  const a = pageOf(J[j - 1]);
  const b = j < 30 ? pageOf(J[j] - 1) : 604;
  return Array.from({ length: b - a + 1 }, (_, k) => a + k);
}
const wc = new Map<number, number>();
/** number of recited words on a page (for "most of the page was recited") */
export function pageWordCount(page: number) {
  let n = wc.get(page);
  if (n === undefined) {
    const [a0, a1] = pageRange(page);
    n = 0;
    for (let a = a0; a < a1; a++) n += keysOf(a).filter((k) => k.length).length;
    wc.set(page, n);
  }
  return n;
}
/** a short name for a page: its sura(s) and the ayat on it */
export function pageLabel(page: number) {
  const [a0, a1] = pageRange(page);
  const s0 = suraOf(a0);
  const s1 = suraOf(a1 - 1);
  return s0 === s1 ? `${suraName(s0)} ${ar(ayahNo(a0))}–${ar(ayahNo(a1 - 1))}` : `${suraName(s0)} – ${suraName(s1)}`;
}
