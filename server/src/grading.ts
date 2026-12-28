// محرك تصحيح قواعدي حتمي (Deterministic Rule-Based Grader)
// يعمل على النسخة العامة دون أي اعتماد على جلسة المالك أو مفاتيح خارجية.
// يُستخدم احتياطيًا عندما لا تتوفر خدمة الذكاء الاصطناعي (ctx.inference)
// في النسخة المنشورة للعامة، ويُسمّى باسمه الحقيقي في الواجهة والتقارير:
// تحليل قواعد وإملاء وبنية وترابط ومفردات وفق معايير CEFR — لا درجة وهمية
// للنطق الصوتي، فالمحادثة تُقيَّم من النص المسموع (Transcript) فقط.

export interface Correction { original: string; corrected: string; noteAr: string }
export interface WritingGrade {
  grammar: number; vocabulary: number; spelling: number;
  sentenceStructure: number; coherence: number; quality: number; overall: number;
  feedbackAr: string; corrections: Correction[]; nextStepsAr: string[];
  correctedText: string;
}
export interface SpeakingGrade {
  fluency: number; grammar: number; vocabulary: number; clarity: number; overall: number;
  feedbackAr: string; corrections: Correction[]; nextStepsAr: string[];
  correctedText: string; modelAnswerAr: string;
}

const clamp = (n: number, lo = 5, hi = 98) => Math.max(lo, Math.min(hi, Math.round(n)));

const MISSPELLINGS: Record<string, string> = {
  teh: "the", recieve: "receive", adress: "address", goverment: "government",
  enviroment: "environment", seperate: "separate", occured: "occurred",
  definately: "definitely", grammer: "grammar", writting: "writing",
  langauge: "language", studing: "studying", tommorow: "tomorrow",
  famly: "family", scool: "school", engish: "English", freind: "friend", freinds: "friends", peple: "people", becuse: "because",
  wich: "which", thier: "their", alot: "a lot", english: "English",
  arabic: "Arabic", sudan: "Sudan", sudanese: "Sudanese", khartoum: "Khartoum",
  monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday",
  thursday: "Thursday", friday: "Friday", saturday: "Saturday", sunday: "Sunday",
  january: "January", february: "February", march: "March", april: "April",
  june: "June", july: "July", august: "August", september: "September",
  october: "October", november: "November", december: "December",
  informations: "information", advices: "advice", furnitures: "furniture",
  equipments: "equipment", homeworks: "homework", childrens: "children",
  mens: "men", womens: "women", lifes: "lives", wifes: "wives",
  goood: "good", verry: "very", happpy: "happy", realy: "really",
  finaly: "finally", usualy: "usually", basicly: "basically",
  experince: "experience", knowlege: "knowledge", libary: "library",
  resturant: "restaurant", hospital: "hospital", docter: "doctor",
  techer: "teacher", studant: "student", scholl: "school", universty: "university",
  importent: "important", diffrent: "different", beutiful: "beautiful",
  intresting: "interesting", exiting: "exciting", amasing: "amazing",
  succesful: "successful", successfull: "successful", carefull: "careful",
  usefull: "useful", wonderfull: "wonderful", powerfull: "powerful",
  untill: "until", withing: "within", throught: "through", thoughs: "thoughts",
  beleive: "believe", acheive: "achieve", foriegn: "foreign", neccessary: "necessary",
  occassion: "occasion", posession: "possession", refering: "referring",
  rember: "remember", togther: "together", writen: "written", comming: "coming",
  begining: "beginning", runing: "running", swiming: "swimming",
  stoped: "stopped", planed: "planned", tryed: "tried", studyed: "studied",
  carryed: "carried", marryed: "married", copyed: "copied",
  dont: "don't", doesnt: "doesn't", cant: "can't", wont: "won't",
  isnt: "isn't", arent: "aren't", didnt: "didn't", couldnt: "couldn't",
  shouldnt: "shouldn't", wouldnt: "wouldn't", havent: "haven't", hasnt: "hasn't",
  im: "I'm", ive: "I've", thats: "that's",
  whats: "what's", lets: "let's",
};

