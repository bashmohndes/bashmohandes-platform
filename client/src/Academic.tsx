import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award, Bell, CalendarDays, Check, ClipboardList, Download, Lock, NotebookPen,
  Search, ShieldCheck, Sparkles, Trophy, Volume2, X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
const FIELDS = actionFields<typeof Actions>();
import { LESSONS, LEVELS, SKILL_AR, toPurchasable, type LevelId, type PurchasableLevelId } from "./curriculum";
import {
  ErrorNote, ProgressBar, VoiceRecorder, btnGhost, btnPrimary, cardCls,
  cleanAmountInput, inputCls, labelCls, speak, successCls, warnCls,
} from "./ui";
import type { Platform, PlatformProps } from "./Platform";
import { fmtDate, fmtMoney, levelName } from "./Platform";
import {
  CertificateViewer, certStatusBadge, downloadCertificatePdf,
} from "./Certificates";

export type Academic = ApiResponse<typeof api, "getAcademic">;
type Homework = ApiResponse<typeof api, "getHomework">;
type ExamStart = ApiResponse<typeof api, "startFinalExam">;
type Room = ApiResponse<typeof api, "adminRoomList">;

export const hwStatusAr: Record<string, string> = {
  not_started: "لم يبدأ Not Started", in_progress: "قيد الحل In Progress",
  submitted: "مسلّم Submitted", under_review: "قيد المراجعة Under Review",
  approved: "معتمد Approved", needs_improvement: "يحتاج تحسينًا Needs Improvement",
};
export const enrollStatusAr: Record<string, string> = {
  studying: "يدرس الآن", prep: "فترة الاستعداد للامتحان", exam_open: "الامتحان النهائي مفتوح",
  missed: "فات موعد الامتحان Missed", failed: "لم يجتز الامتحان Failed",
  passed: "اجتاز الامتحان النهائي Passed",
  completed: "Level Completed — أكمل المستوى",
};
const sectionAr: Record<string, string> = {
  grammar: "القواعد Grammar", reading: "القراءة Reading", listening: "الاستماع Listening",
  writing: "الكتابة Writing", speaking: "المحادثة Speaking",
  vocab_pronunciation: "المفردات والنطق Vocabulary & Pronunciation",
};
const typeAr: Record<string, string> = {
  vocab: "مفردات", fill: "إكمال فراغ", translation: "ترجمة", grammar: "قواعد",
  listening: "استماع", reading: "قراءة", pronunciation: "نطق",
};

function useAcademic(token: string | undefined, level?: string, userId?: string) {
  return useQuery({
    queryKey: ["academic", token ?? "", level ?? "", userId ?? ""],
    queryFn: () => api.getAcademic({
      token, level: level as LevelId | undefined, userId,
    }),
  });
}

function fileToPayload(file: File): Promise<{ name: string; base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? "");
      resolve({ name: file.name, base64: url.split(",")[1] ?? "", mime: file.type });
    };
    reader.onerror = () => reject(new Error("تعذّرت قراءة الملف."));
    reader.readAsDataURL(file);
  });
}

/* ================= الواجبات الإلزامية ================= */
export function HomeworkPage(props: PlatformProps & { initialLessonId: string | null }) {
  const { platform, token } = props;
  const qc = useQueryClient();
  const myLevel = (platform.me?.level ?? "A1") as LevelId;
  const staffHw = platform.isOwner || platform.me?.role === "teacher";
  const allowedHw: LevelId[] = (staffHw ? LEVELS.map((l) => l.id)
    : (platform.access.activeLevels.length ? platform.access.activeLevels : [myLevel]) as LevelId[])
    .filter((id) => id !== "TASAHIL" && id !== "DEEP");
  const [level, setLevel] = useState<LevelId>(
    () => (allowedHw.includes(myLevel) ? myLevel
      : platform.access.activeLevels[0] ?? myLevel) as LevelId);
  const [lessonId, setLessonId] = useState<string | null>(props.initialLessonId);
  useEffect(() => { if (props.initialLessonId) setLessonId(props.initialLessonId); }, [props.initialLessonId]);
  const academicQ = useAcademic(token, level);
  const academic = academicQ.data;
  const hwMap = useMemo(() => new Map((academic?.homework ?? []).map((h) => [h.lessonId, h])), [academic]);
  const lessons = LESSONS.filter((l) => l.level === level);
  const selected = lessonId && lessons.some((l) => l.id === lessonId)
    ? lessonId
    : lessons.find((l) => hwMap.get(l.id)?.status !== "approved")?.id ?? lessons[0]?.id ?? null;

  if (!platform.me && !platform.isOwner) {
    return (
      <div className="pt-5"><div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <NotebookPen size={40} className="mx-auto text-[var(--good)]" />
        <h1 className="mt-3 text-xl font-black">الواجبات الإلزامية لحساب الطالب</h1>
        <p className="mt-1 text-[var(--dim)]">سجّل الدخول لترى واجب كل درس وحالته ودرجته؛ الدرس التالي يفتح بعد اعتماد واجب الدرس السابق.</p>
        <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-4`}>دخول / إنشاء حساب</button>
      </div></div>
    );
  }
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">واجباتي الإلزامية <span className="en text-[var(--dim)]">Mandatory Homework</span></h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        درس ← واجب ← تصحيح واعتماد ← الدرس التالي. الأسئلة الموضوعية تُصحح فورًا على الخادم،
        والكتابة والمحادثة تُقيّمان بالذكاء الاصطناعي بمعايير معلنة، وما يتعذر تقييمه يذهب لمراجعة بشرية دون اعتماد غير مستحق.
        حد الاعتماد الحالي {platform.academicPolicy.homeworkPassMark}/100.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="مستوى الواجبات">
        {LEVELS.filter((lv) => allowedHw.includes(lv.id)).map((lv) => (
          <button key={lv.id} type="button" aria-pressed={level === lv.id}
            onClick={() => { setLevel(lv.id); setLessonId(null); }}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${level === lv.id ? "text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
            style={level === lv.id ? { background: lv.color } : undefined}>
            {levelName(lv.id)}
          </button>
        ))}
      </div>
      {academicQ.isPending ? <p className="mt-6 text-[var(--dim)]">جارٍ تحميل حالات الواجبات…</p> : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[340px_1fr]">
          <section className={cardCls} aria-label="قائمة واجبات المستوى">
            <h2 className="font-black">واجبات {levelName(level)}</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              معتمد {academic?.requirements?.homeworkApproved ?? 0} من {academic?.requirements?.totalLessons ?? lessons.length}
            </p>
            <ol className="mt-3 grid gap-2">
              {lessons.map((l, i) => {
                const hw = hwMap.get(l.id);
                const status = hw?.status ?? "not_started";
                return (
                  <li key={l.id}>
                    <button type="button" onClick={() => setLessonId(l.id)} aria-current={selected === l.id ? "true" : undefined}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-start transition active:scale-[.99] ${selected === l.id ? "border-[var(--good)] bg-[var(--good)]/10" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-black ${status === "approved" ? "bg-[var(--good)] text-white" : "bg-black/5 dark:bg-white/10 text-[var(--dim)]"}`}>
                        {status === "approved" ? <Check size={16} /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-black">{l.titleAr}</span>
                        <span className="block text-xs font-bold text-[var(--dim)]">
                          {hwStatusAr[status] ?? status}{hw?.score !== null && hw?.score !== undefined ? ` · ${hw.score}/100` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
          {selected
            ? <HomeworkRunner key={selected} {...props} lessonId={selected}
                onChanged={() => { void qc.invalidateQueries(); }} />
            : <p className="text-[var(--dim)]">لا دروس في هذا المستوى.</p>}
        </div>
      )}
      <ErrorNote error={academicQ.error} />
    </div>
  );
}

