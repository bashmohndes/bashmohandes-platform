// منطق النظام الأكاديمي: سياسات قابلة للضبط من الإدارة، توليد واجبات وامتحان
// نهائي من ستة أقسام من محتوى المنهج نفسه، وتصحيح موضوعي على الخادم.
// الأسئلة تُولّد ببذرة (seed) ثابتة للجلسة/المحاولة حتى يطابق التصحيح ما رآه الطالب.
import type { Lesson } from "./lessons";

export interface AcademicPolicy {
  homeworkGating: boolean;
  homeworkPassMark: number;
  homeworkRequireWriting: boolean;
  homeworkRequireSpeaking: boolean;
  homeworkMinutes: number;
  minutesPerDay: number;
  stageAssessmentMark: number;
  skillMinimums: Record<string, number>;
  sectionMinimum: number;
  prepDays: number;
  examWindowDays: number;
  examMinutes: number;
  maxExamAttempts: number;
  retakeCooldownDays: number;
  supplementaryFeeSdg: number | null;
  supplementaryValidityDays: number;
  supplementaryMaxAttempts: number;
  certificatesEnabled: boolean;
  rewardsEnabled: boolean;
}

export const SKILLS = ["grammar", "vocabulary", "reading", "listening", "writing", "speaking", "pronunciation"] as const;
export const SKILL_AR: Record<string, string> = {
  grammar: "القواعد", vocabulary: "المفردات", reading: "القراءة", listening: "الاستماع",
  writing: "الكتابة", speaking: "المحادثة", pronunciation: "النطق",
};

export const DEFAULT_POLICY: AcademicPolicy = {
  homeworkGating: true,
  homeworkPassMark: 70,
  homeworkRequireWriting: true,
  homeworkRequireSpeaking: false,
  homeworkMinutes: 20,
  minutesPerDay: 45,
  stageAssessmentMark: 70,
  skillMinimums: { grammar: 60, vocabulary: 60, reading: 60, listening: 60, writing: 50, speaking: 50, pronunciation: 60 },
  sectionMinimum: 50,
  prepDays: 3,
  examWindowDays: 7,
  examMinutes: 60,
  maxExamAttempts: 3,
  retakeCooldownDays: 3,
  supplementaryFeeSdg: null,
  supplementaryValidityDays: 14,
  supplementaryMaxAttempts: 2,
  certificatesEnabled: true,
  rewardsEnabled: true,
};

export function parsePolicy(raw: string): AcademicPolicy {
  if (!raw) return structuredClone(DEFAULT_POLICY);
  try {
    const p = JSON.parse(raw) as Partial<AcademicPolicy>;
    return {
      ...structuredClone(DEFAULT_POLICY), ...p,
      skillMinimums: { ...DEFAULT_POLICY.skillMinimums, ...(p.skillMinimums ?? {}) },
    };
  } catch { return structuredClone(DEFAULT_POLICY); }
}

// خلط حتمي ببذرة
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  const a = [...arr];
  let h = 2166136261;
  for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i] as T; a[i] = a[j] as T; a[j] = t;
  }
  return a;
}

export interface ObjectiveQ {
  id: string; skill: string; type: string; q: string;
  options: string[]; answer: number; explain: string; speakText?: string;
}
export type PublicQ = Omit<ObjectiveQ, "answer" | "explain">;
export const publicQ = (q: ObjectiveQ): PublicQ => ({
  id: q.id, skill: q.skill, type: q.type, q: q.q, options: q.options,
  ...(q.speakText ? { speakText: q.speakText } : {}),
});

function mcq(id: string, skill: string, type: string, q: string, correct: string,
  distractors: string[], seed: string, explain: string, speakText?: string): ObjectiveQ {
  const opts = seededShuffle([correct, ...[...new Set(distractors)].filter((d) => d !== correct).slice(0, 3)], seed + id);
  return { id, skill, type, q, options: opts, answer: opts.indexOf(correct), explain, ...(speakText ? { speakText } : {}) };
}

const blankOut = (sentence: string, word: string): string | null => {
  const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return re.test(sentence) ? sentence.replace(re, "______") : null;
};

// ---------- توليد واجب درس ----------
export interface HomeworkSet {
  questions: ObjectiveQ[];
  writingPrompt: string;
  speakingPrompt: string;
  sentencePrompt: string;
}