const IRREGULAR_PAST: Record<string, string> = {
  went: "go", saw: "see", ate: "eat", took: "take", gave: "give", wrote: "write",
  spoke: "speak", bought: "buy", brought: "bring", thought: "think", taught: "teach",
  caught: "catch", found: "find", left: "leave", felt: "feel", kept: "keep",
  slept: "sleep", met: "meet", paid: "pay", said: "say", made: "make",
  came: "come", became: "become", began: "begin", drank: "drink", drove: "drive",
  forgot: "forget", got: "get", grew: "grow", knew: "know", ran: "run",
  sang: "sing", sat: "sit", stood: "stand", swam: "swim", told: "tell",
  understood: "understand", wore: "wear", won: "win", lost: "lose", read: "read",
  did: "do", had: "have", was: "be", were: "be",
};

const BASE_VERBS: Record<string, string> = {
  go: "goes", play: "plays", like: "likes", need: "needs", want: "wants",
  work: "works", study: "studies", watch: "watches", teach: "teaches",
  have: "has", do: "does", live: "lives", speak: "speaks", read: "reads",
  write: "writes", eat: "eats", drink: "drinks", sleep: "sleeps",
  wake: "wakes", help: "helps", learn: "learns", try: "tries",
  carry: "carries", fly: "flies", wash: "washes", fix: "fixes",
  come: "comes", take: "takes", make: "makes", give: "gives",
  love: "loves", hate: "hates", enjoy: "enjoys", visit: "visits",
  listen: "listens", cook: "cooks", clean: "cleans", drive: "drives",
  run: "runs", walk: "walks", talk: "talks", look: "looks",
};
const THIRD_TO_BASE: Record<string, string> = Object.fromEntries(
  Object.entries(BASE_VERBS).map(([b, t]) => [t, b]));

const ADJECTIVES = new Set([
  "happy", "sad", "tired", "hungry", "thirsty", "busy", "ready", "good",
  "bad", "fine", "sick", "ill", "angry", "proud", "afraid", "sure",
  "sorry", "late", "early", "young", "old", "tall", "short", "strong",
]);

const CONNECTORS = [
  "however", "therefore", "moreover", "furthermore", "consequently",
  "nevertheless", "meanwhile", "although", "because", "since", "so that",
  "for example", "for instance", "in addition", "on the other hand",
  "first", "second", "finally", "then", "after that", "before",
  "also", "but", "and", "so", "if", "when", "while", "in conclusion",
  "as a result", "in fact", "actually", "especially", "particularly",
];
const ADVANCED_WORDS = new Set([
  "however", "therefore", "although", "despite", "moreover", "furthermore",
  "consequently", "nevertheless", "particularly", "especially", "significant",
  "important", "different", "experience", "education", "environment",
  "government", "development", "opportunity", "responsibility", "knowledge",
  "technology", "communication", "international", "professional", "available",
  "necessary", "possible", "difficult", "successful", "improve", "achieve",
  "consider", "suggest", "provide", "require", "support", "include",
  "increase", "decrease", "advantage", "disadvantage", "opinion", "believe",
]);

const LEVEL_TARGET_WORDS: Record<string, number> = {
  KIDS: 25, A1: 45, A2: 65, B1: 95, B2: 130, C1: 170, C2: 210, MED: 95,
};

interface Issue { original: string; corrected: string; noteAr: string; kind: "spelling" | "grammar" | "structure" }

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[a-z']+/g) ?? [];
}
function sentencesOf(text: string): string[] {
  return text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
}

