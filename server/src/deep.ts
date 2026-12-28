// أكاديمية الإنجليزية العميقة DEEP ENGLISH ACADEMY
// منهج مستقل من المتوسط إلى الاحترافي: 17 مجالًا × 6 دروس
// (مفهوم ← مختبر تطبيق ← مشروع ← عيادة أخطاء ← محاكاة واقعية ← مشروع ختامي)، بأسلوب باشمهندس:
// شرح بسيط، خطوات صغيرة، تسهيل عربي، أمثلة واقعية، تطبيق فوري بعد كل فكرة.
// المحتوى على الخادم فقط ويُسلّم لطالب DEEP المفعّل (أو الوصول الشامل).

import { DEEP_EXTENSIONS } from "./deep-extension";

export interface DeepExample { en: string; ar: string; note: string }
export interface DeepWord { en: string; ar: string; pron: string; ex: string }
export interface DeepQuestion { q: string; options: string[]; answer: number; explain: string }
export interface DeepArea {
  id: string; en: string; ar: string; stage: 1 | 2 | 3;
  outcome: string; simpleAr: string; explainEn: string;
  steps: { title: string; body: string }[];
  examples: DeepExample[]; words: DeepWord[];
  quiz: DeepQuestion[]; project: string; projectAr: string;
}

export const DEEP_STAGES = [
  { stage: 1, en: "Intermediate Deep (B1–B2)", ar: "العمق المتوسط", desc: "قواعد ومفردات وتعبيرات دقيقة تبني أساس الاحتراف" },
  { stage: 2, en: "Advanced Deep (C1)", ar: "العمق المتقدم", desc: "نطق واستماع وكلام وكتابة وقراءة نقدية بمستوى أكاديمي ومهني" },
  { stage: 3, en: "Professional Deep (C2)", ar: "العمق الاحترافي", desc: "تفكير بالإنجليزية وبلاغة وترجمة احترافية وأدب وتواصل طبيعي" },
] as const;

