// نظام الأصوات Phonics & Phonetics — اسم الحرف ≠ صوت الحرف ≠ الوحدة الصوتية
export interface LetterSound {
  ipa: string;        // رمز IPA
  say: string;        // تقريب صوتي يقرأه نطق المتصفح لتمثيل الصوت منفردًا
  example: string;    // كلمة مثال
  exampleAr: string;
  mouthAr: string;    // وصف حركة الفم
}
export interface LetterInfo {
  upper: string; lower: string;
  nameIpa: string;    // نطق اسم الحرف
  nameSay: string;    // ما يقرأه المتصفح لاسم الحرف
  sounds: LetterSound[];
  words: { en: string; ar: string }[];
}

const L = (upper: string, nameIpa: string, nameSay: string, sounds: LetterSound[], words: [string, string][]): LetterInfo => ({
  upper, lower: upper.toLowerCase(), nameIpa, nameSay, sounds,
  words: words.map(([en, ar]) => ({ en, ar })),
});
const S = (ipa: string, say: string, example: string, exampleAr: string, mouthAr: string): LetterSound =>
  ({ ipa, say, example, exampleAr, mouthAr });

export const LETTERS: LetterInfo[] = [
  L("A", "/eɪ/", "ay", [
    S("/æ/", "aah", "apple", "تفاحة", "افتح فمك واسعًا وقل «آ» قصيرة من الحلق."),
    S("/eɪ/", "ay", "cake", "كيكة", "صوت مزدوج يبدأ «إي» وينزلق إلى «ي»."),
    S("/ɑː/", "aah", "car", "سيارة", "«آ» طويلة من مؤخرة الفم، كما في النطق البريطاني."),
  ], [["apple", "تفاحة"], ["ant", "نملة"], ["arm", "ذراع"], ["april", "أبريل"]]),
  L("B", "/biː/", "bee", [
    S("/b/", "buh", "ball", "كرة", "أغلق شفتيك ثم افتحهما بانفجار هواء قصير مع اهتزاز الحبال الصوتية."),
  ], [["ball", "كرة"], ["book", "كتاب"], ["bird", "طائر"], ["banana", "موز"]]),
  L("C", "/siː/", "see", [
    S("/k/", "kuh", "cat", "قطة", "قبل a/o/u يُنطق «ك» من مؤخرة اللسان."),
    S("/s/", "sss", "city", "مدينة", "قبل e/i/y يُنطق «س» بصفير خفيف."),
  ], [["cat", "قطة"], ["city", "مدينة"], ["cup", "كوب"], ["cent", "سنت"]]),
  L("D", "/diː/", "dee", [
    S("/d/", "duh", "dog", "كلب", "طرف اللسان خلف الأسنان العليا ثم ينفجر الهواء مع اهتزاز صوتي."),
  ], [["dog", "كلب"], ["door", "باب"], ["day", "يوم"], ["doctor", "طبيب"]]),
  L("E", "/iː/", "ee", [
    S("/e/", "eh", "egg", "بيضة", "«إ» قصيرة مفتوحة، فم نصف مفتوح."),
    S("/iː/", "ee", "he", "هو", "«إي» طويلة مع ابتسامة خفيفة."),
  ], [["egg", "بيضة"], ["elephant", "فيل"], ["ear", "أذن"], ["evening", "مساء"]]),
  L("F", "/ef/", "ef", [
    S("/f/", "fff", "fish", "سمكة", "أسنانك العليا على شفتك السفلى وانفخ هواءً دون اهتزاز صوتي."),
  ], [["fish", "سمكة"], ["flower", "زهرة"], ["father", "أب"], ["five", "خمسة"]]),
  L("G", "/dʒiː/", "jee", [
    S("/ɡ/", "guh", "go", "يذهب", "قبل a/o/u يُنطق «غ» صلبة من مؤخرة الحلق."),
    S("/dʒ/", "juh", "giant", "عملاق", "قبل e/i/y غالبًا يُنطق «ج» كما في giant."),
  ], [["go", "يذهب"], ["girl", "بنت"], ["giant", "عملاق"], ["gym", "صالة رياضة"]]),
  L("H", "/eɪtʃ/", "aitch", [
    S("/h/", "huh", "hat", "قبعة", "زفير خفيف من الحلق، كأنك تنفخ على مرآة."),
  ], [["hat", "قبعة"], ["house", "بيت"], ["hand", "يد"], ["hospital", "مستشفى"]]),
  L("I", "/aɪ/", "eye", [
    S("/ɪ/", "ih", "sit", "يجلس", "«إ» قصيرة جدًا مرتخية، ليست «إي» طويلة."),
    S("/aɪ/", "eye", "five", "خمسة", "صوت مزدوج «آي» ينزلق من «آ» إلى «ي»."),
  ], [["sit", "يجلس"], ["fish", "سمكة"], ["five", "خمسة"], ["ice", "ثلج"]]),
  L("J", "/dʒeɪ/", "jay", [
    S("/dʒ/", "juh", "jump", "يقفز", "«ج» مع اهتزاز صوتي، شفتان مستديرتان قليلًا."),
  ], [["jump", "يقفز"], ["juice", "عصير"], ["job", "وظيفة"], ["January", "يناير"]]),
  L("K", "/keɪ/", "kay", [
    S("/k/", "kuh", "kite", "طائرة ورقية", "«ك» من مؤخرة اللسان مع نفخة هواء."),
  ], [["kite", "طائرة ورقية"], ["key", "مفتاح"], ["king", "ملك"], ["kitchen", "مطبخ"]]),
  L("L", "/el/", "el", [
    S("/l/", "lll", "lion", "أسد", "طرف اللسان يلمس خلف الأسنان العليا والهواء يمر من الجانبين."),
  ], [["lion", "أسد"], ["leg", "ساق"], ["love", "حب"], ["light", "ضوء"]]),
  L("M", "/em/", "em", [
    S("/m/", "mmm", "moon", "قمر", "شفتان مغلقتان والصوت يخرج من الأنف."),
  ], [["moon", "قمر"], ["mother", "أم"], ["milk", "حليب"], ["market", "سوق"]]),
  L("N", "/en/", "en", [
    S("/n/", "nnn", "nose", "أنف", "طرف اللسان خلف الأسنان والصوت من الأنف."),
  ], [["nose", "أنف"], ["night", "ليل"], ["name", "اسم"], ["nurse", "ممرضة"]]),
  L("O", "/əʊ/", "oh", [
    S("/ɒ/", "oh", "hot", "حار", "«أو» قصيرة مفتوحة في النطق البريطاني."),
    S("/əʊ/", "oh", "go", "يذهب", "صوت مزدوج «أو» ينزلق بشفتين مستديرتين."),
  ], [["hot", "حار"], ["open", "يفتح"], ["orange", "برتقال"], ["ocean", "محيط"]]),
  L("P", "/piː/", "pee", [
    S("/p/", "puh", "pen", "قلم", "مثل /b/ لكن دون اهتزاز صوتي ومع نفخة هواء أقوى."),
  ], [["pen", "قلم"], ["patient", "مريض"], ["power", "طاقة"], ["pump", "مضخة"]]),
  L("Q", "/kjuː/", "cue", [
    S("/kw/", "kwuh", "queen", "ملكة", "يأتي دائمًا تقريبًا مع u: صوت «كو»."),
  ], [["queen", "ملكة"], ["quick", "سريع"], ["question", "سؤال"], ["quiet", "هادئ"]]),
  L("R", "/ɑː/", "ar", [
    S("/r/", "rrr", "red", "أحمر", "اللسان يقترب من سقف الفم دون أن يلمسه؛ لا تُكرّر مثل الراء العربية."),
  ], [["red", "أحمر"], ["rain", "مطر"], ["room", "غرفة"], ["repair", "يصلح"]]),
  L("S", "/es/", "ess", [
    S("/s/", "sss", "sun", "شمس", "صفير «س» والأسنان متقاربة."),
    S("/z/", "zzz", "rose", "وردة", "بين متحركين غالبًا «ز» مع اهتزاز صوتي."),
  ], [["sun", "شمس"], ["school", "مدرسة"], ["sister", "أخت"], ["rose", "وردة"]]),
  L("T", "/tiː/", "tee", [
    S("/t/", "tuh", "top", "قمة", "طرف اللسان خلف الأسنان وانفجار هواء دون اهتزاز."),
    S("/ʃ/", "shh", "nation", "أمة", "في -tion يُنطق «ش»: nation = نَيشَن."),
  ], [["top", "قمة"], ["teacher", "معلم"], ["time", "وقت"], ["nation", "أمة"]]),
  L("U", "/juː/", "you", [
    S("/ʌ/", "uh", "cup", "كوب", "«أ» قصيرة مرتخية من وسط الفم."),
    S("/juː/", "you", "music", "موسيقى", "«يو» طويلة تبدأ بصوت /j/."),
  ], [["cup", "كوب"], ["umbrella", "مظلة"], ["music", "موسيقى"], ["university", "جامعة"]]),
  L("V", "/viː/", "vee", [
    S("/v/", "vvv", "van", "شاحنة صغيرة", "مثل /f/ لكن مع اهتزاز الحبال الصوتية: أسنان على شفة سفلى."),
  ], [["van", "شاحنة صغيرة"], ["voice", "صوت"], ["very", "جدًا"], ["ventilator", "جهاز تنفس"]]),
  L("W", "/ˈdʌbəl.juː/", "double you", [
    S("/w/", "wuh", "water", "ماء", "شفتان مستديرتان كأنك تقول «أو» قصيرة ثم تنفتح."),
  ], [["water", "ماء"], ["window", "نافذة"], ["woman", "امرأة"], ["work", "عمل"]]),
  L("X", "/eks/", "ex", [
    S("/ks/", "ks", "box", "صندوق", "غالبًا «كس» في آخر الكلمة."),
    S("/ɡz/", "gz", "exam", "امتحان", "بين متحركين أحيانًا «غز»."),
  ], [["box", "صندوق"], ["six", "ستة"], ["exam", "امتحان"], ["x-ray", "أشعة سينية"]]),
  L("Y", "/waɪ/", "why", [
    S("/j/", "yuh", "yes", "نعم", "في أول الكلمة «ي» خفيفة."),
    S("/i/", "ee", "happy", "سعيد", "في آخر الكلمة غالبًا «ي» قصيرة."),
  ], [["yes", "نعم"], ["yellow", "أصفر"], ["happy", "سعيد"], ["young", "صغير السن"]]),
  L("Z", "/zed/", "zed", [
    S("/z/", "zzz", "zoo", "حديقة حيوان", "«ز» مع اهتزاز صوتي وصفير."),
  ], [["zoo", "حديقة حيوان"], ["zero", "صفر"], ["zebra", "حمار وحشي"], ["zone", "منطقة"]]),
];