function findIssues(text: string): { issues: Issue[]; corrected: string } {
  const issues: Issue[] = [];
  let corrected = text;
  const seen = new Set<string>();
  const add = (original: string, fixed: string, noteAr: string, kind: Issue["kind"]) => {
    const key = `${original.toLowerCase()}→${fixed.toLowerCase()}`;
    if (seen.has(key) || original.toLowerCase() === fixed.toLowerCase()) return;
    seen.add(key);
    issues.push({ original, corrected: fixed, noteAr, kind });
  };
  const replaceAll = (re: RegExp, fn: (m: string, ...g: string[]) => string,
    note: (m: string, fixed: string) => string, kind: Issue["kind"]) => {
    corrected = corrected.replace(re, (m: string, ...g: unknown[]) => {
      const groups = g.slice(0, -2) as string[];
      const fixed = fn(m, ...groups);
      if (fixed !== m) add(m.trim(), fixed.trim(), note(m, fixed), kind);
      return fixed;
    });
  };

  // إملاء وكلمات شائعة الخطأ + أسماء الأعلام واللغات والأيام
  replaceAll(/\b[a-z']+\b/gi, (m) => {
    const lower = m.toLowerCase();
    const fixed = MISSPELLINGS[lower];
    if (!fixed) return m;
    if (m[0] && m[0] === m[0].toUpperCase() && fixed[0]) {
      return fixed[0].toUpperCase() + fixed.slice(1);
    }
    return fixed;
  }, (m, f) => `إملاء/صيغة صحيحة: «${m}» تُكتب «${f}».`, "spelling");

  // الضمير I دائمًا كبير
  replaceAll(/(^|\s)i(\s|[,.!?])/g, (_m, pre, post) => `${pre}I${post}`,
    () => "ضمير المتكلم I يُكتب دائمًا بحرف كبير.", "spelling");

  // اتفاق الفاعل والفعل: be
  replaceAll(/\bI (is|are)\b/g, () => "I am",
    () => "مع I نستخدم am: I am.", "grammar");
  replaceAll(/\b(he|she|it) are\b/gi, (_m, s) => `${s} is`,
    () => "مع he/she/it نستخدم is.", "grammar");
  replaceAll(/\b(they|we|you) is\b/gi, (_m, s) => `${s} are`,
    () => "مع they/we/you نستخدم are.", "grammar");
  replaceAll(/\b(children|people|men|women) is\b/gi, (_m, s) => `${s} are`,
    () => "هذه الكلمات جمع، فنستخدم are.", "grammar");
  replaceAll(/\b(he|she|it) don't\b/gi, (_m, s) => `${s} doesn't`,
    () => "مع he/she/it نستخدم doesn't لا don't.", "grammar");
  replaceAll(/\b(I|you|we|they) doesn't\b/gi, (_m, s) => `${s} don't`,
    () => "مع I/you/we/they نستخدم don't.", "grammar");

  // he/she/it + فعل أساسي → نضيف s
  const baseList = Object.keys(BASE_VERBS).join("|");
  replaceAll(new RegExp(`\\b(he|she|it) (${baseList})\\b`, "gi"),
    (_m, s, v) => `${s} ${BASE_VERBS[v.toLowerCase()] ?? v}`,
    () => "في المضارع البسيط نضيف s للفعل مع he/she/it.", "grammar");
  // I/you/we/they + فعل بـ s → الأساسي
  const thirdList = Object.keys(THIRD_TO_BASE).join("|");
  replaceAll(new RegExp(`\\b(I|you|we|they) (${thirdList})\\b`, "gi"),
    (_m, s, v) => `${s} ${THIRD_TO_BASE[v.toLowerCase()] ?? v}`,
    () => "مع I/you/we/they نستخدم الفعل الأساسي دون s.", "grammar");

  // did / didn't / will / can / must + صيغة خاطئة
  const pastList = Object.keys(IRREGULAR_PAST).join("|");
  replaceAll(new RegExp(`\\b(did|didn't|will|would|can|could|must|should) (${pastList})\\b`, "gi"),
    (_m, aux, v) => `${aux} ${IRREGULAR_PAST[v.toLowerCase()] ?? v}`,
    () => "بعد did/will/can نستخدم الفعل الأساسي لا الماضي.", "grammar");
  replaceAll(/\b(can|could|must|should|will) to ([a-z]+)\b/gi,
    (_m, aux, v) => `${aux} ${v}`,
    () => "بعد can/must/will لا نضع to قبل الفعل.", "grammar");
  replaceAll(/\bI am (go|come|play|work|study|live|like|need|want)\b/gi,
    (_m, v) => `I ${v}`,
    () => "لا تجمع am مع الفعل الأساسي: قل I go أو I am going.", "grammar");

  // a / an
  replaceAll(/\ba ([aeiou][a-z]*)\b/gi, (m, w) =>
    /^(uni|use|user|euro|one|once)/i.test(w) ? m : `an ${w}`,
    () => "قبل صوت متحرك نستخدم an لا a.", "grammar");
  replaceAll(/\ban ([bcdfgjklmnpqrstvwxyz][a-z]*)\b/gi, (m, w) =>
    /^(hour|honest|heir)/i.test(w) ? m : `a ${w}`,
    () => "قبل صوت ساكن نستخدم a لا an.", "grammar");

  // much / many
  replaceAll(/\bmany (money|water|time|information|rice|bread|milk|work|homework)\b/gi,
    (_m, w) => `much ${w}`, () => "مع الأسماء غير المعدودة نستخدم much.", "grammar");
  replaceAll(/\bmuch (people|students|books|cars|friends|children|days|things)\b/gi,
    (_m, w) => `many ${w}`, () => "مع الجمع المعدود نستخدم many.", "grammar");

  // مقارنات مزدوجة
  replaceAll(/\bmore (better|bigger|smaller|faster|easier|happier)\b/gi,
    (_m, w) => w, () => "لا تجمع more مع صيغة المقارنة المنتهية بـ er.", "grammar");
  replaceAll(/\bmost (best|biggest|smallest|fastest|easiest)\b/gi,
    (_m, w) => `the ${w}`, () => "صيغة التفضيل وحدها تكفي مع the.", "grammar");

  // حروف جر وأفعال مركبة شائعة
  const prepFixes: [RegExp, string, string][] = [
    [/\bdepend of\b/gi, "depend on", "depend يتبعها on."],
    [/\bmarried with\b/gi, "married to", "married يتبعها to."],
    [/\bgood in (english|maths|math|science|football|sport)/gi, "good at $1", "good at تعني ماهرًا في."],
    [/\binterested about\b/gi, "interested in", "interested يتبعها in."],
    [/\bdiscuss about\b/gi, "discuss", "discuss لا تحتاج about بعدها."],
    [/\breturn back\b/gi, "return", "return وحدها تعني العودة، فلا حاجة لـ back."],
    [/\brepeat again\b/gi, "repeat", "repeat وحدها تعني التكرار."],
    [/\bin (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/g, "on $1", "مع أيام الأسبوع نستخدم on."],
    [/\bat (January|February|March|April|May|June|July|August|September|October|November|December)\b/g, "in $1", "مع الشهور نستخدم in."],
    [/\barrive to\b/gi, "arrive at", "arrive at للمكان المحدد."],
    [/\blisten me\b/gi, "listen to me", "listen يتبعها to."],
    [/\bwait me\b/gi, "wait for me", "wait يتبعها for."],
  ];
  for (const [re, fixed, note] of prepFixes) {
    replaceAll(re, (m) => m.replace(re, fixed), () => note, "grammar");
  }

  // غياب فعل الكينونة قبل صفة: I happy / She tired
  replaceAll(/\b(I|he|she|it|we|they|you) ([a-z]+)\b/gi, (m, s, w) => {
    if (!ADJECTIVES.has(w.toLowerCase())) return m;
    const be = s.toLowerCase() === "i" ? "am"
      : ["he", "she", "it"].includes(s.toLowerCase()) ? "is" : "are";
    return `${s} ${be} ${w}`;
  }, () => "لا تنسَ فعل الكينونة am/is/are قبل الصفة.", "grammar");

  // ترتيب كلمات: I very like
  replaceAll(/\b(I|you|we|they|he|she) very (like|love|enjoy|need|want)\b/gi,
    (_m, s, v) => `${s} ${v} very much`,
    () => "very تأتي بعد الفعل: I like it very much.", "structure");

  // كلمات مكررة ومسافات وعلامات ترقيم
  replaceAll(/\b(\w+) \1\b/gi, (_m, w) => w,
    () => "كلمة مكررة دون قصد — احذف التكرار.", "structure");
  corrected = corrected.replace(/\s+([,.!?;:])/g, "$1").replace(/ {2,}/g, " ");
  // بداية الجملة بحرف كبير
  corrected = corrected.replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) => m.toUpperCase());
  if (corrected.trim() && !/[.!?]$/.test(corrected.trim())) {
    add("نهاية النص", "نقطة في نهاية آخر جملة", "اختم جملك بنقطة.", "structure");
    corrected = corrected.trim() + ".";
  }
  return { issues, corrected };
}