export const DEEP_AREAS: DeepArea[] = [
  {
    id: "advanced-grammar", en: "Advanced Grammar", ar: "القواعد المتقدمة", stage: 1,
    outcome: "تستخدم التراكيب المعقدة (قلب الجملة، الشرط المتقدم، المبني للمجهول المتقدم) بدقة وتفرّق بين الاستخدامات المتقاربة.",
    simpleAr: "القواعد المتقدمة ليست قواعد جديدة كثيرة؛ هي طرق أذكى لترتيب نفس الكلمات لتعطي معنى أدق: تأكيد، أو أدب، أو ربط أفكار طويلة في جملة واحدة واضحة.",
    explainEn: "Advanced grammar is about precision: inversion for emphasis (Never have I seen...), cleft sentences for focus (What I need is time), and advanced conditionals for unreal past and mixed time.",
    steps: [
      { title: "ابدأ بالمعنى لا بالتركيب", body: "اسأل: هل أؤكد؟ هل أفترض عكس الواقع؟ هل أركّز على جزء واحد؟ المعنى يختار التركيب." },
      { title: "قلب الجملة بعد النفي", body: "Never / Rarely / Not only في البداية ← فعل مساعد قبل الفاعل: Never have I seen such kindness." },
      { title: "الشرط المختلط", body: "ماضٍ غير حقيقي + نتيجة حاضرة: If I had studied medicine, I would be a doctor now." },
      { title: "جمل التركيز Cleft", body: "What + جملة + is + التركيز: What changed my life was one honest teacher." },
    ],
    examples: [
      { en: "Not only did she pass, but she also topped her class.", ar: "لم تنجح فقط، بل تصدّرت فصلها أيضًا.", note: "Not only + قلب + but also" },
      { en: "Had I known earlier, I would have helped you.", ar: "لو كنت عرفت مبكرًا لكنت ساعدتك.", note: "حذف If وقلب Had = شرط رسمي أنيق" },
      { en: "It was the second attempt that finally worked.", ar: "المحاولة الثانية هي التي نجحت أخيرًا.", note: "It-cleft للتركيز" },
    ],
    words: [
      { en: "inversion", ar: "قلب ترتيب الجملة", pron: "إنفيرجن", ex: "Inversion adds emphasis." },
      { en: "emphasis", ar: "تأكيد/تركيز", pron: "إمفسس", ex: "Put emphasis on the key word." },
      { en: "whereas", ar: "في حين أن", pron: "ويراز", ex: "He is quiet, whereas she is talkative." },
      { en: "provided that", ar: "بشرط أن", pron: "بروفايدد ذات", ex: "You may go provided that you finish." },
    ],
    quiz: [
      { q: "اختر الصحيحة: Never ___ such a beautiful city.", options: ["I have seen", "have I seen", "I saw have"], answer: 1, explain: "بعد Never في البداية نقلب: فعل مساعد ثم فاعل." },
      { q: "If she had saved money, she ___ rich now.", options: ["will be", "would be", "is being"], answer: 1, explain: "شرط مختلط: ماضٍ غير حقيقي + نتيجة حاضرة would be." },
      { q: "___ I need is a clear plan.", options: ["What", "Which thing", "That what"], answer: 0, explain: "جملة تركيز تبدأ بـ What." },
    ],
    project: "Write 6 sentences about your life: one with Never inversion, one mixed conditional, one cleft sentence, and three with whereas / provided that / despite.",
    projectAr: "اكتب 6 جمل عن حياتك بالتراكيب الأربعة المدروسة، ثم اقرأها بصوت عالٍ.",
  },
  {
    id: "advanced-vocabulary", en: "Advanced Vocabulary", ar: "المفردات المتقدمة", stage: 1,
    outcome: "تتوسع ثروتك اللغوية بكلمات عميقة متعددة المعاني وتستخدمها في سياقها الصحيح لا بترجمة حرفية.",
    simpleAr: "الكلمة المتقدمة لها أكثر من معنى، والسياق هو من يختار. تعلّم الكلمة داخل جملة حقيقية، واربطها بعائلة كلماتها (فعل/اسم/صفة) بدل حفظها وحيدة.",
    explainEn: "Deep vocabulary grows through word families, roots and context. One root (spect = look) unlocks inspect, respect, perspective and spectator.",
    steps: [
      { title: "تعلّم عائلة الكلمة", body: "decide → decision → decisive → decisively. كلمة واحدة تفتح أربعًا." },
      { title: "الجذور اللاتينية", body: "port = يحمل: transport, import, portable. spect = ينظر: inspect, perspective." },
      { title: "المعنى من السياق", body: "run a business (يدير) غير run fast (يجري). لا تترجم الكلمة وحدها أبدًا." },
      { title: "سجّلها في جملتك", body: "اكتب جملة عن حياتك بكل كلمة جديدة؛ ذاكرتك تحفظ قصتك لا القاموس." },
    ],
    examples: [
      { en: "Her perspective changed after living abroad.", ar: "تغيّرت نظرتها للأمور بعد العيش في الخارج.", note: "perspective = وجهة نظر/منظور" },
      { en: "We need a decisive leader in a crisis.", ar: "نحتاج قائدًا حاسمًا في الأزمات.", note: "decisive من decide" },
      { en: "The new law will affect every household.", ar: "سيؤثر القانون الجديد في كل أسرة.", note: "affect فعل، effect اسم غالبًا" },
    ],
    words: [
      { en: "inevitable", ar: "حتمي/لا مفر منه", pron: "إنيفيتابل", ex: "Change is inevitable." },
      { en: "significant", ar: "مهم/ذو أثر", pron: "سيغنيفيكنت", ex: "A significant improvement." },
      { en: "approach", ar: "منهج/يقترب", pron: "أبروتش", ex: "A new approach to learning." },
      { en: "consequence", ar: "عاقبة/نتيجة", pron: "كونسيكوينس", ex: "Every choice has a consequence." },
    ],
    quiz: [
      { q: "معنى perspective في: Try to see it from my perspective.", options: ["منظار", "وجهة نظر", "مسافة"], answer: 1, explain: "من جذر spect (ينظر) لكن المعنى هنا وجهة النظر." },
      { q: "اختر الصحيحة: The medicine had a strong ___.", options: ["affect", "effect", "effective"], answer: 1, explain: "بعد a strong نحتاج اسمًا: effect." },
      { q: "عائلة decide: الصفة هي…", options: ["decision", "decisive", "decidedly only"], answer: 1, explain: "decisive = حاسم." },
    ],
    project: "Choose 8 advanced words, write each in a sentence about your real life, and record yourself reading them.",
    projectAr: "اختر 8 كلمات متقدمة واكتب كل واحدة في جملة عن حياتك الحقيقية.",
  },
  {
    id: "idioms", en: "Idioms and Expressions", ar: "التعبيرات الاصطلاحية", stage: 1,
    outcome: "تفهم وتستخدم التعبيرات غير المباشرة التي يقولها الناطقون يوميًا دون ترجمة حرفية مضللة.",
    simpleAr: "التعبير الاصطلاحي معناه ليس مجموع كلماته: break the ice لا يكسر ثلجًا، بل يذيب الجليد الاجتماعي. احفظ التعبير كقطعة واحدة مع موقفه.",
    explainEn: "Idioms are fixed chunks whose meaning is cultural, not literal. Learn each idiom with its situation: who says it, when, and how formal it is.",
    steps: [
      { title: "قطعة واحدة لا كلمات", body: "لا تفكك التعبير؛ احفظه كاملًا مع صورته الذهنية." },
      { title: "اربطه بموقف", body: "break the ice = أول دقائق لقاء جديد. الموقف يثبّت المعنى." },
      { title: "انتبه للرسمية", body: "بعض التعبيرات للمحادثة فقط ولا تصلح في بحث أكاديمي." },
      { title: "استخدمه فورًا", body: "تعبير واحد في محادثتك اليوم أفضل من عشرة في دفترك." },
    ],
    examples: [
      { en: "A short game helped break the ice.", ar: "لعبة قصيرة ساعدت على إذابة الجليد بين الحاضرين.", note: "بداية اجتماعية مريحة" },
      { en: "Learning English is a piece of cake with daily practice.", ar: "تعلم الإنجليزية سهل جدًا مع الممارسة اليومية.", note: "a piece of cake = سهل جدًا" },
      { en: "He finally spilled the beans about the surprise.", ar: "أفشى السر أخيرًا عن المفاجأة.", note: "spill the beans = يفشي سرًا" },
    ],
    words: [
      { en: "break the ice", ar: "يذيب الجليد الاجتماعي", pron: "بريك ذا آيس", ex: "Jokes break the ice." },
      { en: "under the weather", ar: "متوعك قليلًا", pron: "أندر ذا ويذر", ex: "I feel under the weather today." },
      { en: "hit the books", ar: "يبدأ المذاكرة بجد", pron: "هيت ذا بوكس", ex: "Time to hit the books." },
      { en: "once in a blue moon", ar: "نادرًا جدًا", pron: "ونس إن أ بلو مون", ex: "We meet once in a blue moon." },
    ],
    quiz: [
      { q: "I am feeling under the weather. تعني:", options: ["أشعر بالبرد", "أنا متوعك قليلًا", "أنا تحت المطر"], answer: 1, explain: "تعبير عن تعب/مرض خفيف." },
      { q: "The exam was a piece of cake. تعني:", options: ["الامتحان كان لذيذًا", "الامتحان كان سهلًا جدًا", "أكلنا كعكة"], answer: 1, explain: "سهولة شديدة." },
      { q: "لا تقل spill the beans عندما…", options: ["تفشي سرًا", "تطبخ فاصوليا", "تكتب بحثًا رسميًا"], answer: 2, explain: "تعبير محادثة غير رسمي." },
    ],
    project: "Write a short dialogue (8 lines) between two friends using 4 idioms naturally, then read it aloud twice.",
    projectAr: "اكتب حوارًا قصيرًا بين صديقين تستخدم فيه 4 تعبيرات بصورة طبيعية.",
  },
  {
    id: "phrasal-verbs", en: "Phrasal Verbs", ar: "الأفعال المركبة", stage: 1,
    outcome: "تتقن الأفعال المركبة الشائعة (get over, put off, come up with) وتفرّق بين معاني الفعل الواحد مع حروف مختلفة.",
    simpleAr: "الفعل المركب = فعل + كلمة صغيرة تغيّر معناه تمامًا: give up يستسلم، give in يرضخ، give away يهدي/يفشي. الحرف الصغير هو البطل.",
    explainEn: "Phrasal verbs dominate everyday English. Group them by particle (up = complete, out = discover/distribute, off = delay/depart) to remember them as systems.",
    steps: [
      { title: "جمّع حسب الحرف", body: "up للإكمال: finish up, eat up. out للاكتشاف: find out, figure out." },
      { title: "قابل للفصل أم لا؟", body: "turn it off صحيحة، وturn off it خطأ. الضمير في الوسط غالبًا." },
      { title: "رسمي مقابل يومي", body: "postpone رسمية، put off يومية. اختر حسب الموقف." },
      { title: "جملة من يومك", body: "I put off the meeting. جملة حقيقية تثبّت الفعل." },
    ],
    examples: [
      { en: "She came up with a brilliant idea.", ar: "خطرت لها فكرة رائعة.", note: "come up with = يبتكر/يخطر له" },
      { en: "It took him months to get over the loss.", ar: "احتاج شهورًا ليتجاوز الخسارة.", note: "get over = يتجاوز/يتعافى من" },
      { en: "Please look into this problem today.", ar: "من فضلك تحقق من هذه المشكلة اليوم.", note: "look into = يحقق/يبحث في" },
    ],
    words: [
      { en: "put off", ar: "يؤجل", pron: "بوت أوف", ex: "Don't put off your homework." },
      { en: "figure out", ar: "يفهم/يحل لغزًا", pron: "فيغر آوت", ex: "I figured out the answer." },
      { en: "run into", ar: "يقابل صدفة", pron: "رن إنتو", ex: "I ran into an old friend." },
      { en: "carry out", ar: "ينفّذ", pron: "كاري آوت", ex: "Carry out the plan carefully." },
    ],
    quiz: [
      { q: "We need to ___ a solution quickly.", options: ["come up with", "come over with", "come in with"], answer: 0, explain: "come up with = يبتكر حلًا." },
      { q: "الصحيحة: Please turn ___ .", options: ["off it", "it off", "it of"], answer: 1, explain: "الضمير في الوسط مع الأفعال القابلة للفصل." },
      { q: "put off تعني:", options: ["يطفئ", "يؤجل", "يلبس"], answer: 1, explain: "تأجيل لوقت لاحق." },
    ],
    project: "Write your yesterday in 8 sentences using at least 6 phrasal verbs (woke up, set off, ran into...).",
    projectAr: "اكتب يومك أمس في 8 جمل تستخدم فيها 6 أفعال مركبة على الأقل.",
  },
  {
    id: "collocations", en: "Collocations", ar: "المتلازمات اللفظية", stage: 1,
    outcome: "تختار الكلمات التي تأتي معًا طبيعيًا (make a decision لا do a decision) فيبدو كلامك طبيعيًا لا مترجمًا.",
    simpleAr: "الإنجليزية لها شراكات ثابتة: heavy rain لا strong rain، وmake a mistake لا do a mistake. تعلّم الشريك مع الكلمة دائمًا.",
    explainEn: "Collocations are natural word partnerships. Native-like English is mostly choosing the partner the language expects: strong tea, heavy traffic, deeply sorry.",
    steps: [
      { title: "make أم do؟", body: "make: قرار/خطأ/تقدم. do: واجب/بحث/أفضل ما لديك." },
      { title: "صفة + اسم", body: "heavy rain, strong coffee, deep sleep, bright idea." },
      { title: "فعل + اسم", body: "take a photo, catch a cold, pay attention, break a promise." },
      { title: "ظرف + صفة", body: "deeply sorry, highly successful, fully aware." },
    ],
    examples: [
      { en: "We made a decision after long discussion.", ar: "اتخذنا قرارًا بعد نقاش طويل.", note: "make a decision" },
      { en: "Heavy rain delayed our trip.", ar: "أخّر المطر الغزير رحلتنا.", note: "heavy rain لا strong rain" },
      { en: "Please pay attention to the details.", ar: "انتبه للتفاصيل من فضلك.", note: "pay attention" },
    ],
    words: [
      { en: "make progress", ar: "يحرز تقدمًا", pron: "ميك بروغرس", ex: "You are making progress." },
      { en: "strongly recommend", ar: "يوصي بشدة", pron: "سترونغلي ريكومند", ex: "I strongly recommend this book." },
      { en: "take responsibility", ar: "يتحمل المسؤولية", pron: "تيك ريسبونسيبيليتي", ex: "Take responsibility for your work." },
      { en: "deeply concerned", ar: "قلق بشدة", pron: "ديبلي كونسيرند", ex: "We are deeply concerned." },
    ],
    quiz: [
      { q: "اختر الطبيعية: ___ a mistake", options: ["do", "make", "take"], answer: 1, explain: "make a mistake شراكة ثابتة." },
      { q: "___ traffic في ساعة الذروة", options: ["strong", "heavy", "deep"], answer: 1, explain: "heavy traffic = ازدحام شديد." },
      { q: "I ___ recommend this course.", options: ["deeply", "strongly", "heavily"], answer: 1, explain: "strongly recommend." },
    ],
    project: "Write 10 sentences about your studies using these partners: make progress, pay attention, take notes, strong interest, heavy workload.",
    projectAr: "اكتب 10 جمل عن دراستك بالمتلازمات الخمس المذكورة.",
  },
  {
    id: "synonyms-nuances", en: "Synonyms and Nuances", ar: "المترادفات والفروق الدقيقة", stage: 1,
    outcome: "تفرّق بين الكلمات المتشابهة (big/huge/enormous، say/tell/speak) وتختار الأدق لمعناك ودرجة رسميتك.",
    simpleAr: "لا توجد كلمتان بنفس المعنى تمامًا: big كبيرة، huge ضخمة، enormous هائلة. الفرق في القوة والإحساس والموقف.",
    explainEn: "Nuance is the small difference that changes tone: slim (positive), thin (neutral), skinny (negative). Advanced speakers choose words by feeling and formality, not only meaning.",
    steps: [
      { title: "سلّم القوة", body: "good → great → excellent → outstanding. رتّب الكلمات على سلّم." },
      { title: "الإحساس المصاحب", body: "cheap قد تعني رديئًا، inexpensive تعني رخيصًا بأدب." },
      { title: "say / tell / speak / talk", body: "say something, tell someone, speak a language/formally, talk with friends." },
      { title: "رسمي أم ودي؟", body: "buy ودي، purchase رسمي. ask ودي، request رسمي." },
    ],
    examples: [
      { en: "She is slim and healthy.", ar: "هي رشيقة وبصحة جيدة.", note: "slim إيجابية، skinny سلبية" },
      { en: "Please purchase your ticket online.", ar: "اشترِ تذكرتك عبر الإنترنت.", note: "purchase رسمية" },
      { en: "He told me the truth.", ar: "قال لي الحقيقة.", note: "tell + شخص، say + كلام" },
    ],
    words: [
      { en: "enormous", ar: "هائل", pron: "إنورمس", ex: "An enormous building." },
      { en: "request", ar: "يطلب رسميًا", pron: "ريكويست", ex: "Request more information." },
      { en: "assist", ar: "يساعد (رسمي)", pron: "أسيست", ex: "Assist the new students." },
      { en: "furious", ar: "غاضب جدًا", pron: "فيوريوس", ex: "He was furious about the delay." },
    ],
    quiz: [
      { q: "الأقوى: angry → furious تعني:", options: ["أقل غضبًا", "غاضب جدًا", "حزين"], answer: 1, explain: "furious أعلى درجة من angry." },
      { q: "He ___ me a story.", options: ["said", "told", "spoke"], answer: 1, explain: "tell + شخص + شيء." },
      { q: "الكلمة المهذبة لرخيص:", options: ["cheap", "inexpensive", "poor"], answer: 1, explain: "cheap قد توحي بالرداءة." },
    ],
    project: "Rewrite a short paragraph twice: once friendly, once formal, changing at least 6 words (buy/purchase, ask/request...).",
    projectAr: "أعد كتابة فقرة قصيرة مرتين: مرة ودية ومرة رسمية بتغيير 6 كلمات على الأقل.",
  },
  {
    id: "advanced-pronunciation", en: "Advanced Pronunciation", ar: "النطق المتقدم", stage: 2,
    outcome: "تنطق بوضوح وتنغيم وإيقاع طبيعي، وتفهم فروق اللهجات دون ادعاء لكنة واحدة مثالية.",
    simpleAr: "النطق المتقدم ليس تقليد لكنة؛ هو وضوح الأصوات، ونبر الكلمة والجملة، وربط الكلمات كما يفعل الناطقون، حتى يفهمك الجميع بسهولة.",
    explainEn: "Advanced pronunciation focuses on intelligibility: word stress, sentence stress, linking, weak forms and intonation that carries meaning (question vs statement, surprise vs certainty).",
    steps: [
      { title: "نبر الكلمة", body: "PHOtograph لكن phoTOgraphy. النبر الخاطئ يربك السامع أكثر من صوت خاطئ." },
      { title: "نبر الجملة", body: "الكلمات المهمة أعلى وأوضح: I WANT to GO home. الصغيرة تضعف." },
      { title: "ربط الكلمات", body: "turn_it_off تُنطق متصلة. الربط يجعل كلامك سلسًا." },
      { title: "التنغيم معنى", body: "صوت صاعد = سؤال/دهشة، هابط = يقين/إنهاء." },
    ],
    examples: [
      { en: "I didn't say he stole it. (stress changes meaning)", ar: "لم أقل إنه سرقها — والنبر يغيّر المعنى.", note: "جرّب نبر كلمة مختلفة كل مرة" },
      { en: "What do you want to do?", ar: "ماذا تريد أن تفعل؟", note: "want to تُنطق wanna في الكلام السريع" },
      { en: "REcord (noun) vs reCORD (verb)", ar: "سجلّ (اسم) مقابل يسجّل (فعل).", note: "النبر يفرّق الاسم عن الفعل" },
    ],
    words: [
      { en: "stress", ar: "النبر/التشديد الصوتي", pron: "سترس", ex: "Word stress matters." },
      { en: "intonation", ar: "التنغيم", pron: "إنتونيشن", ex: "Rising intonation sounds like a question." },
      { en: "linking", ar: "ربط الكلمات صوتيًا", pron: "لينكينغ", ex: "Linking makes speech flow." },
      { en: "accent", ar: "لكنة", pron: "أكسنت", ex: "Every speaker has an accent." },
    ],
    quiz: [
      { q: "النبر في photograph (اسم/صورة):", options: ["PHO-to-graph", "pho-TO-graph", "photo-GRAPH"], answer: 0, explain: "المقطع الأول هو المنبور." },
      { q: "صوت صاعد في نهاية الجملة غالبًا يعني:", options: ["يقينًا", "سؤالًا أو دهشة", "غضبًا دائمًا"], answer: 1, explain: "التنغيم الصاعد للسؤال والدهشة." },
      { q: "الهدف الأهم من النطق المتقدم:", options: ["لكنة واحدة مثالية", "وضوح يفهمه الجميع", "سرعة قصوى"], answer: 1, explain: "الوضوح قبل تقليد لكنة." },
    ],
    project: "Record yourself reading the 3 examples, marking stressed words, then listen and re-record more clearly.",
    projectAr: "سجّل قراءتك للأمثلة الثلاثة مع إبراز الكلمات المنبورة، واستمع ثم أعد التسجيل بوضوح أكبر.",
  },
  {
    id: "listening-mastery", en: "Listening Mastery", ar: "إتقان الاستماع", stage: 2,
    outcome: "تفهم المحادثات السريعة والخطابات والمناقشات والأفلام باستراتيجيات تنبؤ وانتقاء لا ترجمة كلمة كلمة.",
    simpleAr: "المستمع الجيد لا يطارد كل كلمة؛ يتنبأ بالموضوع، يلتقط الكلمات المفتاحية، ويخمّن الباقي من السياق. الفهم العام أولًا ثم التفاصيل.",
    explainEn: "Listening mastery uses prediction, signpost words (however, firstly, in conclusion) and gist-first listening. You understand more by expecting structure than by catching every word.",
    steps: [
      { title: "تنبأ قبل الاستماع", body: "من العنوان والسياق: ما الكلمات المتوقعة؟" },
      { title: "اسمع للفكرة العامة", body: "مرة أولى: ما الموضوع والموقف؟ لا توقف التسجيل." },
      { title: "كلمات الإشارة", body: "however = عكس قادم، for example = مثال، finally = نهاية." },
      { title: "مرة ثانية للتفاصيل", body: "أرقام وأسماء وأسباب. ثم اقرأ النص وقارن ما فاتك." },
    ],
    examples: [
      { en: "However, the results were different.", ar: "ومع ذلك، كانت النتائج مختلفة.", note: "however تنذر بعكس ما قبلها" },
      { en: "The main reason is cost.", ar: "السبب الرئيسي هو التكلفة.", note: "main reason = لبّ الحجة" },
      { en: "In conclusion, practice beats talent.", ar: "في الختام، الممارسة تتفوق على الموهبة.", note: "in conclusion = الخلاصة قادمة" },
    ],
    words: [
      { en: "gist", ar: "الفكرة العامة", pron: "جيست", ex: "I got the gist of the talk." },
      { en: "signpost", ar: "كلمة إشارة منظمة", pron: "ساينبوست", ex: "However is a signpost word." },
      { en: "predict", ar: "يتنبأ", pron: "بريديكت", ex: "Predict before you listen." },
      { en: "detail", ar: "تفصيل", pron: "ديتيل", ex: "Listen again for details." },
    ],
    quiz: [
      { q: "تسمع however فتتوقع:", options: ["مثالًا", "فكرة معاكسة", "نهاية"], answer: 1, explain: "however إشارة عكس/استدراك." },
      { q: "أول مرة تستمع تبحث عن:", options: ["كل كلمة", "الفكرة العامة", "الأرقام فقط"], answer: 1, explain: "العام أولًا ثم التفاصيل." },
      { q: "in conclusion تعني أن القادم:", options: ["مقدمة", "خلاصة", "سؤال"], answer: 1, explain: "إشارة ختام." },
    ],
    project: "Listen to any 3-minute English talk: write the gist in 2 sentences, then 3 details, then 5 new words.",
    projectAr: "استمع لحديث إنجليزي 3 دقائق: اكتب الفكرة العامة في جملتين ثم 3 تفاصيل و5 كلمات جديدة.",
  },
  {
    id: "advanced-speaking", en: "Advanced Speaking", ar: "المحادثة المتقدمة", stage: 2,
    outcome: "تعبّر بطلاقة، تدير نقاشًا، تدافع عن رأيك بأدلة، وتتفاوض بأدب وحزم.",
    simpleAr: "المحادثة المتقدمة مهارة تنظيم: رأي واضح، سبب، مثال، ثم خاتمة. وبعبارات جاهزة لكسب الوقت والاعتراض بأدب لا تتجمد أبدًا.",
    explainEn: "Fluent speaking is structured thinking aloud: point, reason, example, conclusion — plus polite disagreement and negotiation language that keeps relationships intact.",
    steps: [
      { title: "هيكل الرأي", body: "In my view... because... For example... So overall..." },
      { title: "اكسب وقتًا بأدب", body: "That's an interesting question. Let me think for a moment." },
      { title: "اعترض دون صدام", body: "I see your point, but I would argue that..." },
      { title: "تفاوض بذكاء", body: "What if we...? Could we meet halfway?" },
    ],
    examples: [
      { en: "I see your point, but the evidence suggests otherwise.", ar: "أفهم وجهة نظرك، لكن الأدلة تشير لعكس ذلك.", note: "اعتراض مهذب قوي" },
      { en: "What if we split the cost equally?", ar: "ما رأيك أن نتقاسم التكلفة بالتساوي؟", note: "اقتراح تفاوضي" },
      { en: "Let me give you a concrete example.", ar: "دعني أعطك مثالًا ملموسًا.", note: "ينقل النقاش من رأي لدليل" },
    ],
    words: [
      { en: "argue", ar: "يجادل/يدافع عن رأي", pron: "آرغيو", ex: "I would argue that practice matters most." },
      { en: "evidence", ar: "دليل", pron: "إيفيدنس", ex: "The evidence is clear." },
      { en: "negotiate", ar: "يتفاوض", pron: "نيغوشييت", ex: "Negotiate calmly and clearly." },
      { en: "persuade", ar: "يقنع", pron: "بيرسويد", ex: "Examples persuade people." },
    ],
    quiz: [
      { q: "أفضل اعتراض مهذب:", options: ["You are wrong.", "I see your point, but...", "No, never."], answer: 1, explain: "تقدير ثم اختلاف." },
      { q: "هيكل رأي قوي:", options: ["مثال فقط", "رأي + سبب + مثال + خاتمة", "صراخ أطول"], answer: 1, explain: "تنظيم يقنع." },
      { q: "What if we...؟ تستخدم لـ:", options: ["الاعتذار", "اقتراح حل تفاوضي", "الوداع"], answer: 1, explain: "صيغة اقتراح مرنة." },
    ],
    project: "Speak for 2 minutes: Should students learn online or in classrooms? Use point-reason-example-conclusion and record it.",
    projectAr: "تحدث دقيقتين عن التعلم عبر الإنترنت مقابل الفصول، بالهيكل المدروس وسجّل صوتك.",
  },
  {
    id: "advanced-writing", en: "Advanced Writing", ar: "الكتابة المتقدمة", stage: 2,
    outcome: "تكتب مقالات وأبحاثًا وتحليلات احترافية ببنية واضحة وروابط منطقية وأسلوب أكاديمي.",
    simpleAr: "الكتابة الجيدة تفكير منظم على الورق: فقرة لفكرة واحدة، جملة موضوع في أولها، وروابط تقود القارئ خطوة خطوة.",
    explainEn: "Advanced writing builds paragraphs around topic sentences, links ideas with cohesive devices, and separates opinion from evidence with academic hedging (may, tends to, research suggests).",
    steps: [
      { title: "جملة الموضوع أولًا", body: "أول جملة في الفقرة تعلن فكرتها؛ الباقي يدعمها." },
      { title: "روابط منطقية", body: "Firstly, Moreover, However, Therefore, In contrast." },
      { title: "تحفظ أكاديمي", body: "may / tends to / suggests بدل الجزم المطلق." },
      { title: "راجع كقارئ", body: "اقرأ بصوت عالٍ؛ أذنك تلتقط ما تفوته عينك." },
    ],
    examples: [
      { en: "Online learning offers flexibility; however, it requires discipline.", ar: "التعلم عبر الإنترنت يمنح مرونة؛ ومع ذلك يتطلب انضباطًا.", note: "رابط عكس داخل جملة واحدة" },
      { en: "Research suggests that sleep improves memory.", ar: "تشير الأبحاث إلى أن النوم يحسّن الذاكرة.", note: "suggests تحفظ أكاديمي" },
      { en: "Therefore, schools should invest in teachers first.", ar: "لذلك ينبغي أن تستثمر المدارس في المعلمين أولًا.", note: "Therefore = نتيجة منطقية" },
    ],
    words: [
      { en: "cohesion", ar: "ترابط النص", pron: "كوهيجن", ex: "Linking words create cohesion." },
      { en: "thesis", ar: "أطروحة/فكرة رئيسية", pron: "ثيسس", ex: "State your thesis clearly." },
      { en: "hedging", ar: "تحفظ لغوي أكاديمي", pron: "هيدجينغ", ex: "Hedging sounds academic." },
      { en: "draft", ar: "مسودة", pron: "درافت", ex: "Revise your first draft." },
    ],
    quiz: [
      { q: "جملة الموضوع مكانها:", options: ["آخر الفقرة", "أول الفقرة غالبًا", "العنوان فقط"], answer: 1, explain: "تعلن فكرة الفقرة من البداية." },
      { q: "الأكثر أكاديمية:", options: ["Sleep always fixes memory.", "Research suggests sleep may improve memory.", "Sleep is magic."], answer: 1, explain: "تحفظ ودليل." },
      { q: "Therefore تعني:", options: ["على سبيل المثال", "لذلك/نتيجة لذلك", "في المقابل"], answer: 1, explain: "رابط نتيجة." },
    ],
    project: "Write a 180-word essay: Is technology making us smarter or lazier? Two body paragraphs with topic sentences and linking words.",
    projectAr: "اكتب مقالًا 180 كلمة عن أثر التقنية بفقرتين وجمل موضوع وروابط منطقية.",
  },
  {
    id: "critical-reading", en: "Critical Reading", ar: "القراءة النقدية", stage: 2,
    outcome: "تحلّل النصوص العميقة وتفهم المعاني الضمنية والسياق ونية الكاتب لا السطح فقط.",
    simpleAr: "القراءة النقدية تسأل: ماذا قال الكاتب؟ ولماذا؟ وما دليله؟ وما الذي لم يقله؟ هكذا تقرأ ما بين السطور.",
    explainEn: "Critical reading separates fact from opinion, spots bias and loaded language, and infers implied meaning from tone, word choice and what the author omits.",
    steps: [
      { title: "حقيقة أم رأي؟", body: "الحقيقة تُتحقق، الرأي يُناقش. علّم كل جملة." },
      { title: "كلمات مشحونة", body: "regime مقابل government: نفس الشيء بإحساس مختلف." },
      { title: "المعنى الضمني", body: "ما الذي يريدك الكاتب أن تشعر به أو تفعله؟" },
      { title: "ما المحذوف؟", body: "غياب صوت أو دليل قد يكون أهم رسالة." },
    ],
    examples: [
      { en: "The so-called expert failed again.", ar: "فشل من يُسمى خبيرًا مرة أخرى.", note: "so-called تشكيك ضمني" },
      { en: "Everyone knows this is the best school.", ar: "الجميع يعرف أن هذه أفضل مدرسة.", note: "everyone knows تعميم بلا دليل" },
      { en: "Sales rose slightly, a huge success.", ar: "ارتفعت المبيعات قليلًا، نجاح ضخم.", note: "تناقض يكشف مبالغة" },
    ],
    words: [
      { en: "bias", ar: "تحيّز", pron: "بايس", ex: "Notice bias in news." },
      { en: "imply", ar: "يوحي/يعني ضمنًا", pron: "إمبلاي", ex: "His tone implies doubt." },
      { en: "infer", ar: "يستنتج", pron: "إنفير", ex: "Infer meaning from context." },
      { en: "credible", ar: "موثوق", pron: "كريديبل", ex: "A credible source cites evidence." },
    ],
    quiz: [
      { q: "Everyone knows... علامة على:", options: ["دليل قوي", "تعميم بلا دليل", "حقيقة علمية"], answer: 1, explain: "ادعاء جماعي غير موثق." },
      { q: "imply تعني أن الكاتب:", options: ["قال صراحة", "أوحى دون تصريح", "كذب"], answer: 1, explain: "معنى ضمني." },
      { q: "مصدر موثوق credible:", options: ["يصرخ أكثر", "يذكر أدلة ومصادر", "مجهول"], answer: 1, explain: "التوثيق علامة الثقة." },
    ],
    project: "Read a short opinion article: mark 3 facts, 3 opinions, 2 loaded words, and write the author's hidden message in one sentence.",
    projectAr: "اقرأ مقال رأي قصيرًا وعلّم الحقائق والآراء والكلمات المشحونة ورسالة الكاتب الخفية.",
  },
  {
    id: "academic-professional", en: "Academic and Professional English", ar: "الإنجليزية الأكاديمية والمهنية", stage: 2,
    outcome: "تستخدم لغة الأبحاث والجامعات والمؤسسات والشركات: تقارير وعروض ورسائل رسمية واجتماعات.",
    simpleAr: "اللغة المهنية واضحة ومهذبة ومباشرة: هدف الرسالة في أول سطر، وطلبك محدد، وخاتمتك شاكرة. لا زخرفة زائدة.",
    explainEn: "Professional English is clear, courteous and action-oriented: subject lines that state purpose, reports with findings and recommendations, meetings with agendas and minutes.",
    steps: [
      { title: "رسالة رسمية", body: "Dear Mr Ahmed, I am writing to... / I would be grateful if... / Kind regards." },
      { title: "تقرير منظم", body: "Aim → Method → Findings → Recommendation." },
      { title: "اجتماع فعال", body: "agenda قبل، قرارات ومهام بمواعيد بعد." },
      { title: "عرض مقنع", body: "مشكلة، حل، دليل، خطوة تالية." },
    ],
    examples: [
      { en: "I am writing to request an extension.", ar: "أكتب لطلب تمديد.", note: "هدف الرسالة فورًا" },
      { en: "The findings indicate a clear improvement.", ar: "تشير النتائج إلى تحسن واضح.", note: "findings = نتائج بحث" },
      { en: "Let us agree on the next steps.", ar: "لنتفق على الخطوات التالية.", note: "خاتمة اجتماع عملية" },
    ],
    words: [
      { en: "agenda", ar: "جدول أعمال", pron: "أجندا", ex: "Share the agenda before the meeting." },
      { en: "deadline", ar: "موعد نهائي", pron: "ديدلاين", ex: "Meet the deadline." },
      { en: "recommendation", ar: "توصية", pron: "ريكومنديشن", ex: "End with a recommendation." },
      { en: "colleague", ar: "زميل عمل", pron: "كوليغ", ex: "Ask a colleague for feedback." },
    ],
    quiz: [
      { q: "أول سطر في رسالة رسمية:", options: ["مزحة", "هدف الرسالة", "اعتذار طويل"], answer: 1, explain: "الوضوح احترام لوقت القارئ." },
      { q: "findings تعني:", options: ["أمنيات", "نتائج بحث/تحقيق", "اجتماعات"], answer: 1, explain: "ما توصل إليه البحث." },
      { q: "agenda هي:", options: ["جدول أعمال الاجتماع", "محضر", "راتب"], answer: 0, explain: "بنود الاجتماع مرتبة." },
    ],
    project: "Write a professional email requesting a meeting, and a 5-line report summary with one recommendation.",
    projectAr: "اكتب رسالة مهنية لطلب اجتماع وملخص تقرير من 5 أسطر بتوصية واحدة.",
  },
  {
    id: "english-thinking", en: "English Thinking", ar: "التفكير بالإنجليزية", stage: 3,
    outcome: "تفكر بالإنجليزية مباشرة بدل الترجمة الحرفية من العربية، فتتحدث أسرع وأطبيعي أكثر.",
    simpleAr: "الترجمة الحرفية تبطئك وتشوّه المعنى: «أنا عندي 20 سنة» ليست I have 20 years بل I am 20. فكّر بالموقف والصورة لا بالكلمات العربية.",
    explainEn: "Thinking in English means attaching words to images and situations, not to Arabic translations. Narrate your day, label objects, and rehearse chunks until they become automatic.",
    steps: [
      { title: "سمِّ ما حولك", body: "door, window, charger... بالإنجليزية كلما رأيتها." },
      { title: "روِ يومك", body: "I am making tea. Now I am opening my book. تعليق داخلي مستمر." },
      { title: "قطع جاهزة لا ترجمة", body: "How is it going? كقطعة واحدة لا كلمات منفصلة." },
      { title: "أخطئ وامضِ", body: "الطلاقة قبل الكمال؛ التوقف للترجمة يقتل الحديث." },
    ],
    examples: [
      { en: "I am twenty years old.", ar: "عمري عشرون عامًا.", note: "لا I have twenty years" },
      { en: "It depends on the weather.", ar: "يعتمد على الطقس.", note: "depend on قطعة ثابتة" },
      { en: "I am looking forward to seeing you.", ar: "أتطلع لرؤيتك.", note: "forward to + فعل ing" },
    ],
    words: [
      { en: "chunk", ar: "قطعة لغوية جاهزة", pron: "تشانك", ex: "Learn chunks, not single words." },
      { en: "automatic", ar: "تلقائي", pron: "أوتوماتيك", ex: "Practice makes it automatic." },
      { en: "narrate", ar: "يروي/يعلّق", pron: "ناريت", ex: "Narrate your day in English." },
      { en: "fluency", ar: "طلاقة", pron: "فلوينسي", ex: "Fluency grows with daily speaking." },
    ],
    quiz: [
      { q: "عمري 20 بالإنجليزية:", options: ["I have 20 years.", "I am 20 years old.", "My age is have 20."], answer: 1, explain: "العمر بـ am لا have." },
      { q: "I look forward to ___ you.", options: ["see", "seeing", "saw"], answer: 1, explain: "to هنا حرف جر يتبعه ing." },
      { q: "أسرع طريق للطلاقة:", options: ["ترجمة كل جملة", "قطع جاهزة وممارسة يومية", "صمت حتى الكمال"], answer: 1, explain: "التلقائية من القطع والممارسة." },
    ],
    project: "Narrate your morning in English for 3 minutes without translating: record, listen, note 5 chunks to reuse.",
    projectAr: "علّق على صباحك بالإنجليزية 3 دقائق دون ترجمة وسجّل صوتك.",
  },
  {
    id: "rhetoric-style", en: "Rhetoric and Style", ar: "البلاغة والأسلوب", stage: 3,
    outcome: "تستخدم أساليب التعبير المؤثرة: تكرار وتوازٍ واستعارة وأسئلة بلاغية في خطابك وكتابتك.",
    simpleAr: "البلاغة أن تقول الفكرة فتُحسّ لا تُفهم فقط: تكرار يثبّت، وتوازٍ يوازن، وصورة تجعل المجرد ملموسًا.",
    explainEn: "Rhetoric shapes impact: repetition for memory, parallelism for balance, metaphor for feeling, and rhetorical questions that make the audience think with you.",
    steps: [
      { title: "التكرار", body: "We learn, we practice, we grow. إيقاع يثبّت الرسالة." },
      { title: "التوازي", body: "Ask not what... ask what... بنية متوازنة أنيقة." },
      { title: "الاستعارة", body: "Time is a thief. صورة تختصر شرحًا طويلًا." },
      { title: "سؤال بلاغي", body: "Who does not want a better future? سؤال جوابه بديهي." },
    ],
    examples: [
      { en: "Education is the key that opens every door.", ar: "التعليم هو المفتاح الذي يفتح كل باب.", note: "استعارة واضحة" },
      { en: "We came, we learned, we succeeded.", ar: "جئنا، تعلمنا، نجحنا.", note: "تكرار وتوازٍ وإيقاع ثلاثي" },
      { en: "If not now, when?", ar: "إن لم يكن الآن، فمتى؟", note: "سؤال بلاغي محفّز" },
    ],
    words: [
      { en: "metaphor", ar: "استعارة", pron: "ميتافور", ex: "A metaphor paints a picture." },
      { en: "parallelism", ar: "توازٍ بنيوي", pron: "بارالليزم", ex: "Parallelism creates rhythm." },
      { en: "rhetorical question", ar: "سؤال بلاغي", pron: "ريتوريكال كويستشن", ex: "A rhetorical question needs no answer." },
      { en: "tone", ar: "نبرة/أسلوب", pron: "تون", ex: "Choose a warm tone." },
    ],
    quiz: [
      { q: "Time is a thief مثال على:", options: ["استعارة", "سؤال", "تكرار"], answer: 0, explain: "تشبيه بلا أداة = استعارة." },
      { q: "السؤال البلاغي:", options: ["يحتاج جوابًا فوريًا", "جوابه بديهي للتأثير", "سؤال امتحان"], answer: 1, explain: "للتفكير والتأثير لا الإجابة." },
      { q: "التوازي يمنح النص:", options: ["غموضًا", "إيقاعًا وتوازنًا", "طولًا فقط"], answer: 1, explain: "بنية متوازنة مريحة للأذن." },
    ],
    project: "Write a 1-minute motivational speech opening using repetition, one metaphor and one rhetorical question.",
    projectAr: "اكتب افتتاحية خطاب تحفيزي دقيقة واحدة بتكرار واستعارة وسؤال بلاغي.",
  },
  {
    id: "advanced-translation", en: "Advanced Translation", ar: "الترجمة الاحترافية", stage: 3,
    outcome: "تترجم المعنى والسياق والفروق الثقافية لا الكلمات، بين العربية والإنجليزية باحتراف.",
    simpleAr: "المترجم المحترف ينقل الأثر لا الحروف: «على راسي» ليست on my head بل with pleasure / gladly حسب الموقف.",
    explainEn: "Professional translation transfers meaning, tone and culture. Idioms, humour and formality levels must be recreated in the target language, not copied word by word.",
    steps: [
      { title: "افهم قبل أن تترجم", body: "اقرأ النص كاملًا: من الكاتب؟ لمن؟ وبأي نبرة؟" },
      { title: "حرّر من الحرفية", body: "ابحث عن مقابل طبيعي في اللغة الهدف." },
      { title: "راعِ الثقافة", body: "أمثال وتحيات ومجاملات لها مقابلات لا ترجمات." },
      { title: "راجع كقارئ هدف", body: "هل يبدو النص مكتوبًا أصلًا بهذه اللغة؟" },
    ],
    examples: [
      { en: "With pleasure! (على راسي / من عيوني)", ar: "بكل سرور!", note: "مجاملة عربية بمقابل إنجليزي طبيعي" },
      { en: "Break a leg! (بالتوفيق في العرض)", ar: "بالتوفيق!", note: "حرفيًا كارثة، ثقافيًا تشجيع" },
      { en: "Long time no see!", ar: "من زمان ما شفناك!", note: "تعبير جاهز مقابل تعبير" },
    ],
    words: [
      { en: "context", ar: "سياق", pron: "كونتكست", ex: "Context decides meaning." },
      { en: "equivalent", ar: "مقابل/مكافئ", pron: "إكويفالنت", ex: "Find a natural equivalent." },
      { en: "literal", ar: "حرفي", pron: "ليتيرال", ex: "Avoid literal translation." },
      { en: "localize", ar: "يكيّف ثقافيًا", pron: "لوكالايز", ex: "Localize jokes and idioms." },
    ],
    quiz: [
      { q: "Break a leg قبل عرض تعني:", options: ["اكسر ساقك", "بالتوفيق", "اهرب"], answer: 1, explain: "تعبير ثقافي للتشجيع." },
      { q: "المترجم المحترف ينقل أولًا:", options: ["الحروف", "المعنى والأثر", "عدد الكلمات"], answer: 1, explain: "الأثر قبل الحرف." },
      { q: "literal translation غالبًا:", options: ["الأفضل دائمًا", "تشوّه التعبيرات", "مطلوبة في الشعر"], answer: 1, explain: "الحرفية تقتل التعبير الاصطلاحي." },
    ],
    project: "Translate 5 Arabic expressions (على راسي، من عيوني، يا زول، حبابك، تسلم) into natural English with a note on context.",
    projectAr: "ترجم 5 تعبيرات عربية/سودانية إلى إنجليزية طبيعية مع ملاحظة عن سياق كل واحدة.",
  },
  {
    id: "literature-linguistics", en: "Literature and Linguistics", ar: "الأدب واللغويات", stage: 3,
    outcome: "تتعمق في الأدب الإنجليزي وعلم اللغة: كيف تعمل اللغة وكيف يبني الأدب المعنى والجمال.",
    simpleAr: "اللغويات تسأل كيف تعمل اللغة، والأدب يسأل ماذا تفعل اللغة بنا. معًا يجعلانك قارئًا أعمق وكاتبًا أوعى.",
    explainEn: "Linguistics studies sound, structure and meaning (phonology, syntax, semantics, pragmatics), while literature uses those tools to create character, theme and beauty.",
    steps: [
      { title: "فروع اللغويات", body: "أصوات Phonology، تراكيب Syntax، معنى Semantics، استخدام Pragmatics." },
      { title: "عناصر القصة", body: "شخصية وصراع وحبكة وموضوع Theme ورمز Symbol." },
      { title: "الشعر وإيقاعه", body: "قافية وصور وإيقاع يصنعون الإحساس قبل المعنى." },
      { title: "اقرأ كمحلل", body: "لماذا اختار الكاتب هذه الكلمة لا غيرها؟" },
    ],
    examples: [
      { en: "The sea symbolizes freedom in the novel.", ar: "يرمز البحر للحرية في الرواية.", note: "symbol = رمز أدبي" },
      { en: "Syntax studies sentence structure.", ar: "يدرس النحو التركيبي بنية الجملة.", note: "syntax فرع لغوي" },
      { en: "Her silence spoke louder than words.", ar: "تحدث صمتها أعلى من الكلمات.", note: "مفارقة أدبية مؤثرة" },
    ],
    words: [
      { en: "theme", ar: "موضوع/فكرة محورية", pron: "ثيم", ex: "The theme is courage." },
      { en: "syntax", ar: "تركيب الجملة", pron: "سينتاكس", ex: "Syntax shapes meaning." },
      { en: "symbol", ar: "رمز", pron: "سيمبول", ex: "The dove is a symbol of peace." },
      { en: "pragmatics", ar: "علم الاستخدام اللغوي", pron: "براغماتكس", ex: "Pragmatics studies language in use." },
    ],
    quiz: [
      { q: "syntax يدرس:", options: ["الأصوات", "بنية الجملة", "الأدب فقط"], answer: 1, explain: "تركيب الجمل وترتيبها." },
      { q: "theme في قصة هو:", options: ["اسم البطل", "الفكرة المحورية", "عدد الصفحات"], answer: 1, explain: "الرسالة العميقة للنص." },
      { q: "symbol يعني أن شيئًا:", options: ["يمثل معنى أعمق", "بلا معنى", "خطأ لغوي"], answer: 0, explain: "البحر قد يمثل الحرية." },
    ],
    project: "Read a short English story or poem: identify its theme, one symbol, and 3 beautiful sentences with your analysis.",
    projectAr: "اقرأ قصة أو قصيدة إنجليزية قصيرة وحدّد موضوعها ورمزًا فيها و3 جمل جميلة مع تحليلك.",
  },
  {
    id: "native-like", en: "Native-like Communication", ar: "التواصل الطبيعي", stage: 3,
    outcome: "تتواصل طبيعيًا بثقة في المواقف الواقعية: مجاملات وفكاهة واختصارات كلامية، دون ادعاء لكنة واحدة مثالية.",
    simpleAr: "التواصل الطبيعي قطع جاهزة وردود سريعة ومجاملات: Sounds good! No worries. Take care. بها تبدو قريبًا وواثقًا في أي موقف.",
    explainEn: "Natural communication relies on formulaic chunks, softeners and cultural routines: greetings, small talk, apologies and closings that make interaction smooth in real life.",
    steps: [
      { title: "ردود جاهزة", body: "Sounds good. No worries. Fair enough. Exactly!" },
      { title: "تلطيف الطلب", body: "Could you possibly...? I was wondering if..." },
      { title: "حديث خفيف Small talk", body: "طقس وسفر وعمل: جسر قبل الموضوع الجاد." },
      { title: "إنهاء بأدب", body: "Anyway, I should get going. Great catching up!" },
    ],
    examples: [
      { en: "No worries, take your time.", ar: "لا مشكلة، خذ وقتك.", note: "طمأنة طبيعية" },
      { en: "I was wondering if you could help me.", ar: "كنت أتساءل إن كان بإمكانك مساعدتي.", note: "طلب ملطّف مهذب" },
      { en: "Great catching up with you!", ar: "سعيد جدًا بلقائك بعد غياب!", note: "ختام ودي طبيعي" },
    ],
    words: [
      { en: "small talk", ar: "حديث خفيف اجتماعي", pron: "سمول توك", ex: "Small talk builds rapport." },
      { en: "softener", ar: "ملطّف لغوي", pron: "سوفتنر", ex: "Possibly is a softener." },
      { en: "catch up", ar: "يلتقي بعد غياب ويتبادل الأخبار", pron: "كاتش أب", ex: "Let's catch up soon." },
      { en: "rapport", ar: "ألفة/انسجام", pron: "رابور", ex: "Build rapport first." },
    ],
    quiz: [
      { q: "No worries تعني:", options: ["أنا قلق", "لا مشكلة إطلاقًا", "انتبه"], answer: 1, explain: "رد طمأنة شائع." },
      { q: "ألطف طلب:", options: ["Help me now.", "I was wondering if you could help me.", "You must help."], answer: 1, explain: "تلطيف يجعل الطلب مهذبًا." },
      { q: "small talk هدفه:", options: ["إضاعة الوقت", "بناء ألفة قبل الجاد", "امتحان"], answer: 1, explain: "جسر اجتماعي." },
    ],
    project: "Role-play in writing: a full natural conversation (greeting, small talk, request, thanks, closing) of 12 lines, then read it aloud.",
    projectAr: "اكتب محادثة طبيعية كاملة 12 سطرًا من التحية للختام واقرأها بصوت عالٍ.",
  },
];

