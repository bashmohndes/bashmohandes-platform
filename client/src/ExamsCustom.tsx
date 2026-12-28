/* امتحانات منشورة من بوابة الإدارة لطلاب المستوى المفعّل:
   الأسئلة بلا إجابات صحيحة، والتصحيح الموضوعي على الخادم،
   والمقالي يذهب لمراجعة إدارة الامتحانات. */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck2, Timer } from "lucide-react";
import { api, type ApiResponse } from "./api";
import { ErrorNote, btnGhost, btnPrimary, cardCls, inputCls, successCls, warnCls } from "./ui";
import { levelName } from "./shared";

type Started = ApiResponse<typeof api, "startCustomExam">;

export function CustomExamsPanel({ token }: { token?: string }) {
  const qc = useQueryClient();
  const listQ = useQuery({
    queryKey: ["my-custom-exams", token ?? ""],
    queryFn: () => api.getMyCustomExams({ token }),
    enabled: Boolean(token),
  });
  const [started, setStarted] = useState<Started | null>(null);
  const [answers, setAnswers] = useState<Record<string, { choice: number | null; text: string }>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const startMut = useMutation({
    mutationFn: (examId: string) => api.startCustomExam({ token, examId }),
    onSuccess: (r) => {
      setStarted(r); setAnswers({});
      setSecondsLeft(r.durationMinutes * 60);
    },
  });
  const submitMut = useMutation({
    mutationFn: () => api.submitCustomExam({
      token, attemptId: started!.attemptId,
      answers: started!.questions.map((q) => ({
        questionId: q.id,
        choice: answers[q.id]?.choice ?? null,
        text: answers[q.id]?.text ?? "",
      })),
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["my-custom-exams"] }); },
  });
  useEffect(() => {
    if (!started || submitMut.isSuccess) return;
    const timer = window.setInterval(() =>
      setSecondsLeft((x) => Math.max(0, x - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [started, submitMut.isSuccess]);

  const exams = listQ.data?.exams ?? [];
  if (!token || (listQ.data && exams.length === 0 && !started)) return null;
  return (
    <section className={`${cardCls} mt-4`} aria-label="امتحانات إضافية منشورة لمستواك">
      <h2 className="flex items-center gap-2 text-xl font-black">
        <FileCheck2 size={21} /> امتحانات منشورة لمستواك
      </h2>
      <ErrorNote error={listQ.error} />
      {!started && (
        <div className="mt-3 grid gap-3">
          {exams.map((exam) => {
            const used = exam.myAttempts.length;
            const last = exam.myAttempts[exam.myAttempts.length - 1];
            return (
              <article key={exam.id} className="rounded-2xl bg-[var(--bg)] p-4">
                <p className="font-black">{exam.titleAr}</p>
                <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                  {levelName(exam.level)} · {exam.questionsCount} سؤال · {exam.durationMinutes} دقيقة
                  · درجة النجاح {exam.passMark}% · محاولاتك {used}/{exam.maxAttempts}
                </p>
                {exam.description && (
                  <p className="mt-1 font-bold text-[var(--dim)]">{exam.description}</p>
                )}
                {last && (
                  <p className="mt-1 font-black">
                    آخر نتيجة: {last.score}/{last.totalPoints}
                    {last.status === "awaiting_review"
                      ? " · بانتظار مراجعة المقالي"
                      : last.passed ? " · ناجح 🎉" : " · غير ناجح"}
                  </p>
                )}
                <button type="button" disabled={startMut.isPending || used >= exam.maxAttempts}
                  onClick={() => startMut.mutate(exam.id)} className={`${btnPrimary} mt-3`}>
                  {used >= exam.maxAttempts ? "استنفدت المحاولات" : "بدء الامتحان"}
                </button>
              </article>
            );
          })}
          <ErrorNote error={startMut.error} />
        </div>
      )}
      {started && !submitMut.isSuccess && (
        <form noValidate className="mt-3 grid gap-4" onSubmit={(e) => {
          e.preventDefault(); submitMut.mutate();
        }}>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-lg font-black">{started.titleAr}</h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--amber-soft)] px-3.5 py-1.5 font-black">
              <Timer size={16} />
              {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
            </span>
          </div>
          {secondsLeft === 0 && (
            <p className={warnCls} role="alert">انتهى زمن الامتحان؛ سلّم الآن إن أمكن أو ابدأ محاولة جديدة.</p>
          )}
          {started.questions.map((q, i) => (
            <fieldset key={q.id} className="grid gap-2.5 rounded-2xl border border-[var(--border)] p-4">
              <legend className="px-2 font-black">
                سؤال {i + 1} · {q.points} درجة
              </legend>
              <p className="font-black leading-relaxed">{q.prompt}</p>
              {q.kind === "essay" ? (
                <textarea rows={4} value={answers[q.id]?.text ?? ""}
                  onChange={(e) => setAnswers({
                    ...answers, [q.id]: { choice: null, text: e.target.value },
                  })}
                  className={inputCls} aria-label={`إجابة السؤال ${i + 1}`} />
              ) : (
                q.options.map((option, oi) => (
                  <label key={oi}
                    className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl bg-[var(--bg)] px-4 py-2.5 font-bold">
                    <input type="radio" name={`q-${q.id}`}
                      checked={answers[q.id]?.choice === oi}
                      onChange={() => setAnswers({
                        ...answers, [q.id]: { choice: oi, text: "" },
                      })}
                      className="h-5 w-5 accent-emerald-600" />
                    {option}
                  </label>
                ))
              )}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={submitMut.isPending} className={btnPrimary}>
              {submitMut.isPending ? "جارٍ التصحيح…" : "تسليم الامتحان"}
            </button>
            <button type="button" className={btnGhost}
              onClick={() => setStarted(null)}>
              إلغاء المحاولة
            </button>
          </div>
          <ErrorNote error={submitMut.error} />
        </form>
      )}
      {submitMut.isSuccess && (
        <div className="mt-3 grid gap-3">
          <p className={successCls} role="status">{submitMut.data.noteAr}</p>
          <button type="button" className={`${btnGhost} justify-self-start`}
            onClick={() => { setStarted(null); submitMut.reset(); }}>
            رجوع لقائمة الامتحانات
          </button>
        </div>
      )}
    </section>
  );
}
