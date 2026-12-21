import type { Letter, Level, Unit } from "./types";

const L = (up: string, name: string, sound: string, word: string, emoji: string, ar: string, nameUK?: string): Letter => ({
  up,
  low: up.toLowerCase(),
  name,
  nameUK,
  sound,
  word,
  emoji,
  ar,
});

const ALL: Letter[] = [
  L("A", "ay", "æ", "apple", "🍎", "تفاحة"),
  L("B", "bee", "b", "ball", "⚽", "كرة"),
  L("C", "see", "k", "cat", "🐱", "قطة"),
  L("D", "dee", "d", "dog", "🐶", "كلب"),
  L("E", "ee", "ɛ", "egg", "🥚", "بيضة"),
  L("F", "eff", "f", "fish", "🐟", "سمكة"),
  L("G", "jee", "ɡ", "girl", "👧", "بنت"),
  L("H", "aitch", "h", "house", "🏠", "بيت"),
  L("I", "eye", "ɪ", "insect", "🐜", "حشرة"),
  L("J", "jay", "dʒ", "juice", "🧃", "عصير"),
  L("K", "kay", "k", "key", "🔑", "مفتاح"),
  L("L", "el", "l", "lion", "🦁", "أسد"),
  L("M", "em", "m", "moon", "🌙", "قمر"),
  L("N", "en", "n", "nose", "👃", "أنف"),
  L("O", "oh", "ɑ", "octopus", "🐙", "أخطبوط"),
  L("P", "pee", "p", "pen", "🖊️", "قلم"),
  L("Q", "cue", "kw", "queen", "👸", "ملكة"),
  L("R", "are", "r", "rain", "🌧️", "مطر"),
  L("S", "ess", "s", "sun", "☀️", "شمس"),
  L("T", "tee", "t", "tree", "🌳", "شجرة"),
  L("U", "you", "ʌ", "umbrella", "☂️", "مظلة"),
  L("V", "vee", "v", "van", "🚐", "شاحنة صغيرة"),
  L("W", "double you", "w", "water", "💧", "ماء"),
  L("X", "ex", "ks", "box", "📦", "صندوق"),
  L("Y", "why", "j", "yellow", "💛", "أصفر"),
  L("Z", "zee", "z", "zebra", "🦓", "حمار وحشي", "zed"),
];

function unit(id: string, from: number, to: number, emoji: string, tip: string): Unit {
  const letters = ALL.slice(from, to);
  return {
    id,
    kind: "letters",
    title: `Letters ${letters[0].up} to ${letters[letters.length - 1].up}`,
    titleAr: `الحروف من ${letters[0].up} إلى ${letters[letters.length - 1].up}`,
    emoji,
    tip,
    letters,
    phrases: letters.map((l) => ({ en: l.word, ar: l.ar, emoji: l.emoji })),
  };
}

export const ALPHABET = ALL;

export const F1: Level = {
  id: "F1",
  name: "Alphabet and sounds",
  nameAr: "الحروف والأصوات",
  desc: "الحروف الإنجليزية الـ26: اسم كل حرف وصوته وكتابته الكبيرة والصغيرة",
  descEn: "The 26 letters: names, sounds and writing capital and small letters",
  color: "#f43f5e",
  units: [
    unit("f1-1", 0, 7, "🔤", "للإنجليزية 26 حرفاً، ولكل حرف شكلان: كبير (Capital) مثل A، وصغير (small) مثل a. نكتب من اليسار إلى اليمين ←. لكل حرف «اسم» (مثل بي B) و«صوت» داخل الكلمة (مثل بْ في ball)."),
    unit("f1-2", 7, 13, "✏️", "الحرف I يُنطق اسمه «آي» لكن صوته في insect قصير «إ». والحرف J صوته «ج» كما في juice. لاحظ أن الحرف الكبير يُستخدم في أول الجملة وأسماء الأشخاص والأماكن."),
    unit("f1-3", 13, 20, "🖍️", "الحرف Q يأتي غالباً مع U ويُنطقان «كو» كما في queen. والحرف R في اللهجة الأمريكية يُنطق بوضوح في كل مكان، بينما في البريطانية لا يُنطق في آخر الكلمة غالباً (car)."),
    unit("f1-4", 20, 26, "🎨", "الحرف Z اسمه «زي» في اللهجة الأمريكية و«زِد» في البريطانية — استمع للفرق! والحرف X صوته «كس» كما في box، والحرف Y في أول الكلمة صوته «ي» كما في yellow."),
  ],
};
