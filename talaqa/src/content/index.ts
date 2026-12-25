import type { Level, Program, ProgramId, Unit } from "./types";
import { F1 } from "./f1";
import { F2 } from "./f2";
import { F3 } from "./f3";
import { F4 } from "./f4";
import { A1 } from "./a1";
import { A2 } from "./a2";
import { B1 } from "./b1";
import { B2 } from "./b2";
import { C1 } from "./c1";
import { C2 } from "./c2";
import { D1 } from "./dawah1";
import { D2 } from "./dawah2";
import { D3 } from "./dawah3";
import { D4 } from "./dawah4";
import { D0, D5 } from "./dawah0";
import { ENGLISH_LEVELS } from "./eng";
import { KIDS_TALK_LEVELS } from "./kidstalk";
import { FW1 } from "./fluency1";
import { FW2 } from "./fluency2";
import { FW3 } from "./fluency3";
import { FW4 } from "./fluency4";

export * from "./types";
export { ALPHABET } from "./f1";

const DESC_EN: Record<string, string> = {
  A1: "Greetings, introductions, family, food and shopping",
  A2: "Directions, the past, travel, the doctor, plans and calls",
  B1: "Work, opinions, experiences, complaints and advice",
  B2: "Debate, job interviews, hypotheticals, negotiating and stories",
  C1: "Hedging, presentations, persuasion, idioms, diplomacy",
  C2: "Rhetoric, humour, academic talk, tough questions, full fluency",
  D1: "Key Islamic terms, manners of dialogue, Tawhid, the Prophet and the Quran",
  D2: "God's existence, the problem of evil, morality and purpose",
  D3: "Common ground, Jesus in Islam, sin and salvation, Moses and the Torah",
  D4: "Women in Islam, violence, hostile questions, the invitation",
};
for (const l of [A1, A2, B1, B2, C1, C2, D1, D2, D3, D4]) l.descEn = DESC_EN[l.id];
for (const l of [A1, A2, B1, B2, C1, C2]) l.tag = l.id;
D1.tag = "A2";
D2.tag = "B1";
D3.tag = "B2";
D4.tag = "C1";
F1.tag = "1";
F2.tag = "2";
F3.tag = "3";
F4.tag = "4";

/** Adults from zero: the alphabet and the basic grammar (shared with the children's course). */
export const A0: Level = {
  id: "A0",
  tag: "A0",
  name: "Starting from zero",
  nameAr: "البداية من الصفر",
  desc: "الحروف الإنجليزية وأصواتها، ثم القواعد الأساسية: a/an، فعل الكون، have، المضارع البسيط، can وحروف الجر",
  descEn: "The alphabet and its sounds, then basic grammar: a/an, to be, have, present simple, can and prepositions",
  color: "#64748b",
  units: [...F1.units, ...F3.units],
};

export const FOUNDATION_IDS = ["F1", "F2", "F3", "F4", "A0"];