export function generateHomework(lesson: Lesson, levelLessons: Lesson[], seed: string): HomeworkSet {
  const words = lesson.words;
  const pool = levelLessons.flatMap((l) => l.words);
  const picked = seededShuffle(words, seed + "w");
  const qs: ObjectiveQ[] = [];
  const otherAr = (en: string) => seededShuffle(pool.filter((x) => x.en !== en), seed + en).map((x) => x.ar);
  const otherEn = (en: string) => seededShuffle(pool.filter((x) => x.en !== en), seed + "e" + en).map((x) => x.en);

  // مفردات: معنى كلمتين
  picked.slice(0, 2).forEach((wd, i) => {
    qs.push(mcq(`vocab${i}`, "vocabulary", "اختيار من متعدد",
      `ما معنى «${wd.en}»؟`, wd.ar, otherAr(wd.en), seed, `«${wd.en}» تعني ${wd.ar}. مثال: ${wd.ex}`));
  });
  // إكمال فراغ من جملة المثال
  const fillWord = picked.find((wd) => blankOut(wd.ex, wd.en.split(" / ")[0] ?? wd.en)) ?? picked[0];
  if (fillWord) {
    const target = fillWord.en.split(" / ")[0] ?? fillWord.en;
    const blanked = blankOut(fillWord.ex, target);
    if (blanked) {
      qs.push(mcq("fill", "grammar", "إكمال فراغ",
        `أكمل الجملة: ${blanked}`, target, otherEn(fillWord.en), seed,
        `الجملة كاملة: ${fillWord.ex} (${fillWord.exAr})`));
    }
  }
  // ترجمة: من العربية إلى الإنجليزية
  const trWord = picked[2] ?? picked[0];
  if (trWord) {
    qs.push(mcq("translate", "vocabulary", "ترجمة",
      `كيف تقول بالإنجليزية: «${trWord.exAr}»؟`, trWord.ex,
      seededShuffle(pool.filter((x) => x.en !== trWord.en), seed + "tr").map((x) => x.ex),
      seed, `الترجمة: ${trWord.ex}`));
  }
  // قواعد: تمرين الدرس
  if (lesson.exercise.q) {
    qs.push({
      id: "grammar", skill: "grammar", type: "قواعد", q: lesson.exercise.q,
      options: lesson.exercise.options, answer: lesson.exercise.answer, explain: lesson.exercise.explain,
    });
  }
  // استماع: اسمع الكلمة واخترها
  const listenWord = picked[1] ?? picked[0];
  if (listenWord) {
    qs.push(mcq("listening", "listening", "استماع",
      "استمع إلى الكلمة ثم اختر ما سمعته:", listenWord.en, otherEn(listenWord.en), seed,
      `الكلمة هي ${listenWord.en} وتعني ${listenWord.ar}.`, listenWord.en));
  }
  // قراءة: نص الدرس أو حواره
  const readingText = lesson.reading?.text ?? lesson.dialogue.map((d) => `${d.who}: ${d.en}`).join(" ");
  if (readingText) {
    const others = seededShuffle(levelLessons.filter((l) => l.id !== lesson.id), seed + "rd").map((l) => l.titleAr);
    qs.push(mcq("reading", "reading", "فهم مقروء",
      `اقرأ النص ثم اختر موضوعه: «${readingText}»`, lesson.titleAr, others, seed,
      `النص عن: ${lesson.titleAr}. ${lesson.reading?.ar ?? ""}`));
  }
  // نطق: اختيار النطق الصحيح
  const pronWord = picked[3] ?? picked[0];
  if (pronWord) {
    qs.push(mcq("pronunciation", "pronunciation", "نطق",
      `ما النطق الصحيح لكلمة «${pronWord.en}»؟`, pronWord.pron,
      seededShuffle(pool.filter((x) => x.en !== pronWord.en), seed + "pr").map((x) => x.pron),
      seed, `«${pronWord.en}» تُنطق: ${pronWord.pron}. استمع إليها وكررها بصوت عالٍ.`, pronWord.en));
  }

  const wordList = words.map((x) => x.en).join(", ");
  return {
    questions: qs,
    writingPrompt: lesson.level === "KIDS"
      ? `اكتب جملة واحدة بسيطة تستخدم فيها كلمة من كلمات الدرس: ${wordList}.`
      : `اكتب فقرة قصيرة (4–6 جمل) عن موضوع «${lesson.titleAr}» مستخدمًا ثلاث كلمات على الأقل من كلمات الدرس: ${wordList}. ركّز على قاعدة الدرس: ${lesson.rule.title}.`,
    speakingPrompt: lesson.dialogue[0]
      ? `سجّل صوتك وأنت تقرأ وترد: ابدأ بجملة «${lesson.dialogue[0].en}» ثم أكمل بحديث قصير من عندك عن «${lesson.titleAr}» مستخدمًا كلمات الدرس.`
      : `تحدث لمدة دقيقة عن «${lesson.titleAr}» مستخدمًا كلمات الدرس: ${wordList}.`,
    sentencePrompt: `كوّن جملة صحيحة من عندك تستخدم فيها كلمة «${words[0]?.en ?? ""}» وقاعدة الدرس (${lesson.rule.title}).`,
  };
}

