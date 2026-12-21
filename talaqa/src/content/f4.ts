import type { Level, Phrase, Question, Unit } from "./types";

const P = (en: string, ar: string): Phrase => ({ en, ar });
const Q = (q: string, ar: string, options: string[], answer: string): Question => ({ q, ar, options, answer });
const unit = (id: string, title: string, titleAr: string, emoji: string, tip: string, sentences: Phrase[], questions: Question[]): Unit => ({
  id,
  kind: "reading",
  title,
  titleAr,
  emoji,
  tip,
  reading: { title, sentences, questions },
  phrases: sentences,
});

export const F4: Level = {
  id: "F4",
  name: "Read and write",
  nameAr: "أقرأ وأكتب",
  desc: "نصوص قصيرة للقراءة والفهم، ثم الإملاء والكتابة",
  descEn: "Short texts for reading comprehension, then dictation and writing",
  color: "#84cc16",
  units: [
    unit("f4-1", "My name is Sam", "اسمي سام", "🧒", "اقرأ النص بصوت عالٍ جملة جملة. اضغط على أي جملة لتسمعها، وعلى «الكتابة الصوتية» لترى طريقة نطقها.", [
      P("Hello! My name is Sam.", "مرحباً! اسمي سام."),
      P("I am ten years old.", "عمري عشر سنوات."),
      P("I live in a small house with my family.", "أعيش في بيت صغير مع عائلتي."),
      P("I have one brother and two sisters.", "عندي أخ واحد وأختان."),
      P("My favourite colour is blue.", "لوني المفضل هو الأزرق."),
      P("I like reading books and playing football.", "أحب قراءة الكتب ولعب كرة القدم."),
    ], [
      Q("How old is Sam?", "كم عمر سام؟", ["Eight", "Ten", "Twelve"], "Ten"),
      Q("How many sisters does Sam have?", "كم أختاً لسام؟", ["One", "Two", "Three"], "Two"),
      Q("What is Sam's favourite colour?", "ما لون سام المفضل؟", ["Red", "Green", "Blue"], "Blue"),
      Q("What does Sam like?", "ماذا يحب سام؟", ["Reading and football", "Swimming", "Cooking"], "Reading and football"),
    ]),
    unit("f4-2", "My family", "عائلتي", "👨‍👩‍👧", "انتبه لـ has مع he و she في هذا النص: My father has a shop.", [
      P("This is my family.", "هذه عائلتي."),
      P("My father is a teacher. He has a car.", "أبي معلم. لديه سيارة."),
      P("My mother is a doctor. She works in a hospital.", "أمي طبيبة. تعمل في مستشفى."),
      P("My grandmother lives with us.", "جدتي تعيش معنا."),
      P("She tells us beautiful stories at night.", "تحكي لنا قصصاً جميلة في الليل."),
      P("We eat dinner together every evening.", "نتناول العشاء معاً كل مساء."),
    ], [
      Q("What is the father's job?", "ما عمل الأب؟", ["A doctor", "A teacher", "A driver"], "A teacher"),
      Q("Where does the mother work?", "أين تعمل الأم؟", ["In a school", "In a shop", "In a hospital"], "In a hospital"),
      Q("Who lives with the family?", "من يعيش مع العائلة؟", ["The grandmother", "The uncle", "A friend"], "The grandmother"),
      Q("When do they eat dinner together?", "متى يتناولون العشاء معاً؟", ["Every morning", "Every evening", "On Friday"], "Every evening"),
    ]),
    unit("f4-3", "My day", "يومي", "🌅", "لاحظ كلمات الترتيب: first (أولاً)، then (ثم)، after that (بعد ذلك)، finally (أخيراً).", [
      P("I wake up at six o'clock.", "أستيقظ الساعة السادسة."),
      P("First, I wash my face and pray.", "أولاً أغسل وجهي وأصلي."),
      P("Then I eat breakfast with my mother.", "ثم أتناول الفطور مع أمي."),
      P("After that, I go to school by bus.", "بعد ذلك أذهب إلى المدرسة بالحافلة."),
      P("I come home at two o'clock.", "أعود إلى البيت الساعة الثانية."),
      P("Finally, I do my homework and go to bed at nine.", "أخيراً أكتب واجبي وأنام الساعة التاسعة."),
    ], [
      Q("What time does the writer wake up?", "متى يستيقظ الكاتب؟", ["At five", "At six", "At seven"], "At six"),
      Q("How does the writer go to school?", "كيف يذهب الكاتب إلى المدرسة؟", ["By car", "On foot", "By bus"], "By bus"),
      Q("Who does the writer eat breakfast with?", "مع من يتناول الكاتب الفطور؟", ["His mother", "His father", "His friend"], "His mother"),
      Q("What time does the writer go to bed?", "متى ينام الكاتب؟", ["At eight", "At nine", "At ten"], "At nine"),
    ]),
    unit("f4-4", "My house", "بيتي", "🏡", "النص يستخدم there is و there are وحروف الجر. حاول أن ترسم البيت في خيالك وأنت تقرأ!", [
      P("I live in a big house.", "أعيش في بيت كبير."),
      P("There are four rooms in my house.", "يوجد أربع غرف في بيتي."),
      P("My bedroom is next to the kitchen.", "غرفة نومي بجانب المطبخ."),
      P("There is a small garden behind the house.", "توجد حديقة صغيرة خلف البيت."),
      P("In the garden, there are two trees and many flowers.", "في الحديقة شجرتان وزهور كثيرة."),
      P("I love my house because it is quiet.", "أحب بيتي لأنه هادئ."),
    ], [
      Q("How many rooms are in the house?", "كم غرفة في البيت؟", ["Three", "Four", "Five"], "Four"),
      Q("Where is the bedroom?", "أين غرفة النوم؟", ["Next to the kitchen", "In the garden", "Behind the door"], "Next to the kitchen"),
      Q("Where is the garden?", "أين الحديقة؟", ["In front of the house", "Behind the house", "Next to the school"], "Behind the house"),
      Q("Why does the writer love the house?", "لماذا يحب الكاتب بيته؟", ["It is big", "It is quiet", "It is new"], "It is quiet"),
    ]),
    unit("f4-5", "At the market", "في السوق", "🧺", "تعلّم كلمات التسوق: How much? (بكم؟)، a kilo of (كيلو من)، cheap (رخيص)، expensive (غالٍ).", [
      P("Every Saturday, I go to the market with my father.", "كل سبت أذهب إلى السوق مع أبي."),
      P("We buy fruit and vegetables.", "نشتري الفواكه والخضار."),
      P("My father asks, 'How much are the apples?'", "يسأل أبي: «بكم التفاح؟»"),
      P("The man says, 'Two dollars a kilo.'", "يقول الرجل: «دولاران للكيلو.»"),
      P("We buy two kilos of apples and some bananas.", "نشتري كيلوين من التفاح وبعض الموز."),
      P("The market is busy, but I enjoy it.", "السوق مزدحم، لكنني أستمتع به."),
    ], [
      Q("When does the writer go to the market?", "متى يذهب الكاتب إلى السوق؟", ["Every Friday", "Every Saturday", "Every Sunday"], "Every Saturday"),
      Q("How much is a kilo of apples?", "بكم كيلو التفاح؟", ["One dollar", "Two dollars", "Five dollars"], "Two dollars"),
      Q("How many kilos of apples do they buy?", "كم كيلو تفاح يشترون؟", ["One", "Two", "Three"], "Two"),
      Q("How is the market?", "كيف هو السوق؟", ["Quiet", "Empty", "Busy"], "Busy"),
    ]),
    unit("f4-6", "My friend Huda", "صديقتي هدى", "👭", "النص عن هدى (she)، لذا لاحظ s في الأفعال: she lives, she likes, she helps.", [
      P("My best friend is Huda.", "صديقتي المفضلة هي هدى."),
      P("She lives in the same street as me.", "تسكن في نفس الشارع الذي أسكن فيه."),
      P("She is kind and very clever.", "إنها لطيفة وذكية جداً."),
      P("She likes drawing and learning English.", "تحب الرسم وتعلّم الإنجليزية."),
      P("We study together after school.", "ندرس معاً بعد المدرسة."),
      P("She always helps me when I have a problem.", "تساعدني دائماً عندما تكون لدي مشكلة."),
    ], [
      Q("Where does Huda live?", "أين تسكن هدى؟", ["In another city", "In the same street", "Near the school"], "In the same street"),
      Q("What is Huda like?", "كيف هي هدى؟", ["Kind and clever", "Shy and quiet", "Funny and lazy"], "Kind and clever"),
      Q("What does Huda like?", "ماذا تحب هدى؟", ["Cooking and singing", "Drawing and English", "Sports and games"], "Drawing and English"),
      Q("When do they study together?", "متى تدرسان معاً؟", ["Before school", "After school", "At the weekend"], "After school"),
    ]),
  ],
};
