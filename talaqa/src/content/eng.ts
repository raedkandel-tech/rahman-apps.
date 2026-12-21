import type { Level, Phrase, Question, Rule, Unit } from "./types";

// English for adults, A1–C2: grammar and reading (conversation is its own program).
const P = (en: string, ar: string): Phrase => ({ en, ar });
const Q = (q: string, ar: string, options: string[], answer: string): Question => ({ q, ar, options, answer });
const G = (id: string, title: string, titleAr: string, emoji: string, tip: string, rules: Rule[]): Unit => ({
  id,
  kind: "grammar",
  title,
  titleAr,
  emoji,
  tip,
  rules,
  phrases: rules.flatMap((r) => r.examples),
});
const R = (id: string, title: string, titleAr: string, emoji: string, tip: string, sentences: Phrase[], questions: Question[]): Unit => ({
  id,
  kind: "reading",
  title,
  titleAr,
  emoji,
  tip,
  reading: { title, sentences, questions },
  phrases: sentences,
});

export const GA1: Level = {
  id: "GA1",
  tag: "A1",
  name: "Everyday English",
  nameAr: "إنجليزية الحياة اليومية",
  desc: "المضارع المستمر، الماضي من فعل الكون، الأفعال المنتظمة، ونصوص عن الروتين اليومي",
  descEn: "Present continuous, was/were, regular past verbs and texts about daily life",
  color: "#6366f1",
  units: [
    G("ga1-1", "What are you doing?", "المضارع المستمر", "⏳", "المضارع المستمر = am / is / are + الفعل مع ing. نستخدمه لما يحدث «الآن». أما المضارع البسيط فللعادات: I drink tea every day لكن I am drinking tea now.", [
      {
        title: "التكوين",
        titleEn: "Form",
        body: "نضع am أو is أو are ثم الفعل مضافاً إليه ing: I am reading، she is cooking، they are playing. إذا انتهى الفعل بـ e نحذفها: write ← writing.",
        examples: [P("I am reading a book now.", "أنا أقرأ كتاباً الآن."), P("She is cooking dinner.", "هي تطبخ العشاء."), P("They are playing in the garden.", "هم يلعبون في الحديقة."), P("We are writing an email.", "نحن نكتب بريداً إلكترونياً.")],
      },
      {
        title: "الآن أم دائماً؟",
        titleEn: "Now or always?",
        body: "للعادة والحقائق نستخدم المضارع البسيط مع كلمات مثل every day و usually. وللحدث الجاري نستخدم المستمر مع now و at the moment. والسؤال بتقديم الفعل: Are you working?",
        examples: [P("He usually walks to work.", "هو عادةً يمشي إلى العمل."), P("Today he is taking the bus.", "اليوم يركب الحافلة."), P("Are you working at the moment?", "هل تعمل في هذه اللحظة؟"), P("No, I'm not. I'm having a break.", "لا. أنا في استراحة.")],
      },
    ]),
    G("ga1-2", "Yesterday", "الماضي البسيط: was / were و ed", "📅", "في الماضي: am و is تصبحان was، و are تصبح were. ومعظم الأفعال نضيف لها ed: work ← worked. والنطق ثلاثة أنواع: /t/ في worked، /d/ في played، /ɪd/ في wanted.", [
      {
        title: "was و were",
        titleEn: "was / were",
        body: "I / he / she / it ← was، و you / we / they ← were. النفي: wasn't و weren't. السؤال: Were you at home?",
        examples: [P("I was at home yesterday.", "كنت في البيت أمس."), P("The weather was very cold.", "كان الطقس بارداً جداً."), P("Were you tired last night?", "هل كنت متعباً الليلة الماضية؟"), P("We weren't late.", "لم نكن متأخرين.")],
      },
      {
        title: "الأفعال المنتظمة",
        titleEn: "Regular verbs",
        body: "نضيف ed للفعل: visit ← visited، clean ← cleaned. وإذا انتهى بـ e نضيف d فقط: live ← lived. وإذا انتهى بحرف ساكن قبله y نحوّلها: study ← studied.",
        examples: [P("I visited my uncle last week.", "زرت عمي الأسبوع الماضي."), P("She cleaned the kitchen.", "نظّفت المطبخ."), P("They lived in Homs for ten years.", "عاشوا في حمص عشر سنوات."), P("He studied English at school.", "درس الإنجليزية في المدرسة.")],
      },
    ]),
    R("ga1-3", "My daily routine", "يومي المعتاد", "⏰", "النص بالمضارع البسيط. انتبه لإضافة s مع he / she: he wakes up، she goes.", [
      P("My name is Khaled and I am a nurse.", "اسمي خالد وأنا ممرض."),
      P("I usually wake up at six o'clock.", "أستيقظ عادةً في الساعة السادسة."),
      P("I pray, have breakfast and drink a cup of tea.", "أصلّي وأتناول الفطور وأشرب كوباً من الشاي."),
      P("Then I take the bus to the hospital.", "ثم أركب الحافلة إلى المستشفى."),
      P("I work from eight in the morning until three in the afternoon.", "أعمل من الثامنة صباحاً حتى الثالثة بعد الظهر."),
      P("In the evening, I help my children with their homework.", "في المساء أساعد أطفالي في واجباتهم."),
    ], [
      Q("What is Khaled's job?", "ما عمل خالد؟", ["A teacher", "A nurse", "A driver"], "A nurse"),
      Q("What time does he wake up?", "متى يستيقظ؟", ["At five", "At six", "At eight"], "At six"),
      Q("How does he go to work?", "كيف يذهب إلى العمل؟", ["By car", "On foot", "By bus"], "By bus"),
      Q("What does he do in the evening?", "ماذا يفعل في المساء؟", ["He helps his children", "He goes shopping", "He works"], "He helps his children"),
    ]),
    R("ga1-4", "A message to a friend", "رسالة إلى صديق", "✉️", "هذه رسالة قصيرة تمزج الماضي بالحاضر. ابحث عن was و were والأفعال التي تنتهي بـ ed.", [
      P("Dear Sami, how are you?", "عزيزي سامي، كيف حالك؟"),
      P("I was very happy to get your message.", "سعدت كثيراً برسالتك."),
      P("Last weekend, we visited my grandparents in the village.", "في نهاية الأسبوع الماضي زرنا جدّي وجدّتي في القرية."),
      P("The weather was sunny and the children played outside all day.", "كان الطقس مشمساً ولعب الأطفال خارجاً طوال اليوم."),
      P("Now I am sitting in the garden and writing to you.", "الآن أجلس في الحديقة وأكتب لك."),
      P("Please write back soon. Best wishes, Omar.", "أرجو أن ترد قريباً. مع أطيب التمنيات، عمر."),
    ], [
      Q("Who did Omar visit?", "من زار عمر؟", ["His grandparents", "His teacher", "His brother"], "His grandparents"),
      Q("How was the weather?", "كيف كان الطقس؟", ["Rainy", "Sunny", "Cold"], "Sunny"),
      Q("What is Omar doing now?", "ماذا يفعل عمر الآن؟", ["Playing football", "Writing to Sami", "Sleeping"], "Writing to Sami"),
      Q("Where did the children play?", "أين لعب الأطفال؟", ["Outside", "At school", "In the car"], "Outside"),
    ]),
  ],
};