export const PROGRAMS: Program[] = [
  {
    id: "fluency",
    kids: false,
    icon: "🚀",
    title: "الطلاقة في 30 يوماً",
    titleEn: "Fluency in 30 Days",
    subtitle: "للمتقدمين (B2 فما فوق): محاكاة، 3 جولات كلام بالمؤقّت، وتقرير فوري عن سرعتك وتردّدك وعباراتك",
    subtitleEn: "For advanced learners (B2+): shadowing, timed 3-round speaking, and an instant report on your speed, hesitation and phrases",
    range: "30 يوماً",
    pics: ["🎤", "⏱️", "📈", "🎓"],
    theme: { c50: "#eff6ff", c100: "#dbeafe", c500: "#3b82f6", c600: "#2563eb", c700: "#1d4ed8", c900: "#1e3a8a", from: "#1e3a8a", to: "#7c3aed", bg: "#f5f7fc" },
    levels: [FW1, FW2, FW3, FW4],
    note: "يومياً 30–40 دقيقة: تعلّم العبارات ← المحاكاة ← 3 جولات كلام ← أسئلة سريعة. تحتاج ميكروفوناً وإنترنت للتقرير الصوتي.",
    noteEn: "30–40 minutes a day: phrases → shadowing → 3 speaking rounds → quick questions. The speaking report needs the mic and internet.",
  },
  {
    id: "kids",
    kids: true,
    icon: "🧸",
    title: "إنجليزي الصغار",
    titleEn: "English for Kids",
    subtitle: "الحروف بالصور، كلماتي الأولى، قواعد سهلة، وقصص قصيرة",
    subtitleEn: "Picture letters, first words, easy grammar and short stories",
    range: "1 → 4",
    pics: ["🦁", "🍎", "🎈", "🐰", "🚀", "🌈"],
    theme: { c50: "#fff7ed", c100: "#ffedd5", c500: "#f97316", c600: "#ea580c", c700: "#c2410c", c900: "#7c2d12", from: "#fb923c", to: "#f43f5e", bg: "#fffaf3" },
    levels: [F1, F2, F3, F4],
  },
  {
    id: "adults",
    kids: false,
    icon: "📘",
    title: "الإنجليزية للكبار",
    titleEn: "English for Adults",
    subtitle: "منهج متدرّج من الصفر: الحروف والقواعد والقراءة والإملاء حتى أعلى مستوى",
    subtitleEn: "A step-by-step course from zero: letters, grammar, reading and dictation up to the top level",
    range: "A0 → C2",
    pics: ["📚", "✍️", "🎓", "🧠"],
    theme: { c50: "#eef2ff", c100: "#e0e7ff", c500: "#6366f1", c600: "#4f46e5", c700: "#4338ca", c900: "#312e81", from: "#312e81", to: "#6366f1", bg: "#f5f6fb" },
    levels: [A0, ...ENGLISH_LEVELS],
  },
  {
    id: "talk",
    kids: false,
    icon: "💬",
    title: "المحادثة للكبار",
    titleEn: "Conversation for Adults",
    subtitle: "مواقف حقيقية: التعارف، السفر، العمل، النقاش والعروض — مع حوارات تمثيلية وتحدّث حر",
    subtitleEn: "Real situations: introductions, travel, work, debate and presentations — with role-plays and free speaking",
    range: "A1 → C2",
    pics: ["🗣️", "✈️", "💼", "☕"],
    theme: { c50: "#f0fdfa", c100: "#ccfbf1", c500: "#14b8a6", c600: "#0d9488", c700: "#0f766e", c900: "#134e4a", from: "#0f766e", to: "#0891b2", bg: "#f4f8f7" },
    levels: [A1, A2, B1, B2, C1, C2],
  },
  {
    id: "kidsTalk",
    kids: true,
    icon: "🎈",
    title: "محادثة الصغار",
    titleEn: "Kids' Conversation",
    subtitle: "حوارات ممتعة بالصور: الأصدقاء، المدرسة، الحديقة، القصص — حتى العروض الكبيرة",
    subtitleEn: "Fun picture dialogues: friends, school, the park, stories — up to big presentations",
    range: "A1 → C2",
    pics: ["🧒", "🐶", "🎂", "🌍"],
    theme: { c50: "#faf5ff", c100: "#f3e8ff", c500: "#a855f7", c600: "#9333ea", c700: "#7e22ce", c900: "#581c87", from: "#8b5cf6", to: "#06b6d4", bg: "#fbf8ff" },
    levels: KIDS_TALK_LEVELS,
  },
  {
    id: "dawah",
    kids: false,
    icon: "🕌",
    title: "الدعوة إلى الله بالإنجليزية",
    titleEn: "Dawah in English",
    subtitle: "محادثة دعوية من أول تحية حتى الندوات العامة: التعريف بالإسلام والحوار والرد على الأسئلة بالحكمة",
    subtitleEn: "Dawah conversation from the first greeting to public talks: explaining Islam, dialogue and answering questions with wisdom",
    range: "A1 → C2",
    pics: ["🕌", "📖", "🤝", "🌙"],
    theme: { c50: "#ecfdf5", c100: "#d1fae5", c500: "#10b981", c600: "#059669", c700: "#047857", c900: "#064e3b", from: "#064e3b", to: "#0d9488", bg: "#f3f8f5" },
    levels: [D0, D1, D2, D3, D4, D5],
    note: "المحتوى تعليمي يركّز على اللغة وأدب الحوار؛ وللمسائل العلمية الدقيقة يُرجع إلى أهل العلم.",
    noteEn: "This course focuses on language and good manners in dialogue; for detailed religious questions, refer to qualified scholars.",
  },
];

export const getProgram = (id: string): Program => PROGRAMS.find((p) => p.id === id) ?? PROGRAMS[0];

/** Every level once (A0 shares its units with the children's course). */
export const ALL_LEVELS: Level[] = [...new Map(PROGRAMS.flatMap((p) => p.levels).map((l) => [l.id, l])).values()];

/** Short label of a level: "A1", "C2" or a stage number. */
export const levelTag = (l: Level) => l.tag ?? l.id;

export type StepKind = "learn" | "practice" | "dialogue" | "speak" | "letters" | "trace" | "spell" | "grammar" | "read" | "dictation" | "shadow" | "talk";