// ---------- توليد الامتحان النهائي: ستة أقسام ----------
export interface ExamSet {
  sections: { id: string; titleAr: string; titleEn: string; questions: ObjectiveQ[] }[];
  writingPrompt: string;
  speakingPrompt: string;
}

const WRITING_PROMPTS: Record<string, string> = {
  A1: "Write 5–7 sentences about yourself: your name, family, daily routine and what you like.",
  A2: "Write a short paragraph (80–100 words) about a trip or a special day in the past, and your plans for next month.",
  B1: "Write an opinion paragraph (120–150 words): Is learning online better than learning in a classroom? Give reasons and examples.",
  B2: "Write a formal email (150–180 words) to a company complaining about a faulty device and requesting a repair or replacement.",
  C1: "Write an academic paragraph (180–220 words) discussing whether technology improves healthcare. Use evidence, hedging and a clear conclusion.",
  C2: "Write a critique (220–260 words) of the claim: 'Examinations measure memory, not ability.' Argue with nuance and address counterarguments.",
  KIDS: "Write three simple sentences about your favourite animal or colour.",
  MED: "Write a short maintenance report (100–130 words) about a device fault you found, what you did, and your recommendation.",
};
const SPEAKING_PROMPTS: Record<string, string> = {
  A1: "Introduce yourself: your name, where you live, your family and your daily routine.",
  A2: "Describe your last holiday and talk about your plans for next month.",
  B1: "Talk about your job or studies: what you do, what you enjoy, and your future goals. Then give your opinion on online learning.",
  B2: "Present an argument for or against working from home, respond to an opposing view, and conclude.",
  C1: "Give a two-minute presentation on how technology is changing healthcare, with evidence and a balanced conclusion.",
  C2: "Deliver a short persuasive speech on a topic you care about, using rhetorical devices and addressing counterarguments.",
  KIDS: "Say the colours and animals you know, and sing or say a short rhyme.",
  MED: "Explain to a nurse what was wrong with a device, what you repaired, and how to use it safely.",
};

export function generateExam(level: string, levelLessons: Lesson[], seed: string): ExamSet {
  const pool = levelLessons.flatMap((l) => l.words.map((wd) => ({ wd, lesson: l })));
  const lessonsShuffled = seededShuffle(levelLessons, seed + "L");
  const wordsShuffled = seededShuffle(pool, seed + "W");
  const otherAr = (en: string) => seededShuffle(pool.filter((x) => x.wd.en !== en), seed + en).map((x) => x.wd.ar);
  const otherEn = (en: string) => seededShuffle(pool.filter((x) => x.wd.en !== en), seed + "e" + en).map((x) => x.wd.en);

  // 1) قواعد: تمارين الدروس
  const grammar = lessonsShuffled.filter((l) => l.exercise.q).slice(0, 6).map((l, i) => ({
    id: `grammar${i}`, skill: "grammar", type: "قواعد", q: l.exercise.q,
    options: l.exercise.options, answer: l.exercise.answer, explain: l.exercise.explain,
  }));

  // 2) قراءة: نصوص الدروس
  const reading: ObjectiveQ[] = [];
  const readLessons = lessonsShuffled.filter((l) => l.reading || l.dialogue.length).slice(0, 3);
  readLessons.forEach((l, i) => {
    const text = l.reading?.text ?? l.dialogue.map((d) => `${d.who}: ${d.en}`).join(" ");
    const others = seededShuffle(levelLessons.filter((x) => x.id !== l.id), seed + "rt" + i).map((x) => x.titleEn);
    reading.push(mcq(`reading${i}a`, "reading", "فهم مقروء",
      `Read the text and choose its main topic:\n«${text}»`, l.titleEn, others, seed,
      `The text is about ${l.titleEn} (${l.titleAr}).`));
    const firstSentence = (l.reading?.text ?? l.dialogue[0]?.en ?? "").split(". ")[0] ?? "";
    if (firstSentence) {
      const falseOnes = seededShuffle(levelLessons.filter((x) => x.id !== l.id && x.reading), seed + "rf" + i)
        .map((x) => (x.reading?.text.split(". ")[0] ?? "") + ".");
      reading.push(mcq(`reading${i}b`, "reading", "فهم مقروء",
        `According to the text about «${l.titleEn}», which sentence is true?`,
        firstSentence.endsWith(".") ? firstSentence : firstSentence + ".", falseOnes, seed,
        `From the text: ${firstSentence}`));
    }
  });

  // 3) استماع: كلمات وجمل حوار
  const listening: ObjectiveQ[] = [];
  wordsShuffled.slice(0, 3).forEach(({ wd }, i) => {
    listening.push(mcq(`listening${i}`, "listening", "استماع",
      "Listen and choose the word you hear:", wd.en, otherEn(wd.en), seed,
      `The word is ${wd.en} (${wd.ar}).`, wd.en));
  });
  lessonsShuffled.filter((l) => l.dialogue.length).slice(0, 2).forEach((l, i) => {
    const line = l.dialogue[0];
    if (!line) return;
    const others = seededShuffle(levelLessons.filter((x) => x.id !== l.id && x.dialogue.length), seed + "ld" + i)
      .map((x) => x.dialogue[0]?.en ?? "");
    listening.push(mcq(`listeningD${i}`, "listening", "استماع",
      "Listen to the sentence and choose what you hear:", line.en, others, seed,
      `You heard: ${line.en} (${line.ar})`, line.en));
  });

  // 6) مفردات ونطق
  const vocabPron: ObjectiveQ[] = [];
  wordsShuffled.slice(3, 6).forEach(({ wd }, i) => {
    vocabPron.push(mcq(`vocab${i}`, "vocabulary", "مفردات",
      `What does «${wd.en}» mean?`, wd.ar, otherAr(wd.en), seed, `${wd.en} = ${wd.ar}. ${wd.ex}`));
  });
  wordsShuffled.slice(6, 9).forEach(({ wd }, i) => {
    vocabPron.push(mcq(`pron${i}`, "pronunciation", "نطق",
      `Choose the correct pronunciation of «${wd.en}»:`, wd.pron,
      seededShuffle(pool.filter((x) => x.wd.en !== wd.en), seed + "pp" + i).map((x) => x.wd.pron),
      seed, `${wd.en} تُنطق: ${wd.pron}`, wd.en));
  });

  return {
    sections: [
      { id: "grammar", titleAr: "قسم القواعد", titleEn: "Grammar Examination", questions: grammar },
      { id: "reading", titleAr: "قسم القراءة", titleEn: "Reading Examination", questions: reading },
      { id: "listening", titleAr: "قسم الاستماع", titleEn: "Listening Examination", questions: listening },
      { id: "vocab_pronunciation", titleAr: "قسم المفردات والنطق", titleEn: "Vocabulary & Pronunciation", questions: vocabPron },
    ],
    writingPrompt: WRITING_PROMPTS[level] ?? WRITING_PROMPTS.B1 ?? "",
    speakingPrompt: SPEAKING_PROMPTS[level] ?? SPEAKING_PROMPTS.B1 ?? "",
  };
}