export const GA2: Level = {
  id: "GA2",
  tag: "A2",
  name: "Past and future",
  nameAr: "الماضي والمستقبل",
  desc: "الأفعال الشاذة في الماضي، السؤال بـ did، المستقبل بـ going to و will، والمقارنة",
  descEn: "Irregular past verbs, questions with did, going to and will, comparatives",
  color: "#8b5cf6",
  units: [
    G("ga2-1", "What did you do?", "الماضي: الأفعال الشاذة و did", "🔁", "بعض الأفعال الشائعة شاذة ويجب حفظها: go ← went، eat ← ate، see ← saw، buy ← bought، have ← had. ومع did يعود الفعل لأصله: Did you go? لا Did you went?", [
      {
        title: "أفعال شاذة شائعة",
        titleEn: "Common irregular verbs",
        body: "هذه الأفعال لا تأخذ ed بل تتغيّر صورتها. احفظها كمجموعة واحدة بالاستماع والتكرار.",
        examples: [P("We went to the market yesterday.", "ذهبنا إلى السوق أمس."), P("I bought some bread and cheese.", "اشتريت بعض الخبز والجبن."), P("She saw an old friend there.", "رأت صديقة قديمة هناك."), P("They ate lunch at a small restaurant.", "تناولوا الغداء في مطعم صغير.")],
      },
      {
        title: "النفي والسؤال بـ did",
        titleEn: "Questions and negatives with did",
        body: "السؤال: Did + الفاعل + الفعل الأصلي؟ والنفي: didn't + الفعل الأصلي. وأسئلة الاستفهام: Where did you go? What did you buy?",
        examples: [P("Did you sleep well?", "هل نمت جيداً؟"), P("I didn't see the film.", "لم أشاهد الفيلم."), P("Where did you go last summer?", "أين ذهبت الصيف الماضي؟"), P("What did she say?", "ماذا قالت؟")],
      },
    ]),
    G("ga2-2", "Plans and comparisons", "المستقبل والمقارنة", "🔮", "going to للخطط المقررة مسبقاً، و will للقرار الفوري والتوقع. وللمقارنة: الصفة القصيرة + er + than، والطويلة more + الصفة + than.", [
      {
        title: "going to و will",
        titleEn: "going to / will",
        body: "I'm going to visit Aleppo next month (خطة). The phone is ringing — I'll answer it (قرار الآن). I think it will rain (توقع).",
        examples: [P("I'm going to start a new course.", "سأبدأ دورة جديدة (خطة)."), P("We are going to move house in May.", "سننتقل إلى بيت جديد في أيار."), P("Don't worry, I'll help you.", "لا تقلق، سأساعدك."), P("I think it will be hot tomorrow.", "أظن أن الجو سيكون حاراً غداً.")],
      },
      {
        title: "المقارنة والتفضيل",
        titleEn: "Comparatives and superlatives",
        body: "big ← bigger ← the biggest، و beautiful ← more beautiful ← the most beautiful. وشواذ مهمة: good ← better ← the best، bad ← worse ← the worst.",
        examples: [P("Damascus is bigger than Hama.", "دمشق أكبر من حماة."), P("This book is more interesting than that one.", "هذا الكتاب أمتع من ذاك."), P("Today is better than yesterday.", "اليوم أفضل من أمس."), P("It's the best day of my life.", "إنه أفضل يوم في حياتي.")],
      },
    ]),
    R("ga2-3", "A weekend by the sea", "عطلة على البحر", "🏖️", "النص كله بالماضي. انتبه إلى الأفعال الشاذة: went, took, swam, had, came.", [
      P("Last summer, my family went to Latakia for the weekend.", "الصيف الماضي ذهبت عائلتي إلى اللاذقية لعطلة نهاية الأسبوع."),
      P("We took the bus early in the morning.", "ركبنا الحافلة في الصباح الباكر."),
      P("The sea was blue and the sand was warm.", "كان البحر أزرق والرمل دافئاً."),
      P("My children swam and built a big sandcastle.", "سبح أطفالي وبنوا قلعة رملية كبيرة."),
      P("In the evening, we had fish at a restaurant near the beach.", "في المساء أكلنا سمكاً في مطعم قرب الشاطئ."),
      P("We came home tired but very happy.", "عدنا إلى البيت متعبين لكن سعداء جداً."),
    ], [
      Q("Where did the family go?", "إلى أين ذهبت العائلة؟", ["Latakia", "Aleppo", "Homs"], "Latakia"),
      Q("How did they travel?", "كيف سافروا؟", ["By train", "By bus", "By plane"], "By bus"),
      Q("What did the children build?", "ماذا بنى الأطفال؟", ["A boat", "A sandcastle", "A house"], "A sandcastle"),
      Q("What did they eat in the evening?", "ماذا أكلوا في المساء؟", ["Chicken", "Fish", "Pizza"], "Fish"),
    ]),
    R("ga2-4", "Nour's plans", "خطط نور", "🎯", "لاحظ going to للخطط و will للتوقعات، والمقارنة bigger و better.", [
      P("Nour is twenty years old and she loves computers.", "نور عمرها عشرون عاماً وتحب الحاسوب."),
      P("Next year, she is going to study programming at university.", "في العام القادم ستدرس البرمجة في الجامعة."),
      P("The university is bigger than her old school, and the city is busier.", "الجامعة أكبر من مدرستها القديمة، والمدينة أكثر ازدحاماً."),
      P("She is going to live with her aunt.", "ستعيش مع خالتها."),
      P("Her father thinks it will be difficult at first.", "يظن والدها أن الأمر سيكون صعباً في البداية."),
      P("But Nour says: I will work hard and I will be the best.", "لكن نور تقول: سأجتهد وسأكون الأفضل."),
    ], [
      Q("What is Nour going to study?", "ماذا ستدرس نور؟", ["Medicine", "Programming", "Art"], "Programming"),
      Q("Who is she going to live with?", "مع من ستعيش؟", ["Her aunt", "Her friend", "Her sister"], "Her aunt"),
      Q("What does her father think?", "ماذا يظن والدها؟", ["It will be easy", "It will be difficult at first", "She should stay home"], "It will be difficult at first"),
      Q("The university is ... than her old school.", "الجامعة ... من مدرستها القديمة.", ["smaller", "bigger", "older"], "bigger"),
    ]),
  ],
};

