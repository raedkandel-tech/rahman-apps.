import { useSyncExternalStore } from "react";

export type StepResult = { stars: number; score: number; at: string };
/** one measured speaking turn (for the fluency chart) */
export type Talk = { at: string; unit: string; secs: number; words: number; wpm: number; fillers: number; pauses: number; score: number };
/** spaced review: a phrase's box (0..6) and the day it is due */
export type Card = { box: number; due: string };
const GAPS = [1, 2, 4, 7, 15, 30, 60];
export type State = {
  v: 1;
  /** first name (kept for older backups; the same as first) */
  name: string;
  first: string;
  father: string;
  family: string;
  gender: "m" | "f";
  /** institute / school name and logo (data URL) printed on certificates and share images */
  org: string;
  logo: string;
  lastProg: string;
  lastLevel: Record<string, string>;
  started: boolean;
  goal: number; // daily XP goal
  xp: number;
  done: Record<string, StepResult>;
  streak: { count: number; best: number; last: string };
  daily: { date: string; xp: number };
  history: Record<string, number>; // date -> xp
  badges: string[];
  settings: { rate: number; voice: string; sounds: boolean; autoplay: boolean; accent: "us" | "uk"; lang: "ar" | "en"; ipa: boolean; offline: string[]; hideAr: boolean };
  talks: Talk[];
  cards: Record<string, Card>;
  lastBackup: string;
};

const KEY = "talaqa:v1";
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const fresh = (): State => ({
  v: 1,
  name: "",
  first: "",
  father: "",
  family: "",
  gender: "m",
  org: "",
  logo: "",
  lastProg: "",
  lastLevel: {},
  started: false,
  goal: 30,
  xp: 0,
  done: {},
  streak: { count: 0, best: 0, last: "" },
  daily: { date: today(), xp: 0 },
  history: {},
  badges: [],
  settings: { rate: 1, voice: "", sounds: true, autoplay: true, accent: "us", lang: "ar", ipa: true, offline: [], hideAr: false },
  talks: [],
  cards: {},
  lastBackup: "",
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch {}
  return fresh();
}

export function normalize(x: unknown): State {
  const f = fresh();
  if (!x || typeof x !== "object") throw new Error("bad");
  const s = x as Partial<State>;
  if (s.v !== 1 || typeof s.done !== "object") throw new Error("bad");
  if (s.name && !s.first) s.first = s.name;
  return { ...f, ...s, settings: { ...f.settings, ...(s.settings || {}) }, streak: { ...f.streak, ...(s.streak || {}) }, daily: { ...f.daily, ...(s.daily || {}) } } as State;
}

let state: State = load();
const subs = new Set<() => void>();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
  subs.forEach((f) => f());
}

/** Called after every change (used by the automatic backup). */
export function subscribe(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}
export function getState() {
  return state;
}
export function setState(fn: (s: State) => State) {
  state = fn(state);
  save();
}
export function useStore(): State {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
}

/** The learner's three-part name as printed on certificates. */
export const fullName = (s: State) => [s.first, s.father, s.family].map((x) => x.trim()).filter(Boolean).join(" ");

/** Daily XP resets at midnight; the streak breaks if a whole day is missed. */
export function rollDay() {
  const t = today();
  setState((s) => {
    let streak = s.streak;
    if (streak.last && streak.last !== t && streak.last !== yesterday()) streak = { ...streak, count: 0 };
    const daily = s.daily.date === t ? s.daily : { date: t, xp: 0 };
    return { ...s, streak, daily };
  });
}