export interface SoundGroup {
  id: string; titleEn: string; titleAr: string; explainAr: string;
  items: { ipa: string; say: string; example: string; exampleAr: string; noteAr: string }[];
}
const G = (id: string, titleEn: string, titleAr: string, explainAr: string,
  items: [string, string, string, string, string][]): SoundGroup => ({
  id, titleEn, titleAr, explainAr,
  items: items.map(([ipa, say, example, exampleAr, noteAr]) => ({ ipa, say, example, exampleAr, noteAr })),
});

export const SOUND_GROUPS: SoundGroup[] = [
  G("short-vowels", "Short Vowels", "المتحركات القصيرة", "أصوات قصيرة مرتخية؛ الخلط بينها أشهر خطأ: ship سفينة مقابل sheep خروف.", [
    ["/ɪ/", "ih", "ship", "سفينة", "«إ» قصيرة مرتخية"],
    ["/e/", "eh", "bed", "سرير", "«إ» مفتوحة"],
    ["/æ/", "aah", "cat", "قطة", "«آ» قصيرة واسعة"],
    ["/ʌ/", "uh", "cup", "كوب", "«أ» مرتخية"],
    ["/ɒ/", "oh", "hot", "حار", "بريطاني قصير؛ الأمريكي أقرب إلى /ɑː/"],
    ["/ʊ/", "uh", "book", "كتاب", "«أو» قصيرة مرتخية"],
    ["/ə/", "uh", "about", "حول / عن", "الشوا: أضعف صوت، في المقاطع غير المنبورة"],
  ]),
  G("long-vowels", "Long Vowels", "المتحركات الطويلة", "علامة ː تعني الإطالة. الطول وحده يغيّر المعنى: live يعيش /lɪv/ مقابل leave يغادر /liːv/.", [
    ["/iː/", "ee", "sheep", "خروف", "«إي» طويلة مبتسمة"],
    ["/ɑː/", "aah", "car", "سيارة", "«آ» طويلة؛ الأمريكي ينطق r بعدها"],
    ["/ɔː/", "aw", "door", "باب", "«أو» طويلة مفتوحة"],
    ["/uː/", "oo", "food", "طعام", "«أو» طويلة بشفتين مستديرتين"],
    ["/ɜː/", "er", "bird", "طائر", "صوت بين «إر» و«أر»؛ الأمريكي يضيف r واضحة"],
  ]),
  G("diphthongs", "Diphthongs", "الأصوات المزدوجة", "صوتان ينزلق أحدهما إلى الآخر في مقطع واحد.", [
    ["/eɪ/", "ay", "day", "يوم", "«إي» منزلقة"],
    ["/aɪ/", "eye", "five", "خمسة", "«آي»"],
    ["/ɔɪ/", "oy", "boy", "ولد", "«أوي»"],
    ["/aʊ/", "ow", "house", "بيت", "«آو»"],
    ["/əʊ/", "oh", "go", "يذهب", "بريطاني؛ الأمريكي /oʊ/"],
    ["/ɪə/", "eer", "ear", "أذن", "بريطاني غالبًا"],
    ["/eə/", "air", "hair", "شعر", "بريطاني غالبًا"],
    ["/ʊə/", "oor", "tour", "جولة", "بريطاني غالبًا"],
  ]),
  G("consonants", "Consonants", "الأصوات الساكنة", "أزواج مهمة: المجهور يهتز معه الحلق (b, d, g, v, z) والمهموس لا يهتز (p, t, k, f, s). ضع يدك على حلقك وجرّب.", [
    ["/p/ – /b/", "puh, buh", "pen / ball", "قلم / كرة", "شفتان تنفجران"],
    ["/t/ – /d/", "tuh, duh", "top / dog", "قمة / كلب", "لسان خلف الأسنان"],
    ["/k/ – /ɡ/", "kuh, guh", "cat / go", "قطة / يذهب", "مؤخرة اللسان"],
    ["/f/ – /v/", "fff, vvv", "fish / van", "سمكة / شاحنة", "أسنان على شفة"],
    ["/θ/ – /ð/", "thuh", "think / this", "يفكر / هذا", "طرف اللسان بين الأسنان: think مهموس، this مجهور"],
    ["/s/ – /z/", "sss, zzz", "sun / zoo", "شمس / حديقة حيوان", "صفير"],
    ["/ʃ/ – /ʒ/", "shh", "she / measure", "هي / يقيس", "«ش» و«ژ»"],
    ["/tʃ/ – /dʒ/", "chuh, juh", "chair / jump", "كرسي / يقفز", "«تش» و«ج»"],
    ["/m/ /n/ /ŋ/", "mmm, nnn", "moon / nose / king", "قمر / أنف / ملك", "أصوات أنفية؛ /ŋ/ في آخر -ing"],
    ["/l/ /r/ /w/ /j/", "lll, rrr, wuh, yuh", "lion / red / water / yes", "أسد / أحمر / ماء / نعم", "أشباه متحركات"],
    ["/h/", "huh", "hat", "قبعة", "زفير من الحلق"],
  ]),
  G("blends", "Consonant Blends", "تجمعات ساكنة", "صوتان ساكنان يُنطقان معًا دون متحرك بينهما: لا تقل «إستريت» بل street مباشرة.", [
    ["/bl/", "bluh", "blue", "أزرق", "b+l"],
    ["/br/", "bruh", "bread", "خبز", "b+r"],
    ["/kl/", "kluh", "clock", "ساعة", "c+l"],
    ["/fl/", "fluh", "flower", "زهرة", "f+l"],
    ["/ɡr/", "gruh", "green", "أخضر", "g+r"],
    ["/pl/", "pluh", "please", "من فضلك", "p+l"],
    ["/st/", "stuh", "street", "شارع", "s+t ثم r: /str/"],
    ["/spr/", "spruh", "spring", "ربيع", "ثلاثة أصوات معًا"],
  ]),
  G("digraphs", "Digraphs", "حرفان بصوت واحد", "حرفان مكتوبان ينتجان صوتًا واحدًا جديدًا.", [
    ["/ʃ/", "shh", "ship", "سفينة", "sh = ش"],
    ["/tʃ/", "chuh", "chair", "كرسي", "ch = تش (وأحيانًا ك: school)"],
    ["/θ/ – /ð/", "thuh", "think / mother", "يفكر / أم", "th مهموس أو مجهور"],
    ["/f/", "fff", "phone", "هاتف", "ph = ف"],
    ["/ŋ/", "ng", "king", "ملك", "ng في الآخر"],
    ["/kw/", "kwuh", "queen", "ملكة", "qu = كو"],
    ["/iː/", "ee", "see", "يرى", "ee = إي طويلة"],
    ["/uː/", "oo", "food", "طعام", "oo طويلة (وأحيانًا قصيرة: book)"],
  ]),
  G("silent", "Silent Letters", "الحروف الصامتة", "حروف تُكتب ولا تُنطق؛ حفظها مع الكلمة أسهل من قاعدة واحدة.", [
    ["k صامتة", "nee", "knee", "ركبة", "kn في الأول: knife, know"],
    ["w صامتة", "rite", "write", "يكتب", "wr في الأول: wrong"],
    ["b صامتة", "klime", "climb", "يتسلق", "mb في الآخر: comb"],
    ["l صامتة", "tawk", "talk", "يتحدث", "في talk, walk, half"],
    ["h صامتة", "ow-er", "hour", "ساعة", "في hour, honest"],
    ["e صامتة", "cake", "cake", "كيكة", "e أخيرة تطيل المتحرك قبلها: cap → cape"],
    ["t صامتة", "lissen", "listen", "يستمع", "في listen, often (تُنطق أحيانًا في often)"],
    ["g صامتة", "sine", "sign", "لافتة", "gn: sign, design"],
  ]),
  G("stress", "Word & Sentence Stress", "نبر الكلمة والجملة", "المقطع المنبور أعلى وأطول وأوضح. تغيير النبر يغيّر المعنى أحيانًا: REcord اسم، reCORD فعل.", [
    ["ˈREcord", "record", "record (noun)", "سجلّ (اسم)", "النبر على الأول"],
    ["reˈCORD", "record", "record (verb)", "يسجّل (فعل)", "النبر على الثاني"],
    ["ˈPHOtograph", "photograph", "photograph", "صورة", "النبر يتحرك مع الاشتقاق"],
    ["phoˈTOgraphy", "photography", "photography", "التصوير", "لاحظ ضعف المقاطع الأخرى إلى شوا"],
    ["جملة", "I want to go home", "I WANT to go HOME", "أريد الذهاب إلى البيت", "الكلمات المهمة منبورة، الصغيرة ضعيفة"],
  ]),
  G("intonation", "Intonation", "التنغيم", "صعود الصوت وهبوطه يحمل المعنى: سؤال نعم/لا يصعد، والخبر يهبط.", [
    ["صاعد ↗", "Are you ready?", "Are you ready?", "هل أنت جاهز؟", "سؤال نعم/لا: الصوت يصعد في الآخر"],
    ["هابط ↘", "Where are you from?", "Where are you from?", "من أين أنت؟", "سؤال WH: الصوت يهبط غالبًا"],
    ["هابط ↘", "I live in Sudan.", "I live in Sudan.", "أعيش في السودان.", "جملة خبرية تهبط"],
    ["قائمة", "apples, bananas, and oranges", "apples, bananas, and oranges", "تفاح وموز وبرتقال", "يصعد مع كل عنصر ويهبط في الأخير"],
  ]),
  G("connected", "Connected Speech", "الكلام المتصل", "في الكلام الطبيعي تتصل الكلمات وتضعف: want to تصبح wanna في العامية، وand تصبح 'n'. افهمها أولًا، واستخدم الصورة الكاملة في كلامك الرسمي.", [
    ["ربط", "an apple", "an apple", "تفاحة", "الساكن يتصل بالمتحرك بعده"],
    ["ضعف", "fish and chips", "fish and chips", "سمك وبطاطس", "and تضعف إلى /ən/"],
    ["حذف", "next day", "next day", "اليوم التالي", "t قد تُحذف بين ساكنين"],
    ["اندماج", "did you", "did you eat?", "هل أكلت؟", "did you تُسمع قريبًا من «ديدجو»"],
    ["صورة ضعيفة", "I want to go", "I want to go", "أريد أن أذهب", "to تضعف إلى /tə/"],
  ]),
];