function analyze(text: string, level: string, prompt: string) {
  const words = wordsOf(text);
  const sentences = sentencesOf(text);
  const unique = new Set(words);
  const uniqueRatio = words.length ? unique.size / words.length : 0;
  const avgSentence = sentences.length ? words.length / sentences.length : 0;
  const lower = ` ${text.toLowerCase()} `;
  const connectorCount = CONNECTORS.reduce(
    (n, c) => n + (lower.split(` ${c} `).length - 1) + (lower.split(` ${c},`).length - 1), 0);
  const advanced = words.filter((w) => w.length >= 8 || ADVANCED_WORDS.has(w)).length;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const fragments = sentences.filter((s) => wordsOf(s).length < 3).length;
  const runOns = sentences.filter((s) => wordsOf(s).length > 35).length;
  const target = LEVEL_TARGET_WORDS[level] ?? 80;
  const lengthRatio = Math.min(1, words.length / target);
  // تغطية موضوع المهمة: كلمات المحتوى في السؤال الظاهرة في الإجابة
  const promptWords = [...new Set(wordsOf(prompt).filter((w) => w.length >= 4))];
  const covered = promptWords.filter((w) => unique.has(w)).length;
  const topicRatio = promptWords.length ? Math.min(1, covered / Math.max(2, promptWords.length * 0.5)) : 0.7;
  return {
    words, sentences, uniqueRatio, avgSentence, connectorCount, advanced,
    paragraphs, fragments, runOns, target, lengthRatio, topicRatio,
  };
}