export const STEP_META: Record<StepKind, { ar: string; en: string; icon: string }> = {
  learn: { ar: "تعلّم", en: "Learn", icon: "📖" },
  letters: { ar: "تعلّم الحروف", en: "Letters", icon: "🔤" },
  trace: { ar: "اكتب بإصبعك", en: "Trace", icon: "✍️" },
  spell: { ar: "تهجئة وكتابة", en: "Spell", icon: "🔡" },
  grammar: { ar: "القاعدة", en: "Grammar", icon: "📐" },
  read: { ar: "قراءة وفهم", en: "Reading", icon: "📰" },
  practice: { ar: "تمارين", en: "Practice", icon: "🎯" },
  dialogue: { ar: "محادثة", en: "Dialogue", icon: "💬" },
  speak: { ar: "تحدّث بحرية", en: "Speak", icon: "🎤" },
  dictation: { ar: "إملاء", en: "Dictation", icon: "🎧" },
  shadow: { ar: "المحاكاة", en: "Shadowing", icon: "🔁" },
  talk: { ar: "3 جولات كلام", en: "3 speaking rounds", icon: "⏱️" },
};

export function stepsFor(u: Unit): StepKind[] {
  switch (u.kind) {
    case "letters":
      return ["letters", "trace", "practice"];
    case "words":
      return ["learn", "spell", "practice"];
    case "grammar":
      return ["grammar", "practice", "dictation"];
    case "reading":
      return ["read", "practice", "dictation"];
    case "fluency":
      return ["learn", "shadow", "talk", "speak"].filter((k) => k !== "speak" || !!u.prompts?.length) as StepKind[];
    default:
      return ["learn", "practice", "dialogue", "speak"];
  }
}

export const stepKey = (unitId: string, kind: StepKind) => `${unitId}:${kind}`;
export const testKey = (levelId: string) => `${levelId}:test`;
export const levelKeys = (lv: Level) => [...lv.units.flatMap((u) => stepsFor(u).map((s) => stepKey(u.id, s))), testKey(lv.id)];

/** Ordered list of every step of a program (everything is open; this only suggests what to do next). */
export function programKeys(p: Program): string[] {
  return p.levels.flatMap(levelKeys);
}

/** The first step that is not finished yet, in a level or a whole program. */
export function nextInLevel(l: Level, done: Record<string, unknown>): string | null {
  return levelKeys(l).find((k) => !done[k]) ?? null;
}
export function nextKey(p: Program, done: Record<string, unknown>): string | null {
  return programKeys(p).find((k) => !done[k]) ?? null;
}

/** Finds a unit, preferring the given program (A0 and the children's course share units). */
export function findUnit(id: string, progId?: string): { unit: Unit; level: Level; program: Program } | null {
  const order = progId ? [getProgram(progId), ...PROGRAMS] : PROGRAMS;
  for (const p of order) for (const l of p.levels) for (const u of l.units) if (u.id === id) return { unit: u, level: l, program: p };
  return null;
}
export function findLevel(id: string, progId?: string): { level: Level; program: Program; index: number } | null {
  const order = progId ? [getProgram(progId), ...PROGRAMS] : PROGRAMS;
  for (const p of order) {
    const i = p.levels.findIndex((l) => l.id === id);
    if (i >= 0) return { level: p.levels[i], program: p, index: i };
  }
  return null;
}

export function levelProgress(level: Level, done: Record<string, unknown>): number {
  const keys = levelKeys(level);
  return keys.filter((k) => done[k]).length / keys.length;
}

/** Every English text the app can say aloud (used to build the recorded audio). */
export function allSpokenTexts(): string[] {
  const out = new Set<string>();
  const add = (s?: string) => s && out.add(s);
  for (const l of ALL_LEVELS)
      for (const u of l.units) {
        u.phrases.forEach((p) => add(p.en));
        u.letters?.forEach((x) => {
          add(x.up);
          add(x.word);
          add(`${x.up} is for ${x.word}.`);
        });
        u.rules?.forEach((r) => r.examples.forEach((e) => add(e.en)));
        u.reading?.sentences.forEach((s) => add(s.en));
        u.reading?.questions.forEach((q) => (add(q.q), q.options.forEach(add)));
        u.dialogue?.lines.forEach((x) => add(x.en));
        u.prompts?.forEach((p) => (add(p.q), add(p.sample)));
        u.shadow?.forEach(add);
        if (u.talk) (add(u.talk.topic), add(u.talk.sample));
      }
  EXTRA_TEXTS.forEach(add);
  return [...out].filter((x) => x.trim());
}
/** Sentences the app says outside the lessons. */
export const EXTRA_TEXTS = ["Welcome! Let's begin.", "Hello! Welcome to Talaqa. Let's practise English together.", "Congratulations!"];
