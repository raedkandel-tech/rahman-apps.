import { EN, L, LOCALE } from "./i18n";
// Tajweed rules read from the marks of the Madinah mushaf text itself (King Fahd Complex, Hafs).
// That mushaf writes its tajweed into the dabt (marks), so most rules follow from them directly:
//  - noon/tanween with no sukoon, and open (sequential) tanween  => ikhfa / idgham
//  - small meem (U+06E2 / U+06ED)                                  => iqlab
//  - madda sign (U+0653)                                           => a lengthened madd (4–6)
//  - rounded zero (U+0652 in this encoding) / U+06E0               => a silent letter
//  - sukoon is U+06E1 in this encoding
// No Quran text is produced here: the functions only label characters of the verified text.

export type Rule =
  | "ghunnah"
  | "ikhfa"
  | "idgham_g"
  | "idgham_n"
  | "iqlab"
  | "ikhfa_shafawi"
  | "idgham_shafawi"
  | "qalqalah"
  | "madd_lazim"
  | "madd_muttasil"
  | "madd_munfasil"
  | "madd_arid"
  | "silent";

export const RULES: Record<Rule, { name: string; color: string; how: string; group: string }> = {
  madd_lazim: { group: L("المدود", "Madd (prolongation)"), name: L("مدّ لازم", "Madd lazim (necessary)"), color: "#9f1239", how: L("يُمدّ ست حركات لزوماً، وسببه سكون أو شدّة بعد حرف المد في الكلمة نفسها، أو في الحروف المقطّعة أوائل السور.", "Six counts, always: a sukoon or shadda follows the madd letter in the same word, or in the separate letters at the start of some suras.") },
  madd_muttasil: { group: L("المدود", "Madd (prolongation)"), name: L("مدّ واجب متصل", "Madd wajib muttasil (joined)"), color: "#e11d48", how: L("حرف مدّ بعده همزة في الكلمة نفسها. يُمدّ أربع أو خمس حركات وجوباً.", "A madd letter followed by a hamza in the same word. Four or five counts, obligatory.") },
  madd_munfasil: { group: L("المدود", "Madd (prolongation)"), name: L("مدّ جائز منفصل", "Madd ja'iz munfasil (separated)"), color: "#f43f5e", how: L("حرف مدّ في آخر كلمة والهمزة في أول الكلمة التالية. يُمدّ أربع أو خمس حركات من طريق الشاطبية.", "A madd letter at the end of a word and a hamza at the start of the next. Four or five counts by way of al-Shatibiyyah.") },
  madd_arid: { group: L("المدود", "Madd (prolongation)"), name: L("مدّ عارض للسكون", "Madd 'arid (pause)"), color: "#ea580c", how: L("حرف مدّ قبل الحرف الأخير عند الوقف على رأس الآية. يجوز مدّه حركتين أو أربعاً أو ستاً.", "A madd letter before the last letter when stopping at the end of an ayah. Two, four or six counts.") },
  ghunnah: { group: L("النون والميم", "Noon and meem"), name: L("غنّة (نون أو ميم مشدّدة)", "Ghunnah (doubled noon or meem)"), color: "#16a34a", how: L("تُغنّ النون والميم المشدّدتان بمقدار حركتين.", "A noon or meem with shadda is nasalized for two counts.") },
  ikhfa: { group: L("النون والميم", "Noon and meem"), name: L("إخفاء", "Ikhfa' (hiding)"), color: "#15803d", how: L("نون ساكنة أو تنوين بعدها أحد حروف الإخفاء الخمسة عشر. تُخفى النون مع غنّة بمقدار حركتين.", "A noon sakinah or tanween before one of the fifteen ikhfa' letters: the noon is hidden with a ghunnah of two counts.") },
  idgham_g: { group: L("النون والميم", "Noon and meem"), name: L("إدغام بغنّة", "Idgham with ghunnah"), color: "#059669", how: L("نون ساكنة أو تنوين بعدها أحد حروف (ينمو). تُدغم في الحرف التالي مع غنّة.", "A noon sakinah or tanween before one of the letters of «ينمو»: merged into the next letter with a ghunnah.") },
  idgham_n: { group: L("النون والميم", "Noon and meem"), name: L("إدغام بلا غنّة", "Idgham without ghunnah"), color: "#78716c", how: L("نون ساكنة أو تنوين بعدها لام أو راء. تُدغم إدغاماً كاملاً بلا غنّة.", "A noon sakinah or tanween before lam or ra: merged completely, without ghunnah.") },
  iqlab: { group: L("النون والميم", "Noon and meem"), name: L("إقلاب", "Iqlab (turning)"), color: "#0d9488", how: L("نون ساكنة أو تنوين بعدها باء. تُقلب ميماً مخفاة مع غنّة (الميم الصغيرة فوق الحرف).", "A noon sakinah or tanween before ba: turned into a hidden meem with ghunnah (the small meem over the letter).") },
  ikhfa_shafawi: { group: L("النون والميم", "Noon and meem"), name: L("إخفاء شفوي", "Ikhfa' shafawi (lips)"), color: "#65a30d", how: L("ميم ساكنة بعدها باء. تُخفى الميم مع غنّة.", "A meem sakinah before ba: the meem is hidden with ghunnah.") },
  idgham_shafawi: { group: L("النون والميم", "Noon and meem"), name: L("إدغام شفوي (مثلين)", "Idgham shafawi (two meems)"), color: "#4d7c0f", how: L("ميم ساكنة بعدها ميم. تُدغم فيها مع غنّة.", "A meem sakinah before a meem: merged into it with ghunnah.") },
  qalqalah: { group: L("صفات", "Qualities"), name: L("قلقلة", "Qalqalah (echo)"), color: "#0284c7", how: L("أحد حروف (قطب جد) ساكناً، أو موقوفاً عليه آخر الآية. يُنطق بنبرة واضحة.", "One of the letters of «قطب جد» with sukoon, or stopped on at the end of an ayah: pronounced with a clear bounce.") },
  silent: { group: L("صفات", "Qualities"), name: L("لا يُنطق", "Not pronounced"), color: "#a8a29e", how: L("حرف يُكتب ولا يُقرأ: همزة الوصل في درج الكلام، واللام الشمسية، والحروف التي عليها علامة الصفر.", "A letter written but not read: the connecting hamza in continuous reading, the sun lam, and letters with the small zero sign.") },
};