export const GB1: Level = {
  id: "GB1",
  tag: "B1",
  name: "Experience and advice",
  nameAr: "الخبرات والنصائح",
  desc: "المضارع التام، for و since، الشرط الأول، should و have to، ونصوص عن التعلّم والصحة",
  descEn: "Present perfect, for/since, first conditional, should/have to, texts on learning and health",
  color: "#0ea5e9",
  units: [
    G("ga-b1-1", "Have you ever…?", "المضارع التام", "🌍", "المضارع التام = have / has + التصريف الثالث (seen, been, done). نستخدمه للخبرات دون ذكر الوقت: I have visited Egypt. فإذا ذكرنا الوقت نستخدم الماضي البسيط: I visited Egypt in 2019.", [
      {
        title: "الخبرات: ever و never",
        titleEn: "Experiences: ever / never",
        body: "Have you ever…? = هل سبق لك أن…؟ والجواب: Yes, I have / No, I haven't. و never = لم يسبق أبداً.",
        examples: [P("Have you ever been to Turkey?", "هل سبق أن ذهبت إلى تركيا؟"), P("Yes, I have. I went there last year.", "نعم. ذهبت إليها العام الماضي."), P("I have never eaten sushi.", "لم آكل السوشي أبداً."), P("She has just finished her exams.", "لقد أنهت امتحاناتها للتو.")],
      },
      {
        title: "for و since",
        titleEn: "for / since",
        body: "for + مدة (for three years)، و since + نقطة بداية (since 2020، since Monday). How long have you lived here? = منذ متى تسكن هنا؟",
        examples: [P("How long have you lived here?", "منذ متى تسكن هنا؟"), P("I have lived here for five years.", "أسكن هنا منذ خمس سنوات."), P("He has worked at the bank since 2018.", "يعمل في المصرف منذ 2018."), P("We haven't seen them since Eid.", "لم نرهم منذ العيد.")],
      },
    ]),
    G("ga-b1-2", "If… and advice", "الشرط الأول والنصيحة", "💡", "الشرط الأول للاحتمالات الحقيقية في المستقبل: If + مضارع بسيط، will + الفعل. لا نقول If it will rain بل If it rains.", [
      {
        title: "الشرط الأول",
        titleEn: "First conditional",
        body: "If you study every day, you will improve quickly. يمكن تقديم الجواب: You will improve if you study.",
        examples: [P("If it rains, we will stay at home.", "إذا أمطرت سنبقى في البيت."), P("If you study every day, you will pass.", "إذا درست كل يوم ستنجح."), P("I'll call you if I need help.", "سأتصل بك إذا احتجت مساعدة."), P("What will you do if you miss the bus?", "ماذا ستفعل إذا فاتتك الحافلة؟")],
      },
      {
        title: "should و have to",
        titleEn: "should / have to",
        body: "should = ينبغي (نصيحة). have to = يجب (التزام أو قانون). don't have to = ليس ضرورياً، أما mustn't = ممنوع.",
        examples: [P("You should drink more water.", "ينبغي أن تشرب ماءً أكثر."), P("You shouldn't stay up late.", "لا ينبغي أن تسهر."), P("I have to wear a uniform at work.", "يجب أن أرتدي زياً في العمل."), P("You don't have to come early.", "ليس ضرورياً أن تأتي مبكراً.")],
      },
    ]),
    R("ga-b1-3", "Learning a new language", "تعلّم لغة جديدة", "🗣️", "نص عن تجربة شخصية. لاحظ المضارع التام: has learned, has never been, has helped.", [
      P("Rami has studied English for two years.", "يدرس رامي الإنجليزية منذ سنتين."),
      P("At first, he was shy and he didn't want to speak.", "في البداية كان خجولاً ولم يكن يريد التكلّم."),
      P("Then his teacher gave him some useful advice.", "ثم قدّم له معلمه نصيحة مفيدة."),
      P("If you make mistakes, you will learn faster, so don't be afraid.", "إذا أخطأت ستتعلّم أسرع، فلا تخف."),
      P("Since then, Rami has practised speaking every day, even for ten minutes.", "منذ ذلك الحين يتدرّب رامي على الكلام كل يوم ولو لعشر دقائق."),
      P("He has never been abroad, but now he can talk to people from all over the world online.", "لم يسافر للخارج قط، لكنه الآن يستطيع التحدث مع أناس من كل العالم عبر الإنترنت."),
    ], [
      Q("How long has Rami studied English?", "منذ متى يدرس رامي الإنجليزية؟", ["Two months", "Two years", "Ten years"], "Two years"),
      Q("What was his problem at first?", "ما مشكلته في البداية؟", ["He was shy", "He had no books", "He was ill"], "He was shy"),
      Q("What was the teacher's advice?", "ما نصيحة المعلم؟", ["Don't be afraid of mistakes", "Study only grammar", "Travel abroad"], "Don't be afraid of mistakes"),
      Q("Has Rami travelled abroad?", "هل سافر رامي إلى الخارج؟", ["Yes, many times", "No, never", "Yes, once"], "No, never"),
    ]),
    R("ga-b1-4", "Healthy habits", "عادات صحية", "🥗", "نص بأسلوب النصائح. ابحث عن should و have to وجمل الشرط.", [
      P("Many people want to be healthier, but they don't know where to start.", "كثير من الناس يريدون أن يكونوا أكثر صحة لكنهم لا يعرفون من أين يبدؤون."),
      P("Doctors say you should walk for at least thirty minutes a day.", "يقول الأطباء ينبغي أن تمشي ثلاثين دقيقة يومياً على الأقل."),
      P("You don't have to go to a gym; you can walk to the shops instead of driving.", "لا يلزمك الذهاب إلى نادٍ؛ يمكنك المشي إلى المحلات بدل القيادة."),
      P("If you eat more fruit and vegetables, you will feel more energetic.", "إذا أكلت فاكهة وخضاراً أكثر ستشعر بنشاط أكبر."),
      P("You should also sleep seven or eight hours every night.", "وينبغي أيضاً أن تنام سبع أو ثماني ساعات كل ليلة."),
      P("Small changes, done every day, make a big difference.", "التغييرات الصغيرة إذا داومت عليها تصنع فرقاً كبيراً."),
    ], [
      Q("How long should you walk every day?", "كم ينبغي أن تمشي يومياً؟", ["Ten minutes", "Thirty minutes", "Two hours"], "Thirty minutes"),
      Q("Do you have to go to a gym?", "هل يجب أن تذهب إلى نادٍ؟", ["Yes", "No", "Only at weekends"], "No"),
      Q("What will happen if you eat more fruit?", "ماذا سيحدث إذا أكلت فاكهة أكثر؟", ["You will feel more energetic", "You will sleep less", "You will be hungry"], "You will feel more energetic"),
      Q("What is the main message?", "ما الفكرة الرئيسية؟", ["Small daily changes matter", "Sport is dangerous", "Doctors are busy"], "Small daily changes matter"),
    ]),
  ],
};