export const BADGES: Record<string, { icon: string; name: string; nameEn: string; desc: string; descEn: string }> = {
  first: { icon: "🌱", name: "البداية", nameEn: "First step", desc: "أنهيت أول درس", descEn: "Finished your first lesson" },
  streak3: { icon: "🔥", name: "ثلاثة أيام", nameEn: "3-day streak", desc: "تدرّبت 3 أيام متتالية", descEn: "Practised 3 days in a row" },
  streak7: { icon: "⚡", name: "أسبوع كامل", nameEn: "Full week", desc: "تدرّبت 7 أيام متتالية", descEn: "Practised 7 days in a row" },
  streak30: { icon: "🏆", name: "شهر من الالتزام", nameEn: "A month strong", desc: "تدرّبت 30 يوماً متتالية", descEn: "Practised 30 days in a row" },
  xp500: { icon: "⭐", name: "500 نقطة", nameEn: "500 XP", desc: "جمعت 500 نقطة خبرة", descEn: "Earned 500 XP" },
  xp2000: { icon: "🌟", name: "2000 نقطة", nameEn: "2000 XP", desc: "جمعت 2000 نقطة خبرة", descEn: "Earned 2000 XP" },
  perfect: { icon: "💯", name: "الإتقان", nameEn: "Perfect", desc: "أنهيت تمريناً بلا أي خطأ", descEn: "Finished an exercise with no mistakes" },
  F1: { icon: "🔤", name: "بطل الحروف", nameEn: "Alphabet hero", desc: "تعلّمت الحروف الإنجليزية كلها", descEn: "Learned the whole English alphabet" },
  F2: { icon: "🧸", name: "كلماتي الأولى", nameEn: "First words", desc: "تعلّمت 80 كلمة أساسية", descEn: "Learned 80 everyday words" },
  F3: { icon: "📐", name: "أساس القواعد", nameEn: "Grammar basics", desc: "أتقنت القواعد الأساسية", descEn: "Mastered the basic grammar" },
  F4: { icon: "📚", name: "قارئ صغير", nameEn: "Young reader", desc: "قرأت وكتبت نصوصاً قصيرة", descEn: "Read and wrote short texts" },
  A1: { icon: "🥉", name: "شهادة A1", nameEn: "A1 certificate", desc: "اجتزت اختبار المستوى المبتدئ", descEn: "Passed the beginner test" },
  A2: { icon: "🥈", name: "شهادة A2", nameEn: "A2 certificate", desc: "اجتزت اختبار المستوى الأساسي", descEn: "Passed the elementary test" },
  B1: { icon: "🥇", name: "شهادة B1", nameEn: "B1 certificate", desc: "اجتزت اختبار المستوى المتوسط", descEn: "Passed the intermediate test" },
  B2: { icon: "🎖️", name: "شهادة B2", nameEn: "B2 certificate", desc: "اجتزت اختبار المستوى فوق المتوسط", descEn: "Passed the upper-intermediate test" },
  C1: { icon: "🏅", name: "شهادة C1", nameEn: "C1 certificate", desc: "اجتزت اختبار المستوى المتقدم", descEn: "Passed the advanced test" },
  C2: { icon: "👑", name: "شهادة C2", nameEn: "C2 certificate", desc: "وصلت إلى الإتقان والطلاقة", descEn: "Reached mastery and fluency" },
  D1: { icon: "📘", name: "أساسيات الدعوة", nameEn: "Dawah basics", desc: "أتممت المرحلة الأولى من كورس الدعوة", descEn: "Finished stage 1 of the Dawah course" },
  D2: { icon: "🌌", name: "محاور الملحدين", nameEn: "Talking with atheists", desc: "أتممت مرحلة الحوار مع الملحدين", descEn: "Finished the stage on atheism" },
  D3: { icon: "📜", name: "محاور أهل الكتاب", nameEn: "People of the Book", desc: "أتممت مرحلة الحوار مع أهل الكتاب", descEn: "Finished the stage on Christians and Jews" },
  D4: { icon: "🌅", name: "محاور واثق", nameEn: "Confident speaker", desc: "أتممت مستوى C1 في الدعوة", descEn: "Finished Dawah level C1" },
  D0: { icon: "🤝", name: "أول خطوة دعوية", nameEn: "First Dawah words", desc: "أتممت مستوى A1 في الدعوة", descEn: "Finished Dawah level A1" },
  D5: { icon: "🎙️", name: "داعية بالإنجليزية", nameEn: "Dawah in English", desc: "أتممت كورس الدعوة حتى C2", descEn: "Finished the Dawah course up to C2" },
  A0: { icon: "🧱", name: "الأساس المتين", nameEn: "Solid start", desc: "أتممت مستوى A0 للكبار", descEn: "Finished level A0 for adults" },
  GA1: { icon: "📗", name: "قواعد A1", nameEn: "Grammar A1", desc: "أتممت المستوى A1 في منهج الكبار", descEn: "Finished A1 in English for Adults" },
  GA2: { icon: "📘", name: "قواعد A2", nameEn: "Grammar A2", desc: "أتممت المستوى A2 في منهج الكبار", descEn: "Finished A2 in English for Adults" },
  GB1: { icon: "📙", name: "قواعد B1", nameEn: "Grammar B1", desc: "أتممت المستوى B1 في منهج الكبار", descEn: "Finished B1 in English for Adults" },
  GB2: { icon: "📕", name: "قواعد B2", nameEn: "Grammar B2", desc: "أتممت المستوى B2 في منهج الكبار", descEn: "Finished B2 in English for Adults" },
  GC1: { icon: "🎓", name: "قواعد C1", nameEn: "Grammar C1", desc: "أتممت المستوى C1 في منهج الكبار", descEn: "Finished C1 in English for Adults" },
  GC2: { icon: "🏛️", name: "قواعد C2", nameEn: "Grammar C2", desc: "أتممت منهج الكبار حتى C2", descEn: "Finished English for Adults up to C2" },
  KA1: { icon: "👋", name: "متحدث صغير A1", nameEn: "Little talker A1", desc: "أتممت محادثة الصغار A1", descEn: "Finished Kids' Conversation A1" },
  KA2: { icon: "🎈", name: "متحدث صغير A2", nameEn: "Little talker A2", desc: "أتممت محادثة الصغار A2", descEn: "Finished Kids' Conversation A2" },
  KB1: { icon: "🦁", name: "مغامر B1", nameEn: "Adventurer B1", desc: "أتممت محادثة الصغار B1", descEn: "Finished Kids' Conversation B1" },
  KB2: { icon: "📖", name: "راوي القصص B2", nameEn: "Storyteller B2", desc: "أتممت محادثة الصغار B2", descEn: "Finished Kids' Conversation B2" },
  KC1: { icon: "🔬", name: "مفكّر صغير C1", nameEn: "Young thinker C1", desc: "أتممت محادثة الصغار C1", descEn: "Finished Kids' Conversation C1" },
  FW1: { icon: "🗣️", name: "لا أتوقف", nameEn: "Keep talking", desc: "أتممت الأسبوع الأول من كورس الطلاقة", descEn: "Finished week 1 of the fluency course" },
  FW2: { icon: "🎶", name: "كأهل اللغة", nameEn: "Sounding natural", desc: "أتممت الأسبوع الثاني من كورس الطلاقة", descEn: "Finished week 2 of the fluency course" },
  FW3: { icon: "⚡", name: "سريع البديهة", nameEn: "Quick thinker", desc: "أتممت الأسبوع الثالث من كورس الطلاقة", descEn: "Finished week 3 of the fluency course" },
  FW4: { icon: "🎓", name: "متحدث طليق", nameEn: "Fluent speaker", desc: "أتممت كورس الطلاقة في 30 يوماً", descEn: "Finished Fluency in 30 Days" },
  KC2: { icon: "🌍", name: "قائد صغير C2", nameEn: "Young leader C2", desc: "أتممت محادثة الصغار حتى C2", descEn: "Finished Kids' Conversation up to C2" },
};