export interface DeepLesson {
  id: string; areaId: string; stage: number; part: number;
  titleEn: string; titleAr: string; minutes: number;
  outcome: string; simpleAr: string; explainEn: string;
  steps: { title: string; body: string }[];
  examples: DeepExample[]; words: DeepWord[];
  quiz: DeepQuestion[]; project: string; projectAr: string;
}

const PARTS = [
  { part: 1, en: "Understand It Simply", ar: "افهمها ببساطة", minutes: 15 },
  { part: 2, en: "Practice Lab", ar: "مختبر التطبيق", minutes: 20 },
  { part: 3, en: "Project & Mastery Test", ar: "المشروع واختبار الإتقان", minutes: 25 },
  { part: 4, en: "Error Clinic", ar: "عيادة الأخطاء الشائعة", minutes: 18 },
  { part: 5, en: "Real-Life Simulation", ar: "محاكاة موقف واقعي", minutes: 22 },
  { part: 6, en: "Capstone & Stage Review", ar: "المشروع الختامي والمراجعة", minutes: 30 },
] as const;

export function deepLessons(): DeepLesson[] {
  return DEEP_AREAS.flatMap((a) => PARTS.map((p) => {
    const ext = DEEP_EXTENSIONS[a.id];
    const base = {
      id: `deep-${a.id}-${p.part}`,
      areaId: a.id, stage: a.stage, part: p.part,
      titleEn: `${a.en} — ${p.en}`,
      titleAr: `${a.ar} — ${p.ar}`,
      minutes: p.minutes,
      outcome: a.outcome,
      explainEn: a.explainEn,
      words: a.words,
    };
    if (!ext || p.part <= 3) {
      return {
        ...base,
        simpleAr: p.part === 1 ? a.simpleAr
          : p.part === 2 ? `الآن نطبّق «${a.ar}» خطوة خطوة بأمثلة من الحياة، وسؤال سريع بعد كل فكرة للتأكد من الفهم قبل الانتقال.`
          : `مشروعك العملي في «${a.ar}» واختبار إتقان قصير: طبّق ما تعلمته في موقف حقيقي من حياتك أو دراستك أو عملك.`,
        steps: p.part === 1 ? a.steps.slice(0, 2) : p.part === 2 ? a.steps.slice(2) : a.steps,
        examples: p.part === 1 ? a.examples.slice(0, 2) : a.examples,
        quiz: a.quiz,
        project: a.project, projectAr: a.projectAr,
      };
    }
    if (p.part === 4) {
      return {
        ...base,
        simpleAr: `عيادة أخطاء «${a.ar}»: أخطاء حقيقية يقع فيها المتقدمون، تصحيحها وسببها، ثم تدريب على صيد الخطأ بنفسك قبل أن يصيدك.`,
        steps: ext.mistakes.map((m) => ({
          title: `✗ ${m.wrong} ← ✓ ${m.right}`, body: m.why,
        })),
        examples: ext.mistakes.map((m) => ({ en: m.right, ar: m.why, note: `تجنّب: ${m.wrong}` })),
        quiz: [ext.check, ...a.quiz.slice(0, 2)],
        project: `Find and fix 5 errors of this type in your own past writing or speaking notes in ${a.en}; write the wrong and right versions with the reason.`,
        projectAr: `ابحث في كتاباتك أو ملاحظاتك السابقة عن 5 أخطاء من هذا النوع في «${a.ar}» وصححها مع ذكر السبب.`,
      };
    }
    if (p.part === 5) {
      return {
        ...base,
        simpleAr: `محاكاة واقعية في «${a.ar}»: ${ext.scenario.title}. ${ext.scenario.body}`,
        steps: [
          { title: ext.scenario.title, body: ext.scenario.body },
          { title: "لاحظ القطع الجاهزة", body: `في المثال: «${ext.scenario.en}» — حدّد القطع التي يمكنك إعادة استخدامها في موقفك.` },
          { title: "كيّفها لحياتك", body: "غيّر الأسماء والمواعيد والتفاصيل لتصبح الجملة عنك أنت، ثم قلها بصوت عالٍ ثلاث مرات." },
          { title: "تدرّب على الرد", body: "تخيّل رد الطرف الآخر واكتب ردّك التالي؛ المحاكاة حوار لا جملة وحيدة." },
        ],
        examples: [
          { en: ext.scenario.en, ar: ext.scenario.ar, note: ext.scenario.title },
          ...a.examples.slice(0, 2),
        ],
        quiz: [ext.scenarioQ, ext.check, ...a.quiz.slice(0, 1)],
        project: `Simulate this situation in ${a.en} in writing (10–12 lines) using the model chunks, then read it aloud and record yourself if possible.`,
        projectAr: `حاكِ هذا الموقف كتابةً في 10–12 سطرًا مستخدمًا القطع النموذجية، ثم اقرأه بصوت عالٍ.`,
      };
    }
    return {
      ...base,
      simpleAr: `المشروع الختامي في «${a.ar}» ومراجعة المرحلة: تجمع كل ما تعلمته في منتج واحد قابل للمراجعة البشرية من فريق الأكاديمية.`,
      steps: ext.checklist.map((c, i) => ({
        title: `قائمة التحقق ${i + 1}`, body: c,
      })),
      examples: a.examples,
      quiz: [ext.check, ext.scenarioQ, ...a.quiz.slice(0, 1)],
      project: ext.capstone,
      projectAr: `مشروعك الختامي في «${a.ar}»: نفّذ المهمة الإنجليزية أعلاه وراجعها بقائمة التحقق، ثم أرسلها لمراجعة بشرية من الإدارة الأكاديمية.`,
    };
  }));
}

export const deepFindLesson = (id: string): DeepLesson | null =>
  deepLessons().find((l) => l.id === id) ?? null;

export const DEEP_TOTALS = {
  areas: DEEP_AREAS.length,
  lessons: DEEP_AREAS.length * 6,
  stages: DEEP_STAGES.length,
};
