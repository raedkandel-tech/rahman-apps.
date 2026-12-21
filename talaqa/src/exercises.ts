import type { Letter, Level, Phrase, Unit } from "./content";
import { words } from "./speech";

export type Q =
  | { type: "listen"; en: string; ar: string; options: string[]; answer: string }
  | { type: "meaning"; en: string; ar: string; options: string[]; answer: string }
  | { type: "reverse"; en: string; ar: string; options: string[]; answer: string }
  | { type: "build"; en: string; ar: string; tiles: string[]; answer: string[] }
  | { type: "fill"; en: string; ar: string; before: string; after: string; options: string[]; answer: string }
  | { type: "picture"; en: string; ar: string; emoji: string; options: string[]; answer: string }
  | { type: "first"; en: string; ar: string; emoji: string; options: string[]; answer: string }
  | { type: "hearLetter"; en: string; ar: string; options: string[]; answer: string }
  | { type: "case"; en: string; ar: string; options: string[]; answer: string }
  | { type: "mcq"; en: string; ar: string; options: string[]; answer: string };

export function shuffle<T>(a: T[]): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}
const uniq = <T,>(a: T[]) => [...new Set(a)];

export function unitPool(u: Unit): Phrase[] {
  const seen = new Set<string>();
  const out: Phrase[] = [];
  for (const p of [...u.phrases, ...(u.dialogue?.lines.filter((l) => l.you) || [])]) {
    if (seen.has(p.en)) continue;
    seen.add(p.en);
    out.push({ en: p.en, ar: p.ar, emoji: (p as Phrase).emoji });
  }
  return out;
}
export const levelPool = (l: Level) => l.units.flatMap(unitPool);

const STOP = new Set("the a an and or but to of in on at for with is are am was were be been it this that you your my his her our their we they he she i me do does did not no yes can will would have has had from by as so if than then there what who how why when where which about very just also too".split(" "));