/** Records a finished step, adds XP, updates the streak and returns badges earned now. */
export function complete(key: string, score: number, stars: number, xp: number, extraBadges: string[] = []): string[] {
  const t = today();
  const before = state.badges;
  setState((s) => {
    const prev = s.done[key];
    const best = prev && prev.stars >= stars ? prev : { stars, score, at: new Date().toISOString() };
    const daily = s.daily.date === t ? { date: t, xp: s.daily.xp + xp } : { date: t, xp };
    let streak = s.streak;
    if (streak.last !== t) {
      const count = streak.last === yesterday() ? streak.count + 1 : 1;
      streak = { count, best: Math.max(streak.best, count), last: t };
    }
    const total = s.xp + xp;
    const b = new Set(s.badges);
    b.add("first");
    if (streak.count >= 3) b.add("streak3");
    if (streak.count >= 7) b.add("streak7");
    if (streak.count >= 30) b.add("streak30");
    if (total >= 500) b.add("xp500");
    if (total >= 2000) b.add("xp2000");
    extraBadges.forEach((x) => b.add(x));
    return {
      ...s,
      xp: total,
      done: { ...s.done, [key]: best },
      daily,
      streak,
      history: { ...s.history, [t]: (s.history[t] || 0) + xp },
      badges: [...b],
    };
  });
  return state.badges.filter((x) => !before.includes(x));
}

const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Saves a measured speaking turn. */
export function addTalk(x: Omit<Talk, "at">) {
  if (x.words < 3) return;
  setState((s) => ({ ...s, talks: [...(s.talks || []), { ...x, at: new Date().toISOString() }].slice(-400) }));
}
/** Puts newly learned phrases into the review deck (due tomorrow). */
export function addCards(en: string[]) {
  setState((s) => {
    const cards = { ...(s.cards || {}) };
    let changed = false;
    for (const e of en) if (!cards[e]) { cards[e] = { box: 0, due: addDays(1) }; changed = true; }
    return changed ? { ...s, cards } : s;
  });
}
export const dueCards = (s: State) => Object.entries(s.cards || {}).filter(([, c]) => c.due <= today()).map(([k]) => k);
/** Knew it: the next review is further away. Forgot it: back to tomorrow. */
export function gradeCard(en: string, knew: boolean) {
  setState((s) => {
    const c = s.cards[en] ?? { box: 0, due: today() };
    const box = knew ? Math.min(GAPS.length - 1, c.box + 1) : 0;
    return { ...s, cards: { ...s.cards, [en]: { box, due: addDays(knew ? GAPS[box] : 1) } } };
  });
}

export function resetProgress() {
  setState((s) => ({ ...fresh(), name: s.name, first: s.first, father: s.father, family: s.family, gender: s.gender, org: s.org, logo: s.logo, started: true, goal: s.goal, settings: s.settings }));
}
export function replaceState(next: State) {
  state = next;
  save();
}

// Ask the browser to keep our data even when the phone is low on space.
try {
  navigator.storage?.persist?.();
} catch {}
