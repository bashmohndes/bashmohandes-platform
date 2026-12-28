// توسعة Deep: الأجزاء 4–6 لكل مجال (عيادة أخطاء، محاكاة واقعية،
// مشروع ختامي ومراجعة) بمحتوى مميز لكل مجال لا تكرار للأجزاء 1–3.
import type { DeepQuestion } from "./deep";

export interface DeepExtension {
  mistakes: { wrong: string; right: string; why: string }[];
  scenario: { title: string; body: string; en: string; ar: string };
  capstone: string;
  checklist: string[];
  check: DeepQuestion;
  scenarioQ: DeepQuestion;
}

export const DEEP_EXTENSIONS: Record<string, DeepExtension> = {
  "advanced-grammar": {
    mistakes: [
      { wrong: "Never I have seen this.", right: "Never have I seen this.", why: "النفي في البداية يفرض قلب الفعل المساعد قبل الفاعل." },
      { wrong: "If I would have known, I would help.", right: "If I had known, I would have helped.", why: "لا would في جملة الشرط؛ الماضي التام للافتراض الماضي." },
      { wrong: "What I need are a plan.", right: "What I need is a plan.", why: "جملة What تُعامل مفردًا غالبًا فيأخذ is." },
    ],
    scenario: { title: "مقابلة عمل رسمية", body: "في مقابلة تريد إبراز خبرتك بأدب ودقة: استخدم قلبًا واحدًا وشرطًا مختلطًا واحدًا دون مبالغة.", en: "Rarely have I faced a problem I could not solve with my team.", ar: "نادرًا ما واجهت مشكلة لم أستطع حلها مع فريقي." },
    capstone: "Write a 150-word formal paragraph about a turning point in your life using inversion, a mixed conditional and a cleft sentence; underline each structure.",
    checklist: ["قلب صحيح بعد النفي", "شرط مختلط بزمنين واضحين", "جملة تركيز واحدة على الأقل", "لا would داخل جملة الشرط"],
    check: { q: "اختر الصحيحة: Rarely ___ such honesty.", options: ["we see", "do we see", "we do see"], answer: 1, explain: "Rarely في البداية ← do we see." },
    scenarioQ: { q: "في مقابلة رسمية، أي جملة أدق؟", options: ["Never I failed.", "Never have I failed to meet a deadline.", "I never have failed deadline."], answer: 1, explain: "قلب صحيح ومعنى مهني واضح." },
  },
  "advanced-vocabulary": {
    mistakes: [
      { wrong: "The effect of the drug effects patients.", right: "The effect of the drug affects patients.", why: "effect اسم وaffect فعل غالبًا." },
      { wrong: "He is a very economical person with money.", right: "He is very economical with money.", why: "economical تعني مقتصد، وeconomic تعني اقتصادي عام." },
      { wrong: "I made a big mistake in my decision making process yesterday night.", right: "I made a serious error in my decision-making last night.", why: "متلازمات أدق: serious error وlast night." },
    ],
    scenario: { title: "قراءة تقرير طبي/مهني", body: "تقرأ تقريرًا فيه كلمات متعددة المعاني؛ خمّن من السياق ثم تحقق من عائلة الكلمة قبل الترجمة.", en: "The findings suggest a significant improvement in patient outcomes.", ar: "تشير النتائج إلى تحسن مهم في نتائج المرضى." },
    capstone: "Build a personal word bank of 20 advanced words with family, collocation and your own sentence for each; test yourself after 3 days.",
    checklist: ["كل كلمة داخل جملة حقيقية", "عائلة الكلمة مكتوبة", "متلازمة لفظية واحدة على الأقل", "مراجعة بعد أيام لا في نفس اليوم فقط"],
    check: { q: "economic policy تعني:", options: ["سياسة مقتصدة", "سياسة اقتصادية", "سياسة رخيصة"], answer: 1, explain: "economic للاقتصاد العام." },
    scenarioQ: { q: "significant improvement أقرب معنى:", options: ["تحسن بسيط", "تحسن مهم وملحوظ", "تحسن مستحيل"], answer: 1, explain: "significant = مهم/ذو أثر." },
  },
  "idioms": {
    mistakes: [
      { wrong: "It rains cats and dogs in my formal essay.", right: "It is raining heavily. (formal)", why: "بعض التعبيرات للمحادثة فقط." },
      { wrong: "I am under weather.", right: "I am under the weather.", why: "التعبير قطعة ثابتة لا تُحذف منها the." },
      { wrong: "Break a leg! said to an injured patient.", right: "Break a leg! said before a performance.", why: "تعني حظًا سعيدًا قبل أداء، لا تُقال لمصاب." },
    ],
    scenario: { title: "أول يوم في فريق جديد", body: "تكسر الجليد بمزحة خفيفة وتعبير مناسب دون إفراط حتى لا تبدو مصطنعًا.", en: "To break the ice, tell us one fun fact about yourself.", ar: "لإذابة الجليد، أخبرنا حقيقة ممتعة عن نفسك." },
    capstone: "Write and record a 2-minute story about a difficult day using 6 idioms naturally; mark which are informal.",
    checklist: ["التعبير كامل بلا حذف", "الموقف مناسب", "لا تعبيرات محادثة في نص رسمي", "نطق التعبير كقطعة واحدة"],
    check: { q: "Break a leg! تُقال:", options: ["للمريض", "قبل عرض/امتحان أدائي", "عند كسر ساق"], answer: 1, explain: "تمنّي حظ قبل الأداء." },
    scenarioQ: { q: "أنسب تعبير لبداية لقاء جديد:", options: ["spill the beans", "break the ice", "hit the sack"], answer: 1, explain: "إذابة الجليد الاجتماعي." },
  },
  "phrasal-verbs": {
    mistakes: [
      { wrong: "I put off to study.", right: "I put off studying.", why: "بعد put off يأتي فعل بـ ing." },
      { wrong: "She came up a great idea.", right: "She came up with a great idea.", why: "come up with قطعة كاملة بمعنى ابتكر." },
      { wrong: "Turn off it please.", right: "Turn it off, please.", why: "الضمير يأتي بين الفعل والحرف في القابل للفصل." },
    ],
    scenario: { title: "تأجيل اجتماع بمهنية", body: "تعتذر وتؤجل وتقترح بديلًا بأفعال مركبة طبيعية في رسالة قصيرة.", en: "We need to put off the meeting and come up with a new plan.", ar: "نحتاج تأجيل الاجتماع والخروج بخطة جديدة." },
    capstone: "Write a work email using put off, come up with, carry out, follow up and get back to; then rewrite it formally without phrasal verbs and compare tone.",
    checklist: ["الفعل المركب كامل", "ing بعد put off", "الضمير في مكانه الصحيح", "نبرة مناسبة للموقف"],
    check: { q: "اختر الصحيحة:", options: ["Put off to call him.", "Put off calling him.", "Put calling off him."], answer: 1, explain: "put off + verb-ing." },
    scenarioQ: { q: "come up with a plan تعني:", options: ["يصعد بخطة", "يبتكر/يقترح خطة", "يلغي خطة"], answer: 1, explain: "ابتكار فكرة أو خطة." },
  },
  "collocations": {
    mistakes: [
      { wrong: "do a mistake", right: "make a mistake", why: "mistake تُصنع بـ make لا do." },
      { wrong: "strong rain", right: "heavy rain", why: "المطر heavy لا strong." },
      { wrong: "make homework", right: "do homework", why: "الواجب والمهام غالبًا do." },
    ],
    scenario: { title: "كتابة سيرة ذاتية", body: "متلازمات مهنية تصنع انطباعًا قويًا: gain experience, meet deadlines, take responsibility.", en: "I gained experience in meeting deadlines under pressure.", ar: "اكتسبت خبرة في الالتزام بالمواعيد تحت الضغط." },
    capstone: "Rewrite your CV summary (120 words) replacing weak verb+noun pairs with strong collocations; list the 10 you used.",
    checklist: ["make/do في مكانهما", "صفة مناسبة للاسم", "أفعال مهنية قوية", "لا ترجمة حرفية من العربية"],
    check: { q: "المتلازمة الصحيحة:", options: ["do a decision", "make a decision", "take a decision only"], answer: 1, explain: "make a decision هي الشائعة." },
    scenarioQ: { q: "meet a deadline تعني:", options: ["يقابل موعدًا", "يلتزم بالموعد النهائي", "يؤجل الموعد"], answer: 1, explain: "إنجاز العمل قبل الموعد النهائي." },
  },
  "synonyms-nuances": {
    mistakes: [
      { wrong: "He is slim but unhealthy and weak (intended praise).", right: "He is slender and fit.", why: "slim مدح غالبًا، وskinny قد تكون ذمًا." },
      { wrong: "The cheap price was expensive.", right: "The low price was attractive.", why: "cheap للشيء وقد توحي بجودة رديئة؛ low للسعر." },
      { wrong: "I am interesting in English.", right: "I am interested in English.", why: "interested شعور الشخص، interesting صفة الشيء." },
    ],
    scenario: { title: "وصف شخص في توصية", body: "تختار بين confident وarrogant وبين careful وslow حسب الانطباع الذي تريده.", en: "She is confident without being arrogant, and careful without being slow.", ar: "هي واثقة دون غرور، ودقيقة دون بطء." },
    capstone: "Write 8 pairs of near-synonyms with a sentence each showing the nuance, then use 4 in a recommendation paragraph.",
    checklist: ["الفرق في الانطباع واضح", "لا كلمة ذم في مدح", "ed/ing في مكانهما", "سياق يثبت المعنى"],
    check: { q: "أيها مدح غالبًا؟", options: ["skinny", "slim", "bony"], answer: 1, explain: "slim رشيق بإيجابية." },
    scenarioQ: { q: "confident مقابل arrogant:", options: ["نفس المعنى تمامًا", "واثق مقابل مغرور", "خجول مقابل واثق"], answer: 1, explain: "الفرق في الانطباع الاجتماعي." },
  },
  "advanced-pronunciation": {
    mistakes: [
      { wrong: "photograph / photography بنفس النبر", right: "PHOtograph → phoTOgraphy", why: "النبر يتحرك مع اللاحقة فيتغير الصوت." },
      { wrong: "نطق كل حرف في comfortable", right: "COMF-tuh-bul بثلاثة مقاطع خفيفة", why: "الإنجليزية تختصر المقاطع غير المنبورة." },
      { wrong: "record اسمًا وفعلًا بنفس النبر دائمًا", right: "REcord (اسم) / reCORD (فعل)", why: "النبر يفرّق الاسم من الفعل في كلمات كثيرة." },
    ],
    scenario: { title: "عرض تقديمي واضح", body: "تضع النبر على الكلمات المفتاحية وتتوقف عند الفواصل حتى يتبعك الجمهور.", en: "The KEY result is a FASTER and SAFER process.", ar: "النتيجة الأساسية عملية أسرع وأكثر أمانًا." },
    capstone: "Record a 90-second presentation, mark stressed words, re-record and compare clarity; keep both versions.",
    checklist: ["نبر الكلمات الطويلة صحيح", "وقفات عند الفواصل", "كلمات مفتاحية منبورة", "تسجيل قبل/بعد للمقارنة"],
    check: { q: "REcord بنبر أول غالبًا:", options: ["فعل", "اسم", "حرف جر"], answer: 1, explain: "الاسم ينبر أوله غالبًا." },
    scenarioQ: { q: "لإبراز نتيجة في عرض تنبر:", options: ["كل كلمة", "الكلمات المفتاحية فقط", "حروف الجر"], answer: 1, explain: "النبر الانتقائي يوجه الانتباه." },
  },
  "listening-mastery": {
    mistakes: [
      { wrong: "ترجمة كل كلمة أثناء الاستماع", right: "التقاط الفكرة والكلمات المفتاحية", why: "الترجمة الحرفية تُفقدك الجملة التالية." },
      { wrong: "الاستماع مرة واحدة والحكم بالفشل", right: "ثلاث مرات: فكرة، تفاصيل، كلمات", why: "كل مرة بهدف مختلف تبني الفهم." },
      { wrong: "تجاهل كلمات الربط however/therefore", right: "اعتبارها إشارات اتجاه المعنى", why: "however تعكس الاتجاه وtherefore تلخص النتيجة." },
    ],
    scenario: { title: "محاضرة جامعية سريعة", body: "تلتقط هيكل المحاضرة من إشارات المحاضر: First, However, In conclusion.", en: "However, the second study reached a different conclusion.", ar: "لكن الدراسة الثانية وصلت إلى نتيجة مختلفة." },
    capstone: "Listen to a 5-minute talk three times with different goals and write a 120-word summary plus 10 new chunks.",
    checklist: ["فكرة عامة أولًا", "تفاصيل في المرة الثانية", "كلمات ربط ملتقطة", "ملخص بكلماتك لا نسخ"],
    check: { q: "however في الاستماع تعني غالبًا:", options: ["تأكيد نفس الاتجاه", "عكس/استدراك", "نهاية الكلام"], answer: 1, explain: "إشارة تغيير اتجاه." },
    scenarioQ: { q: "أفضل استراتيجية أول استماع:", options: ["ترجمة كل كلمة", "الفكرة العامة", "حفظ النص"], answer: 1, explain: "الهيكل قبل التفاصيل." },
  },
  "advanced-speaking": {
    mistakes: [
      { wrong: "I think yes. (ثم صمت)", right: "I think so, because... For example...", why: "رأي بلا سبب ومثال لا يقنع." },
      { wrong: "الاعتذار المتكرر عن اللغة", right: "Let me rephrase that.", why: "إعادة الصياغة ثقة، الاعتذار يضعف الحضور." },
      { wrong: "مقاطعة كل اختلاف بـ No", right: "I see your point; however...", why: "الاعتراف ثم الاختلاف أسلوب ناضج." },
    ],
    scenario: { title: "مناظرة قصيرة", body: "تدافع عن موقف بدقيقة واحدة: ادعاء، سبب، مثال، خاتمة.", en: "In my view, online learning works when feedback is fast and personal.", ar: "في رأيي، ينجح التعلم عبر الإنترنت عندما تكون التغذية الراجعة سريعة وشخصية." },
    capstone: "Record a 2-minute opinion speech (claim–reason–example–conclusion), transcribe it, fix 5 errors and re-record.",
    checklist: ["رأي واضح من أول جملة", "سبب ومثال", "روابط انتقال", "خاتمة تلخص لا تكرر"],
    check: { q: "أقوى بداية رأي:", options: ["Maybe yes no.", "In my view, ... because...", "Sorry for my English."], answer: 1, explain: "موقف وسبب مباشرة." },
    scenarioQ: { q: "للاختلاف بأدب:", options: ["No, wrong.", "I see your point; however...", "You don't understand."], answer: 1, explain: "اعتراف ثم استدراك." },
  },
  "advanced-writing": {
    mistakes: [
      { wrong: "فقرة واحدة طويلة بلا فواصل أفكار", right: "فكرة واحدة لكل فقرة وجملة موضوعية", why: "القارئ يحتاج خريطة بصرية للمعنى." },
      { wrong: "In my opinion I think that maybe...", right: "Online learning is effective when feedback is timely.", why: "التحوط الزائد يضعف الحجة." },
      { wrong: "روابط في كل جملة Firstly Secondly Moreover Furthermore", right: "روابط عند الحاجة الحقيقية فقط", why: "الإفراط يجعل النص مصطنعًا." },
    ],
    scenario: { title: "بحث/تقرير أكاديمي", body: "تكتب فقرة حجة: ادعاء، دليل، تفسير، ربط بالسؤال.", en: "This suggests that timely feedback, rather than content alone, drives progress.", ar: "يشير هذا إلى أن التغذية الراجعة في وقتها، لا المحتوى وحده، تقود التقدم." },
    capstone: "Write a 300-word argumentative essay with introduction, two body paragraphs, counterargument and conclusion; revise once for cohesion.",
    checklist: ["أطروحة واضحة", "فقرة لكل فكرة", "دليل وتفسير", "حجة مضادة ورد", "خاتمة لا تضيف جديدًا"],
    check: { q: "جملة موضوعية جيدة:", options: ["Many things about education.", "Timely feedback improves online learning.", "Education is education."], answer: 1, explain: "فكرة محددة قابلة للإثبات." },
    scenarioQ: { q: "This suggests that... وظيفتها:", options: ["نقل رقم", "تفسير الدليل", "خاتمة فقط"], answer: 1, explain: "ربط الدليل بالاستنتاج." },
  },
  "critical-reading": {
    mistakes: [
      { wrong: "قبول كل إحصائية بلا مصدر", right: "السؤال عن المصدر والعينة والتاريخ", why: "الرقم بلا سياق قد يضلل." },
      { wrong: "الخلط بين رأي الكاتب وحقيقة", right: "تمييز claims من evidence", why: "الادعاء يحتاج دليلًا مستقلًا." },
      { wrong: "قراءة العنوان فقط والحكم", right: "قراءة الحجة والحجة المضادة", why: "العنوان قد يكون مثيرًا لا دقيقًا." },
    ],
    scenario: { title: "مقال رأي عن التعليم", body: "تفكك المقال: أطروحة، أدلة، افتراضات خفية، لغة عاطفية.", en: "The author assumes that technology alone guarantees quality.", ar: "يفترض الكاتب أن التقنية وحدها تضمن الجودة." },
    capstone: "Critically review a 600-word article: thesis, evidence quality, hidden assumptions, bias and your verdict in 200 words.",
    checklist: ["أطروحة محددة", "مصدر كل رقم", "افتراضات خفية", "حكم مبرر لا انطباع"],
    check: { q: "hidden assumption تعني:", options: ["دليل قوي", "افتراض غير معلن", "عنوان فرعي"], answer: 1, explain: "مسلّمة لم يثبتها الكاتب." },
    scenarioQ: { q: "أول سؤال نقدي لإحصائية:", options: ["هل تعجبني؟", "ما مصدرها وعينتها؟", "هل هي طويلة؟"], answer: 1, explain: "المصداقية قبل القبول." },
  },
  "academic-professional": {
    mistakes: [
      { wrong: "Hey, send me the file ASAP!!!", right: "Could you please send the file by Thursday?", why: "المهنية: طلب مهذب وموعد محدد." },
      { wrong: "I did a research about devices.", right: "I conducted research on medical devices.", why: "research لا تُعد غالبًا وconduct research متلازمة." },
      { wrong: "Thanks for your cooperation in advance (لطلب كبير)", right: "I would appreciate your help with...", why: "الصيغة الأولى قد تبدو ضاغطة." },
    ],
    scenario: { title: "إيميل لجهة عمل/جامعة", body: "موضوع واضح، تحية، غرض في سطر، تفاصيل، طلب محدد، ختام مهني.", en: "I am writing to request an extension for the assignment due on Monday.", ar: "أكتب لطلب تمديد للواجب المستحق يوم الاثنين." },
    capstone: "Write a professional email, a 100-word abstract and a meeting summary; keep each in its correct register.",
    checklist: ["موضوع إيميل واضح", "طلب محدد بموعد", "متلازمات أكاديمية", "نبرة رسمية بلا تكلف"],
    check: { q: "الصحيحة أكاديميًا:", options: ["do a research", "conduct research", "make researches"], answer: 1, explain: "conduct research متلازمة." },
    scenarioQ: { q: "أفضل موضوع إيميل:", options: ["Hello", "Request: Assignment Extension to Friday", "URGENT!!!"], answer: 1, explain: "واضح ومحدد ومهني." },
  },
  "english-thinking": {
    mistakes: [
      { wrong: "ترجمة الجملة العربية كلمة كلمة قبل النطق", right: "صورة/فكرة ثم قطع إنجليزية جاهزة", why: "الترجمة الداخلية تبطئ الطلاقة." },
      { wrong: "انتظار الجملة المثالية", right: "جملة بسيطة صحيحة الآن ثم تطويرها", why: "الكمال عدو المحادثة." },
      { wrong: "حفظ كلمات مفردة فقط", right: "حفظ قطع: make a decision, take care of", why: "الدماغ يستدعي القطع أسرع." },
    ],
    scenario: { title: "وصف يومك دون ترجمة", body: "تتحدث دقيقة عن يومك بقطع جاهزة وروابط بسيطة دون توقف للترجمة.", en: "First, I checked the devices. Then I wrote a short report.", ar: "أولًا فحصت الأجهزة، ثم كتبت تقريرًا قصيرًا." },
    capstone: "7-day challenge: narrate your day in English for 2 minutes daily, note where you translated, and replace those with chunks.",
    checklist: ["قطع جاهزة لا كلمات مفردة", "كلام يومي قصير", "لا انتظار للكمال", "تدوين مواضع الترجمة"],
    check: { q: "التفكير بالإنجليزية يبدأ بـ:", options: ["ترجمة حرفية", "قطع جاهزة وصور", "قواعد فقط"], answer: 1, explain: "القطع أسرع استدعاءً." },
    scenarioQ: { q: "عند نسيان كلمة أثناء الكلام:", options: ["الصمت الطويل", "وصفها بكلمات أخرى", "إنهاء المحادثة"], answer: 1, explain: "الالتفاف اللغوي مهارة طلاقة." },
  },
  "rhetoric-style": {
    mistakes: [
      { wrong: "زخرفة كل جملة باستعارة", right: "صورة واحدة قوية في مكانها", why: "الإفراط يخنق المعنى." },
      { wrong: "تكرار نفس الكلمة للتوكيد دائمًا", right: "توازي مقصود بإيقاع", why: "التكرار البلاغي نمط لا حشو." },
      { wrong: "جمل طويلة متشابكة لإظهار العمق", right: "تنويع طول الجمل حسب الإيقاع", why: "الوضوح قمة الأسلوب." },
    ],
    scenario: { title: "خطاب تحفيزي قصير", body: "تبني إيقاعًا بتوازي وثلاثية وسؤال بلاغي واحد.", en: "We learn by trying, we grow by failing, and we succeed by continuing.", ar: "نتعلم بالمحاولة، وننمو بالفشل، وننجح بالاستمرار." },
    capstone: "Write a 200-word motivational speech using parallelism, one metaphor and a rhetorical question; read it aloud for rhythm.",
    checklist: ["توازي واضح", "استعارة واحدة قوية", "سؤال بلاغي", "إيقاع عند القراءة بصوت عالٍ"],
    check: { q: "parallelism تعني:", options: ["تكرار عشوائي", "توازي تراكيب بإيقاع", "حذف الأفعال"], answer: 1, explain: "تراكيب متوازية مقصودة." },
    scenarioQ: { q: "الثلاثية البلاغية أثرها:", options: ["إطالة فقط", "إيقاع وتثبيت في الذاكرة", "إخفاء المعنى"], answer: 1, explain: "ثلاثة عناصر متوازية تُحفظ." },
  },
  "advanced-translation": {
    mistakes: [
      { wrong: "ترجمة «على راسي» حرفيًا on my head", right: "With pleasure / Absolutely, leave it to me", why: "المعنى الاجتماعي أهم من الصورة." },
      { wrong: "false friends: actually = حاليًا", right: "actually = في الحقيقة، currently = حاليًا", why: "أصدقاء كاذبون يقلبون المعنى." },
      { wrong: "حذف النبرة عند ترجمة اعتذار", right: "نقل الأدب والتلطيف أيضًا", why: "الترجمة تنقل الأثر لا الكلمات فقط." },
    ],
    scenario: { title: "ترجمة إعلان للطلاب", body: "تنقل المعنى والموعد والنبرة المشجعة دون حرفية مربكة.", en: "Registration is now open; seats are limited, so book early.", ar: "التسجيل مفتوح الآن؛ المقاعد محدودة، فاحجز مبكرًا." },
    capstone: "Translate a 150-word announcement both ways (Arabic↔English) with notes on 5 choices where literal translation would fail.",
    checklist: ["معنى لا حرفية", "نبرة محفوظة", "أصدقاء كاذبون منتبه لهم", "ملاحظات على الاختيارات الصعبة"],
    check: { q: "actually تعني:", options: ["حاليًا", "في الحقيقة", "فعلًا الآن"], answer: 1, explain: "currently هي حاليًا." },
    scenarioQ: { q: "«حبابك» في ترجمة طبيعية:", options: ["Your love", "You are most welcome", "Hello love"], answer: 1, explain: "ترحيب سوداني دافئ." },
  },
  "literature-linguistics": {
    mistakes: [
      { wrong: "تلخيص الحبكة واعتباره تحليلًا", right: "ربط الرمز والموضوع باختيارات الكاتب", why: "التحليل يسأل لماذا وكيف." },
      { wrong: "الخلط بين narrator وauthor", right: "الراوي صوت داخل النص لا الكاتب نفسه دائمًا", why: "فرق أساسي في قراءة الأدب." },
      { wrong: "اعتبار اللهجة خطأ لغويًا", right: "اللهجة نظام لغوي كامل بسياقه", why: "اللغويات تصف لا تحتقر." },
    ],
    scenario: { title: "نادي قراءة", body: "تناقش قصة قصيرة: موضوع، رمز، صوت راوٍ، وجملة مفتاحية.", en: "The narrator's silence reveals more than his words.", ar: "يكشف صمت الراوي أكثر مما تكشفه كلماته." },
    capstone: "Analyse a short story or poem in 250 words: theme, symbol, narrator, language choices and personal response with evidence.",
    checklist: ["موضوع مدعوم بدليل", "رمز مفسّر", "راوٍ مميز عن الكاتب", "اقتباسات قصيرة محللة"],
    check: { q: "narrator هو:", options: ["الكاتب دائمًا", "صوت السرد داخل النص", "القارئ"], answer: 1, explain: "قد يختلف عن المؤلف." },
    scenarioQ: { q: "تحليل أدبي قوي يركز على:", options: ["عدد الصفحات", "كيف يصنع النص معناه", "سيرة الكاتب فقط"], answer: 1, explain: "اختيارات اللغة والبنية." },
  },
  "native-like": {
    mistakes: [
      { wrong: "What is your good name? (في سياق غربي عام)", right: "What's your name?", why: "بعض الصيغ محلية لا عالمية." },
      { wrong: "ردود من كلمة واحدة دائمًا Yes/No", right: "Yes, absolutely. / Not really, because...", why: "الرد الموسع يبني ألفة." },
      { wrong: "إنهاء المحادثة فجأة Bye", right: "Anyway, I should get going. Great catching up!", why: "الختام المتدرج مهارة اجتماعية." },
    ],
    scenario: { title: "لقاء زميل بعد غياب", body: "تحية، حديث خفيف، سؤال مفتوح، ختام ودي مع وعد بلقاء.", en: "It's been ages! How have you been keeping?", ar: "مر زمن طويل! كيف كانت أحوالك؟" },
    capstone: "Write and record three natural conversations (meeting, requesting help, closing politely) of 10 lines each with softeners and chunks.",
    checklist: ["ردود موسعة طبيعية", "ملطفات عند الطلب", "حديث خفيف مناسب", "ختام متدرج مهذب"],
    check: { q: "It's been ages تعني:", options: ["عمري كبير", "مر زمن طويل منذ لقائنا", "أنا متعب"], answer: 1, explain: "تعبير لقاء بعد غياب." },
    scenarioQ: { q: "ختام طبيعي لمحادثة:", options: ["Bye now.", "Great catching up — let's do this again soon.", "Conversation finished."], answer: 1, explain: "ودّي ومتدرج." },
  },
};
