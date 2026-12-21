import type { Level, Phrase, Rule, Unit } from "./types";

const P = (en: string, ar: string): Phrase => ({ en, ar });
const unit = (id: string, title: string, titleAr: string, emoji: string, tip: string, rules: Rule[]): Unit => ({
  id,
  kind: "grammar",
  title,
  titleAr,
  emoji,
  tip,
  rules,
  phrases: rules.flatMap((r) => r.examples),
});

export const F3: Level = {
  id: "F3",
  name: "Basic grammar",
  nameAr: "القواعد الأساسية",
  desc: "a/an والجمع، فعل الكون، هذا وذلك، have، المضارع البسيط، can، there is، حروف الجر",
  descEn: "a/an and plurals, to be, this/that, have, present simple, can, there is, prepositions",
  color: "#eab308",
  units: [
    unit("f3-1", "a, an and plurals", "a و an والجمع", "📚", "القاعدة بسيطة: انظر إلى «صوت» أول الكلمة لا إلى حرفها. an hour (لأن h لا تُنطق)، و a university (لأنها تبدأ بصوت «يو»).", [
      {
        title: "a و an",
        titleEn: "a / an",
        body: "نستخدم a أو an قبل الاسم المفرد ومعناها «واحد» (مثل التنوين في العربية: كتابٌ). نستخدم a قبل الصوت الساكن، و an قبل الأصوات المتحركة a, e, i, o, u.",
        examples: [P("This is a book.", "هذا كتاب."), P("I have an apple.", "عندي تفاحة."), P("She is a teacher.", "هي معلمة."), P("It is an egg.", "إنها بيضة.")],
      },
      {
        title: "الجمع",
        titleEn: "Plurals",
        body: "للجمع نضيف s في آخر الاسم: book ← books. وإذا انتهى بـ s, sh, ch, x نضيف es: box ← boxes. وهناك جموع شاذة: man ← men، child ← children.",
        examples: [P("I have two books.", "عندي كتابان."), P("There are three boxes.", "هناك ثلاثة صناديق."), P("The children are happy.", "الأطفال سعداء."), P("Two men are here.", "رجلان هنا.")],
      },
    ]),
    unit("f3-2", "I am, you are", "فعل الكون: am / is / are", "🙋", "في الكلام اليومي نختصر: I am ← I'm، you are ← you're، he is ← he's. والنفي بإضافة not: I'm not tired.", [
      {
        title: "am, is, are",
        titleEn: "The verb to be",
        body: "في العربية نقول «أنا طالب» بدون فعل، لكن في الإنجليزية لا بد من الفعل: I am a student. مع I نستخدم am، ومع he / she / it نستخدم is، ومع you / we / they نستخدم are.",
        examples: [P("I am a student.", "أنا طالب."), P("You are my friend.", "أنت صديقي."), P("He is tall.", "هو طويل."), P("We are at home.", "نحن في البيت.")],
      },
      {
        title: "النفي والسؤال",
        titleEn: "Negative and questions",
        body: "للنفي نضع not بعد الفعل: She is not here. وللسؤال نقدّم الفعل على الفاعل: Is she here? Are you ready?",
        examples: [P("She is not here.", "هي ليست هنا."), P("Are you ready?", "هل أنت مستعد؟"), P("Is he your brother?", "هل هو أخوك؟"), P("They are not tired.", "هم ليسوا متعبين.")],
      },
    ]),
    unit("f3-3", "this, that, these, those", "هذا، ذلك، هؤلاء، أولئك", "👉", "this و these للقريب، that و those للبعيد. انتبه للنطق: this «ذِس» قصيرة، و these «ذيز» طويلة.", [
      {
        title: "القريب والبعيد",
        titleEn: "Near and far",
        body: "this = هذا/هذه (مفرد قريب)، that = ذلك/تلك (مفرد بعيد)، these = هؤلاء/هذه (جمع قريب)، those = أولئك/تلك (جمع بعيد).",
        examples: [P("This is my bag.", "هذه حقيبتي."), P("That is a big house.", "ذلك بيت كبير."), P("These are my shoes.", "هذه أحذيتي."), P("Those birds are beautiful.", "تلك الطيور جميلة.")],
      },
      {
        title: "السؤال",
        titleEn: "Asking",
        body: "نسأل عن الأشياء هكذا: What is this? (ما هذا؟) و What are those? (ما تلك؟)",
        examples: [P("What is this?", "ما هذا؟"), P("What are those?", "ما تلك؟")],
      },
    ]),
    unit("f3-4", "have and has", "have و has (الملكية)", "🎒", "تذكّر: has تأتي فقط مع he, she, it. وفي البريطانية تسمع أيضاً have got: I've got a car.", [
      {
        title: "عندي / عنده",
        titleEn: "have / has",
        body: "للتعبير عن «عندي / لديّ» نستخدم have مع I, you, we, they، ونستخدم has مع he, she, it.",
        examples: [P("I have a car.", "عندي سيارة."), P("She has two sisters.", "عندها أختان."), P("We have a big garden.", "لدينا حديقة كبيرة."), P("He has black hair.", "شعره أسود.")],
      },
      {
        title: "النفي والسؤال",
        titleEn: "Negative and questions",
        body: "النفي: I don't have… / She doesn't have… (بعد doesn't نرجع إلى have). السؤال: Do you have…? / Does he have…?",
        examples: [P("I don't have a pen.", "ليس عندي قلم."), P("Does he have a phone?", "هل لديه هاتف؟"), P("Do you have any children?", "هل لديك أطفال؟")],
      },
    ]),
    unit("f3-5", "Present simple", "المضارع البسيط", "🔁", "نستخدم المضارع البسيط للعادات والحقائق: I pray five times a day. ومع he/she/it نضيف s للفعل: she reads.", [
      {
        title: "العادات اليومية",
        titleEn: "Habits",
        body: "الفعل يبقى كما هو مع I, you, we, they: I drink tea. ومع he, she, it نضيف s أو es: He drinks tea. She goes to school.",
        examples: [P("I drink tea every morning.", "أشرب الشاي كل صباح."), P("He goes to work by bus.", "يذهب إلى العمل بالحافلة."), P("She reads the Quran every day.", "تقرأ القرآن كل يوم."), P("They play football on Friday.", "يلعبون كرة القدم يوم الجمعة.")],
      },
      {
        title: "النفي والسؤال",
        titleEn: "Negative and questions",
        body: "النفي بـ don't / doesn't: I don't smoke. He doesn't eat meat. السؤال بـ Do / Does: Do you like coffee? Does she work here?",
        examples: [P("I don't like coffee.", "لا أحب القهوة."), P("He doesn't eat meat.", "هو لا يأكل اللحم."), P("Do you speak English?", "هل تتكلم الإنجليزية؟"), P("Does she work here?", "هل تعمل هنا؟")],
      },
    ]),
    unit("f3-6", "can and can't", "can و can't (القدرة)", "💪", "انتبه للنطق: الأمريكيون يقولون can't «كانت» والبريطانيون «كارنت». وبعد can يأتي الفعل بدون to: I can swim (وليس I can to swim).", [
      {
        title: "أستطيع / لا أستطيع",
        titleEn: "Ability",
        body: "can = يستطيع، can't = لا يستطيع. وهي واحدة مع كل الضمائر: I can, she can, they can.",
        examples: [P("I can swim.", "أستطيع السباحة."), P("She can speak three languages.", "تستطيع التحدث بثلاث لغات."), P("He can't drive.", "لا يستطيع القيادة."), P("We can help you.", "نستطيع مساعدتك.")],
      },
      {
        title: "الطلب بأدب",
        titleEn: "Polite requests",
        body: "نستخدم Can I…? و Can you…? للطلب والاستئذان: Can I sit here? (هل يمكنني الجلوس هنا؟)",
        examples: [P("Can I sit here?", "هل يمكنني الجلوس هنا؟"), P("Can you help me, please?", "هل تستطيع مساعدتي من فضلك؟")],
      },
    ]),
    unit("f3-7", "there is, there are", "there is و there are (يوجد)", "📍", "there is للمفرد و there are للجمع. وفي الكلام نختصر there is ← there's.", [
      {
        title: "يوجد",
        titleEn: "There is / there are",
        body: "للتعبير عن «يوجد / هناك»: There is a mosque near my house. There are five people in my family.",
        examples: [P("There is a mosque near my house.", "يوجد مسجد قرب بيتي."), P("There are five people in my family.", "يوجد خمسة أشخاص في عائلتي."), P("There is some milk in the fridge.", "يوجد بعض الحليب في الثلاجة."), P("There are many trees in the park.", "توجد أشجار كثيرة في الحديقة.")],
      },
      {
        title: "النفي والسؤال",
        titleEn: "Negative and questions",
        body: "النفي: There isn't… / There aren't any… السؤال: Is there…? / Are there…?",
        examples: [P("Is there a bank near here?", "هل يوجد بنك قريب من هنا؟"), P("There aren't any chairs.", "لا توجد أي كراسي.")],
      },
    ]),
    unit("f3-8", "in, on, under, next to", "حروف الجر للمكان", "📦", "in = في (داخل)، on = على، under = تحت، next to = بجانب، between = بين، behind = خلف، in front of = أمام.", [
      {
        title: "أين هو؟",
        titleEn: "Where is it?",
        body: "نستخدم حروف الجر لتحديد مكان الشيء: The cat is under the table. نسأل بـ Where is…? (أين…؟)",
        examples: [P("The book is on the table.", "الكتاب على الطاولة."), P("The cat is under the bed.", "القطة تحت السرير."), P("My keys are in my bag.", "مفاتيحي في حقيبتي."), P("The bank is next to the school.", "البنك بجانب المدرسة.")],
      },
      {
        title: "أمام وخلف وبين",
        titleEn: "In front of, behind, between",
        body: "The car is in front of the house. (أمام) — The garden is behind the house. (خلف) — The shop is between the bank and the mosque. (بين)",
        examples: [P("The car is in front of the house.", "السيارة أمام البيت."), P("The garden is behind the house.", "الحديقة خلف البيت."), P("Where is my phone?", "أين هاتفي؟")],
      },
    ]),
  ],
};