export function gradeWritingRules(level: string, prompt: string, text: string): WritingGrade {
  const { issues, corrected } = findIssues(text);
  const a = analyze(text, level, prompt);
  const per100 = (n: number) => (a.words.length ? (n / a.words.length) * 100 : 0);
  const spellingIssues = issues.filter((i) => i.kind === "spelling");
  const grammarIssues = issues.filter((i) => i.kind === "grammar");
  const structureIssues = issues.filter((i) => i.kind === "structure");

  const grammar = clamp(96 - per100(grammarIssues.length) * 7 - grammarIssues.length * 2);
  const spelling = clamp(97 - per100(spellingIssues.length) * 8 - spellingIssues.length * 2);
  const vocabulary = clamp(
    45 + a.uniqueRatio * 35 + Math.min(15, a.advanced * 1.5) + a.lengthRatio * 10);
  const sentenceScore = a.avgSentence >= 7 && a.avgSentence <= 22 ? 18
    : a.avgSentence >= 5 ? 12 : 6;
  const sentenceStructure = clamp(
    55 + sentenceScore + Math.min(12, a.sentences.length * 2)
    - a.fragments * 7 - a.runOns * 8 - structureIssues.length * 3);
  const coherence = clamp(
    45 + Math.min(25, a.connectorCount * 6) + a.lengthRatio * 18
    + Math.min(10, a.paragraphs * 4) + Math.min(8, a.sentences.length));
  const quality = clamp(
    (grammar + vocabulary + coherence) / 3 * 0.75 + a.topicRatio * 15 + a.lengthRatio * 10);
  const overall = clamp(
    grammar * 0.25 + vocabulary * 0.2 + spelling * 0.1
    + sentenceStructure * 0.15 + coherence * 0.15 + quality * 0.15);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (grammar >= 80) strengths.push("قواعدك الأساسية سليمة في معظم الجمل");
  else weaknesses.push("راجع اتفاق الفاعل والفعل وأزمنة الأفعال");
  if (a.uniqueRatio >= 0.65) strengths.push("مفرداتك متنوعة ولا تكرر الكلمات نفسها");
  else if (a.words.length >= 30) weaknesses.push("نوّع مفرداتك وتجنب تكرار الكلمات نفسها");
  if (a.connectorCount >= 3) strengths.push("تستخدم روابط تصل أفكارك ببعضها");
  else weaknesses.push("أضف روابط مثل because وhowever وfor example وfinally");
  if (spelling < 85) weaknesses.push("انتبه للإملاء وأسماء الأعلام واللغات والأيام بحروف كبيرة");
  if (a.lengthRatio < 0.6) weaknesses.push(`نصك أقصر من المتوقع لمستوى ${level} (نحو ${a.target} كلمة)؛ أضف جملًا وأمثلة`);
  if (a.fragments > 0) weaknesses.push("بعض الجمل ناقصة؛ تأكد أن لكل جملة فاعلًا وفعلًا");
  if (a.runOns > 0) weaknesses.push("بعض الجمل طويلة جدًا؛ قسّمها إلى جمل أقصر");

  const feedbackAr =
    `كتبت ${a.words.length} كلمة في ${a.sentences.length} جملة لمستوى ${level}. ` +
    (strengths.length ? `نقاط قوتك: ${strengths.join("، ")}. ` : "") +
    (weaknesses.length ? `ما يحتاج تحسينًا: ${weaknesses.join("، ")}. ` : "أحسنت، واصل الكتابة بهذا المستوى وجرّب تراكيب أصعب. ") +
    (issues.length
      ? `وجد المحرك ${issues.length} ملاحظة محددة في نصك، وستجدها مصححة أسفل مع نسخة مقترحة من نصك بعد التصحيح.`
      : "لم يجد المحرك أخطاء قواعد أو إملاء من الأنماط التي يفحصها.");

  const nextStepsAr: string[] = [];
  if (grammarIssues.length) nextStepsAr.push("راجع تصحيحات القواعد أسفل، ثم أعد كتابة الجمل المصححة بصوت عالٍ ثلاث مرات.");
  if (spellingIssues.length) nextStepsAr.push("اكتب الكلمات المصححة إملائيًا في دفترك واستخدم كل واحدة في جملة جديدة.");
  if (a.connectorCount < 3) nextStepsAr.push("أعد كتابة الفقرة مضيفًا ثلاثة روابط على الأقل: because، for example، finally.");
  if (a.lengthRatio < 0.8) nextStepsAr.push(`وسّع نصك نحو ${a.target} كلمة بإضافة سبب ومثال وخاتمة قصيرة.`);
  nextStepsAr.push("اقرأ النسخة المصححة، ثم اكتب فقرة جديدة عن موضوع مشابه دون النظر إليها.");

  return {
    grammar, vocabulary, spelling, sentenceStructure, coherence, quality, overall,
    feedbackAr,
    corrections: issues.slice(0, 8).map(({ original, corrected: c, noteAr }) =>
      ({ original, corrected: c, noteAr })),
    nextStepsAr: nextStepsAr.slice(0, 5),
    correctedText: corrected,
  };
}

