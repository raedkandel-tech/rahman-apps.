// Measures a spoken answer: speed, hesitation, repetition, variety, linking words and the target phrases.
// Works on the text the phone's speech recognition writes, plus the time spoken and the long pauses.
import { listen, stopListening, words } from "./speech";
import { t } from "./i18n";

const FILLERS = ["um", "umm", "uh", "uhh", "er", "erm", "ah", "hmm", "mm"];
const SOFT_FILLERS = ["you know", "i mean", "kind of", "sort of", "like"];
export const LINKERS = [
  "however", "moreover", "furthermore", "although", "though", "because", "since", "therefore", "so", "but", "and then",
  "first", "firstly", "secondly", "finally", "in addition", "on top of that", "having said that", "on the other hand",
  "for example", "for instance", "in fact", "actually", "as a result", "that's why", "which means", "whereas", "while",
  "to be honest", "in other words", "what's more", "after that", "eventually", "in the end", "overall", "to sum up",
];

export type Analysis = {
  words: number;
  secs: number;
  wpm: number;
  fillers: number;
  repeats: number;
  pauses: number;
  variety: number; // unique / all words (0..1)
  linkers: string[];
  targetsUsed: string[];
  targetsMissed: string[];
  score: number; // 0..1
  tips: string[];
};

const norm = (s: string) => ` ${words(s).join(" ")} `;
/** a target phrase counts as used when most of its key words appear in order */
function usedPhrase(said: string, target: string) {
  const key = words(target.replace(/\.\.\.|…/g, " ").replace(/\(.*?\)/g, " "));
  if (!key.length) return false;
  const s = words(said);
  let j = 0, hit = 0;
  for (const w of key) {
    const k = s.indexOf(w, j);
    if (k >= 0) { hit++; j = k + 1; }
  }
  return hit / key.length >= (key.length <= 3 ? 1 : 0.75);
}