const tilesOf = (en: string) =>
  en.replace(/\(.*?\)/g, " ").replace(/[.,!?;:"“”…—–]/g, " ").split(/\s+/).filter(Boolean);

function distract(answer: string, pool: string[], n: number): string[] {
  const others = shuffle(uniq(pool.filter((x) => x !== answer)));
  return shuffle([answer, ...others.slice(0, n)]);
}

function makeQ(type: Q["type"], p: Phrase, pool: Phrase[]): Q | null {
  const ens = pool.map((x) => x.en);
  const ars = pool.map((x) => x.ar);
  if (type === "picture") {
    if (!p.emoji) return null;
    // only words whose picture is different, so the answer is never ambiguous
    const others = shuffle(uniq(pool.filter((x) => x.emoji && x.emoji !== p.emoji && x.en !== p.en).map((x) => x.en))).slice(0, 3);
    if (others.length < 2) return null;
    return { type, en: p.en, ar: p.ar, emoji: p.emoji, options: shuffle([p.en, ...others]), answer: p.en };
  }
  if (type === "first") {
    if (!p.emoji || !/^[A-Za-z]/.test(p.en)) return null;
    const ans = p.en[0].toUpperCase();
    const others = shuffle(LETTERS.filter((c) => c !== ans)).slice(0, 3);
    return { type, en: p.en, ar: p.ar, emoji: p.emoji, options: shuffle([ans, ...others]), answer: ans };
  }
  if (type === "listen") return { type, en: p.en, ar: p.ar, options: distract(p.en, ens, 3), answer: p.en };
  if (type === "meaning") return { type, en: p.en, ar: p.ar, options: distract(p.ar, ars, 3), answer: p.ar };
  if (type === "reverse") return { type, en: p.en, ar: p.ar, options: distract(p.en, ens, 3), answer: p.en };
  if (type === "build") {
    const ans = tilesOf(p.en);
    if (ans.length < 3 || ans.length > 11) return null;
    const extraWords = shuffle(uniq(pool.flatMap((x) => tilesOf(x.en)).filter((w) => !ans.some((a) => a.toLowerCase() === w.toLowerCase())))).slice(0, ans.length > 7 ? 2 : 3);
    return { type, en: p.en, ar: p.ar, tiles: shuffle([...ans, ...extraWords]), answer: ans };
  }
  // fill in the missing word
  const toks = p.en.replace(/\s*\(.*?\)/g, "").split(" ");
  const cands = toks
    .map((t, i) => ({ i, w: t.replace(/[.,!?;:"“”…]/g, "") }))
    .filter(({ w }) => w.length >= 3 && !STOP.has(w.toLowerCase()) && /^[A-Za-z']+$/.test(w));
  if (!cands.length) return null;
  const pick = cands[Math.floor(Math.random() * cands.length)];
  const raw = toks[pick.i];
  const punct = raw.slice(pick.w.length);
  const pool2 = uniq(pool.flatMap((x) => tilesOf(x.en)).filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase()) && w.toLowerCase() !== pick.w.toLowerCase() && /^[A-Za-z']+$/.test(w)));
  if (pool2.length < 3) return null;
  return {
    type: "fill",
    en: p.en,
    ar: p.ar,
    before: toks.slice(0, pick.i).join(" "),
    after: (punct + " " + toks.slice(pick.i + 1).join(" ")).trim(),
    options: shuffle([pick.w, ...shuffle(pool2).slice(0, 3)]),
    answer: pick.w,
  };
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const ORDER_WORDS: Q["type"][] = ["picture", "listen", "meaning", "reverse", "first", "picture", "listen", "reverse", "meaning", "picture"];
const ORDER: Q["type"][] = ["meaning", "listen", "build", "fill", "reverse", "build", "listen", "fill", "meaning", "build"];

export function makeQuiz(items: Phrase[], pool: Phrase[], count: number, words = false): Q[] {
  const src = shuffle(items);
  const order = words ? ORDER_WORDS : ORDER;
  const out: Q[] = [];
  let i = 0;
  while (out.length < count && i < count * 4) {
    const p = src[i % src.length];
    let type = order[out.length % order.length];
    let q = makeQ(type, p, pool);
    for (const alt of ["reverse", "meaning", "listen"] as const) {
      if (q) break;
      type = alt;
      q = makeQ(type, p, pool);
    }
    if (q) out.push(q);
    i++;
  }
  return out;
}

export function checkBuild(q: Extract<Q, { type: "build" }>, chosen: string[]) {
  return words(chosen.join(" ")).join(" ") === words(q.answer.join(" ")).join(" ");
}

/** Letter units: hear a letter, match capital and small letters, first sound of a picture word. */
export function makeLetterQuiz(letters: Letter[], all: Letter[]): Q[] {
  const out: Q[] = [];
  const others = (c: string, from: string[]) => shuffle(from.filter((x) => x !== c)).slice(0, 3);
  const near = (l: Letter) => uniq([...letters.map((x) => x.up), ...shuffle(all.map((x) => x.up)).slice(0, 4)]);
  for (const l of shuffle(letters)) {
    out.push({ type: "hearLetter", en: l.up, ar: l.ar, options: shuffle([l.up, ...others(l.up, near(l))]), answer: l.up });
    out.push({ type: "case", en: l.up, ar: l.ar, options: shuffle([l.low, ...others(l.low, near(l).map((c) => c.toLowerCase()))]), answer: l.low });
    out.push({ type: "first", en: l.word, ar: l.ar, emoji: l.emoji, options: shuffle([l.up, ...others(l.up, near(l))]), answer: l.up });
  }
  // keep it short and mixed: 10 questions
  const mixed: Q[] = [];
  const byType = ["hearLetter", "first", "case"].map((k) => out.filter((q) => q.type === k));
  for (let i = 0; mixed.length < Math.min(10, out.length); i++) {
    const q = byType[i % 3].shift();
    if (q) mixed.push(q);
    if (byType.every((b) => !b.length)) break;
  }
  return mixed;
}

/** Reading units: the comprehension questions plus sentence-building from the passage. */
export function makeReadingQuiz(u: Unit, pool: Phrase[]): Q[] {
  const r = u.reading!;
  const mcq: Q[] = r.questions.map((q) => ({ type: "mcq", en: q.q, ar: q.ar, options: shuffle(q.options), answer: q.answer }));
  const extra = makeQuiz(r.sentences, pool, 6);
  const out: Q[] = [];
  for (let i = 0; i < Math.max(mcq.length, extra.length); i++) {
    if (mcq[i]) out.push(mcq[i]);
    if (extra[i]) out.push(extra[i]);
  }
  return out;
}