// تصحيح موضوعي: يعيد درجة كل قسم ومهارة والأخطاء
export function gradeObjective(questions: ObjectiveQ[], answers: Record<string, number>) {
  let correct = 0;
  const bySkill: Record<string, { correct: number; total: number }> = {};
  const errors: { q: string; picked: string; correct: string; explain: string; skill: string }[] = [];
  for (const q of questions) {
    const b = bySkill[q.skill] ?? { correct: 0, total: 0 };
    b.total += 1;
    const picked = answers[q.id];
    if (picked === q.answer) { correct += 1; b.correct += 1; }
    else {
      errors.push({
        q: q.q, picked: picked !== undefined ? (q.options[picked] ?? "—") : "لم تُجب",
        correct: q.options[q.answer] ?? "", explain: q.explain, skill: q.skill,
      });
    }
    bySkill[q.skill] = b;
  }
  const pct = questions.length ? Math.round((correct / questions.length) * 100) : 0;
  const skillPct: Record<string, number> = {};
  for (const [k, v] of Object.entries(bySkill)) skillPct[k] = v.total ? Math.round((v.correct / v.total) * 100) : 0;
  return { correct, total: questions.length, pct, bySkill, skillPct, errors };
}

// المدة الأكاديمية التقديرية لمستوى من محتواه الفعلي
export function academicDuration(levelLessons: Lesson[], policy: AcademicPolicy) {
  const lessonMinutes = levelLessons.reduce((s, l) => s + l.minutes, 0);
  const homeworkTotal = levelLessons.length * policy.homeworkMinutes;
  const revisionMinutes = levelLessons.length * 5;
  const examMinutes = policy.examMinutes;
  const studyMinutes = lessonMinutes + homeworkTotal + revisionMinutes + examMinutes;
  const studyDays = Math.ceil(studyMinutes / Math.max(15, policy.minutesPerDay));
  const totalDays = studyDays + policy.prepDays;
  const units = new Set(levelLessons.map((l) => l.unit ?? 1)).size;
  return {
    lessons: levelLessons.length, units, lessonMinutes, homeworkMinutes: homeworkTotal,
    revisionMinutes, examMinutes, prepDays: policy.prepDays,
    minutesPerDay: policy.minutesPerDay, studyDays, totalDays,
    weeks: Math.round((totalDays / 7) * 10) / 10,
  };
}