export function gradeSpeakingRules(level: string, prompt: string, transcript: string): SpeakingGrade {
  const { issues, corrected } = findIssues(transcript);
  const a = analyze(transcript, level, prompt);
  const fillers = (transcript.toLowerCase().match(/\b(um+|uh+|er+|like|you know)\b/g) ?? []).length;
  const per100 = (n: number) => (a.words.length ? (n / a.words.length) * 100 : 0);
  const grammarIssues = issues.filter((i) => i.kind !== "spelling");

  const fluency = clamp(
    40 + a.lengthRatio * 35 + Math.min(15, a.sentences.length * 3)
    - fillers * 4 - a.fragments * 5);
  const grammar = clamp(94 - per100(grammarIssues.length) * 7 - grammarIssues.length * 2);
  const vocabulary = clamp(
    45 + a.uniqueRatio * 35 + Math.min(15, a.advanced * 1.5) + a.lengthRatio * 10);
  const clarity = clamp(
    50 + (a.avgSentence >= 6 && a.avgSentence <= 20 ? 20 : 10)
    + Math.min(15, a.connectorCount * 5) + a.topicRatio * 12
    - a.fragments * 6 - a.runOns * 6);
  const overall = clamp(fluency * 0.3 + grammar * 0.25 + vocabulary * 0.2 + clarity * 0.25);

  const feedbackAr =
    `تحدثت بنحو ${a.words.length} كلمة في ${a.sentences.length} جملة لمستوى ${level} (من النص الذي سمعه المتصفح). ` +
    (a.lengthRatio < 0.6
      ? `إجابتك قصيرة؛ حاول الوصول إلى نحو ${a.target} كلمة بإضافة أسباب وأمثلة. `
      : "طول إجابتك مناسب لمستواك. ") +
    (fillers > 2 ? "لاحظنا كلمات حشو متكررة (um/like)؛ توقف لحظة بدلًا منها ثم أكمل. " : "") +
    (a.connectorCount >= 2
      ? "روابطك بين الأفكار جيدة. "
      : "استخدم روابط مثل first وbecause وfor example وfinally لتنظيم كلامك. ") +
    (grammarIssues.length
      ? `وجد المحرك ${grammarIssues.length} ملاحظة قواعد في النص المسموع، مصححة أسفل. `
      : "لم يجد المحرك أخطاء قواعد من الأنماط التي يفحصها في النص المسموع. ") +
    "تنبيه صادق: هذا التقييم من النص المسموع فقط؛ النطق الصوتي نفسه لم يُحلَّل ولا توجد له درجة هنا — قارن تسجيلك بالنطق المرجعي بنفسك.";

  const nextStepsAr = [
    "استمع إلى موضوع المحادثة، ثم أعد الإجابة مسجلًا صوتك وقارن النصين.",
    a.connectorCount < 3
      ? "نظّم إجابتك: رأي رئيسي، ثم First/Because، ثم For example، ثم خاتمة."
      : "جرّب إضافة مثال شخصي قصير لدعم كل فكرة.",
    grammarIssues.length
      ? "تدرب على الجمل المصححة أسفل بصوت عالٍ حتى تصبح تلقائية."
      : "وسّع مفرداتك بخمس كلمات جديدة من درسك الحالي واستخدمها في إجابتك القادمة.",
  ];

  return {
    fluency, grammar, vocabulary, clarity, overall, feedbackAr,
    corrections: issues.filter((i) => i.kind !== "spelling").slice(0, 6)
      .map(({ original, corrected: c, noteAr }) => ({ original, corrected: c, noteAr })),
    nextStepsAr,
    correctedText: corrected,
    modelAnswerAr:
      "إطار إجابة قوية لمستواك: ابدأ برأيك الرئيسي في جملة واحدة، ثم اذكر سببين بـ First وBecause، " +
      "وأضف مثالًا شخصيًا بـ For example، واختم بجملة تلخص فكرتك. النسخة المصححة من كلامك أسفل هي نموذجك الأقرب — تدرب عليها بصوت عالٍ.",
  };
}