export const GB2: Level = {
  id: "GB2",
  tag: "B2",
  name: "Ideas and information",
  nameAr: "الأفكار والمعلومات",
  desc: "المبني للمجهول، الشرط الثاني، الكلام المنقول، ونصوص معلوماتية",
  descEn: "The passive, second conditional, reported speech and informative texts",
  color: "#14b8a6",
  units: [
    G("ga-b2-1", "It was built in…", "المبني للمجهول", "🏛️", "نستخدم المبني للمجهول عندما يكون الحدث أهم من الفاعل: The mosque was built in 715. التكوين: be + التصريف الثالث.", [
      {
        title: "المضارع والماضي",
        titleEn: "Present and past passive",
        body: "المضارع: is / are + done. الماضي: was / were + done. وإذا أردنا ذكر الفاعل نستخدم by.",
        examples: [P("English is spoken all over the world.", "الإنجليزية تُتحدث في كل أنحاء العالم."), P("The Umayyad Mosque was built in the eighth century.", "بُني المسجد الأموي في القرن الثامن."), P("These phones are made in Korea.", "هذه الهواتف تُصنع في كوريا."), P("The letter was written by my grandfather.", "كُتبت الرسالة بيد جدّي.")],
      },
      {
        title: "أزمنة أخرى",
        titleEn: "Other tenses",
        body: "المضارع التام: has been done. المستقبل: will be done. مع الأفعال الناقصة: can be done، must be done.",
        examples: [P("The road has been closed.", "أُغلق الطريق."), P("The results will be announced tomorrow.", "ستُعلن النتائج غداً."), P("This problem can be solved easily.", "يمكن حل هذه المشكلة بسهولة."), P("The form must be signed.", "يجب توقيع الاستمارة.")],
      },
    ]),
    G("ga-b2-2", "If I were… / He said that…", "الشرط الثاني والكلام المنقول", "💬", "الشرط الثاني لمواقف خيالية أو غير مرجحة: If + ماضٍ، would + الفعل. ونقول If I were you (وليس was) عند النصيحة.", [
      {
        title: "الشرط الثاني",
        titleEn: "Second conditional",
        body: "If I had more time, I would read more. = لو كان لدي وقت أكثر لقرأت أكثر (لكن ليس لدي).",
        examples: [P("If I had more money, I would travel the world.", "لو كان لدي مال أكثر لسافرت حول العالم."), P("If I were you, I would accept the offer.", "لو كنت مكانك لقبلت العرض."), P("What would you do if you lost your phone?", "ماذا كنت ستفعل لو أضعت هاتفك؟"), P("She would help us if she knew.", "كانت ستساعدنا لو علمت.")],
      },
      {
        title: "الكلام المنقول",
        titleEn: "Reported speech",
        body: "عند النقل نرجع الزمن خطوة للوراء غالباً: \"I am tired\" ← He said (that) he was tired. و \"I will call\" ← She said she would call. وللأسئلة: He asked me where I lived.",
        examples: [P("He said that he was tired.", "قال إنه متعب."), P("She told me she would call later.", "أخبرتني أنها ستتصل لاحقاً."), P("They asked me where I lived.", "سألوني أين أسكن."), P("The teacher said we had to finish by Friday.", "قال المعلم إن علينا الإنهاء قبل الجمعة.")],
      },
    ]),
    R("ga-b2-3", "The story of coffee", "قصة القهوة", "☕", "نص معلوماتي فيه كثير من المبني للمجهول: was discovered, was grown, is drunk.", [
      P("Coffee is drunk by millions of people every morning.", "يشرب ملايين الناس القهوة كل صباح."),
      P("According to legend, it was discovered in Ethiopia by a young goat herder.", "تقول الأسطورة إنها اكتُشفت في الحبشة على يد راعي ماعز شاب."),
      P("Later, coffee was grown in Yemen and was enjoyed in Sufi gatherings at night.", "ثم زُرعت القهوة في اليمن وكانت تُشرب في المجالس ليلاً."),
      P("From there, it was carried to Mecca, Cairo and Istanbul.", "ومن هناك نُقلت إلى مكة والقاهرة وإسطنبول."),
      P("The first coffee houses were opened in the Middle East, and people met there to talk and read.", "افتُتحت أولى المقاهي في الشرق الأوسط، وكان الناس يلتقون فيها للحديث والقراءة."),
      P("Today, coffee is produced in more than seventy countries.", "اليوم تُنتج القهوة في أكثر من سبعين بلداً."),
    ], [
      Q("Where was coffee discovered, according to legend?", "أين اكتُشفت القهوة بحسب الأسطورة؟", ["Ethiopia", "Brazil", "India"], "Ethiopia"),
      Q("Where was coffee grown later?", "أين زُرعت القهوة لاحقاً؟", ["Yemen", "Egypt", "Turkey"], "Yemen"),
      Q("What did people do in coffee houses?", "ماذا كان الناس يفعلون في المقاهي؟", ["Talk and read", "Sleep", "Buy clothes"], "Talk and read"),
      Q("In how many countries is coffee produced today?", "في كم بلداً تُنتج القهوة اليوم؟", ["Seven", "Seventeen", "More than seventy"], "More than seventy"),
    ]),
    R("ga-b2-4", "Working from home", "العمل من المنزل", "💻", "نص يعرض رأيين. انتبه للكلام المنقول: She said that… والشرط الثاني.", [
      P("Since 2020, more people have been allowed to work from home.", "منذ 2020 سُمح لعدد أكبر من الناس بالعمل من المنزل."),
      P("Lina, a designer, said that she felt more productive at home.", "قالت لينا، وهي مصممة، إنها تشعر بإنتاجية أكبر في البيت."),
      P("She told us she saved two hours a day because she didn't have to travel.", "أخبرتنا أنها توفّر ساعتين يومياً لأنها لا تحتاج إلى التنقل."),
      P("However, her colleague Adam said that he missed his team.", "لكن زميلها آدم قال إنه يفتقد فريقه."),
      P("If I worked at home every day, I would feel lonely, he explained.", "وأوضح: لو عملت في البيت كل يوم لشعرت بالوحدة."),
      P("Many companies now offer a mix of office days and home days.", "كثير من الشركات تقدّم الآن مزيجاً من أيام المكتب وأيام المنزل."),
    ], [
      Q("How does Lina feel at home?", "كيف تشعر لينا في البيت؟", ["More productive", "Bored", "Tired"], "More productive"),
      Q("How much time does Lina save?", "كم من الوقت توفّر لينا؟", ["One hour a week", "Two hours a day", "Nothing"], "Two hours a day"),
      Q("Why doesn't Adam like working at home every day?", "لماذا لا يحب آدم العمل في البيت يومياً؟", ["He would feel lonely", "His internet is slow", "He has no desk"], "He would feel lonely"),
      Q("What do many companies offer now?", "ماذا تقدّم كثير من الشركات الآن؟", ["Only office work", "A mix of office and home days", "Longer holidays"], "A mix of office and home days"),
    ]),
  ],
};