function HomeworkRunner(props: PlatformProps & { lessonId: string; onChanged: () => void }) {
  const hwQ = useQuery({
    queryKey: ["homework", props.token ?? "", props.lessonId],
    queryFn: () => api.getHomework({ token: props.token, lessonId: props.lessonId }),
  });
  const hw: Homework | undefined = hwQ.data;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [writing, setWriting] = useState("");
  const [transcript, setTranscript] = useState("");
  const [file, setFile] = useState<{ name: string; base64: string; mime: string } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse<typeof api, "submitHomework"> | null>(null);
  const seededFor = useRef<string>("");
  useEffect(() => {
    if (hw && seededFor.current !== hw.seed) {
      seededFor.current = hw.seed;
      setAnswers(hw.draftAnswers ?? {});
      setWriting(hw.draftWriting ?? "");
      setTranscript(hw.draftTranscript ?? "");
    }
  }, [hw]);

  const draftMut = useMutation({
    mutationFn: () => api.saveHomeworkDraft({
      token: props.token, lessonId: props.lessonId, answers,
      writingText: writing, speakingTranscript: transcript,
    }),
    onSuccess: () => props.onChanged(),
  });
  const submitMut = useMutation({
    mutationFn: () => api.submitHomework({
      token: props.token, lessonId: props.lessonId, seed: hw?.seed ?? "",
      answers, writingText: writing, speakingTranscript: transcript,
      fileName: file?.name ?? "", fileBase64: file?.base64 ?? "", fileMime: file?.mime ?? "",
    }),
    onSuccess: (r) => { setResult(r); props.onChanged(); void hwQ.refetch(); },
  });

  if (hwQ.isPending) return <section className={cardCls}><p className="text-[var(--dim)]">جارٍ تجهيز الواجب…</p></section>;
  if (hwQ.error || !hw) {
    return (
      <section className={cardCls}>
        <Lock size={34} className="text-[var(--coral)]" />
        <h2 className="mt-2 font-black">هذا الواجب غير متاح بعد</h2>
        <ErrorNote error={hwQ.error} />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => props.go("levels")} className={btnPrimary}>الدروس</button>
          <button type="button" onClick={() => props.go("fees")} className={btnGhost}>الرسوم والاشتراك</button>
        </div>
      </section>
    );
  }
  const answered = hw.questions.filter((q) => answers[q.id] !== undefined).length;
  const submit = () => {
    setLocalError(null);
    if (answered < hw.questions.length) {
      setLocalError(`أجب عن كل الأسئلة الموضوعية أولًا (${answered}/${hw.questions.length}).`);
      return;
    }
    if (hw.requireWriting && writing.trim().length < 30) {
      setLocalError("مهمة الكتابة إلزامية: اكتب فقرة قصيرة (30 حرفًا على الأقل).");
      return;
    }
    if (hw.requireSpeaking && transcript.trim().length < 10) {
      setLocalError("مهمة المحادثة إلزامية: سجّل صوتك حتى يظهر النص المسموع.");
      return;
    }
    submitMut.mutate();
  };
  return (
    <section className={cardCls} aria-label={`واجب ${hw.lessonTitle}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h2 className="text-lg font-black">واجب: {hw.lessonTitle}</h2>
          <p className="text-sm text-[var(--dim)]">
            الحالة: {hwStatusAr[hw.status] ?? hw.status}
            {hw.score !== null ? ` · آخر درجة ${hw.score}/100` : ""} · المحاولات {hw.attempts} · حد الاعتماد {hw.passMark}/100
          </p>
        </div>
        <button type="button" onClick={() => props.openLesson(hw.lessonId)} className={btnGhost}>مراجعة الدرس</button>
      </div>
      {hw.feedback && !result && (
        <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-4 leading-relaxed">{hw.feedback}</p>
      )}

      <h3 className="mt-5 font-black">أولًا: أسئلة موضوعية ({answered}/{hw.questions.length})</h3>
      <div className="mt-3 grid gap-4">
        {hw.questions.map((q, qi) => (
          <fieldset key={q.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <legend className="px-1 text-sm font-black text-[var(--good)]">
              {qi + 1}. {typeAr[q.type] ?? q.type} · {SKILL_AR[q.skill] ?? q.skill}
            </legend>
            <p className="font-bold leading-relaxed">{q.q}</p>
            {q.speakText && (
              <button type="button" onClick={() => speak(q.speakText!)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--chalk)] px-4 py-1.5 text-sm font-black text-[#241a02] active:scale-95 transition">
                <Volume2 size={15} /> استمع
              </button>
            )}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {q.options.map((opt, oi) => (
                <button key={oi} type="button" aria-pressed={answers[q.id] === oi}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                  className={`rounded-2xl border-2 px-4 py-2.5 text-start font-bold transition active:scale-[.99] ${answers[q.id] === oi ? "border-[var(--good)] bg-[var(--good)]/12" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                  {opt}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <h3 className="mt-6 font-black">ثانيًا: تكوين جمل وكتابة {hw.requireWriting ? "(إلزامي)" : "(اختياري)"}</h3>
      <p className="en mt-1 font-bold leading-relaxed" dir="ltr">{hw.sentencePrompt}</p>
      <p className="en mt-1 font-bold leading-relaxed" dir="ltr">{hw.writingPrompt}</p>
      <label className="mt-3 block"><span className={labelCls}>إجابتك الكتابية بالإنجليزية</span>
        <textarea value={writing} onChange={(e) => setWriting(e.target.value)} rows={6} {...FIELDS.submitHomework.writingText}
          placeholder="Write your sentences and paragraph here…" dir="ltr"
          className={`${inputCls} en`} /></label>
      <p className="mt-1 text-sm text-[var(--dim)]">{writing.trim().length} حرفًا — التقييم على: إنجاز المهمة، القواعد، مفردات الدرس، الإملاء، الترابط.</p>

      <h3 className="mt-6 font-black">ثالثًا: محادثة ونطق {hw.requireSpeaking ? "(إلزامي)" : "(موصى به)"}</h3>
      <p className="en mt-1 font-bold leading-relaxed" dir="ltr">{hw.speakingPrompt}</p>
      <div className="mt-3">
        <VoiceRecorder target={hw.speakingPrompt.split(":").slice(1).join(":").trim().replace(/^"|"$/g, "") || hw.speakingPrompt}
          onTranscript={(t) => setTranscript((prev) => (prev ? `${prev} ${t}` : t))} />
      </div>
      <label className="mt-3 block"><span className={labelCls}>النص الذي سمعه المتصفح منك (يمكنك تعديله)</span>
        <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={3} {...FIELDS.submitHomework.speakingTranscript}
          placeholder="Your spoken words will appear here…" dir="ltr" className={`${inputCls} en`} /></label>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        بصراحة: تُقيّم المحادثة من هذا النص المسموع (قواعد ومفردات ووضوح)، ولا يُحلَّل النطق الصوتي نفسه ولا تُمنح له درجة وهمية؛ قارن تسجيلك بالنطق المرجعي بنفسك.
      </p>

      <label className="mt-5 block"><span className={labelCls}>مرفق اختياري: صورة حل مكتوب بخط اليد أو PDF</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className={inputCls}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void fileToPayload(f).then(setFile).catch(() => setLocalError("تعذّرت قراءة الملف."));
          }} /></label>
      {file && <p className="mt-1 text-sm font-bold text-[var(--good)]">أُرفق: {file.name}</p>}

      {localError && <p className="mt-3 rounded-2xl bg-[var(--coral)]/12 p-3 font-bold text-[var(--coral)]" role="alert">{localError}</p>}
      <ErrorNote error={submitMut.error ?? draftMut.error} />
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" disabled={submitMut.isPending} onClick={submit} className={btnPrimary}>
          {submitMut.isPending ? "جارٍ التصحيح…" : "سلّم الواجب للتصحيح والاعتماد"}
        </button>
        <button type="button" disabled={draftMut.isPending} onClick={() => draftMut.mutate()} className={btnGhost}>
          {draftMut.isPending ? "جارٍ الحفظ…" : draftMut.isSuccess ? "حُفظت المسودة" : "حفظ مسودة (قيد الحل)"}
        </button>
      </div>

      {result && (
        <div className="slide-in mt-6 rounded-3xl border-2 border-[var(--good)] bg-[var(--good)]/8 p-5" aria-live="polite">
          <p className="flex items-center gap-2 text-lg font-black">
            {result.status === "approved" ? <Trophy className="text-[var(--chalk)]" /> : <NotebookPen className="text-[var(--coral)]" />}
            النتيجة: {result.score ?? "—"}/100 — {hwStatusAr[result.status] ?? result.status}
          </p>
          <p className="mt-1 font-bold text-[var(--dim)]">
            الموضوعي {result.objectiveScore}/100
            {result.writingScore !== null ? ` · الكتابة ${result.writingScore}/100` : ""}
            {result.speakingScore !== null ? ` · المحادثة ${result.speakingScore}/100` : ""}
            {" "}· حد الاعتماد {result.passMark}/100
          </p>
          <p className="mt-3 whitespace-pre-wrap leading-relaxed">{result.feedback}</p>
          {result.errors.length > 0 && (
            <div className="mt-3 grid gap-2">
              <p className="font-black">أخطاؤك وتصحيحاتها:</p>
              {result.errors.map((e, i) => (
                <p key={i} className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3 leading-relaxed">
                  {e.q}<br />إجابتك: <b className="text-[var(--coral)]">{e.picked}</b> — الصحيحة: <b className="text-[var(--good)]">{e.correct}</b>. {e.explain}
                </p>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {result.status === "approved" && (
              <button type="button" onClick={() => props.go("levels")} className={btnPrimary}>إلى الدرس التالي</button>
            )}
            <button type="button" onClick={() => props.go("academic")} className={btnGhost}>لوحتي الأكاديمية</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================= اللوحة الأكاديمية والتقويم والتقرير ================= */
export function AcademicPage(props: PlatformProps) {
  const { platform, token } = props;
  const staffAc = platform.isOwner || platform.me?.role === "teacher";
  const allowedAc: LevelId[] = (staffAc ? LEVELS.map((l) => l.id)
    : [...new Set([...platform.access.activeLevels, ...platform.access.completedLevels])] as LevelId[])
    .filter((id) => id !== "TASAHIL" && id !== "DEEP");
  const [level, setLevel] = useState<LevelId>(
    () => (allowedAc.includes(platform.access.currentLevel as LevelId)
      ? platform.access.currentLevel
      : platform.access.activeLevels[0] ?? platform.access.completedLevels[0]
        ?? platform.access.currentLevel ?? "A1") as LevelId);
  const q = useAcademic(token, level);
  const [certViewId, setCertViewId] = useState<string | null>(null);
  const [certBusyId, setCertBusyId] = useState<string | null>(null);
  const [certError, setCertError] = useState("");
  const [certDone, setCertDone] = useState("");
  const a = q.data;
  const dur = a?.durations.find((d) => d.level === level);
  const enr = a?.enrollment;
  const req = a?.requirements;
  const progress = req && req.totalLessons
    ? Math.round(((req.completedLessons + req.homeworkApproved) / (req.totalLessons * 2)) * 100) : 0;
  const daysLeft = enr?.examDeadlineAt
    ? Math.ceil((new Date(enr.examDeadlineAt).getTime() - Date.now()) / 86400000) : null;

  if (!platform.me && !platform.isOwner) {
    return (
      <div className="pt-5"><div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <CalendarDays size={40} className="mx-auto text-[var(--good)]" />
        <h1 className="mt-3 text-xl font-black">لوحتك الأكاديمية لحساب الطالب</h1>
        <p className="mt-1 text-[var(--dim)]">سجّل الدخول لترى تقدمك ومهاراتك ونقاط ضعفك وتقويمك التعليمي وموعد امتحانك وشهاداتك وخصوماتك.</p>
        <button type="button" onClick={() => props.go("account")} className={`${btnPrimary} mt-4`}>دخول / إنشاء حساب</button>
      </div></div>
    );
  }
  return (
    <div className="pt-5">
      <h1 className="text-2xl font-black">لوحتي الأكاديمية <span className="en text-[var(--dim)]">Student Dashboard</span></h1>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="مستوى اللوحة الأكاديمية">
        {LEVELS.filter((lv) => allowedAc.includes(lv.id)).map((lv) => (
          <button key={lv.id} type="button" aria-pressed={level === lv.id} onClick={() => setLevel(lv.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${level === lv.id ? "text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
            style={level === lv.id ? { background: lv.color } : undefined}>
            {levelName(lv.id)}
          </button>
        ))}
      </div>
      {q.isPending ? <p className="mt-6 text-[var(--dim)]">جارٍ تحميل لوحتك الأكاديمية…</p> : a && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              [`${progress}%`, "نسبة التقدم (دروس + واجبات معتمدة)"],
              [`${req?.completedLessons ?? 0}/${req?.totalLessons ?? 0}`, "دروس مكتملة"],
              [`${req?.homeworkApproved ?? 0}/${req?.totalLessons ?? 0}`, "واجبات معتمدة ومصححة"],
              [`${req?.stageAvg ?? 0}%`, `متوسط التقييمات المرحلية (الحد ${a.policy.stageAssessmentMark}%)`],
            ].map(([v, l]) => (
              <div key={l} className={`${cardCls} text-center`}>
                <p className="text-2xl font-black">{v}</p><p className="text-sm text-[var(--dim)]">{l}</p>
              </div>
            ))}
          </div>
          <div className="mt-3"><ProgressBar value={progress} total={100} color="var(--good)" /></div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className={cardCls}>
              <h2 className="font-black">خطتك الأكاديمية — {levelName(level)}</h2>
              {dur && (
                <ul className="mt-2 grid gap-1.5 leading-relaxed">
                  <li>المنهج: {dur.lessons} درسًا في {dur.units} وحدات ({dur.lessonMinutes} دقيقة دروس).</li>
                  <li>الواجبات الإلزامية: {dur.homeworkMinutes} دقيقة · المراجعة: {dur.revisionMinutes} دقيقة · الامتحان: {dur.examMinutes} دقيقة.</li>
                  <li><b>المدة الأكاديمية: {dur.totalDays} يومًا ({dur.weeks} أسبوع)</b> بمعدل {dur.minutesPerDay} دقيقة يوميًا، تشمل {dur.prepDays} أيام استعداد قبل الامتحان.</li>
                  {enr ? (<>
                    <li>بدأت خطتك: {fmtDate(enr.startsAt)} · النهاية الأكاديمية المتوقعة: <b>{fmtDate(enr.expectedFinishAt)}</b>.</li>
                    <li>حالة المستوى: <b>{enrollStatusAr[enr.status] ?? enr.status}</b>
                      {enr.prepStartsAt ? ` · الاستعداد من ${fmtDate(enr.prepStartsAt)}` : ""}
                      {enr.examOpensAt ? ` · يفتح الامتحان ${fmtDate(enr.examOpensAt)}` : ""}
                      {enr.examDeadlineAt ? ` · آخر موعد ${fmtDate(enr.examDeadlineAt)}${daysLeft !== null && daysLeft >= 0 ? ` (متبقي ${daysLeft} يوم)` : ""}` : ""}
                    </li>
                  </>) : <li>لم تبدأ خطة هذا المستوى بعد؛ تبدأ تلقائيًا عند تفعيل اشتراكه.</li>}
                </ul>
              )}
              <p className="mt-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3 leading-relaxed">
                <b>مدة الاشتراك المدفوع منفصلة عن المدة الأكاديمية:</b>{" "}
                {enr?.subscriptionExpiresAt
                  ? `اشتراكك ينتهي ${fmtDate(enr.subscriptionExpiresAt)} (الحالة: ${enr.subscriptionStatus}). انتهاء الاشتراك يقفل الدروس المدفوعة ولا يعني رسوبك ولا يحذف تقدمك.`
                  : "لا اشتراك مفعّلًا لهذا المستوى حاليًا؛ فعّله من صفحة الرسوم لتبدأ خطتك الأكاديمية."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => props.go("levels")} className={btnPrimary}>تابع الدروس</button>
                <button type="button" onClick={() => props.go("homework")} className={btnGhost}>واجباتي</button>
                <button type="button" onClick={() => props.go("exams")} className={btnGhost}>الامتحان النهائي</button>
              </div>
            </section>

            <section className={cardCls}>
              <h2 className="font-black">إتقان المهارات — حد مستقل لكل مهارة</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">التفوق في مهارة لا يخفي ضعف أخرى؛ لكل مهارة حد أدنى تحدده الإدارة، والضعيفة لها دروس علاجية ثم إعادة تقييم.</p>
              <div className="mt-3 grid gap-3">
                {a.skills.map((s) => (
                  <div key={s.skill}>
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      <span className="flex-1">{s.skillAr}</span>
                      {s.mastered && <span className="rounded-full bg-[var(--good)] px-2.5 py-0.5 text-xs font-black text-white">متقنة</span>}
                      {s.weak && <span className="rounded-full bg-[var(--coral)] px-2.5 py-0.5 text-xs font-black text-white">ضعيفة — تحتاج علاجًا</span>}
                      <span>{s.avg === null ? "لا تقييم بعد" : `${s.avg}/100`} · الحد {s.minimum}</span>
                    </p>
                    <ProgressBar value={s.avg ?? 0} total={100} color={s.weak ? "var(--coral)" : "var(--good)"} />
                    {s.weak && s.remedialLessonIds.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="text-sm font-bold text-[var(--dim)]">دروس علاجية:</span>
                        {s.remedialLessonIds.map((id) => (
                          <button key={id} type="button" onClick={() => props.openLesson(id)}
                            className="rounded-full border border-[var(--border)] px-3 py-1 text-sm font-black active:scale-95 transition">
                            {LESSONS.find((l) => l.id === id)?.titleAr ?? id}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {a.skills.length === 0 && <p className="text-[var(--dim)]">أكمل درسًا وواجبه ليظهر تقرير مهاراتك.</p>}
              </div>
              {a.repeatedErrors.length > 0 && (
                <p className="mt-3 font-bold">أخطاء متكررة في امتحاناتك: {a.repeatedErrors.map((e) => `${e.skillAr} (${e.count})`).join("، ")}.</p>
              )}
            </section>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className={cardCls}>
              <h2 className="flex items-center gap-2 font-black"><CalendarDays size={19} /> تقويمك التعليمي</h2>
              <div className="mt-3 grid max-h-96 gap-1.5 overflow-y-auto pe-1">
                {a.calendar.slice(0, 80).map((ev, i) => (
                  <p key={i} className={`flex items-center gap-3 rounded-xl px-3 py-2 font-bold ${ev.kind.startsWith("exam") || ev.kind === "prep" ? "bg-[var(--chalk)]/18" : "bg-[var(--bg)]"}`}>
                    <span className="shrink-0 text-sm text-[var(--dim)]">{ev.date}</span>
                    <span>{ev.title}</span>
                  </p>
                ))}
                {a.calendar.length === 0 && <p className="text-[var(--dim)]">يظهر تقويمك بعد تفعيل اشتراك المستوى وبدء خطتك الأكاديمية.</p>}
              </div>
            </section>

            <section className={cardCls}>
              <h2 className="font-black">شهاداتك ونتائجك السابقة</h2>
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                شهاداتك كاملة في «شهاداتي | My Certificates» داخل حسابك؛ وهنا
                عرضها وتحميلها PDF مباشرة.
              </p>
              {certError && <p className={warnCls} role="alert">{certError}</p>}
              {certDone && <p className={successCls}><Check size={17} /> {certDone}</p>}
              <div className="mt-3 grid gap-2">
                {platform.certificates.map((c) => (
                  <div key={c.id} className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5">
                    <p className="flex flex-wrap items-center gap-2 font-black">
                      <Award className="text-[var(--chalk)]" size={19} />
                      {c.kind === "academy" ? "شهادة إكمال الأكاديمية بالكامل" : "شهادة إكمال مستوى"} — {c.levelAr}
                      {certStatusBadge(c.status)}
                    </p>
                    <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                      {c.academyAr} · {c.courseAr} · الإكمال {fmtDate(c.completedAt)} ·
                      الإصدار {fmtDate(c.issuedAt)} · الرقم{" "}
                      <span className="en font-mono" dir="ltr">{c.code}</span>
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button type="button" className={btnGhost}
                        onClick={() => setCertViewId(c.id)}>
                        عرض الشهادة
                      </button>
                      <button type="button" className={btnPrimary}
                        disabled={certBusyId === c.id || c.status !== "valid"}
                        onClick={() => {
                          setCertBusyId(c.id); setCertError(""); setCertDone("");
                          downloadCertificatePdf(token, c.id)
                            .then((code) => setCertDone(`نُزّلت شهادتك ${code} بصيغة PDF (A4 أفقي).`))
                            .catch((e: unknown) => setCertError(
                              e instanceof Error ? e.message : String(e)))
                            .finally(() => setCertBusyId(null));
                        }}>
                        <Download size={16} />
                        {certBusyId === c.id ? "جارٍ إنشاء PDF…" : "تحميل الشهادة PDF"}
                      </button>
                    </div>
                  </div>
                ))}
                {platform.certificates.length === 0 && (
                  <p className="text-[var(--dim)]">
                    لم تحصل على أي شهادة حتى الآن. أكمل أحد المستويات المؤهلة
                    (دروس وواجبات وامتحان نهائي) وستصدر شهادتك آليًا وتظهر هنا
                    وفي «شهاداتي»، وكوبون خصم المستوى التالي في المكافآت والإحالات.
                  </p>
                )}
              </div>
              {certViewId && (
                <CertificateViewer token={token} certificateId={certViewId}
                  onClose={() => setCertViewId(null)} />
              )}
              <div className="mt-4 grid gap-3">
                {a.examReports.map((r) => <ExamReportCard key={r.id} report={r} />)}
                {a.examReports.length === 0 && <p className="text-[var(--dim)]">لا تقارير امتحان نهائي بعد.</p>}
              </div>
            </section>
          </div>
        </>
      )}
      <ErrorNote error={q.error} />
    </div>
  );
}

function ExamReportCard({ report }: { report: Academic["examReports"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
      <p className="flex flex-wrap items-center gap-2 font-black">
        {report.passed ? <Trophy size={18} className="text-[var(--chalk)]" /> : <ClipboardList size={18} className="text-[var(--coral)]" />}
        امتحان {levelName(report.level)} النهائي — {report.totalScore ?? "—"}/100 · {report.passed ? "ناجح" : report.status === "under_review" ? "قيد المراجعة" : "لم ينجح"}
        <span className="text-sm font-bold text-[var(--dim)]">{report.submittedAt ? fmtDate(report.submittedAt) : ""} · {report.attemptType === "supplementary" ? "ملحق" : "محاولة أساسية"}</span>
      </p>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {Object.entries(report.sectionScores).map(([k, v]) => (
          <p key={k} className="flex justify-between rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 font-bold">
            <span>{sectionAr[k] ?? k}</span><span>{v === null ? "قيد المراجعة" : `${v}/100`}</span>
          </p>
        ))}
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${btnGhost} mt-3`}>
        {open ? "إخفاء التقرير المفصّل" : "التقرير المفصّل: قوة وضعف وأخطاء وتوصيات"}
      </button>
      {open && (
        <div className="mt-3 grid gap-2 leading-relaxed">
          {report.report.strengths.length > 0 && <p><b>مهارات قوية:</b> {report.report.strengths.join("، ")}</p>}
          {report.report.weaknesses.length > 0 && <p><b>مهارات ضعيفة:</b> {report.report.weaknesses.join("، ")}</p>}
          {report.report.recommendations.map((r) => <p key={r}>• {r}</p>)}
          {report.report.errors.length > 0 && (
            <div className="grid gap-1.5">
              <p className="font-black">أخطاؤك وتصحيحاتها:</p>
              {report.report.errors.slice(0, 12).map((e, i) => (
                <p key={i} className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-2.5">
                  {e.q}<br />إجابتك: <b className="text-[var(--coral)]">{e.picked}</b> — الصحيحة: <b className="text-[var(--good)]">{e.correct}</b>. {e.explain}
                </p>
              ))}
            </div>
          )}
          {report.report.basis && <p className="text-sm text-[var(--dim)]">{report.report.basis}</p>}
        </div>
      )}
    </article>
  );
}

/* ================= الامتحان النهائي الرسمي والملحق ================= */
export function FinalExamPanel(props: PlatformProps & { level: PurchasableLevelId }) {
  const { platform, token, level } = props;
  const qc = useQueryClient();
  const q = useAcademic(token, level);
  const a = q.data;
  const enr = a?.enrollment;
  const req = a?.requirements;
  const [exam, setExam] = useState<ExamStart | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [writing, setWriting] = useState("");
  const [transcript, setTranscript] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse<typeof api, "submitFinalExam"> | null>(null);
  const [suppRef, setSuppRef] = useState("");
  const [suppFile, setSuppFile] = useState<{ name: string; base64: string; mime: string } | null>(null);
  const [suppMsg, setSuppMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    if (!exam) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [exam]);

  const startMut = useMutation({
    mutationFn: () => api.startFinalExam({ token, level }),
    onSuccess: (r) => { setExam(r); setAnswers({}); setWriting(""); setTranscript(""); setResult(null); },
  });
  const submitMut = useMutation({
    mutationFn: () => api.submitFinalExam({
      token, sessionId: exam?.sessionId ?? "", answers,
      writingText: writing, speakingTranscript: transcript,
    }),
    onSuccess: (r) => { setResult(r); setExam(null); void qc.invalidateQueries(); },
  });
  const suppMut = useMutation({
    mutationFn: () => api.requestSupplementary({
      token, level, reference: suppRef,
      receiptName: suppFile?.name ?? "", receiptBase64: suppFile?.base64 ?? "",
      receiptMime: suppFile?.mime ?? "", methodId: "",
    }),
    onSuccess: (r) => { setSuppMsg(r.message); void qc.invalidateQueries(); },
  });

  const fee = platform.academicPolicy.supplementaryFeeSdg;
  const totalQ = exam?.sections.reduce((s, sec) => s + sec.questions.length, 0) ?? 0;
  const answeredQ = exam?.sections.flatMap((s) => s.questions).filter((x) => answers[x.id] !== undefined).length ?? 0;
  const remainSec = exam ? Math.max(0, Math.floor((new Date(exam.deadlineAt).getTime() - nowMs) / 1000)) : 0;

  return (
    <section className={`${cardCls} mt-4 border-2 !border-[var(--board)]`} aria-label="الامتحان النهائي الشامل">
      <h2 className="text-lg font-black">الامتحان النهائي الشامل — {levelName(level)} <span className="en text-[var(--dim)]">6 Sections</span></h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        ستة أقسام: القواعد، القراءة، الاستماع، الكتابة، المحادثة، المفردات والنطق — بصعوبة مناسبة للمستوى،
        وتصحيح على الخادم (لا تُرسل الدرجة من المتصفح). المحاولة الأولى مشمولة في رسوم المستوى.
        يُشترط إكمال كل الدروس واعتماد كل الواجبات وانتهاء فترة الاستعداد ({platform.academicPolicy.prepDays} أيام) وبلوغ متوسط التقييمات المرحلية {platform.academicPolicy.stageAssessmentMark}%.
        النجاح بدرجة {platform.configs.find((c) => c.level === level)?.passMark ?? 70}% وحد أدنى {platform.academicPolicy.sectionMinimum}% في كل قسم.
      </p>
      {q.isPending ? <p className="mt-3 text-[var(--dim)]">جارٍ التحقق من أهليتك للامتحان…</p> : a && (
        <div className="mt-3 grid gap-2">
          <p className="font-bold">
            دروس مكتملة {req?.completedLessons ?? 0}/{req?.totalLessons ?? 0} · واجبات معتمدة {req?.homeworkApproved ?? 0}/{req?.totalLessons ?? 0}
            {" "}· متوسط مرحلي {req?.stageAvg ?? 0}% · الحالة: <b>{enr ? enrollStatusAr[enr.status] ?? enr.status : "لم تبدأ خطة المستوى"}</b>
            {enr?.examOpensAt && enr.status === "prep" ? ` · يفتح الامتحان ${fmtDate(enr.examOpensAt)}` : ""}
            {enr?.examDeadlineAt && enr.status === "exam_open" ? ` · آخر موعد ${fmtDate(enr.examDeadlineAt)}` : ""}
            {enr ? ` · محاولات سابقة ${enr.examAttempts}` : ""}
          </p>
          {req?.passedFinal && (
            <p className="rounded-2xl bg-[var(--good)]/12 p-3 font-black text-[var(--good)]">
              اجتزت امتحان {levelName(level)} النهائي. شهادتك وكوبونك في لوحتك الأكاديمية، ويمكنك الاشتراك في المستوى التالي من صفحة الرسوم.
            </p>
          )}
          {(enr?.status === "missed" || enr?.status === "failed") && !exam && (
            <div className="rounded-2xl border border-[var(--chalk)] bg-[var(--chalk)]/12 p-4">
              <p className="font-black">
                {enr.status === "missed"
                  ? "فاتك موعد الامتحان النهائي (Missed) — يمكنك طلب امتحان ملحق."
                  : "لم تجتز المحاولة السابقة (Failed) — راجع تقريرك والدروس العلاجية ثم اطلب إعادة/ملحقًا."}
              </p>
              <p className="mt-1 leading-relaxed">
                {fee === null
                  ? "رسوم الامتحان الملحق لم تحددها الإدارة بعد؛ أرسل الطلب وسيصلها في غرفة الإدارة الخاصة لتحدد الرسوم أو تعفيك."
                  : fee === 0
                    ? "الامتحان الملحق دون رسوم وفق سياسة الإدارة الحالية."
                    : `رسوم الامتحان الملحق ${fmtMoney(fee, "SDG")}. ادفع بوسيلة من صفحة الرسوم ثم أرفق صورة الإشعار واكتب رقم العملية — آخر 4 أرقام من الرقم المرجعي؛ يفتح الامتحان بعد اعتماد الإدارة. الإعفاء ممكن عند عطل مثبت أو استثناء إداري.`}
              </p>
              {fee !== null && fee > 0 && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label><span className={labelCls}>رقم العملية — آخر 4 أرقام من الرقم المرجعي *</span>
                    <input {...FIELDS.requestSupplementary.reference} value={suppRef}
                      inputMode="numeric" autoComplete="off" dir="ltr"
                      aria-label="رقم العملية، آخر 4 أرقام من الرقم المرجعي"
                      onChange={(e) => setSuppRef(cleanAmountInput(e.target.value).slice(0, 4))}
                      placeholder="6789" className={`${inputCls} en text-center text-xl font-black tracking-[.4em]`} /></label>
                  <label><span className={labelCls}>إرفاق الإشعار — صورة إثبات التحويل *</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" className={inputCls}
                      aria-label="إرفاق صورة الإشعار" 
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void fileToPayload(f).then(setSuppFile);
                      }} /></label>
                </div>
              )}
              <button type="button" disabled={suppMut.isPending} onClick={() => suppMut.mutate()} className={`${btnPrimary} mt-3`}>
                {suppMut.isPending ? "جارٍ الإرسال…" : "طلب الامتحان الملحق"}
              </button>
              {suppMsg && <p className="mt-2 font-black text-[var(--good)]">{suppMsg}</p>}
              <ErrorNote error={suppMut.error} />
            </div>
          )}
        </div>
      )}

      {!exam && !result && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={startMut.isPending} onClick={() => startMut.mutate()} className={btnPrimary}>
            {startMut.isPending ? "جارٍ فتح الامتحان…" : `ابدأ الامتحان النهائي الرسمي (${platform.academicPolicy.examMinutes} دقيقة)`}
          </button>
          <button type="button" onClick={() => props.go("academic")} className={btnGhost}>لوحتي الأكاديمية وتقاريري</button>
        </div>
      )}
      <ErrorNote error={startMut.error} />

      {exam && (
        <div className="mt-5">
          <p className="sticky top-16 z-10 rounded-2xl bg-[var(--board)] px-4 py-2.5 font-black text-[#fdf6df]" aria-live="polite">
            الوقت المتبقي لجلسة الامتحان: {Math.floor(remainSec / 60)}:{String(remainSec % 60).padStart(2, "0")}
            {" "}· أجبت عن {answeredQ}/{totalQ} سؤالًا موضوعيًا
          </p>
          {exam.sections.filter((sec) => sec.id !== "vocab_pronunciation").map((sec, si) => (
            <div key={sec.id} className="mt-6">
              <h3 className="text-lg font-black">القسم {si + 1}: {sec.titleAr} <span className="en text-[var(--dim)]">{sec.titleEn}</span></h3>
              <div className="mt-3 grid gap-4">
                {sec.questions.map((x, qi) => (
                  <fieldset key={x.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                    <legend className="px-1 text-sm font-black text-[var(--good)]">سؤال {qi + 1}</legend>
                    <p className="font-bold leading-relaxed">{x.q}</p>
                    {x.speakText && (
                      <button type="button" onClick={() => speak(x.speakText!)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--chalk)] px-4 py-1.5 text-sm font-black text-[#241a02] active:scale-95 transition">
                        <Volume2 size={15} /> استمع
                      </button>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {x.options.map((opt, oi) => (
                        <button key={oi} type="button" aria-pressed={answers[x.id] === oi}
                          onClick={() => setAnswers((prev) => ({ ...prev, [x.id]: oi }))}
                          className={`rounded-2xl border-2 px-4 py-2.5 text-start font-bold transition active:scale-[.99] ${answers[x.id] === oi ? "border-[var(--good)] bg-[var(--good)]/12" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                          {opt}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          ))}
          <div className="mt-6">
            <h3 className="text-lg font-black">القسم 4: الكتابة <span className="en text-[var(--dim)]">Writing</span></h3>
            <p className="en mt-1 font-bold leading-relaxed" dir="ltr">{exam.writingPrompt}</p>
            <label className="mt-3 block"><span className={labelCls}>نص الكتابة بالإنجليزية (إلزامي)</span>
              <textarea value={writing} onChange={(e) => setWriting(e.target.value)} rows={8} {...FIELDS.submitFinalExam.writingText}
                placeholder="Write your exam text here…" dir="ltr" className={`${inputCls} en`} /></label>
          </div>
          <div className="mt-6">
            <h3 className="text-lg font-black">القسم 5: المحادثة <span className="en text-[var(--dim)]">Speaking</span></h3>
            <p className="en mt-1 font-bold leading-relaxed" dir="ltr">{exam.speakingPrompt}</p>
            <div className="mt-3">
              <VoiceRecorder target={exam.speakingPrompt}
                onTranscript={(t) => setTranscript((prev) => (prev ? `${prev} ${t}` : t))} />
            </div>
            <label className="mt-3 block"><span className={labelCls}>النص الذي سمعه المتصفح منك (إلزامي، يمكن تعديله)</span>
              <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={4} {...FIELDS.submitFinalExam.speakingTranscript}
                placeholder="Your spoken words will appear here…" dir="ltr" className={`${inputCls} en`} /></label>
            <p className="mt-1 text-sm text-[var(--dim)]">تُقيّم المحادثة من النص المسموع؛ النطق الصوتي نفسه لا يُحلَّل ولا تُمنح له درجة وهمية.</p>
          </div>
          {exam.sections.filter((sec) => sec.id === "vocab_pronunciation").map((sec) => (
            <div key={sec.id} className="mt-6">
              <h3 className="text-lg font-black">القسم 6: {sec.titleAr} <span className="en text-[var(--dim)]">{sec.titleEn}</span></h3>
              <div className="mt-3 grid gap-4">
                {sec.questions.map((x, qi) => (
                  <fieldset key={x.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                    <legend className="px-1 text-sm font-black text-[var(--good)]">سؤال {qi + 1}</legend>
                    <p className="font-bold leading-relaxed">{x.q}</p>
                    {x.speakText && (
                      <button type="button" onClick={() => speak(x.speakText!)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--chalk)] px-4 py-1.5 text-sm font-black text-[#241a02] active:scale-95 transition">
                        <Volume2 size={15} /> استمع
                      </button>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {x.options.map((opt, oi) => (
                        <button key={oi} type="button" aria-pressed={answers[x.id] === oi}
                          onClick={() => setAnswers((prev) => ({ ...prev, [x.id]: oi }))}
                          className={`rounded-2xl border-2 px-4 py-2.5 text-start font-bold transition active:scale-[.99] ${answers[x.id] === oi ? "border-[var(--good)] bg-[var(--good)]/12" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                          {opt}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          ))}
          {localError && <p className="mt-3 rounded-2xl bg-[var(--coral)]/12 p-3 font-bold text-[var(--coral)]" role="alert">{localError}</p>}
          <ErrorNote error={submitMut.error} />
          <button type="button" disabled={submitMut.isPending}
            onClick={() => {
              setLocalError(null);
              if (answeredQ < totalQ) { setLocalError(`أجب عن كل الأسئلة الموضوعية أولًا (${answeredQ}/${totalQ}).`); return; }
              if (writing.trim().length < (level === "KIDS" ? 20 : 80)) { setLocalError("قسم الكتابة إلزامي: اكتب نصًا أطول قبل التسليم."); return; }
              if (transcript.trim().length < 15) { setLocalError("قسم المحادثة إلزامي: سجّل صوتك حتى يظهر النص المسموع."); return; }
              submitMut.mutate();
            }}
            className={`${btnPrimary} mt-5`}>
            {submitMut.isPending ? "جارٍ التصحيح وإصدار التقرير…" : "سلّم الامتحان النهائي"}
          </button>
        </div>
      )}

      {result && (
        <div className="slide-in mt-5 rounded-3xl border-2 border-[var(--good)] bg-[var(--good)]/8 p-5" aria-live="polite">
          <p className="flex items-center gap-2 text-lg font-black">
            {result.passed ? <Trophy className="text-[var(--chalk)]" /> : <ClipboardList className="text-[var(--coral)]" />}
            {result.totalScore !== null ? `نتيجتك ${result.totalScore}/100 — ${result.passed ? "ناجح" : "لم تنجح"}` : "امتحانك قيد المراجعة البشرية"}
          </p>
          <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {Object.entries(result.sectionScores).map(([k, v]) => (
              <p key={k} className="flex justify-between rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 font-bold">
                <span>{sectionAr[k] ?? k}</span><span>{v === null ? "قيد المراجعة" : `${v}/100`}</span>
              </p>
            ))}
          </div>
          <p className="mt-3 whitespace-pre-wrap leading-relaxed">{result.feedback}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => props.go("academic")} className={btnPrimary}>تقريري المفصّل وشهادتي وخصمي</button>
            {result.passed && (
              <span className="inline-flex items-center font-bold text-[var(--dim)]">
                إن استوفيت كل شروط الشهادة صدرت آليًا في «شهاداتي»؛ وإن تبقّى شرط
                ستجده موضحًا هناك بالضبط.
              </span>
            )}
            {result.passed && <button type="button" onClick={() => props.go("fees")} className={btnGhost}>الاشتراك في المستوى التالي</button>}
          </div>
        </div>
      )}
    </section>
  );
}

/* ================= غرفة الإدارة الخاصة ================= */
const roomCatAr: Record<string, string> = {
  all: "الكل", urgent: "عاجل", financial: "مالي", academic: "أكاديمي",
  admin: "إداري", technical: "تقني", info: "معلومات عامة",
};

export function AdminRoomPage(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const [category, setCategory] = useState<"all" | "urgent" | "financial" | "academic" | "admin" | "technical" | "info">("all");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState({ title: "", body: "", category: "info" as Room["messages"][number]["category"] });
  const [reply, setReply] = useState("");
  const [roomMsg, setRoomMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ label: string; run: () => void } | null>(null);
  const [settingsForm, setSettingsForm] = useState<Room["settings"] | null>(null);
  const prevUnread = useRef<number | null>(null);

  const roomQ = useQuery({
    queryKey: ["admin-room", category, onlyUnread, search],
    queryFn: () => api.adminRoomList({ category, onlyUnread, search }),
    refetchInterval: (settingsForm?.refreshSeconds ?? 20) * 1000,
    enabled: platform.isOwner,
  });
  const room = roomQ.data;
  const settings = settingsForm ?? room?.settings;
  useEffect(() => {
    if (!room) return;
    if (prevUnread.current !== null && room.unread > prevUnread.current && room.settings.sound) {
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          const osc = ctx.createOscillator();
          osc.frequency.value = 880;
          osc.connect(ctx.destination);
          osc.start(); osc.stop(ctx.currentTime + 0.18);
        }
      } catch { /* الصوت اختياري */ }
    }
    prevUnread.current = room.unread;
  }, [room]);

  const invalidate = () => { void qc.invalidateQueries(); };
  const markMut = useMutation({
    mutationFn: (a: { messageId: string; all: boolean; isRead: boolean }) => api.adminRoomMark(a),
    onSuccess: invalidate,
  });
  const noteMut = useMutation({
    mutationFn: (a: { title: string; body: string; category: "urgent" | "financial" | "academic" | "admin" | "technical" | "info"; parentId: string; relatedUserId: string; relatedLevel: string }) =>
      api.adminRoomNote(a),
    onSuccess: () => { setNote({ title: "", body: "", category: "info" }); setReply(""); invalidate(); },
  });
  const settingsMut = useMutation({
    mutationFn: () => api.adminRoomSettings({
      categories: (settings?.categories ?? ["urgent"]) as ("urgent" | "financial" | "academic" | "admin" | "technical" | "info")[],
      sound: settings?.sound ?? false,
      retentionDays: settings?.retentionDays ?? 365,
      refreshSeconds: settings?.refreshSeconds ?? 20,
    }),
    onSuccess: invalidate,
  });
  const purgeMut = useMutation({
    mutationFn: () => api.adminRoomPurge({ olderThanDays: settings?.retentionDays ?? 365 }),
    onSuccess: invalidate,
  });
  const reviewPayMut = useMutation({
    mutationFn: (a: { paymentId: string; decision: "approved" | "rejected" }) =>
      api.adminReviewPayment({ ...a, note: "", durationDays: null }),
    onSuccess: invalidate,
  });
  const subMut = useMutation({
    mutationFn: (a: { subscriptionId: string; action: "extend30" | "suspend" | "reactivate" }) =>
      api.adminSetSubscription(a),
    onSuccess: invalidate,
  });
  const examDecisionMut = useMutation({
    mutationFn: (a: { userId: string; level: LevelId; decision: "waive_supplementary" | "extend_deadline" }) =>
      api.adminExamDecision({ ...a, level: toPurchasable(a.level), days: 7, sessionId: "", writingScore: null, speakingScore: null }),
    onSuccess: invalidate,
  });

  if (!platform.isOwner) {
    return (
      <div className="pt-5"><div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <ShieldCheck size={40} className="mx-auto text-[var(--coral)]" />
        <h1 className="mt-3 text-xl font-black">غرفة الإدارة الخاصة للمالك فقط</h1>
        <p className="mt-1 text-[var(--dim)]">لا يستطيع الطلاب ولا المعلمون دخولها أو قراءة محتوياتها؛ تُفرض الصلاحية على الخادم.</p>
      </div></div>
    );
  }
  const selected = room?.messages.find((m) => m.id === selectedId) ?? room?.messages[0] ?? null;
  const selectedPayment = selected?.relatedPaymentId
    ? platform.payments.find((p) => p.id === selected.relatedPaymentId) : undefined;
  const selectedSubs = selected?.relatedUserId
    ? platform.subscriptions.filter((s) => s.userId === selected.relatedUserId) : [];
  const exportRoom = (kind: "json" | "csv") => {
    const msgs = room?.messages ?? [];
    const content = kind === "json"
      ? JSON.stringify(msgs, null, 2)
      : ["createdAt,category,title,body,relatedUserName,relatedLevel,isRead",
          ...msgs.map((m) => [m.createdAt, m.category, m.title, m.body, m.relatedUserName, m.relatedLevel, m.isRead]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([content], { type: kind === "json" ? "application/json" : "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `admin-room.${kind}`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pt-5">
      <h1 className="flex flex-wrap items-center gap-3 text-2xl font-black">
        <ShieldCheck className="text-[var(--good)]" /> غرفة الإدارة الخاصة
        <span className="en text-lg text-[var(--dim)]">Admin Private Room</span>
        {(room?.unread ?? platform.adminRoomUnread) > 0 && (
          <span className="rounded-full bg-[var(--coral)] px-3 py-1 text-sm font-black text-white">
            {room?.unread ?? platform.adminRoomUnread} غير مقروء
          </span>
        )}
      </h1>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        كل إشعارات الإدارة تصل هنا داخل المنصة — لا واتساب لإشعارات الإدارة. تحديث شبه فوري كل {settings?.refreshSeconds ?? 20} ثانية،
        وسجل كامل محفوظ، وإجراءات سريعة بتأكيد صريح للعمليات الحساسة.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="تصنيفات الغرفة">
        {(Object.keys(roomCatAr) as (keyof typeof roomCatAr)[]).map((c) => (
          <button key={c} type="button" aria-pressed={category === c}
            onClick={() => setCategory(c as typeof category)}
            className={`rounded-full px-4 py-1.5 text-sm font-black transition active:scale-95 ${category === c ? "bg-[var(--board)] text-[#fdf6df]" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {roomCatAr[c]}{room?.counts[c] !== undefined ? ` (${room.counts[c]})` : ""}
          </button>
        ))}
        <label className="inline-flex items-center gap-2 font-bold">
          <input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} />
          غير المقروء فقط
        </label>
        <button type="button" disabled={markMut.isPending}
          onClick={() => markMut.mutate({ messageId: "", all: true, isRead: true })} className={btnGhost}>
          تعليم الكل مقروءًا
        </button>
        <button type="button" onClick={() => exportRoom("json")} className={btnGhost}>
          <Download size={16} /> تصدير JSON
        </button>
        <button type="button" onClick={() => exportRoom("csv")} className={btnGhost}>
          <Download size={16} /> تصدير CSV
        </button>
      </div>
      <label className="mt-3 block max-w-xl"><span className={labelCls}>بحث في سجل الغرفة</span>
        <span className="relative block">
          <Search size={17} className="absolute start-3 top-3.5 text-[var(--dim)]" />
          <input {...FIELDS.adminRoomList.search} value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="طالب، مستوى، دفع، امتحان…" className={`${inputCls} ps-10`} />
        </span></label>

      {roomQ.isPending ? <p className="mt-6 text-[var(--dim)]">جارٍ فتح غرفة الإدارة…</p> : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[380px_1fr]">
          <section className={cardCls} aria-label="رسائل غرفة الإدارة">
            <div className="grid max-h-[70vh] gap-2 overflow-y-auto pe-1">
              {(room?.messages ?? []).map((m) => (
                <button key={m.id} type="button" onClick={() => setSelectedId(m.id)}
                  aria-current={selected?.id === m.id ? "true" : undefined}
                  className={`rounded-2xl border p-3.5 text-start transition active:scale-[.99] ${selected?.id === m.id ? "border-[var(--good)] bg-[var(--good)]/10" : "border-[var(--border)] bg-[var(--bg)]"} ${m.isRead ? "" : "border-s-4 !border-s-[var(--coral)]"}`}>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-black text-white ${m.category === "urgent" ? "bg-[var(--coral)]" : m.category === "financial" ? "bg-[#b45309]" : m.category === "academic" ? "bg-[var(--good)]" : m.category === "technical" ? "bg-[#7c3aed]" : "bg-[var(--dim)]"}`}>
                      {roomCatAr[m.category] ?? m.category}
                    </span>
                    {!m.isRead && <span className="text-xs font-black text-[var(--coral)]">جديد</span>}
                    {m.isNote && <span className="text-xs font-black text-[var(--dim)]">ملاحظة/رد</span>}
                    <span className="text-xs text-[var(--dim)]">{m.createdAt.slice(0, 16).replace("T", " ")}</span>
                  </p>
                  <p className="mt-1 font-black leading-snug">{m.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-[var(--dim)]">{m.body}</p>
                </button>
              ))}
              {(room?.messages.length ?? 0) === 0 && (
                <p className="text-[var(--dim)]">لا رسائل في هذا التصنيف بعد. التسجيلات والمدفوعات والامتحانات والواجبات قيد المراجعة والأعطال ستصل هنا تلقائيًا.</p>
              )}
            </div>
          </section>

          <div className="grid content-start gap-4">
            {selected ? (
              <section className={cardCls} aria-label="تفاصيل الرسالة">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--board)] px-3 py-1 text-xs font-black text-[#fdf6df]">{roomCatAr[selected.category]}</span>
                  <span className="text-sm text-[var(--dim)]">{selected.createdAt.slice(0, 16).replace("T", " ")}</span>
                  {selected.relatedUserName && <span className="font-bold">الطالب: {selected.relatedUserName}</span>}
                  {selected.relatedLevel && <span className="font-bold">المستوى: {levelName(selected.relatedLevel)}</span>}
                </p>
                <h2 className="mt-2 text-lg font-black">{selected.title}</h2>
                <p className="mt-2 whitespace-pre-wrap leading-relaxed">{selected.body}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={markMut.isPending}
                    onClick={() => markMut.mutate({ messageId: selected.id, all: false, isRead: !selected.isRead })}
                    className={btnGhost}>
                    {selected.isRead ? "تعليم كغير مقروء" : "تعليم كمقروء"}
                  </button>
                  {selected.relatedUserId && (
                    <button type="button" onClick={() => props.go("admin")} className={btnGhost}>فتح حساب الطالب في الإدارة</button>
                  )}
                  {selected.relatedLevel && (
                    <button type="button" onClick={() => props.go("exams")} className={btnGhost}>نتائج وتقارير الامتحانات</button>
                  )}
                </div>

                {selectedPayment && (
                  <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                    <p className="font-black">طلب الدفع المرتبط</p>
                    <p className="mt-1 leading-relaxed">
                      {selectedPayment.userName} — {levelName(selectedPayment.level)} · {fmtMoney(selectedPayment.amount ?? selectedPayment.amountSdg, selectedPayment.currency)}
                      {" "}· {selectedPayment.methodName} · الحالة {selectedPayment.status}
                      {selectedPayment.reference ? ` · رقم العملية ${selectedPayment.reference}` : ""}
                      {selectedPayment.purpose === "supplementary" ? " · رسوم امتحان ملحق" : ""}
                    </p>
                    {selectedPayment.receiptUrl && (
                      <a href={selectedPayment.receiptUrl} target="_blank" rel="noreferrer" className="font-black text-[var(--good)] underline">عرض صورة الإيصال</a>
                    )}
                    {(["pending", "submitted", "under_review"].includes(selectedPayment.status)) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={reviewPayMut.isPending}
                          onClick={() => setConfirm({
                            label: `اعتماد دفع ${selectedPayment.userName} وتفعيل ${selectedPayment.purpose === "supplementary" ? "الامتحان الملحق" : "الاشتراك"}؟`,
                            run: () => reviewPayMut.mutate({ paymentId: selectedPayment.id, decision: "approved" }),
                          })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--good)] px-5 py-2 font-black text-white active:scale-95 transition disabled:opacity-50">
                          <Check size={16} /> اعتماد الدفع
                        </button>
                        <button type="button" disabled={reviewPayMut.isPending}
                          onClick={() => setConfirm({
                            label: `رفض دفع ${selectedPayment.userName}؟`,
                            run: () => reviewPayMut.mutate({ paymentId: selectedPayment.id, decision: "rejected" }),
                          })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-5 py-2 font-black text-white active:scale-95 transition disabled:opacity-50">
                          <X size={16} /> رفض الدفع
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {selectedSubs.length > 0 && (
                  <div className="mt-4 grid gap-2">
                    <p className="font-black">اشتراكات الطالب — إجراءات سريعة</p>
                    {selectedSubs.map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                        <span className="font-bold">{levelName(s.level)} · {s.effectiveStatus} · ينتهي {fmtDate(s.expiresAt)}</span>
                        <span className="ms-auto flex flex-wrap gap-1.5">
                          {([["extend30", "تمديد 30 يومًا"], ["reactivate", "تفعيل"], ["suspend", "تجميد"]] as const).map(([action, label]) => (
                            <button key={action} type="button" disabled={subMut.isPending}
                              onClick={() => setConfirm({
                                label: `${label} اشتراك ${s.userName} في ${levelName(s.level)}؟`,
                                run: () => subMut.mutate({ subscriptionId: s.id, action }),
                              })}
                              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm font-black active:scale-95 transition disabled:opacity-50">
                              {label}
                            </button>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {selected.relatedUserId && selected.relatedLevel && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" disabled={examDecisionMut.isPending}
                      onClick={() => setConfirm({
                        label: `إعفاء الطالب من رسوم ملحق ${selected.relatedLevel} وفتح الامتحان؟`,
                        run: () => examDecisionMut.mutate({ userId: selected.relatedUserId, level: selected.relatedLevel as LevelId, decision: "waive_supplementary" }),
                      })} className={btnGhost}>
                      إعفاء وفتح امتحان ملحق
                    </button>
                    <button type="button" disabled={examDecisionMut.isPending}
                      onClick={() => setConfirm({
                        label: `تمديد مهلة امتحان ${selected.relatedLevel} أسبوعًا؟`,
                        run: () => examDecisionMut.mutate({ userId: selected.relatedUserId, level: selected.relatedLevel as LevelId, decision: "extend_deadline" }),
                      })} className={btnGhost}>
                      تمديد مهلة الامتحان أسبوعًا
                    </button>
                  </div>
                )}

                <label className="mt-5 block"><span className={labelCls}>الرد على هذه الرسالة (يبقى في الغرفة الخاصة)</span>
                  <textarea {...FIELDS.adminRoomNote.body} value={reply} onChange={(e) => setReply(e.target.value)} rows={3}
                    className={inputCls} placeholder="اكتب ردك أو قرارك الإداري…" /></label>
                <button type="button" disabled={noteMut.isPending}
                  onClick={() => {
                    if (!reply.trim()) { setRoomMsg("اكتب الرد أولًا في المربع أعلاه، ثم اضغط حفظ الرد."); return; }
                    setRoomMsg(null);
                    noteMut.mutate({
                    title: `رد على: ${selected.title}`, body: reply,
                    category: selected.category as "urgent" | "financial" | "academic" | "admin" | "technical" | "info",
                    parentId: selected.id, relatedUserId: selected.relatedUserId,
                      relatedLevel: selected.relatedLevel,
                    });
                  }} className={`${btnPrimary} mt-3`}>
                  {noteMut.isPending ? "جارٍ الحفظ…" : "حفظ الرد في الغرفة"}
                </button>
                {roomMsg && <p className={warnCls} role="alert">⚠️ {roomMsg}</p>}
                {noteMut.isSuccess && !roomMsg && <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظ في غرفة الإدارة الخاصة.</p>}
                <ErrorNote error={reviewPayMut.error ?? subMut.error ?? examDecisionMut.error ?? noteMut.error} />
              </section>
            ) : (
              <section className={cardCls}><p className="text-[var(--dim)]">اختر رسالة لعرض تفاصيلها وإجراءاتها السريعة.</p></section>
            )}

            <section className={cardCls}>
              <h2 className="font-black">ملاحظة إدارية جديدة</h2>
              <div className="mt-3 grid gap-3">
                <label><span className={labelCls}>العنوان</span>
                  <input {...FIELDS.adminRoomNote.title} value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} className={inputCls} /></label>
                <label><span className={labelCls}>النص</span>
                  <textarea {...FIELDS.adminRoomNote.body} value={note.body} onChange={(e) => setNote({ ...note, body: e.target.value })} rows={3} className={inputCls} /></label>
                <label><span className={labelCls}>التصنيف</span>
                  <select value={note.category} onChange={(e) => setNote({ ...note, category: e.target.value })} className={inputCls}>
                    {(["urgent", "financial", "academic", "admin", "technical", "info"] as const).map((c) => (
                      <option key={c} value={c}>{roomCatAr[c]}</option>
                    ))}
                  </select></label>
                <button type="button" disabled={noteMut.isPending}
                  onClick={() => {
                    if (!note.title.trim()) { setRoomMsg("اكتب عنوان الملاحظة أولًا، ثم اضغط حفظ الملاحظة."); return; }
                    setRoomMsg(null);
                    noteMut.mutate({
                      title: note.title, body: note.body,
                      category: note.category as "urgent" | "financial" | "academic" | "admin" | "technical" | "info",
                      parentId: "", relatedUserId: "", relatedLevel: "",
                    });
                  }} className={btnPrimary}>
                  {noteMut.isPending ? "جارٍ الحفظ…" : "حفظ الملاحظة"}
                </button>
              </div>
            </section>

            {settings && (
              <section className={cardCls}>
                <h2 className="font-black">إعدادات الغرفة</h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                  التصنيفات العاجلة تصل دائمًا. البريد الإلكتروني يبقى احتياطيًا اختياريًا ولا يُفعَّل إلا بربط مزود حقيقي من معالج الإعداد.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  {(["financial", "academic", "admin", "technical", "info"] as const).map((c) => (
                    <label key={c} className="inline-flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={settings.categories.includes(c)}
                        onChange={(e) => setSettingsForm({
                          ...settings,
                          categories: e.target.checked
                            ? [...settings.categories, c]
                            : settings.categories.filter((x) => x !== c),
                        })} />
                      {roomCatAr[c]}
                    </label>
                  ))}
                  <label className="inline-flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={settings.sound}
                      onChange={(e) => setSettingsForm({ ...settings, sound: e.target.checked })} />
                    صوت تنبيه عند وصول رسالة
                  </label>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label><span className={labelCls}>مدة الاحتفاظ بالرسائل (أيام)</span>
                    <input {...FIELDS.adminRoomSettings.retentionDays} value={settings.retentionDays}
                      onChange={(e) => setSettingsForm({ ...settings, retentionDays: Number(e.target.value) || 365 })}
                      className={inputCls} /></label>
                  <label><span className={labelCls}>التحديث شبه الفوري كل (ثوانٍ)</span>
                    <input {...FIELDS.adminRoomSettings.refreshSeconds} value={settings.refreshSeconds}
                      onChange={(e) => setSettingsForm({ ...settings, refreshSeconds: Number(e.target.value) || 20 })}
                      className={inputCls} /></label>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={settingsMut.isPending} onClick={() => settingsMut.mutate()} className={btnPrimary}>
                    {settingsMut.isPending ? "جارٍ الحفظ…" : settingsMut.isSuccess ? "حُفظت الإعدادات" : "حفظ إعدادات الغرفة"}
                  </button>
                  <button type="button" disabled={purgeMut.isPending}
                    onClick={() => setConfirm({
                      label: `حذف الرسائل المقروءة الأقدم من ${settings.retentionDays} يومًا نهائيًا؟`,
                      run: () => purgeMut.mutate(),
                    })} className={btnGhost}>
                    تنظيف ما تجاوز مدة الاحتفاظ
                  </button>
                </div>
                {purgeMut.isSuccess && <p className="mt-2 font-black text-[var(--good)]">حُذفت {purgeMut.data.deleted} رسالة قديمة مقروءة.</p>}
                <ErrorNote error={settingsMut.error ?? purgeMut.error} />
              </section>
            )}
          </div>
        </div>
      )}
      <ErrorNote error={roomQ.error} />

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="تأكيد إجراء حساس">
          <div className="w-full max-w-md rounded-3xl bg-[var(--surface)] p-6 shadow-2xl">
            <p className="flex items-center gap-2 font-black"><Bell className="text-[var(--coral)]" /> تأكيد صريح مطلوب</p>
            <p className="mt-2 leading-relaxed">{confirm.label}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => { confirm.run(); setConfirm(null); }} className={btnPrimary}>نعم، نفّذ</button>
              <button type="button" onClick={() => setConfirm(null)} className={btnGhost}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= إدارة السياسات والواجبات والدروس والتسجيلات ================= */
export function PolicyAdmin(props: PlatformProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Platform["academicPolicy"] | null>(null);
  const policy = form ?? props.platform.academicPolicy;
  const set = (patch: Partial<Platform["academicPolicy"]>) => setForm({ ...policy, ...patch });
  const saveMut = useMutation({
    mutationFn: () => api.adminSavePolicy({ policy }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const [policyMsg, setPolicyMsg] = useState<string | null>(null);
  const num = (label: string, value: number, onChange: (v: number) => void, min: number, max: number) => (
    <label><span className={labelCls}>{label} <span className="font-bold text-[var(--dim)]">({min}–{max})</span></span>
      <input type="text" inputMode="numeric" dir="ltr" value={value} aria-label={label}
        onChange={(e) => {
          const cleaned = cleanAmountInput(e.target.value);
          onChange(cleaned === "" ? 0 : Number(cleaned));
        }} className={`${inputCls} text-start`} /></label>
  );
  const savePolicy = () => {
    const checks: [string, number, number, number][] = [
      ["حد اعتماد الواجب", policy.homeworkPassMark, 1, 100],
      ["دقائق الدراسة اليومية", policy.minutesPerDay, 15, 600],
      ["أيام فترة الاستعداد", policy.prepDays, 0, 30],
      ["مهلة دخول الامتحان", policy.examWindowDays, 1, 90],
      ["مدة جلسة الامتحان", policy.examMinutes, 10, 360],
      ["أقصى محاولات أساسية", policy.maxExamAttempts, 1, 10],
    ];
    for (const [label, v, min, max] of checks) {
      if (v < min || v > max) {
        setPolicyMsg(`«${label}» يجب أن يكون بين ${min} و${max} — القيمة الحالية ${v}. عدّلها ثم اضغط حفظ.`);
        return;
      }
    }
    setPolicyMsg(null);
    saveMut.mutate();
  };
  const check = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <label className="inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-bold">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#15803d]" /> {label}
    </label>
  );
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="font-black">السياسات الأكاديمية — تحكم كامل دون تعديل كود</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        بوابة الواجب وشروط فتح الدروس وإكمال المستوى وفترة الاستعداد والامتحان والملحق ورسومه والمحاولات والشهادات والمكافآت.
        نسبة نجاح الامتحان نفسها في تبويب «رسوم المستويات» لكل مستوى.
      </p>
      <h3 className="mt-5 font-black">الواجب الإلزامي وفتح الدروس</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {check("بوابة الواجب: لا يفتح الدرس التالي قبل اعتماد واجب السابق", policy.homeworkGating, (v) => set({ homeworkGating: v }))}
        {check("الكتابة إلزامية في الواجب", policy.homeworkRequireWriting, (v) => set({ homeworkRequireWriting: v }))}
        {check("المحادثة إلزامية في الواجب", policy.homeworkRequireSpeaking, (v) => set({ homeworkRequireSpeaking: v }))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {num("حد اعتماد الواجب /100", policy.homeworkPassMark, (v) => set({ homeworkPassMark: v }), 1, 100)}
        {num("دقائق الواجب لكل درس (للمدة الأكاديمية)", policy.homeworkMinutes, (v) => set({ homeworkMinutes: v }), 0, 180)}
        {num("دقائق الدراسة اليومية المفترضة", policy.minutesPerDay, (v) => set({ minutesPerDay: v }), 15, 600)}
        {num("حد متوسط التقييمات المرحلية %", policy.stageAssessmentMark, (v) => set({ stageAssessmentMark: v }), 0, 100)}
      </div>
      <h3 className="mt-5 font-black">الحد الأدنى المستقل لكل مهارة</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["grammar", "vocabulary", "reading", "listening", "writing", "speaking", "pronunciation"] as const).map((s) =>
          num(`${SKILL_AR[s]} /100`, policy.skillMinimums[s] ?? 60,
            (v) => set({ skillMinimums: { ...policy.skillMinimums, [s]: v } }), 0, 100))}
        {num("حد كل قسم في الامتحان النهائي /100", policy.sectionMinimum, (v) => set({ sectionMinimum: v }), 0, 100)}
      </div>
      <h3 className="mt-5 font-black">الاستعداد والامتحان النهائي وإعادته</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {num("أيام فترة الاستعداد قبل الامتحان", policy.prepDays, (v) => set({ prepDays: v }), 0, 30)}
        {num("مهلة دخول الامتحان (أيام)", policy.examWindowDays, (v) => set({ examWindowDays: v }), 1, 90)}
        {num("مدة جلسة الامتحان (دقائق)", policy.examMinutes, (v) => set({ examMinutes: v }), 10, 360)}
        {num("أقصى محاولات أساسية", policy.maxExamAttempts, (v) => set({ maxExamAttempts: v }), 1, 10)}
        {num("أيام الانتظار قبل إعادة الامتحان", policy.retakeCooldownDays, (v) => set({ retakeCooldownDays: v }), 0, 90)}
      </div>
      <h3 className="mt-5 font-black">الامتحان الملحق Supplementary</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label><span className={labelCls}>رسوم الملحق (جنيه) — فارغ = غير محددة</span>
          <input type="text" inputMode="numeric" dir="ltr"
            value={policy.supplementaryFeeSdg ?? ""}
            placeholder="غير محددة بعد" aria-label="رسوم الامتحان الملحق بالجنيه"
            onChange={(e) => {
              const cleaned = cleanAmountInput(e.target.value);
              set({ supplementaryFeeSdg: cleaned === "" ? null : Number(cleaned) });
            }}
            className={`${inputCls} text-start`} /></label>
        {num("صلاحية طلب/فتح الملحق (أيام)", policy.supplementaryValidityDays, (v) => set({ supplementaryValidityDays: v }), 1, 180)}
        {num("محاولات ملحق إضافية", policy.supplementaryMaxAttempts, (v) => set({ supplementaryMaxAttempts: v }), 0, 10)}
      </div>
      <h3 className="mt-5 font-black">الشهادات والمكافآت</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {check("إصدار شهادة عند اجتياز المستوى", policy.certificatesEnabled, (v) => set({ certificatesEnabled: v }))}
        {check("منح كوبون خصم المستوى التالي عند النجاح", policy.rewardsEnabled, (v) => set({ rewardsEnabled: v }))}
      </div>
      <p className="mt-2 text-sm text-[var(--dim)]">نسبة الخصم ومدته والمستويات المؤهلة والحد الأقصى والجمع بين العروض في تبويب «الأسعار والخصومات» من مكان واحد، منفصلة عن العروض العامة.</p>
      {policyMsg && <p className={warnCls} role="alert">⚠️ {policyMsg}</p>}
      {saveMut.isSuccess && !policyMsg && (
        <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت السياسات الأكاديمية وتُطبق الآن على الدروس والواجبات والامتحانات.</p>
      )}
      <div className="sticky bottom-[76px] z-20 mt-5 rounded-[20px] border-2 border-[var(--border)] bg-[var(--surface)]/97 p-3 shadow-[0_8px_28px_rgba(15,23,42,.16)] backdrop-blur lg:bottom-4">
        <button type="button" disabled={saveMut.isPending} onClick={savePolicy}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-8 py-3.5 text-lg font-black text-white shadow-[0_5px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,.28)] disabled:opacity-60 sm:w-auto">
          <Check size={21} strokeWidth={3} /> {saveMut.isPending ? "جارٍ حفظ السياسات…" : "حفظ السياسات الأكاديمية"}
        </button>
      </div>
      <ErrorNote error={saveMut.error} />
    </section>
  );
}

export function HomeworkQueueAdmin(props: PlatformProps) {
  const qc = useQueryClient();
  const q = useAcademic(props.token, props.platform.me?.level ?? "A1");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});
  const reviewMut = useMutation({
    mutationFn: (a: { homeworkId: string; decision: "approved" | "needs_improvement" }) =>
      api.reviewHomework({
        token: props.token, ...a,
        score: scores[a.homeworkId] ? Number(scores[a.homeworkId]) : null,
        feedback: feedbacks[a.homeworkId] ?? "",
      }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const queue = q.data?.homeworkQueue ?? [];
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="font-black">واجبات تحتاج مراجعة بشرية ({queue.length})</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">تصل هنا الواجبات التي تعذر تقييمها آليًا أو أرفق الطالب ملفًا. الاعتماد يفتح الدرس التالي فورًا ويُشعر الطالب.</p>
      {q.isPending ? <p className="mt-3 text-[var(--dim)]">جارٍ التحميل…</p> : queue.length === 0 ? (
        <p className="mt-3 text-[var(--dim)]">لا واجبات قيد المراجعة الآن.</p>
      ) : (
        <div className="mt-3 grid gap-3">
          {queue.map((h) => (
            <article key={h.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-black">{h.userName} — {h.lessonTitle} ({levelName(h.level)}) · {hwStatusAr[h.status] ?? h.status}
                {h.score !== null ? ` · درجة آلية جزئية ${h.score}/100` : ""}</p>
              {h.writingText && <p className="en mt-2 whitespace-pre-wrap rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3" dir="ltr">{h.writingText}</p>}
              {h.speakingTranscript && <p className="en mt-2 whitespace-pre-wrap rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3" dir="ltr">Speaking transcript: {h.speakingTranscript}</p>}
              {h.fileName && <p className="mt-2 font-bold">مرفق الطالب: {h.fileName}</p>}
              <div className="mt-3 grid gap-3 sm:grid-cols-[160px_1fr]">
                <label><span className={labelCls}>درجة المراجعة /100</span>
                  <input {...FIELDS.reviewHomework.score} value={scores[h.id] ?? ""}
                    onChange={(e) => setScores({ ...scores, [h.id]: e.target.value })} className={inputCls} /></label>
                <label><span className={labelCls}>ملاحظات للطالب</span>
                  <input {...FIELDS.reviewHomework.feedback} value={feedbacks[h.id] ?? ""}
                    onChange={(e) => setFeedbacks({ ...feedbacks, [h.id]: e.target.value })} className={inputCls} /></label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={reviewMut.isPending}
                  onClick={() => reviewMut.mutate({ homeworkId: h.id, decision: "approved" })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--good)] px-5 py-2 font-black text-white active:scale-95 transition disabled:opacity-50">
                  <Check size={16} /> اعتماد الواجب
                </button>
                <button type="button" disabled={reviewMut.isPending}
                  onClick={() => reviewMut.mutate({ homeworkId: h.id, decision: "needs_improvement" })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-5 py-2 font-black text-white active:scale-95 transition disabled:opacity-50">
                  <X size={16} /> إعادة للتحسين
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ErrorNote error={reviewMut.error ?? q.error} />
    </section>
  );
}

export function LessonControlAdmin(props: PlatformProps) {
  const qc = useQueryClient();
  const [level, setLevel] = useState<LevelId>("A1");
  const [edits, setEdits] = useState<Record<string, { minutes: string; titleAr: string; goal: string }>>({});
  const overrides = useMemo(
    () => new Map(props.platform.lessonOverrides.map((o) => [o.lessonId, o])),
    [props.platform.lessonOverrides],
  );
  const saveMut = useMutation({
    mutationFn: (a: { lessonId: string; enabled: boolean }) => {
      const lesson = LESSONS.find((l) => l.id === a.lessonId);
      const edit = edits[a.lessonId];
      return api.adminSaveLessonOverride({
        lessonId: a.lessonId, enabled: a.enabled,
        minutesOverride: edit?.minutes ? Number(edit.minutes) : null,
        titleArOverride: edit?.titleAr ?? "",
        goalOverride: edit?.goal ?? "",
      }).then((r) => { void lesson; return r; });
    },
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const lessons = LESSONS.filter((l) => l.level === level);
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="font-black">التحكم في الدروس: العدد والمدة والعنوان والهدف</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        تعطيل درس يخرجه من منهج الطلاب ومن حساب المدة الأكاديمية ومتطلبات الامتحان دون حذف أي تقدم سابق.
        محتوى الدرس الكامل (كلمات وقاعدة وحوار وقراءة) في المنهج المدمج؛ هنا تتحكم في ظهوره ومدته وعنوانه وهدفه.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="مستوى الدروس">
        {LEVELS.filter((lv) => lv.id !== "TASAHIL" && lv.id !== "DEEP").map((lv) => (
          <button key={lv.id} type="button" aria-pressed={level === lv.id} onClick={() => setLevel(lv.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition active:scale-95 ${level === lv.id ? "text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
            style={level === lv.id ? { background: lv.color } : undefined}>
            {levelName(lv.id)}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-2.5">
        {lessons.map((l) => {
          const ov = overrides.get(l.id);
          const enabled = ov ? ov.enabled : true;
          const edit = edits[l.id] ?? {
            minutes: ov?.minutesOverride ? String(ov.minutesOverride) : "",
            titleAr: ov?.titleArOverride ?? "", goal: ov?.goalOverride ?? "",
          };
          const setEdit = (patch: Partial<typeof edit>) => setEdits({ ...edits, [l.id]: { ...edit, ...patch } });
          return (
            <article key={l.id} className={`rounded-2xl border border-[var(--border)] p-4 ${enabled ? "bg-[var(--bg)]" : "bg-[var(--coral)]/8 opacity-80"}`}>
              <p className="flex flex-wrap items-center gap-2 font-black">
                <span className="flex-1">الوحدة {l.unit ?? 1} · {l.titleAr} <span className="en text-sm text-[var(--dim)]">{l.titleEn}</span></span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-black text-white ${enabled ? "bg-[var(--good)]" : "bg-[var(--coral)]"}`}>
                  {enabled ? "مفعّل" : "معطّل"}
                </span>
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label><span className={labelCls}>المدة (دقائق) — الأصل {l.minutes}</span>
                  <input {...FIELDS.adminSaveLessonOverride.minutesOverride} value={edit.minutes}
                    onChange={(e) => setEdit({ minutes: e.target.value })} className={inputCls} /></label>
                <label><span className={labelCls}>عنوان عربي بديل</span>
                  <input {...FIELDS.adminSaveLessonOverride.titleArOverride} value={edit.titleAr}
                    onChange={(e) => setEdit({ titleAr: e.target.value })} className={inputCls} /></label>
                <label><span className={labelCls}>هدف بديل</span>
                  <input {...FIELDS.adminSaveLessonOverride.goalOverride} value={edit.goal}
                    onChange={(e) => setEdit({ goal: e.target.value })} className={inputCls} /></label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={saveMut.isPending}
                  onClick={() => saveMut.mutate({ lessonId: l.id, enabled })} className={btnGhost}>
                  حفظ تعديلات الدرس
                </button>
                <button type="button" disabled={saveMut.isPending}
                  onClick={() => saveMut.mutate({ lessonId: l.id, enabled: !enabled })}
                  className={enabled
                    ? "inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-5 py-2.5 font-black text-white active:scale-95 transition disabled:opacity-50"
                    : "inline-flex items-center gap-1.5 rounded-full bg-[var(--good)] px-5 py-2.5 font-black text-white active:scale-95 transition disabled:opacity-50"}>
                  {enabled ? "تعطيل الدرس" : "تفعيل الدرس"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <ErrorNote error={saveMut.error} />
    </section>
  );
}

export function EnrollmentAdmin(props: PlatformProps) {
  const qc = useQueryClient();
  const students = props.platform.students.filter((s) => s.role === "student");
  const [userId, setUserId] = useState("");
  const [level, setLevel] = useState<PurchasableLevelId>("A1");
  const [confirm, setConfirm] = useState<{ label: string; run: () => void } | null>(null);
  const [reviewScores, setReviewScores] = useState({ writing: "", speaking: "" });
  const q = useQuery({
    queryKey: ["academic-admin", userId, level],
    queryFn: () => api.getAcademic({ level, userId }),
    enabled: Boolean(userId),
  });
  const a = q.data;
  const decisionMut = useMutation({
    mutationFn: (decision: "waive_supplementary" | "grant_supplementary" | "extend_deadline" | "waive_prep") =>
      api.adminExamDecision({ userId, level, decision, days: 7, sessionId: "", writingScore: null, speakingScore: null }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const finalizeMut = useMutation({
    mutationFn: (sessionId: string) => api.adminExamDecision({
      userId, level, decision: "finalize_review", days: 7, sessionId,
      writingScore: reviewScores.writing ? Number(reviewScores.writing) : null,
      speakingScore: reviewScores.speaking ? Number(reviewScores.speaking) : null,
    }),
    onSuccess: () => { void qc.invalidateQueries(); },
  });
  const underReview = a?.examReports.filter((r) => r.status === "under_review") ?? [];
  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="font-black">التسجيلات الأكاديمية والامتحانات: استثناءات ومراجعة</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">اختر طالبًا ومستوى لعرض خطته وحالته ومهاراته وتقاريره، ومنح ملحق معفى أو تمديد مهلة أو إلغاء الاستعداد أو اعتماد امتحان قيد المراجعة.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label><span className={labelCls}>الطالب</span>
          <select value={userId} onChange={(e) => setUserId(e.target.value)} className={inputCls}>
            <option value="">اختر طالبًا…</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.email}</option>)}
          </select></label>
        <label><span className={labelCls}>المستوى</span>
          <select value={level} onChange={(e) => setLevel(e.target.value as PurchasableLevelId)} className={inputCls}>
            {LEVELS.filter((lv) => lv.id !== "PREA1").map((lv) => <option key={lv.id} value={lv.id}>{levelName(lv.id)}</option>)}
          </select></label>
      </div>
      {userId && q.isPending && <p className="mt-3 text-[var(--dim)]">جارٍ تحميل ملف الطالب الأكاديمي…</p>}
      {userId && a && (
        <div className="mt-4 grid gap-3">
          <p className="font-bold leading-relaxed">
            الحالة: <b>{a.enrollment ? enrollStatusAr[a.enrollment.status] ?? a.enrollment.status : "لا خطة بعد"}</b>
            {" "}· دروس {a.requirements?.completedLessons ?? 0}/{a.requirements?.totalLessons ?? 0}
            {" "}· واجبات معتمدة {a.requirements?.homeworkApproved ?? 0}/{a.requirements?.totalLessons ?? 0}
            {" "}· متوسط مرحلي {a.requirements?.stageAvg ?? 0}%
            {a.enrollment?.expectedFinishAt ? ` · نهاية أكاديمية متوقعة ${fmtDate(a.enrollment.expectedFinishAt)}` : ""}
            {a.enrollment?.examDeadlineAt ? ` · مهلة الامتحان ${fmtDate(a.enrollment.examDeadlineAt)}` : ""}
            {a.enrollment ? ` · محاولات ${a.enrollment.examAttempts}` : ""}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {a.skills.map((s) => (
              <p key={s.skill} className="flex justify-between rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-1.5 font-bold">
                <span>{s.skillAr}{s.weak ? " (ضعيفة)" : s.mastered ? " (متقنة)" : ""}</span>
                <span>{s.avg === null ? "—" : `${s.avg}/100`} · حد {s.minimum}</span>
              </p>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {([
              ["waive_supplementary", "إعفاء وفتح امتحان ملحق"],
              ["extend_deadline", "تمديد مهلة الامتحان أسبوعًا"],
              ["waive_prep", "إلغاء فترة الاستعداد وفتح الامتحان"],
            ] as const).map(([decision, label]) => (
              <button key={decision} type="button" disabled={decisionMut.isPending}
                onClick={() => setConfirm({ label: `${label} لهذا الطالب في ${levelName(level)}؟`, run: () => decisionMut.mutate(decision) })}
                className={btnGhost}>
                {label}
              </button>
            ))}
          </div>
          {underReview.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[var(--chalk)] bg-[var(--chalk)]/12 p-4">
              <p className="font-black">امتحان {levelName(r.level)} قيد المراجعة البشرية — أدخل درجتي الكتابة والمحادثة لاعتماد النتيجة</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label><span className={labelCls}>درجة الكتابة /100</span>
                  <input {...FIELDS.adminExamDecision.writingScore} value={reviewScores.writing}
                    onChange={(e) => setReviewScores({ ...reviewScores, writing: e.target.value })} className={inputCls} /></label>
                <label><span className={labelCls}>درجة المحادثة /100</span>
                  <input {...FIELDS.adminExamDecision.speakingScore} value={reviewScores.speaking}
                    onChange={(e) => setReviewScores({ ...reviewScores, speaking: e.target.value })} className={inputCls} /></label>
              </div>
              <button type="button" disabled={finalizeMut.isPending}
                onClick={() => setConfirm({
                  label: "اعتماد نتيجة هذا الامتحان بالدرجات اليدوية المدخلة؟",
                  run: () => finalizeMut.mutate(r.id),
                })} className={`${btnPrimary} mt-3`}>
                اعتماد النتيجة بعد المراجعة
              </button>
            </div>
          ))}
          <div className="grid gap-3">
            {a.examReports.map((r) => <ExamReportCard key={r.id} report={r} />)}
          </div>
        </div>
      )}
      <ErrorNote error={decisionMut.error ?? finalizeMut.error ?? q.error} />
      {confirm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="تأكيد إجراء أكاديمي">
          <div className="w-full max-w-md rounded-3xl bg-[var(--surface)] p-6 shadow-2xl">
            <p className="flex items-center gap-2 font-black"><Sparkles className="text-[var(--coral)]" /> تأكيد صريح مطلوب</p>
            <p className="mt-2 leading-relaxed">{confirm.label}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => { confirm.run(); setConfirm(null); }} className={btnPrimary}>نعم، نفّذ</button>
              <button type="button" onClick={() => setConfirm(null)} className={btnGhost}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