export function analyse(text: string, opts: { secs?: number; pauses?: number; targets?: string[]; expectSecs?: number } = {}): Analysis {
  const ws = words(text);
  const n = ws.length;
  const secs = opts.secs ?? 0;
  const wpm = secs >= 5 ? Math.round(n / (secs / 60)) : 0;
  const all = norm(text);
  let fillers = ws.filter((w) => FILLERS.includes(w)).length;
  for (const f of SOFT_FILLERS) fillers += Math.max(0, all.split(` ${f} `).length - 1 - (f === "like" ? 1 : 0));
  let repeats = 0;
  for (let i = 1; i < n; i++) if (ws[i] === ws[i - 1] && !["very", "so", "that", "had"].includes(ws[i])) repeats++;
  const content = ws.filter((w) => !FILLERS.includes(w));
  const variety = content.length ? new Set(content).size / content.length : 0;
  const linkers = LINKERS.filter((l) => all.includes(` ${l} `));
  const targets = opts.targets ?? [];
  const targetsUsed = targets.filter((x) => usedPhrase(text, x));
  const targetsMissed = targets.filter((x) => !targetsUsed.includes(x));
  const pauses = opts.pauses ?? 0;

  // score: speed, length, smoothness, variety, linking, target phrases
  const parts: [number, number][] = [];
  if (wpm) parts.push([Math.min(1, wpm / 120), 3]);
  const expectWords = opts.expectSecs ? (opts.expectSecs / 60) * 100 : 40;
  parts.push([Math.min(1, n / expectWords), 2]);
  const perMin = secs >= 10 ? (fillers + repeats + pauses) / (secs / 60) : (fillers + repeats) / Math.max(1, n / 25);
  parts.push([Math.max(0, 1 - perMin / 8), 2]);
  parts.push([Math.min(1, variety / 0.55), 1]);
  parts.push([Math.min(1, linkers.length / 3), 1]);
  if (targets.length) parts.push([targetsUsed.length / Math.min(targets.length, 3), 2]);
  const score = n < 3 ? 0 : Math.min(1, parts.reduce((a, [v, w]) => a + v * w, 0) / parts.reduce((a, [, w]) => a + w, 0));

  const tips: string[] = [];
  if (wpm && wpm < 90) tips.push(t("سرعتك بطيئة: لا تبحث عن الكلمة المثالية، قل أول كلمة مناسبة وتابع.", "You're slow: don't hunt for the perfect word; say the first good one and keep going."));
  else if (wpm > 175) tips.push(t("سريع جداً: خفّف السرعة قليلاً وتوقف عند نهاية الفكرة.", "Very fast: slow down a little and pause at the end of each idea."));
  if (pauses >= 3) tips.push(t("توقفات طويلة كثيرة: املأها بعبارة تكسب بها الوقت مثل «Let me think…» أو «The thing is…».", "Many long pauses: fill them with a staller like “Let me think…” or “The thing is…”."));
  if (fillers >= 4) tips.push(t("أكثرت من um/uh/like: استبدلها بوقفة قصيرة صامتة.", "Too many um/uh/like: replace them with a short silent pause."));
  if (repeats >= 3) tips.push(t("تكرار كلمات متتالية: فكّر في الفكرة كاملة قبل أن تبدأ الجملة.", "Repeated words: picture the whole idea before you start the sentence."));
  if (n >= 30 && variety < 0.45) tips.push(t("مفرداتك تتكرر: جرّب مرادفاً بدل الكلمة نفسها.", "Your words repeat: try a synonym instead of the same word."));
  if (n >= 25 && linkers.length < 2) tips.push(t("اربط أفكارك: However, On top of that, That's why…", "Link your ideas: However, On top of that, That's why…"));
  if (targets.length && targetsMissed.length && targetsUsed.length < Math.min(2, targets.length)) tips.push(t("حاول استعمال عبارات الدرس في كلامك (انظر القائمة).", "Try to use the lesson's phrases (see the list)."));
  if (opts.expectSecs && secs && secs < opts.expectSecs * 0.6) tips.push(t("تكلّمت وقتاً قصيراً: أضف مثالاً أو قصة شخصية لتطيل.", "You spoke briefly: add an example or a personal story."));
  if (!tips.length && n >= 10) tips.push(t("ممتاز! حافظ على هذا الإيقاع.", "Excellent! Keep this rhythm."));
  return { words: n, secs: Math.round(secs), wpm, fillers, repeats, pauses, variety, linkers, targetsUsed, targetsMissed, score, tips };
}

/**
 * Long listening for speaking practice: restarts the recogniser when the phone stops it early,
 * counts the long pauses (no new words for 2.5 s), and measures the time spoken.
 */
export function startTalk(opts: { base?: string; onText: (t: string) => void; onPauses?: (n: number) => void; onError?: (e: string) => void }) {
  let stopped = false;
  let text = opts.base ? opts.base + " " : "";
  let pauses = 0, lastChange = Date.now(), inPause = false;
  const t0 = Date.now();
  const tick = setInterval(() => {
    const gap = Date.now() - lastChange;
    if (!inPause && gap > 2500) { inPause = true; pauses++; opts.onPauses?.(pauses); }
  }, 300);
  const loop = async () => {
    while (!stopped) {
      const base = text;
      const r = await listen({ long: true, onPartial: (p) => { lastChange = Date.now(); inPause = false; opts.onText((base + p).trim()); } });
      if (r.texts[0]) text = (base + r.texts[0]).trim() + " ";
      if (r.error && !r.texts.length && r.error !== "no-speech") { opts.onError?.(r.error); break; }
      if (Date.now() - t0 > 6 * 60 * 1000) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    clearInterval(tick);
  };
  const done = loop();
  return {
    stop: async () => {
      stopped = true;
      stopListening();
      await done;
      clearInterval(tick);
      return { text: text.trim(), secs: (Date.now() - t0) / 1000, pauses };
    },
  };
}