const isMark = (c: string) => /\p{Mn}/u.test(c);
const VOWEL = /[\u064B-\u0650\u08F0-\u08F2]/; // harakat and tanween
const TANWEEN_OPEN = /[\u08F0-\u08F2]/;
const SHADDA = "\u0651";
const SUKOON = "\u06E1";
const MADDA = "\u0653";
const HAMZA_LETTERS = "ءأإؤئ";
const QALQALAH = "قطبجد";
const IKHFA_LETTERS = "تثجدذزسشصضطظفقك";

type Cl = { s: number; e: number; base: string; marks: string; word: number };

/** split an ayah into letter clusters (a letter and the marks after it) */
function clusters(t: string): Cl[] {
  const out: Cl[] = [];
  let word = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === " ") {
      word++;
      continue;
    }
    if (isMark(c) && out.length && out[out.length - 1].e === i) {
      const l = out[out.length - 1];
      l.e = i + 1;
      l.marks += c;
      continue;
    }
    out.push({ s: i, e: i + 1, base: c, marks: "", word });
  }
  return out;
}

const isLetter = (c: Cl) => /\p{L}/u.test(c.base) && c.base !== "ـ" && !"ۖۗۘۙۚۛۜ۞۩".includes(c.base);
const silentMark = (c: Cl) => c.marks.includes("\u0652") || c.marks.includes("\u06E0");
/** the next letter that is pronounced (skips silent alef/waw/yeh and stop signs) */
function nextSpoken(cs: Cl[], k: number): Cl | null {
  for (let j = k + 1; j < cs.length; j++) {
    const c = cs[j];
    if (!isLetter(c) && c.base !== "ـ") continue;
    if (c.base === "ـ" && !c.marks) continue;
    if (silentMark(c)) continue;
    if ((c.base === "ا" || c.base === "ى") && !c.marks) continue; // alef after tanween fath etc.
    return c;
  }
  return null;
}

