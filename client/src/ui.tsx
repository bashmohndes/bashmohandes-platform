import { useRef, useState } from "react";
import { Check, ChevronLeft, Mic, Play, Square, Trophy, Volume2, X } from "lucide-react";

export type Accent = "en-US" | "en-GB";
export const getAccent = (): Accent =>
  (typeof localStorage !== "undefined" && localStorage.getItem("bash-accent") === "en-GB") ? "en-GB" : "en-US";
export const setAccentPref = (a: Accent) => { try { localStorage.setItem("bash-accent", a); } catch { /* ignore */ } };

export function speak(text: string, opts?: { accent?: Accent; rate?: number }) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = opts?.accent ?? getAccent();
    u.rate = opts?.rate ?? 0.88;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang === u.lang) ?? voices.find((v) => v.lang.startsWith("en"));
    if (voice) u.voice = voice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch { /* الصوت غير متاح في هذا المتصفح */ }
}

export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function seededShuffle<T>(arr: T[], seed: string): T[] {
  const a = [...arr];
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    const tmp = a[i] as T; a[i] = a[j] as T; a[j] = tmp;
  }
  return a;
}

export function ListenBtn({ text, label, accent, slow }: { text: string; label?: string; accent?: Accent; slow?: boolean }) {
  return (
    <button type="button" onClick={() => speak(text, { accent, rate: slow ? 0.55 : 0.88 })}
      aria-label={label ?? `استمع إلى نطق ${text}`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-[var(--chalk)] px-4 py-2 text-sm font-black text-[#241a02] shadow-[0_3px_0_rgba(0,0,0,.25)] transition hover:brightness-105 active:translate-y-[2px] active:shadow-none">
      <Volume2 size={16} /> {slow ? "استمع ببطء" : "استمع"}
    </button>
  );
}

export function ProgressBar({ value, total, color }: { value: number; total: number; color?: string }) {
  const pct = total === 0 ? 0 : Math.round((value / total) * 100);
  return (
    <div className="h-3.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color ?? "var(--chalk)" }} />
    </div>
  );
}

export interface QuizQ { q: string; options: string[]; answer: number; speakText?: string; explain?: string; type?: string }
export interface QuizAnswer { q: string; type: string; picked: string; correct: string; isCorrect: boolean }

export function QuizRunner(props: {
  questions: QuizQ[]; title: string; seconds?: number;
  // وضع التصحيح على الخادم: لا تُكشف الإجابات في المتصفح (تحديد المستوى)
  serverGraded?: boolean;
  onDone: (score: number, total: number, answers?: QuizAnswer[], picks?: number[]) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [picks, setPicks] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const [left, setLeft] = useState(props.seconds ?? 0);
  const timerRef = useRef<number | null>(null);
  const q = props.questions[idx];

  const finish = (finalScore: number) => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setFinished(true);
    props.onDone(finalScore, props.questions.length, answers, picks);
  };
  const startTimer = () => {
    if (!props.seconds || timerRef.current) return;
    timerRef.current = window.setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  if (finished && props.serverGraded) {
    return (
      <div className="slide-in rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
        <Trophy size={44} className="mx-auto text-[var(--chalk)]" />
        <p className="mt-3 text-2xl font-black">أُرسلت إجاباتك للتصحيح على الخادم</p>
        <p className="mt-1 text-[var(--dim)]">نتيجتك ومستواك المقترح يظهران أسفل الاختبار فور وصول التصحيح.</p>
      </div>
    );
  }
  if (finished) {
    const pct = Math.round((score / props.questions.length) * 100);
    return (
      <div className="slide-in rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
        <Trophy size={44} className="mx-auto text-[var(--chalk)]" />
        <p className="mt-3 text-2xl font-black">نتيجتك: {score} من {props.questions.length} ({pct}%)</p>
        <p className="mt-1 text-[var(--dim)]">
          {pct === 100 ? "ممتاز! علامة كاملة." : pct >= 70 ? "ناجح! أحسنت." : pct >= 50 ? "قريب — راجع أخطاءك وحاول مرة أخرى." : "راجع الدروس ثم أعد المحاولة."}
        </p>
        <div className="mx-auto mt-4 max-w-xs"><ProgressBar value={score} total={props.questions.length} color="var(--good)" /></div>
      </div>
    );
  }
  if (!q) return null;

  const choose = (i: number) => {
    if (picked !== null) return;
    startTimer();
    setPicked(i);
    setPicks((p) => [...p, i]);
    if (i === q.answer) setScore((s) => s + 1);
    setAnswers((a) => [...a, {
      q: q.q, type: q.type ?? "اختيار من متعدد",
      picked: q.options[i] ?? "", correct: q.options[q.answer] ?? "",
      isCorrect: i === q.answer,
    }]);
  };
  const next = () => {
    if (idx + 1 >= props.questions.length) finish(score);
    else { setIdx(idx + 1); setPicked(null); }
  };

  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="font-black">{props.title}</p>
        <p className="text-sm font-bold text-[var(--dim)]">
          سؤال {idx + 1} من {props.questions.length}
          {props.seconds ? ` · الوقت المتبقي ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : ""}
        </p>
      </div>
      <div className="mt-2"><ProgressBar value={idx} total={props.questions.length} color="var(--good)" /></div>
      {props.seconds !== undefined && left === 0 && picked === null && (
        <p className="mt-3 rounded-2xl bg-[var(--coral)]/12 p-3 font-bold text-[var(--coral)]">انتهى الوقت المخصص — أكمل الإجابة وراجع سرعتك في المحاولة القادمة.</p>
      )}
      <div key={idx} className="slide-in">
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <p className="text-lg font-black leading-relaxed">{q.q}</p>
          {q.speakText && <ListenBtn text={q.speakText} />}
        </div>
        <div className="mt-4 grid gap-2.5">
          {q.options.map((opt, i) => {
            const isAnswer = i === q.answer;
            const isPicked = i === picked;
            const cls = picked === null
              ? "border-[var(--border)] bg-[var(--bg)]"
              : props.serverGraded
                ? isPicked ? "border-[var(--board)] bg-[var(--good-soft)]" : "border-[var(--border)] opacity-60"
              : isAnswer ? "border-[var(--good)] bg-[var(--good)]/12"
              : isPicked ? "border-[var(--coral)] bg-[var(--coral)]/12"
              : "border-[var(--border)] opacity-60";
            return (
              <button key={i} type="button" onClick={() => choose(i)} disabled={picked !== null}
                className={`flex items-center gap-2 rounded-2xl border-2 px-4 py-3 text-start font-bold transition active:scale-[.99] ${cls}`}>
                <span className="flex-1">{opt}</span>
                {picked !== null && !props.serverGraded && isAnswer && <Check size={19} className="text-[var(--good)]" />}
                {picked !== null && !props.serverGraded && isPicked && !isAnswer && <X size={19} className="text-[var(--coral)]" />}
                {picked !== null && props.serverGraded && isPicked && <Check size={19} className="text-[var(--good)]" />}
              </button>
            );
          })}
        </div>
        {picked !== null && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className={`font-black ${props.serverGraded ? "text-[var(--good)]" : picked === q.answer ? "text-[var(--good)]" : "text-[var(--coral)]"}`}>
              {props.serverGraded ? "سُجلت إجابتك — التصحيح على الخادم في النهاية."
                : picked === q.answer ? "صح! أحسنت." : `ليس تمامًا — الإجابة الصحيحة: ${q.options[q.answer]}`}
              {!props.serverGraded && q.explain ? <span className="block text-sm font-bold text-[var(--dim)]">{q.explain}</span> : null}
            </p>
            <button type="button" onClick={next}
              className="ms-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--board)] px-5 py-2.5 font-black text-[#fdf6df] active:scale-95 transition">
              {idx + 1 >= props.questions.length ? "عرض النتيجة" : "السؤال التالي"} <ChevronLeft size={17} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** تسجيل صوت الطالب وإعادة سماعه ومقارنته بالنطق المرجعي.
 *  التعرف على الصوت (إن توفر في المتصفح) يعرض النص المسموع والكلمات الناقصة فقط — دون درجة دقة وهمية. */
export function VoiceRecorder({ target, accent, onTranscript }: { target: string; accent?: Accent; onTranscript?: (t: string) => void }) {
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recogRef = useRef<{ stop: () => void } | null>(null);

  const recognitionCtor = typeof window !== "undefined"
    ? (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    : undefined;

  const start = async () => {
    setError(null); setHeard(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        setAudioUrl(URL.createObjectURL(blob));
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("لم نتمكن من فتح الميكروفون. اسمح للمتصفح باستخدام الميكروفون ثم حاول مرة أخرى.");
      return;
    }
    if (recognitionCtor) {
      try {
        const Ctor = recognitionCtor as new () => {
          lang: string; interimResults: boolean;
          onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
          onerror: (() => void) | null; start: () => void; stop: () => void;
        };
        const rec2 = new Ctor();
        rec2.lang = accent ?? getAccent();
        rec2.interimResults = false;
        rec2.onresult = (e) => {
          const t = e.results[0]?.[0]?.transcript ?? "";
          setHeard(t); onTranscript?.(t);
        };
        rec2.onerror = () => { /* التعرف اختياري */ };
        recogRef.current = rec2;
        rec2.start();
      } catch { /* التعرف غير متاح */ }
    }
  };
  const stop = () => {
    recorderRef.current?.stop();
    try { recogRef.current?.stop(); } catch { /* ignore */ }
    setRecording(false);
  };

  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  const targetWords = normalize(target);
  const heardSet = new Set(heard ? normalize(heard) : []);
  const missing = heard === null ? [] : targetWords.filter((w) => !heardSet.has(w));

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
      <p className="font-black">سجّل صوتك وقارن</p>
      <p className="en mt-1 text-lg font-bold" dir="ltr">{target}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ListenBtn text={target} accent={accent} />
        <ListenBtn text={target} accent={accent} slow />
        {!recording ? (
          <button type="button" onClick={start}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--coral)] px-4 py-1.5 text-sm font-black text-white active:scale-95 transition">
            <Mic size={15} /> ابدأ التسجيل
          </button>
        ) : (
          <button type="button" onClick={stop}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--board)] px-4 py-1.5 text-sm font-black text-[#fdf6df] active:scale-95 transition">
            <Square size={15} /> أوقف التسجيل
          </button>
        )}
        {audioUrl && (
          <button type="button" onClick={() => { void new Audio(audioUrl).play(); }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-black active:scale-95 transition">
            <Play size={15} /> اسمع تسجيلك
          </button>
        )}
      </div>
      {recording && <p className="mt-2 font-bold text-[var(--coral)]">جارٍ التسجيل… تحدث الآن ثم اضغط «أوقف التسجيل».</p>}
      {error && <p className="mt-2 font-bold text-[var(--coral)]">{error}</p>}
      {audioUrl && !recording && (
        <p className="mt-2 text-sm text-[var(--dim)]">اسمع تسجيلك ثم اسمع النطق المرجعي وقارن بنفسك، وأعد المحاولة حتى تقترب منه.</p>
      )}
      {heard !== null && (
        <div className="mt-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3">
          <p className="text-sm font-bold text-[var(--dim)]">النص الذي سمعه المتصفح منك (تعرف صوتي، ليس درجة دقة):</p>
          <p className="en mt-1 font-bold" dir="ltr">{heard || "— لم يُسمع كلام واضح —"}</p>
          {missing.length > 0 ? (
            <p className="mt-2 font-bold">كلمات لم تصل واضحة، ركّز عليها: <span className="en" dir="ltr">{[...new Set(missing)].join(", ")}</span></p>
          ) : (
            <p className="mt-2 font-bold text-[var(--good)]">كل كلمات الهدف وصلت واضحة للمتصفح. قارن النغمة والسرعة بالتسجيل المرجعي.</p>
          )}
        </div>
      )}
      {!recognitionCtor && (
        <p className="mt-2 text-sm text-[var(--dim)]">التعرف على الصوت غير متاح في هذا المتصفح؛ التسجيل وإعادة السماع والمقارنة الذاتية تعمل، ولا نعرض أي درجة دقة دون محرك تحليل حقيقي.</p>
      )}
    </div>
  );
}

export function AccentToggle({ accent, setAccent }: { accent: Accent; setAccent: (a: Accent) => void }) {
  return (
    <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="اختيار النطق الأمريكي أو البريطاني">
      {(["en-US", "en-GB"] as Accent[]).map((a) => (
        <button key={a} type="button" aria-pressed={accent === a}
          onClick={() => { setAccent(a); setAccentPref(a); }}
          className={`rounded-full px-4 py-1.5 text-sm font-black transition active:scale-95 ${accent === a ? "bg-[var(--board)] text-[#fdf6df]" : "text-[var(--dim)]"}`}>
          {a === "en-US" ? "أمريكي US" : "بريطاني UK"}
        </button>
      ))}
    </div>
  );
}

export const inputCls = "w-full min-h-12 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base font-bold text-[var(--text)] outline-none transition focus:border-[var(--good)] focus:shadow-[0_0_0_4px_rgba(232,185,62,.35)]";
export const labelCls = "block text-sm font-black mb-1.5";
export const cardCls = "rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_6px_24px_rgba(15,23,42,.07)] sm:p-6";
/* أزرار مكتنزة بحافة سفلية على طراز منصات التعليم العالمية */
export const btnPrimary = "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--board),var(--board-2))] px-7 py-3 text-base font-black text-white shadow-[0_4px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,.28)] disabled:opacity-60";
export const btnGhost = "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 font-black text-[var(--text)] shadow-[0_3px_0_var(--border)] transition hover:border-[var(--good)] active:translate-y-[2px] active:shadow-none disabled:opacity-60";
export const successCls = "mt-3 flex items-center gap-2 rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-4 font-black text-[var(--text)]";
export const warnCls = "mt-3 rounded-2xl border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-4 font-black text-[var(--text)]";

/** يحوّل الأرقام العربية (٠١٢٣) والفارسية وفواصل الآلاف إلى أرقام لاتينية نظيفة */
export const normalizeDigits = (raw: string): string =>
  raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[,،\s_]/g, "");
/** ينقّي حقل مبلغ أثناء الكتابة: أرقام فقط مهما كانت لغة لوحة المفاتيح */
export const cleanAmountInput = (raw: string): string => normalizeDigits(raw).replace(/[^0-9]/g, "");
/** يقرأ مبلغًا مكتوبًا بأي أرقام؛ فارغ = null، غير صالح = NaN */
export const parseAmount = (raw: string): number | null => {
  const cleaned = normalizeDigits(raw.trim());
  if (!cleaned) return null;
  if (!/^\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
};

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <p className="mt-3 rounded-2xl border-2 border-[var(--coral)] bg-[var(--amber-soft)] p-4 font-black text-[var(--text)]" role="alert">⚠️ {msg}</p>;
}
