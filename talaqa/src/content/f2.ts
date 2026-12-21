import type { Level, Phrase, Unit } from "./types";

const W = (en: string, ar: string, emoji: string): Phrase => ({ en, ar, emoji });
const unit = (id: string, title: string, titleAr: string, emoji: string, tip: string, phrases: Phrase[]): Unit => ({ id, kind: "words", title, titleAr, emoji, tip, phrases });

export const F2: Level = {
  id: "F2",
  name: "My first words",
  nameAr: "كلماتي الأولى",
  desc: "الأرقام، الألوان، الحيوانات، العائلة، الطعام، الجسم، البيت والأيام",
  descEn: "Numbers, colours, animals, family, food, body, home and days",
  color: "#f97316",
  units: [
    unit("f2-1", "Numbers 1 to 10", "الأرقام من 1 إلى 10", "🔢", "الأرقام تُكتب بالحروف هكذا: one, two, three… انتبه: الرقم 8 eight يُنطق «إيت» والحرف gh لا يُنطق.", [
      W("one", "واحد", "1️⃣"), W("two", "اثنان", "2️⃣"), W("three", "ثلاثة", "3️⃣"), W("four", "أربعة", "4️⃣"), W("five", "خمسة", "5️⃣"),
      W("six", "ستة", "6️⃣"), W("seven", "سبعة", "7️⃣"), W("eight", "ثمانية", "8️⃣"), W("nine", "تسعة", "9️⃣"), W("ten", "عشرة", "🔟"),
    ]),
    unit("f2-2", "Colours", "الألوان", "🎨", "اللون يأتي قبل الاسم في الإنجليزية: a red car (سيارة حمراء) وليس a car red. الأمريكيون يكتبون color والبريطانيون colour.", [
      W("red", "أحمر", "🔴"), W("blue", "أزرق", "🔵"), W("green", "أخضر", "🟢"), W("yellow", "أصفر", "🟡"), W("black", "أسود", "⚫"),
      W("white", "أبيض", "⚪"), W("orange", "برتقالي", "🟠"), W("brown", "بني", "🟤"), W("purple", "بنفسجي", "🟣"), W("pink", "زهري", "🌸"),
    ]),
    unit("f2-3", "Animals", "الحيوانات", "🐾", "للجمع نضيف s غالباً: one cat ← two cats. لكن بعض الكلمات شاذة: one sheep ← two sheep، و one fish ← two fish.", [
      W("cat", "قطة", "🐱"), W("dog", "كلب", "🐶"), W("bird", "طائر", "🐦"), W("horse", "حصان", "🐴"), W("cow", "بقرة", "🐄"),
      W("sheep", "خروف", "🐑"), W("camel", "جمل", "🐫"), W("chicken", "دجاجة", "🐔"), W("rabbit", "أرنب", "🐰"), W("fish", "سمكة", "🐟"),
    ]),
    unit("f2-4", "Family and people", "العائلة والناس", "👨‍👩‍👧‍👦", "كلمة man (رجل) جمعها men، و woman (امرأة) جمعها women وتُنطق «ويمِن». و child (طفل) جمعها children.", [
      W("mother", "أم", "👩"), W("father", "أب", "👨"), W("brother", "أخ", "👦"), W("sister", "أخت", "👧"), W("baby", "رضيع", "👶"),
      W("grandmother", "جدة", "👵"), W("grandfather", "جد", "👴"), W("man", "رجل", "🧔"), W("woman", "امرأة", "👩‍🦱"), W("friend", "صديق", "🤝"),
    ]),
    unit("f2-5", "Food and drinks", "الطعام والشراب", "🍽️", "بعض الكلمات لا تُعدّ فلا نضيف لها s: water, milk, rice, bread, tea. نقول: some water (بعض الماء) وليس waters.", [
      W("bread", "خبز", "🍞"), W("rice", "أرز", "🍚"), W("milk", "حليب", "🥛"), W("water", "ماء", "💧"), W("tea", "شاي", "🍵"),
      W("apple", "تفاحة", "🍎"), W("banana", "موزة", "🍌"), W("cheese", "جبن", "🧀"), W("meat", "لحم", "🥩"), W("egg", "بيضة", "🥚"),
    ]),
    unit("f2-6", "My body", "جسمي", "🧍", "بعض أعضاء الجسم جمعها شاذ: one foot ← two feet، و one tooth ← two teeth. ونقول my eyes (عيناي) بالجمع.", [
      W("head", "رأس", "🗣️"), W("eye", "عين", "👁️"), W("ear", "أذن", "👂"), W("nose", "أنف", "👃"), W("mouth", "فم", "👄"),
      W("hand", "يد", "✋"), W("foot", "قدم", "🦶"), W("hair", "شعر", "💇"), W("tooth", "سنّ", "🦷"), W("arm", "ذراع", "💪"),
    ]),
    unit("f2-7", "Home and things", "البيت والأشياء", "🏡", "نستخدم a قبل الكلمة التي تبدأ بصوت ساكن (a book) و an قبل التي تبدأ بصوت متحرك (an apple, an egg).", [
      W("house", "بيت", "🏠"), W("door", "باب", "🚪"), W("window", "نافذة", "🪟"), W("bed", "سرير", "🛏️"), W("chair", "كرسي", "🪑"),
      W("table", "طاولة", "🍽️"), W("book", "كتاب", "📕"), W("phone", "هاتف", "📱"), W("car", "سيارة", "🚗"), W("key", "مفتاح", "🔑"),
    ]),
    unit("f2-8", "Days of the week", "أيام الأسبوع", "📅", "أيام الأسبوع تبدأ دائماً بحرف كبير: Monday, Friday. ونقول on Friday (يوم الجمعة).", [
      W("Monday", "الإثنين", "📅"), W("Tuesday", "الثلاثاء", "📅"), W("Wednesday", "الأربعاء", "📅"), W("Thursday", "الخميس", "📅"), W("Friday", "الجمعة", "🕌"),
      W("Saturday", "السبت", "📅"), W("Sunday", "الأحد", "📅"), W("today", "اليوم", "⭐"), W("tomorrow", "غداً", "➡️"), W("yesterday", "أمس", "⬅️"),
    ]),
  ],
};