/** label every character of the ayah with a rule (or null). */
export function tajweed(t: string): (Rule | null)[] {
  const lab: (Rule | null)[] = Array(t.length).fill(null);
  const cs = clusters(t);
  const set = (c: Cl, r: Rule) => {
    for (let i = c.s; i < c.e; i++) lab[i] = r;
  };
  const lastWord = cs.length ? cs[cs.length - 1].word : 0;
  cs.forEach((c, k) => {
    if (!isLetter(c) && c.base !== "ـ") return;
    const nx = nextSpoken(cs, k);
    // silent letters
    if (silentMark(c)) return set(c, "silent");
    if (c.base === "ٱ") {
      if (k > 0) set(c, "silent");
      // lam shamsiyya: a bare lam after the wasla, followed by a shadda
      const l = cs[k + 1];
      if (l && l.base === "ل" && !l.marks && cs[k + 2]?.marks.includes(SHADDA)) set(l, "silent");
      return;
    }
    // iqlab
    if (c.marks.includes("\u06E2") || c.marks.includes("\u06ED")) return set(c, "iqlab");
    // ghunnah
    if ((c.base === "ن" || c.base === "م") && c.marks.includes(SHADDA)) return set(c, "ghunnah");
    // noon sakinah written bare, or an open tanween: ikhfa / idgham
    const bareNoon = c.base === "ن" && !VOWEL.test(c.marks) && !c.marks.includes(SUKOON) && !c.marks.includes(SHADDA) && nx;
    if ((bareNoon || TANWEEN_OPEN.test(c.marks)) && nx) {
      const b = nx.base;
      if (nx.marks.includes(SHADDA) && "لر".includes(b)) return set(c, "idgham_n");
      if ("ينمو".includes(b)) return set(c, "idgham_g");
      if (IKHFA_LETTERS.includes(b)) return set(c, "ikhfa");
    }
    // meem sakinah written bare
    if (c.base === "م" && !VOWEL.test(c.marks) && !c.marks.includes(SUKOON) && !c.marks.includes(SHADDA) && nx) {
      if (nx.base === "ب") return set(c, "ikhfa_shafawi");
      if (nx.base === "م") return set(c, "idgham_shafawi");
    }
    // madd with the madda sign
    if (c.marks.includes(MADDA)) {
      const hamzaNext = !!nx && (HAMZA_LETTERS.includes(nx.base) || /[\u0654\u0655]/.test(nx.marks));
      const sakinNext = !!nx && nx.word === c.word && (nx.marks.includes(SHADDA) || nx.marks.includes(SUKOON));
      // آ at the start of a word is a hamza followed by a natural (badal) madd: not lengthened
      if (HAMZA_LETTERS.includes(c.base) && !sakinNext) return;
      let r: Rule = "madd_lazim";
      if (nx && nx.word === c.word && hamzaNext) {
        // يَٰٓ / هَٰٓ joined to the next word in writing (يَٰٓأَيُّهَا، هَٰٓؤُلَآءِ) is munfasil
        const first = cs.findIndex((x) => x.word === c.word);
        const li = c.base === "ـ" ? k - 1 : k; // a dagger alef may sit on a tatweel after the letter
        const pre = li - first;
        const vocative = c.marks.includes("\u0670") && "يه".includes(cs[li].base) && (pre === 0 || (pre === 1 && "وف".includes(cs[first].base)));
        r = vocative ? "madd_munfasil" : "madd_muttasil";
      } else if (nx && nx.word !== c.word && hamzaNext) r = "madd_munfasil";
      return set(c, r);
    }
    // qalqalah: sakin, or the last letter of the ayah (stopping on it)
    if (QALQALAH.includes(c.base) && (c.marks.includes(SUKOON) || (c.word === lastWord && !nextSpoken(cs, k)))) return set(c, "qalqalah");
  });
  // madd 'arid: a madd letter just before the last letter of the ayah
  const spoken = cs.filter((c) => (isLetter(c) || c.marks.includes("\u0670")) && !silentMark(c) && c.word === lastWord);
  if (spoken.length >= 2) {
    const lastC = spoken[spoken.length - 1];
    const m = spoken[spoken.length - 2];
    const p = spoken[spoken.length - 3];
    const isMadd =
      (m.base === "ا" && !m.marks && p?.marks.includes("\u064E")) ||
      (m.base === "و" && !VOWEL.test(m.marks) && !m.marks.includes(SUKOON) && p?.marks.includes("\u064F")) ||
      (m.base === "ي" && !VOWEL.test(m.marks) && !m.marks.includes(SUKOON) && p?.marks.includes("\u0650")) ||
      m.marks.includes("\u0670") ||
      ((m.base === "و" || m.base === "ي") && m.marks.includes(SUKOON) && p?.marks.includes("\u064E")); // leen
    if (isMadd && !lab.slice(m.s, m.e).some(Boolean) && !lastC.marks.includes(SHADDA)) {
      // colour the madd letter (for a dagger alef, the letter that carries it)
      for (let i = m.s; i < m.e; i++) lab[i] = "madd_arid";
    }
  }
  return lab;
}

/** split a word (starting at offset `at` in the ayah) into coloured pieces */
export function pieces(word: string, at: number, lab: (Rule | null)[]): { t: string; r: Rule | null }[] {
  const out: { t: string; r: Rule | null }[] = [];
  for (let i = 0; i < word.length; i++) {
    const r = lab[at + i] ?? null;
    if (out.length && out[out.length - 1].r === r) out[out.length - 1].t += word[i];
    else out.push({ t: word[i], r });
  }
  return out;
}

const cache = new Map<number, (Rule | null)[]>();
export function ayahTajweed(ayah: number, text: string) {
  let v = cache.get(ayah);
  if (!v) cache.set(ayah, (v = tajweed(text)));
  return v;
}

/** the rules found in an ayah, in reading order, with the words they occur in */
export function rulesIn(text: string): { rule: Rule; word: string }[] {
  const lab = tajweed(text);
  const words = text.split(" ");
  const out: { rule: Rule; word: string }[] = [];
  let at = 0;
  for (const w of words) {
    const seen = new Set<Rule>();
    for (let i = 0; i < w.length; i++) {
      const r = lab[at + i];
      if (r && !seen.has(r)) {
        seen.add(r);
        out.push({ rule: r, word: w });
      }
    }
    at += w.length + 1;
  }
  return out;
}