export interface ListeningItem {
  id: string; kind: string; titleEn: string; titleAr: string; level: string;
  text: string; textAr: string;
  question: { q: string; options: string[]; answer: number };
}
export const LISTENING: ListeningItem[] = [
  { id: "listen-intro", kind: "محادثة", titleEn: "At the Hospital Reception", titleAr: "في استقبال المستشفى", level: "A1",
    text: "Good morning. My name is Ahmed. I have an appointment with Doctor Sara at ten o'clock. Please sit down and wait here. The doctor will call your name soon.",
    textAr: "صباح الخير. اسمي أحمد. عندي موعد مع الدكتورة سارة في العاشرة. اجلس وانتظر هنا من فضلك. ستنادي الطبيبة اسمك قريبًا.",
    question: { q: "متى موعد أحمد؟", options: ["في التاسعة", "في العاشرة", "في الحادية عشرة"], answer: 1 } },
  { id: "listen-market", kind: "محادثة", titleEn: "At the Market", titleAr: "في السوق", level: "A2",
    text: "How much are these oranges? They are two hundred pounds a kilo. That is expensive. Can you give me a better price? Okay, one hundred and fifty for you.",
    textAr: "بكم هذا البرتقال؟ بمئتي جنيه للكيلو. هذا غالٍ. هل تعطيني سعرًا أفضل؟ حسنًا، مئة وخمسون لك.",
    question: { q: "كم دفع المشتري في النهاية للكيلو؟", options: ["200", "150", "100"], answer: 1 } },
  { id: "listen-story", kind: "قصة", titleEn: "The Little Star", titleAr: "النجمة الصغيرة", level: "KIDS",
    text: "Once there was a little star. She was small, but she was brave. Every night she smiled at the children and said: do not be afraid of the dark. I am here with you.",
    textAr: "كان يا ما كان نجمة صغيرة. كانت صغيرة لكنها شجاعة. كل ليلة تبتسم للأطفال وتقول: لا تخافوا من الظلام. أنا هنا معكم.",
    question: { q: "ماذا قالت النجمة للأطفال؟", options: ["ناموا الآن", "لا تخافوا من الظلام", "العبوا في الخارج"], answer: 1 } },
  { id: "listen-device", kind: "نص تعليمي", titleEn: "Checking a Patient Monitor", titleAr: "فحص مونيتور المريض", level: "MED",
    text: "Before you open the monitor, turn it off and unplug the power cable. Then remove the cover with a screwdriver. Check the board, the cables, and the battery. Finally, test the device before you return it to the ward.",
    textAr: "قبل فتح المونيتور، أطفئه وافصل كابل الطاقة. ثم أزل الغطاء بمفك. افحص البوردة والكابلات والبطارية. أخيرًا اختبر الجهاز قبل إعادته إلى العنبر.",
    question: { q: "ما أول خطوة قبل فتح المونيتور؟", options: ["إزالة الغطاء", "إطفاؤه وفصل الطاقة", "اختباره"], answer: 1 } },
  { id: "listen-news", kind: "نص تعليمي", titleEn: "Learning Every Day", titleAr: "التعلم كل يوم", level: "B1",
    text: "Researchers say that twenty minutes of daily practice is better than three hours once a week. Short, regular study helps the brain remember new words for a longer time.",
    textAr: "يقول الباحثون إن عشرين دقيقة من التدريب اليومي أفضل من ثلاث ساعات مرة في الأسبوع. الدراسة القصيرة المنتظمة تساعد الدماغ على تذكر الكلمات الجديدة مدة أطول.",
    question: { q: "ما الأفضل حسب النص؟", options: ["ثلاث ساعات أسبوعيًا", "عشرون دقيقة يوميًا", "الدراسة قبل الامتحان فقط"], answer: 1 } },
  { id: "listen-interview", kind: "محادثة", titleEn: "A Job Interview", titleAr: "مقابلة عمل", level: "B2",
    text: "Why do you want to work with us? Because I have experience in medical devices, and I enjoy solving technical problems. I also work well in a team and I learn quickly.",
    textAr: "لماذا تريد العمل معنا؟ لأن عندي خبرة في الأجهزة الطبية، وأستمتع بحل المشكلات الفنية. وأعمل جيدًا في فريق وأتعلم بسرعة.",
    question: { q: "ما خبرة المتقدم؟", options: ["في التسويق", "في الأجهزة الطبية", "في المحاسبة"], answer: 1 } },
];

export const KIDS_SONG = {
  titleAr: "أغنية الحروف والألوان (أصلية للمنصة)",
  lines: [
    "A B C, sing with me!",
    "Red and blue, I see you!",
    "One two three, clap with me!",
    "Learning English, happy and free!",
  ],
  linesAr: ["أ ب ج، غنِّ معي!", "أحمر وأزرق، أراك!", "واحد اثنان ثلاثة، صفّق معي!", "نتعلم الإنجليزية، سعداء وأحرار!"],
};