export const GC1: Level = {
  id: "GC1",
  tag: "C1",
  name: "Complex ideas",
  nameAr: "الأفكار المركّبة",
  desc: "الشرط الثالث و wish، جمل الصلة، أدوات الربط المتقدمة، ونصوص تحليلية",
  descEn: "Third conditional and wish, relative clauses, advanced linking, analytical texts",
  color: "#f59e0b",
  units: [
    G("ga-c1-1", "If I had known…", "الشرط الثالث والتمنّي", "🕰️", "الشرط الثالث للحديث عن ماضٍ لم يحدث والندم عليه: If + had done، would have done. ويُختصر في الكلام: I would've، I'd have.", [
      {
        title: "الشرط الثالث",
        titleEn: "Third conditional",
        body: "If I had left earlier, I would have caught the train. = لو خرجت أبكر لأدركت القطار (لكني لم أخرج أبكر).",
        examples: [P("If I had left earlier, I would have caught the train.", "لو خرجت أبكر لأدركت القطار."), P("If she had studied harder, she would have passed.", "لو درست بجدّ أكثر لنجحت."), P("We wouldn't have met if you hadn't come to the party.", "ما كنا لنلتقي لو لم تأتِ إلى الحفل."), P("What would you have done in my place?", "ماذا كنت ستفعل لو كنت مكاني؟")],
      },
      {
        title: "wish و if only",
        titleEn: "wish / if only",
        body: "للحاضر: I wish I had more time (ماضٍ بسيط). وللندم على الماضي: I wish I had listened (ماضٍ تام). و if only أقوى في التعبير.",
        examples: [P("I wish I spoke French.", "ليتني أتكلم الفرنسية."), P("I wish I had listened to my father.", "ليتني استمعت لأبي."), P("If only we had more time!", "لو كان لدينا وقت أكثر!"), P("She wishes she hadn't said that.", "تتمنى لو أنها لم تقل ذلك.")],
      },
    ]),
    G("ga-c1-2", "Linking ideas", "جمل الصلة وأدوات الربط", "🔗", "الكتابة المتقدمة تعتمد على الربط الدقيق: although و despite و whereas و therefore. وجمل الصلة غير المحددة توضع بين فاصلتين ولا نستخدم فيها that.", [
      {
        title: "جمل الصلة",
        titleEn: "Relative clauses",
        body: "المحددة تحدد أي شخص أو شيء نقصد: The man who called you is here. وغير المحددة تضيف معلومة إضافية بين فاصلتين: My brother, who lives in Dubai, is an engineer.",
        examples: [P("The woman who lives next door is a doctor.", "المرأة التي تسكن بجوارنا طبيبة."), P("My brother, who lives in Dubai, is an engineer.", "أخي، الذي يعيش في دبي، مهندس."), P("This is the book that changed my life.", "هذا هو الكتاب الذي غيّر حياتي."), P("Aleppo, which is one of the oldest cities in the world, is famous for its soap.", "حلب، وهي من أقدم مدن العالم، مشهورة بصابونها.")],
      },
      {
        title: "أدوات الربط",
        titleEn: "Linking words",
        body: "although + جملة، despite + اسم أو ing. however للتضاد بين جملتين. therefore للنتيجة. whereas للمقارنة.",
        examples: [P("Although it was raining, we went out.", "مع أنها كانت تمطر خرجنا."), P("Despite the rain, we went out.", "رغم المطر خرجنا."), P("The plan was good; however, it was too expensive.", "كانت الخطة جيدة؛ لكنها كانت مكلفة جداً."), P("He didn't prepare; therefore, he failed.", "لم يستعد؛ ولذلك رسب.")],
      },
    ]),
    R("ga-c1-3", "The power of habits", "قوة العادات", "🧠", "نص تحليلي بجمل طويلة. اقرأه جملة جملة، وانتبه لأدوات الربط: although, therefore, whereas.", [
      P("Researchers have found that around forty percent of our daily actions are habits rather than decisions.", "وجد الباحثون أن قرابة أربعين بالمئة من أفعالنا اليومية عادات وليست قرارات."),
      P("A habit, which is formed through repetition, follows a simple loop: a cue, a routine and a reward.", "العادة، التي تتكوّن بالتكرار، تتبع حلقة بسيطة: إشارة، فسلوك، فمكافأة."),
      P("Although bad habits are hard to break, they can be replaced by better ones.", "مع أن العادات السيئة يصعب كسرها، يمكن استبدالها بعادات أفضل."),
      P("Therefore, experts advise starting with changes that are so small they feel almost too easy.", "لذلك ينصح الخبراء بالبدء بتغييرات صغيرة جداً حتى تبدو سهلة أكثر من اللازم."),
      P("Whereas motivation comes and goes, a well-designed routine keeps working on difficult days.", "فبينما يأتي الحماس ويذهب، يستمر الروتين المصمم جيداً في العمل في الأيام الصعبة."),
      P("As the Prophet, peace be upon him, said, the most beloved deeds to God are those done consistently, even if they are small.", "وكما قال النبي ﷺ: أحب الأعمال إلى الله أدومها وإن قلّ."),
    ], [
      Q("What percentage of our actions are habits?", "ما نسبة أفعالنا التي هي عادات؟", ["About ten percent", "About forty percent", "About ninety percent"], "About forty percent"),
      Q("What are the three parts of the habit loop?", "ما أجزاء حلقة العادة الثلاثة؟", ["Cue, routine, reward", "Idea, plan, action", "Start, middle, end"], "Cue, routine, reward"),
      Q("What do experts advise?", "بماذا ينصح الخبراء؟", ["Start with very small changes", "Change everything at once", "Wait for motivation"], "Start with very small changes"),
      Q("Why is routine better than motivation?", "لماذا الروتين أفضل من الحماس؟", ["It keeps working on difficult days", "It is more exciting", "It needs no planning"], "It keeps working on difficult days"),
    ]),
    R("ga-c1-4", "Cities of the future", "مدن المستقبل", "🏙️", "نص عن التخطيط العمراني. لاحظ الشرط الثالث في الجملة الرابعة، وجمل الصلة غير المحددة.", [
      P("By 2050, nearly seven out of ten people will live in cities, which puts enormous pressure on housing and transport.", "بحلول 2050 سيعيش قرابة سبعة من كل عشرة أشخاص في المدن، مما يضغط بشدة على السكن والنقل."),
      P("Planners are therefore designing neighbourhoods where schools, shops and clinics are within a fifteen-minute walk.", "لذلك يصمّم المخططون أحياء تكون فيها المدارس والمحلات والعيادات على بعد ربع ساعة مشياً."),
      P("Green roofs, which absorb heat and rainwater, are becoming common in hot countries.", "الأسطح الخضراء، التي تمتص الحرارة ومياه الأمطار، تنتشر في البلدان الحارة."),
      P("Many old cities would have avoided serious flooding if they had kept their natural rivers and green spaces.", "كثير من المدن القديمة كانت ستتجنب فيضانات خطيرة لو حافظت على أنهارها ومساحاتها الخضراء."),
      P("Despite these innovations, the biggest challenge remains affordable housing for families.", "رغم هذه الابتكارات يبقى التحدي الأكبر هو السكن الميسور للعائلات."),
      P("Interestingly, traditional Arab houses, with their shaded courtyards, already solved many of these problems centuries ago.", "واللافت أن البيوت العربية التقليدية بفنائها المظلل حلّت كثيراً من هذه المشكلات قبل قرون."),
    ], [
      Q("How many people will live in cities by 2050?", "كم سيعيش في المدن بحلول 2050؟", ["Three out of ten", "Seven out of ten", "Everyone"], "Seven out of ten"),
      Q("What is a 'fifteen-minute' neighbourhood?", "ما هو «حي الربع ساعة»؟", ["Services are a short walk away", "You can build it in fifteen minutes", "Buses come every fifteen minutes"], "Services are a short walk away"),
      Q("What do green roofs do?", "ماذا تفعل الأسطح الخضراء؟", ["Absorb heat and rainwater", "Produce electricity", "Make buildings taller"], "Absorb heat and rainwater"),
      Q("What is still the biggest challenge?", "ما التحدي الأكبر الباقي؟", ["Affordable housing", "Traffic lights", "Internet speed"], "Affordable housing"),
    ]),
  ],
};

