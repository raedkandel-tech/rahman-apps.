export type Phrase = { en: string; ar: string; emoji?: string };
export type Line = { you?: boolean; en: string; ar: string };
export type Prompt = { q: string; ar: string; sample: string };

export type Letter = {
  up: string;
  low: string;
  /** how the letter's name is said (fed to the voice): "bee", "zee"… */
  name: string;
  nameUK?: string;
  /** main sound of the letter in IPA */
  sound: string;
  word: string;
  emoji: string;
  ar: string;
};

export type Rule = { title: string; titleEn: string; body: string; examples: Phrase[] };
export type Question = { q: string; ar: string; options: string[]; answer: string };
export type Reading = { title: string; sentences: Phrase[]; questions: Question[] };

export type UnitKind = "conversation" | "letters" | "words" | "grammar" | "reading" | "fluency";

export type Unit = {
  id: string;
  kind?: UnitKind; // default: conversation
  title: string;
  titleAr: string;
  emoji: string;
  /** short Arabic tip shown before the lesson (grammar, culture, or manners) */
  tip: string;
  /** words, phrases or example sentences used for learning and exercises */
  phrases: Phrase[];
  letters?: Letter[];
  rules?: Rule[];
  reading?: Reading;
  /** role-play: "you" lines are the learner's lines */
  dialogue?: { partner: string; scene: string; lines: Line[] };
  /** free speaking prompts with a model answer */
  prompts?: Prompt[];
  /** fluency course: short natural passage, one sentence per item, to shadow (listen and repeat at once) */
  shadow?: string[];
  /** fluency course: one topic spoken three times, each round shorter (the 4-3-2 technique) */
  talk?: { topic: string; ar: string; targets: string[]; sample: string };
};

export type Level = {
  id: string;
  /** short label on the level chip: A0, A1 … C2 (or a stage number) */
  tag?: string;
  name: string;
  nameAr: string;
  desc: string;
  descEn?: string;
  color: string;
  units: Unit[];
};

export type ProgramId = "kids" | "adults" | "talk" | "kidsTalk" | "dawah" | "fluency";

/** Colours of a program's interface (they replace the brand colours while it is open). */
export type Theme = { c50: string; c100: string; c500: string; c600: string; c700: string; c900: string; from: string; to: string; bg: string };

export type Program = {
  id: ProgramId;
  kids: boolean;
  icon: string;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  /** level range shown on the card, e.g. "A0 → C2" */
  range: string;
  /** pictures for the program's banner */
  pics: string[];
  theme: Theme;
  levels: Level[];
  note?: string;
  noteEn?: string;
};