export const GC2: Level = {
  id: "GC2",
  tag: "C2",
  name: "Mastery of style",
  nameAr: "إتقان الأسلوب",
  desc: "القلب والتوكيد، الأسلوب الأكاديمي والتحوّط، ونصوص فكرية رفيعة",
  descEn: "Inversion and cleft sentences, academic style and hedging, sophisticated texts",
  color: "#e11d48",
  units: [
    G("ga-c2-1", "Never have I…", "القلب وجمل التوكيد", "✨", "في الأسلوب الرفيع نقدّم الظرف المنفي ثم نقلب الفاعل والفعل المساعد: Never have I seen… ونستخدم جمل «It is… that» و«What… is» للتوكيد.", [
      {
        title: "القلب",
        titleEn: "Inversion",
        body: "بعد Never و Rarely و Not only و No sooner و Only then نقدّم الفعل المساعد على الفاعل كما في السؤال: Not only did he apologise, but he also paid for the damage.",
        examples: [P("Never have I seen such a beautiful sunset.", "لم أرَ قط غروباً بهذا الجمال."), P("Not only did he apologise, but he also offered to help.", "لم يعتذر فحسب بل عرض المساعدة أيضاً."), P("Rarely do we get a chance like this.", "نادراً ما تُتاح لنا فرصة كهذه."), P("No sooner had we arrived than it started to rain.", "ما إن وصلنا حتى بدأ المطر.")],
      },
      {
        title: "جمل التوكيد",
        titleEn: "Cleft sentences",
        body: "It was my mother who taught me to read (التوكيد على الأم). What I need is a long holiday (التوكيد على ما أحتاجه). All I want is peace.",
        examples: [P("It was my mother who taught me to read.", "أمي هي التي علمتني القراءة."), P("What I really need is a long rest.", "ما أحتاجه حقاً هو راحة طويلة."), P("It is patience that makes the difference.", "الصبر هو ما يصنع الفرق."), P("All I ask is that you listen.", "كل ما أطلبه أن تستمع.")],
      },
    ]),
    G("ga-c2-2", "Academic style", "الأسلوب الأكاديمي والتحوّط", "🎓", "في الكتابة الأكاديمية نتجنّب الجزم المطلق ونستخدم التحوّط: it appears that، tends to، may suggest. ونستخدم المجهول غير الشخصي: It is widely believed that…", [
      {
        title: "التحوّط",
        titleEn: "Hedging",
        body: "بدل This proves… نقول This suggests… وبدل People are… نقول People tend to be… وكلمات مثل arguably و to some extent و it would seem.",
        examples: [P("The results suggest that sleep affects memory.", "تشير النتائج إلى أن النوم يؤثر في الذاكرة."), P("Young people tend to spend more time online.", "يميل الشباب إلى قضاء وقت أطول على الإنترنت."), P("This is arguably the most important factor.", "قد يكون هذا العامل الأهم بلا جدال كبير."), P("To some extent, both views are correct.", "إلى حد ما، كلا الرأيين صحيح.")],
      },
      {
        title: "المجهول غير الشخصي",
        titleEn: "Impersonal passive",
        body: "It is said / believed / thought that… أو بصيغة: He is said to be… = يُقال إنه…",
        examples: [P("It is widely believed that reading improves empathy.", "يُعتقد على نطاق واسع أن القراءة تنمّي التعاطف."), P("The library is said to have contained thousands of books.", "يُقال إن المكتبة احتوت آلاف الكتب."), P("It has been argued that cities need more green space.", "قيل إن المدن تحتاج مساحات خضراء أكثر."), P("He is thought to be the greatest poet of his age.", "يُعتقد أنه أعظم شعراء عصره.")],
      },
    ]),
    R("ga-c2-3", "The art of listening", "فن الإصغاء", "👂", "نص تأملي بأسلوب رفيع. لاحظ القلب: Rarely do we… وجمل التوكيد: What most people want is…", [
      P("Rarely do we listen with the full intention of understanding; more often, we listen in order to reply.", "نادراً ما نصغي بنيّة الفهم الكامل؛ وفي الغالب نصغي لكي نرد."),
      P("What most people want, above all, is to feel that they have been heard.", "ما يريده أكثر الناس فوق كل شيء هو أن يشعروا بأنهم سُمعوا."),
      P("It is often in the pauses, rather than in the words, that the real message lies.", "كثيراً ما تكمن الرسالة الحقيقية في لحظات الصمت لا في الكلمات."),
      P("Not only does attentive listening build trust, but it also tends to calm heated discussions.", "الإصغاء اليقظ لا يبني الثقة فحسب، بل يميل أيضاً إلى تهدئة النقاشات الحامية."),
      P("It has been suggested that the best leaders speak last and listen first.", "قيل إن أفضل القادة يتكلمون أخيراً ويصغون أولاً."),
      P("Arguably, listening is the most underrated skill in any language.", "ربما يكون الإصغاء أكثر المهارات التي لا تُقدَّر حق قدرها في أي لغة."),
    ], [
      Q("According to the text, why do we usually listen?", "بحسب النص، لماذا نصغي عادةً؟", ["In order to reply", "To learn new words", "To be polite"], "In order to reply"),
      Q("What do most people want?", "ماذا يريد أكثر الناس؟", ["To feel heard", "To win the argument", "To speak quickly"], "To feel heard"),
      Q("Where does the real message often lie?", "أين تكمن الرسالة الحقيقية غالباً؟", ["In the pauses", "In the first word", "In the questions"], "In the pauses"),
      Q("What do the best leaders do, it is suggested?", "ماذا يفعل أفضل القادة بحسب النص؟", ["Speak last and listen first", "Speak first", "Never ask questions"], "Speak last and listen first"),
    ]),
    R("ga-c2-4", "Ibn Khaldun's insight", "بصيرة ابن خلدون", "📜", "نص أكاديمي عن مؤرخ عربي. لاحظ التحوّط: is widely regarded, appears to, arguably.", [
      P("Ibn Khaldun, the fourteenth-century scholar, is widely regarded as one of the founders of sociology.", "يُعدّ ابن خلدون، عالم القرن الرابع عشر، على نطاق واسع أحد مؤسسي علم الاجتماع."),
      P("In his Muqaddimah, he argued that history should be studied critically rather than simply recorded.", "في «المقدمة» رأى أن التاريخ ينبغي أن يُدرس بعين ناقدة لا أن يُدوَّن فحسب."),
      P("Central to his theory is the concept of asabiyyah, or social solidarity.", "ومفهوم «العصبية» أو التضامن الاجتماعي محوري في نظريته."),
      P("A group with strong solidarity, he observed, tends to rise to power, only to weaken as luxury replaces unity.", "ولاحظ أن الجماعة القوية التضامن تميل إلى الصعود إلى الحكم، ثم تضعف حين يحلّ الترف محل الوحدة."),
      P("Not until centuries later did European thinkers develop comparable ideas.", "ولم يطوّر المفكرون الأوروبيون أفكاراً مماثلة إلا بعد قرون."),
      P("His work appears as relevant today as it was six hundred years ago.", "ويبدو عمله اليوم وثيق الصلة بواقعنا كما كان قبل ستمئة عام."),
    ], [
      Q("What is Ibn Khaldun regarded as?", "بمَ يُعدّ ابن خلدون؟", ["A founder of sociology", "A famous poet", "A doctor"], "A founder of sociology"),
      Q("How should history be studied, in his view?", "كيف ينبغي دراسة التاريخ برأيه؟", ["Critically", "Quickly", "Only by kings"], "Critically"),
      Q("What does asabiyyah mean?", "ما معنى العصبية؟", ["Social solidarity", "Anger", "Wealth"], "Social solidarity"),
      Q("What weakens a group, according to him?", "ما الذي يُضعف الجماعة بحسب رأيه؟", ["Luxury replacing unity", "Too much study", "Bad weather"], "Luxury replacing unity"),
    ]),
  ],
};

export const ENGLISH_LEVELS = [GA1, GA2, GB1, GB2, GC1, GC2];
