import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot, Check, Megaphone, MessageCircle, Send, ShieldCheck,
  Sparkles, UserRound, XCircle,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import type { PlatformProps } from "./Platform";
import {
  ErrorNote, btnGhost, btnPrimary, cardCls, inputCls, labelCls, successCls, warnCls,
} from "./ui";

const FIELDS = actionFields<typeof Actions>();

type AssistantData = ApiResponse<typeof api, "getAssistant">;
type ChatMessage = AssistantData["messages"][number];

const waMeLink = (number: string, text: string) =>
  `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

/* ================= مساعد باشمهندس الذكي — واجهة الطالب ================= */
export function AssistantPage(props: PlatformProps) {
  const { platform } = props;
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [localMessages, setLocalMessages] = useState<ChatMessage[] | null>(null);
  const [conversationId, setConversationId] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const assistantQ = useQuery({
    queryKey: ["assistant", props.token ?? ""],
    queryFn: () => api.getAssistant({ token: props.token }),
  });
  const data = assistantQ.data;
  const messages = localMessages ?? data?.messages ?? [];
  const activeConversationId = conversationId || data?.conversationId || "";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  const chatMut = useMutation({
    mutationFn: (message: string) => api.assistantChat({
      token: props.token, conversationId: activeConversationId, message,
    }),
    onSuccess: (r) => {
      setConversationId(r.conversationId);
      setLocalMessages(r.messages);
      setDraft("");
      void qc.invalidateQueries({ queryKey: ["assistant"] });
    },
  });
  const humanMut = useMutation({
    mutationFn: () => api.assistantRequestHuman({
      token: props.token, conversationId: activeConversationId, reason: "",
    }),
    onSuccess: () => { setLocalMessages(null); void qc.invalidateQueries(); },
  });

  const send = (text: string) => {
    const message = text.trim();
    if (!message) { setDraftError("اكتب سؤالك أولًا."); return; }
    setDraftError("");
    setLocalMessages([...messages, {
      id: `local-${Date.now()}`, direction: "in", sender: "student",
      body: message, topic: "general", createdAt: new Date().toISOString(),
    }]);
    chatMut.mutate(message);
  };

  const channelUrl = data?.channelUrl || platform.settings.whatsappChannelUrl;
  const channelName = data?.channelName || platform.settings.whatsappChannelName;

  return (
    <div className="pt-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-3xl bg-[#128c4b] text-white shadow-[0_4px_0_rgba(0,0,0,.25)]">
          <Bot size={30} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black">{data?.name ?? platform.settings.assistantName}</h1>
          <p className="en text-sm text-[var(--dim)]">BAASHMOHANDIS AI ASSISTANT</p>
          <p className="mt-1 leading-relaxed text-[var(--dim)]">
            مساعد ذكاء اصطناعي شخصي وتعليمي وخدمي: يجيب من محتوى المنصة الحقيقي وأسعارها
            وخصوماتها المعتمدة، ويفهم العربية واللهجة السودانية والإنجليزية، ويحوّل ما لا يعرفه
            بثقة إلى الدعم البشري بدل اختراع إجابة.
          </p>
        </div>
        {channelUrl && (
          <a href={channelUrl} target="_blank" rel="noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white shadow-[0_3px_0_rgba(0,0,0,.28)] transition hover:brightness-110 active:translate-y-[2px]">
            <Megaphone size={19} /> تابع قناة باشمهندس
          </a>
        )}
      </div>
      {channelUrl && (
        <p className="mt-2 text-sm font-bold text-[var(--dim)]">
          قناة «{channelName}» للإعلانات العامة والكورسات الجديدة والعروض والنصائح — بلا أي بيانات شخصية.
        </p>
      )}
      {data && !data.enabled && (
        <p className={warnCls} role="status">
          المساعد موقوف مؤقتًا من إدارة المنصة؛ رسائلك تُحوّل إلى الدعم البشري مباشرة.
        </p>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* المحادثة */}
        <section className={`${cardCls} flex min-h-[520px] flex-col`} aria-label="محادثة مساعد باشمهندس الذكي">
          <div className="flex-1 space-y-3 overflow-y-auto pe-1" aria-live="polite">
            <div className="flex gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#128c4b] text-white">
                <Sparkles size={18} />
              </span>
              <p className="max-w-[85%] whitespace-pre-line rounded-3xl rounded-ss-md bg-[var(--bg)] border border-[var(--border)] px-4 py-3 font-bold leading-relaxed">
                {data?.greeting ?? "مرحبًا بك في باشمهندس التعليمية 👋 أنا مساعد باشمهندس الذكي، كيف أقدر أساعدك اليوم؟"}
              </p>
            </div>
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-2.5 ${m.direction === "in" ? "flex-row-reverse" : ""}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
                  m.direction === "in" ? "bg-[var(--board)]" : m.sender === "admin" ? "bg-[var(--coral)]" : "bg-[#128c4b]"}`}>
                  {m.direction === "in" ? <UserRound size={18} /> : m.sender === "admin" ? <ShieldCheck size={18} /> : <Bot size={18} />}
                </span>
                <div className={`max-w-[85%] rounded-3xl px-4 py-3 leading-relaxed ${
                  m.direction === "in"
                    ? "rounded-se-md bg-[var(--board)] font-bold text-white"
                    : "rounded-ss-md border border-[var(--border)] bg-[var(--bg)] font-bold"}`}>
                  {m.sender === "admin" && <p className="mb-1 text-xs font-black text-[var(--coral)]">الدعم البشري</p>}
                  <p className="whitespace-pre-line">{m.body}</p>
                </div>
              </div>
            ))}
            {chatMut.isPending && (
              <p className="ps-12 font-bold text-[var(--dim)]">المساعد يكتب الآن…</p>
            )}
            <div ref={bottomRef} />
          </div>

          {messages.length === 0 && data && (
            <div className="mt-4 flex flex-wrap gap-2">
              {data.suggestions.map((s) => (
                <button key={s} type="button" disabled={chatMut.isPending}
                  onClick={() => send(s)}
                  className="min-h-11 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-black transition hover:border-[#128c4b] active:scale-95 disabled:opacity-60">
                  {s}
                </button>
              ))}
            </div>
          )}

          <form className="mt-4" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
            <label>
              <span className={labelCls}>سؤالك لمساعد باشمهندس الذكي</span>
              <textarea {...FIELDS.assistantChat.message} rows={2} value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="اكتب بالعربية أو اللهجة السودانية أو الإنجليزية…"
                className={`${inputCls} min-h-[64px] resize-y`} />
            </label>
            {draftError && <p className="mt-1 font-black text-[var(--coral)]" role="alert">{draftError}</p>}
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button type="submit" disabled={chatMut.isPending} className={btnPrimary}>
                <Send size={18} /> {chatMut.isPending ? "جارٍ الإرسال…" : "أرسل للمساعد"}
              </button>
              <button type="button" disabled={humanMut.isPending}
                onClick={() => humanMut.mutate()} className={btnGhost}>
                <ShieldCheck size={18} /> التحدث مع الدعم البشري
              </button>
            </div>
            <ErrorNote error={chatMut.error} />
            <ErrorNote error={humanMut.error} />
            {humanMut.isSuccess && (
              <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {humanMut.data.noteAr}</p>
            )}
            {data?.conversationStatus === "human_handoff" && (
              <p className={warnCls} role="status">محادثتك الآن مع الدعم البشري؛ رسائلك الجديدة تصله هنا مباشرة.</p>
            )}
          </form>
        </section>

        {/* قناة باشمهندس الرسمية ودعم واتساب */}
        <div className="grid content-start gap-4">
          <section className={cardCls} aria-label="قناة باشمهندس الرسمية">
            <h2 className="flex items-center gap-2 font-black"><Megaphone size={19} /> قناة باشمهندس الرسمية</h2>
            <p className="mt-2 leading-relaxed text-[var(--dim)]">
              «{channelName}» — إعلانات عامة وكورسات جديدة وتحديثات وعروض ونصائح تعليمية وأخبار المنصة.
              القناة منفصلة عن محادثتك الخاصة، ولا تُنشر فيها معلوماتك أو اشتراكك أو مدفوعاتك أبدًا.
            </p>
            {channelUrl ? (
              <a href={channelUrl} target="_blank" rel="noreferrer"
                className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white transition hover:brightness-110 active:scale-95">
                <Megaphone size={18} /> تابع قناة باشمهندس
              </a>
            ) : (
              <p className="mt-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5 font-bold text-[var(--dim)]">
                رابط القناة سيظهر هنا فور إضافته من إدارة المنصة.
              </p>
            )}
            {data?.supportWhatsapp && (
              <a href={waMeLink(data.supportWhatsapp, "مرحبًا، أحتاج دعمًا في منصة باشمهندس التعليمية.")}
                target="_blank" rel="noreferrer" className={`${btnGhost} mt-3 w-full`}>
                <MessageCircle size={17} /> دعم واتساب {data.supportWhatsapp}
              </a>
            )}
            {assistantQ.isPending && <p className="mt-3 font-bold text-[var(--dim)]">جارٍ تحميل حالة المساعد…</p>}
            <ErrorNote error={assistantQ.error} />
            {!data?.enabled && data && (
              <p className="mt-3 flex items-center gap-2 font-black text-[var(--coral)]">
                <XCircle size={18} /> المساعد موقوف مؤقتًا من الإدارة.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/* ================= إدارة مساعد باشمهندس الذكي وقناة واتساب ================= */

export function WhatsAppAdmin(_props: PlatformProps) {
  const qc = useQueryClient();
  const overviewQ = useQuery({
    queryKey: ["whatsapp-admin"],
    queryFn: () => api.adminWhatsappOverview({}),
  });
  const data = overviewQ.data;
  const invalidate = () => { void qc.invalidateQueries(); };

  const [connDraft, setConnDraft] = useState<null | Record<string, string>>(null);
  const [assistantDraft, setAssistantDraft] = useState<null | {
    enabled: boolean; name: string; personality: string; instructions: string;
    audience: "all" | "students" | "active";
    marketingEnabled: boolean; essentialEnabled: boolean;
    topics: { id: string; mode: "auto" | "handoff" }[];
  }>(null);
  const [kbDraft, setKbDraft] = useState({
    id: "", topic: "faq", question: "", answer: "", keywords: "",
    autoAnswer: true, enabled: true,
  });
  const [openConversation, setOpenConversation] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [broadcast, setBroadcast] = useState({
    title: "", body: "", targetType: "all", targetValue: "",
    category: "announcement", confirm: false,
  });

  const connValue: Record<string, string> = connDraft ?? (data ? {
    channelName: data.channel.name, channelUrl: data.channel.url,
    supportWhatsapp: data.connection.supportWhatsapp,
  } : {});
  const setConn = (key: string, value: string) =>
    setConnDraft({ ...connValue, [key]: value });

  const saveConnMut = useMutation({
    mutationFn: () => api.adminSaveWhatsappConnection({
      channelName: connValue.channelName ?? "",
      channelUrl: connValue.channelUrl ?? "",
      supportWhatsapp: connValue.supportWhatsapp ?? "",
    }),
    onSuccess: () => { setConnDraft(null); invalidate(); },
  });

  const assistantValue = assistantDraft ?? (data ? {
    enabled: data.assistant.enabled, name: data.assistant.name,
    personality: data.assistant.personality, instructions: data.assistant.instructions,
    audience: data.assistant.audience as "all" | "students" | "active",
    marketingEnabled: data.assistant.marketingEnabled,
    essentialEnabled: data.assistant.essentialEnabled,
    topics: data.assistant.topics.map((t) => ({
      id: t.id, mode: t.mode as "auto" | "handoff",
    })),
  } : null);
  const saveAssistantMut = useMutation({
    mutationFn: () => api.adminSaveAssistantSettings({
      ...assistantValue!,
      topics: assistantValue!.topics as never,
    }),
    onSuccess: () => { setAssistantDraft(null); invalidate(); },
  });

  const kbMut = useMutation({
    mutationFn: () => api.adminUpsertAssistantKb({
      ...kbDraft, topic: kbDraft.topic as never,
    }),
    onSuccess: () => {
      setKbDraft({ id: "", topic: "faq", question: "", answer: "", keywords: "", autoAnswer: true, enabled: true });
      invalidate();
    },
  });
  const kbDeleteMut = useMutation({
    mutationFn: (id: string) => api.adminDeleteAssistantKb({ id }),
    onSuccess: invalidate,
  });

  const conversationQ = useQuery({
    queryKey: ["whatsapp-conversation", openConversation],
    queryFn: () => api.adminAssistantConversation({ conversationId: openConversation }),
    enabled: Boolean(openConversation),
  });
  const replyMut = useMutation({
    mutationFn: () => api.adminAssistantReply({
      conversationId: openConversation, body: replyDraft,
    }),
    onSuccess: () => { setReplyDraft(""); invalidate(); },
  });
  const statusMut = useMutation({
    mutationFn: (a: { conversationId: string; status: "open" | "human_handoff" | "closed" }) =>
      api.adminAssistantSetStatus(a),
    onSuccess: invalidate,
  });
  const broadcastMut = useMutation({
    mutationFn: () => api.adminCreateCampaign({
      title: broadcast.title, body: broadcast.body,
      category: broadcast.category as never,
      channels: ["in_app", "email"],
      targetType: broadcast.targetType as never,
      targetValue: broadcast.targetValue, scheduledAt: "",
      confirm: broadcast.confirm,
    }),
    onSuccess: invalidate,
  });

  if (overviewQ.isPending) {
    return <p className="py-10 text-center font-bold text-[var(--dim)]">جارٍ تحميل إدارة مساعد باشمهندس الذكي…</p>;
  }
  if (!data) return <div className="pt-5"><ErrorNote error={overviewQ.error} /></div>;

  const connField = (key: string, label: string, opts?: {
    dir?: "ltr" | "rtl"; hint?: string; placeholder?: string; type?: string;
  }) => (
    <label key={key} className="block">
      <span className={labelCls}>{label}</span>
      <input dir={opts?.dir ?? "ltr"} type={opts?.type ?? "text"}
        value={connValue[key] ?? ""} placeholder={opts?.placeholder ?? ""}
        onChange={(e) => setConn(key, e.target.value)}
        className={`${inputCls} ${opts?.dir === "rtl" ? "" : "en"}`} />
      {opts?.hint && <span className="mt-1 block text-sm font-bold text-[var(--dim)]">{opts.hint}</span>}
    </label>
  );

  return (
    <div className="mt-4 grid gap-4">
      <section className={cardCls} aria-label="إدارة مساعد باشمهندس الذكي">
        <h2 className="flex items-center gap-2 text-xl font-black">
          <Bot size={24} className="text-[#128c4b]" /> إدارة مساعد باشمهندس الذكي
        </h2>
        <p className="en text-sm text-[var(--dim)]">BAASHMOHANDIS AI ASSISTANT · داخل المنصة</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [`${data.stats.conversations}`, "محادثة"],
            [`${data.stats.messagesIn} / ${data.stats.messagesOut}`, "رسالة واردة / صادرة"],
            [`${data.stats.unanswered}`, "سؤال بلا إجابة مؤكدة"],
            [`${data.stats.handoffs}`, "محادثة مع الدعم البشري"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-[20px] border-2 border-[var(--border)] bg-[var(--bg)] p-3.5 text-center">
              <p className="text-xl font-black text-[var(--good)]">{v}</p>
              <p className="text-sm font-bold text-[var(--dim)]">{l}</p>
            </div>
          ))}
        </div>
      </section>

      {/* القناة الرسمية */}
      <section className={cardCls} aria-label="قناة باشمهندس الرسمية">
        <h2 className="flex items-center gap-2 font-black"><Megaphone size={20} /> قناة باشمهندس الرسمية</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          أنشئ القناة يدويًا من تطبيق واتساب (التحديثات ← + ← إنشاء قناة) باسم
          «منصة باشمهندس التعليمية 🎓» ثم الصق رابطها هنا. سيظهر زر «تابع قناة باشمهندس»
          للطلاب في المنصة. النشر في القناة يدوي من جانبك فقط — لا نشر آليًا غير رسمي —
          والقناة للإعلانات العامة والكورسات والعروض والنصائح، بلا بيانات طالب شخصية.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {connField("channelName", "اسم القناة", { dir: "rtl" })}
          {connField("channelUrl", "رابط القناة", { placeholder: "https://whatsapp.com/channel/…" })}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {connField("supportWhatsapp", "رقم دعم واتساب (للتواصل اليدوي)", { placeholder: "+249…" })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2.5">
          <button type="button" disabled={saveConnMut.isPending || !connDraft}
            onClick={() => saveConnMut.mutate()} className={btnPrimary}>
            {saveConnMut.isPending ? "جارٍ الحفظ…" : "حفظ القناة ورقم الدعم"}
          </button>
          {data.channel.url && (
            <a href={data.channel.url} target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#128c4b] px-5 py-2.5 font-black text-white active:scale-95 transition">
              <Megaphone size={18} /> تابع قناة باشمهندس
            </a>
          )}
        </div>
        {saveConnMut.isSuccess && !connDraft && (
          <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {saveConnMut.data.noteAr}</p>
        )}
        <ErrorNote error={saveConnMut.error} />
      </section>

      {assistantValue && (
        <section className={cardCls} aria-label="إعدادات مساعد باشمهندس الذكي">
          <h2 className="flex items-center gap-2 font-black"><Sparkles size={20} /> شخصية المساعد وحدود صلاحياته</h2>
          <div className="mt-3 grid gap-3">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-3.5">
              <input type="checkbox" checked={assistantValue.enabled}
                onChange={(e) => setAssistantDraft({ ...assistantValue, enabled: e.target.checked })}
                className="mt-0.5 h-6 w-6 shrink-0 accent-[#15803d]" />
              <span>
                <span className="block font-black">المساعد يعمل</span>
                <span className="block text-sm text-[var(--dim)]">
                  إيقافه هنا يوقفه فورًا داخل المنصة، وتُحوّل كل الرسائل للدعم البشري.
                </span>
              </span>
            </label>
            <label className="block">
              <span className={labelCls}>الاسم الظاهر للطلاب</span>
              <input {...FIELDS.adminSaveAssistantSettings.name} value={assistantValue.name}
                onChange={(e) => setAssistantDraft({ ...assistantValue, name: e.target.value })}
                className={inputCls} />
            </label>
            <label className="block">
              <span className={labelCls}>الشخصية وطريقة الحديث</span>
              <textarea {...FIELDS.adminSaveAssistantSettings.personality} rows={2} value={assistantValue.personality}
                onChange={(e) => setAssistantDraft({ ...assistantValue, personality: e.target.value })}
                className={`${inputCls} resize-y`} />
            </label>
            <label className="block">
              <span className={labelCls}>تعليمات إضافية</span>
              <textarea {...FIELDS.adminSaveAssistantSettings.instructions} rows={3} value={assistantValue.instructions}
                onChange={(e) => setAssistantDraft({ ...assistantValue, instructions: e.target.value })}
                className={`${inputCls} resize-y`} />
              <span className="mt-1 block text-sm font-bold text-[var(--dim)]">
                حدود ثابتة لا تتغير بالتعليمات: لا اعتماد دفع، لا منح اشتراك أو خصم، لا تعديل درجات،
                لا كشف بيانات طالب لآخر، ولا اختراع معلومة.
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className={labelCls}>الفئات المسموح للمساعد بخدمتها</span>
                <select value={assistantValue.audience}
                  onChange={(e) => setAssistantDraft({
                    ...assistantValue,
                    audience: e.target.value as "all" | "students" | "active",
                  })} className={inputCls}>
                  <option value="all">الكل (زوار وطلاب)</option>
                  <option value="students">الطلاب المسجلون فقط</option>
                  <option value="active">ذوو الاشتراك المفعّل</option>
                </select>
              </label>
            </div>
            <fieldset>
              <legend className="font-black">الرد الآلي أو التحويل البشري حسب الموضوع</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {data.assistant.topics.map((topic) => {
                  const current = assistantValue.topics.find((t) => t.id === topic.id)?.mode ?? "auto";
                  return (
                    <label key={topic.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                      <span className="font-bold">{topic.labelAr}</span>
                      <select aria-label={`وضع موضوع ${topic.labelAr}`} value={current}
                        onChange={(e) => setAssistantDraft({
                          ...assistantValue,
                          topics: assistantValue.topics.map((t) =>
                            t.id === topic.id
                              ? { ...t, mode: e.target.value as "auto" | "handoff" } : t),
                        })} className="min-h-11 rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 font-black">
                        <option value="auto">رد آلي</option>
                        <option value="handoff">دعم بشري</option>
                      </select>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" disabled={saveAssistantMut.isPending || !assistantDraft}
                onClick={() => saveAssistantMut.mutate()} className={btnPrimary}>
                {saveAssistantMut.isPending ? "جارٍ الحفظ…" : "حفظ إعدادات المساعد"}
              </button>
              {saveAssistantMut.isSuccess && !assistantDraft && (
                <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> حُفظت إعدادات المساعد وتعمل فورًا.</p>
              )}
            </div>
            <ErrorNote error={saveAssistantMut.error} />
          </div>
        </section>
      )}

      {/* قاعدة المعرفة */}
      <section className={cardCls} aria-label="قاعدة معرفة المساعد">
        <h2 className="font-black">قاعدة المعرفة</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          المساعد مربوط حيًا ببيانات المنصة: الأكاديميات الثلاث والكليات والتخصصات والدروس
          والمصطلحات والأسعار والخصومات والإحالات وسياسات الامتحانات والواجبات — أي محتوى
          جديد يُنشر يدخل معرفته تلقائيًا. أضف هنا أسئلة وأجوبة معتمدة منك تكملها.
        </p>
        <div className="mt-3 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelCls}>السؤال</span>
              <input {...FIELDS.adminUpsertAssistantKb.question} value={kbDraft.question}
                onChange={(e) => setKbDraft({ ...kbDraft, question: e.target.value })}
                className={inputCls} placeholder="مثال: هل توجد شهادة بعد إكمال المستوى؟" />
            </label>
            <label className="block">
              <span className={labelCls}>كلمات مفتاحية</span>
              <input {...FIELDS.adminUpsertAssistantKb.keywords} value={kbDraft.keywords}
                onChange={(e) => setKbDraft({ ...kbDraft, keywords: e.target.value })}
                className={inputCls} placeholder="شهادة، إكمال، certificate" />
            </label>
          </div>
          <label className="block">
            <span className={labelCls}>الإجابة المعتمدة</span>
            <textarea {...FIELDS.adminUpsertAssistantKb.answer} rows={3} value={kbDraft.answer}
              onChange={(e) => setKbDraft({ ...kbDraft, answer: e.target.value })}
              className={`${inputCls} resize-y`} />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2.5 font-bold">
              <input type="checkbox" checked={kbDraft.autoAnswer}
                onChange={(e) => setKbDraft({ ...kbDraft, autoAnswer: e.target.checked })}
                className="h-6 w-6 accent-[#15803d]" /> رد آلي بهذه الإجابة
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 font-bold">
              <input type="checkbox" checked={kbDraft.enabled}
                onChange={(e) => setKbDraft({ ...kbDraft, enabled: e.target.checked })}
                className="h-6 w-6 accent-[#15803d]" /> مفعّلة
            </label>
            <button type="button"
              disabled={kbMut.isPending || kbDraft.question.trim().length < 3 || kbDraft.answer.trim().length < 3}
              onClick={() => kbMut.mutate()} className={btnPrimary}>
              {kbDraft.id ? "حفظ التعديل" : "إضافة إلى قاعدة المعرفة"}
            </button>
            {kbDraft.id && (
              <button type="button" className={btnGhost}
                onClick={() => setKbDraft({ id: "", topic: "faq", question: "", answer: "", keywords: "", autoAnswer: true, enabled: true })}>
                إلغاء التعديل
              </button>
            )}
          </div>
          <ErrorNote error={kbMut.error} />
          {data.kb.length === 0
            ? <p className="font-bold text-[var(--dim)]">لا أسئلة إدارية مضافة بعد؛ المساعد يعمل بقاعدة معرفة المنصة الحية.</p>
            : data.kb.map((k) => (
              <article key={k.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="font-black">{k.question}</p>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{k.answer}</p>
                <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                  {k.autoAnswer ? "رد آلي" : "تحويل بشري"} · {k.enabled ? "مفعّلة" : "معطلة"}
                  {k.keywords ? ` · ${k.keywords}` : ""}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button type="button" className={btnGhost}
                    onClick={() => setKbDraft({
                      id: k.id, topic: k.topic, question: k.question, answer: k.answer,
                      keywords: k.keywords, autoAnswer: k.autoAnswer, enabled: k.enabled,
                    })}>تعديل</button>
                  <button type="button" className={btnGhost}
                    disabled={kbDeleteMut.isPending}
                    onClick={() => kbDeleteMut.mutate(k.id)}>حذف</button>
                </div>
              </article>
            ))}
          <ErrorNote error={kbDeleteMut.error} />
        </div>
      </section>

      {/* إعلان لمجموعة محددة */}
      <section className={cardCls} aria-label="إرسال إعلان عبر المساعد">
        <h2 className="font-black">إرسال إعلان أو تنبيه لمجموعة محددة</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          يمر عبر مركز الإشعارات الذكي: داخل المنصة فورًا وبالبريد الإلكتروني،
          مع منع التكرار وسجل تسليم كامل.
          للإعلان العام استخدم قناة واتساب يدويًا من تطبيق واتساب.
        </p>
        <div className="mt-3 grid gap-3">
          <label className="block"><span className={labelCls}>العنوان</span>
            <input {...FIELDS.adminCreateCampaign.title} value={broadcast.title}
              onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })}
              className={inputCls} /></label>
          <label className="block"><span className={labelCls}>النص (استخدم {"{student_name}"} لاسم الطالب)</span>
            <textarea {...FIELDS.adminCreateCampaign.body} rows={3} value={broadcast.body}
              onChange={(e) => setBroadcast({ ...broadcast, body: e.target.value })}
              className={`${inputCls} resize-y`} /></label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block"><span className={labelCls}>الفئة</span>
              <select value={broadcast.targetType}
                onChange={(e) => setBroadcast({ ...broadcast, targetType: e.target.value })}
                className={inputCls}>
                <option value="all">كل الطلاب</option>
                <option value="academy">أكاديمية</option>
                <option value="subscription_status">حالة الاشتراك</option>
                <option value="level">مستوى</option>
              </select></label>
            <label className="block"><span className={labelCls}>القيمة</span>
              <input {...FIELDS.adminCreateCampaign.targetValue} value={broadcast.targetValue}
                onChange={(e) => setBroadcast({ ...broadcast, targetValue: e.target.value })}
                className={inputCls} placeholder="basic / tasahil / deep / active / A1…" /></label>
            <label className="block"><span className={labelCls}>النوع</span>
              <select value={broadcast.category}
                onChange={(e) => setBroadcast({ ...broadcast, category: e.target.value })}
                className={inputCls}>
                <option value="announcement">إعلان عام</option>
                <option value="course">تعليمي/دورة</option>
                <option value="promotional">تسويقي (موافقة + قالب)</option>
                <option value="subscription">اشتراك</option>
              </select></label>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 font-bold">
            <input type="checkbox" checked={broadcast.confirm}
              onChange={(e) => setBroadcast({ ...broadcast, confirm: e.target.checked })}
              className="h-6 w-6 accent-[#15803d]" />
            أؤكد الإرسال الجماعي للفئة المحددة
          </label>
          <div>
            <button type="button"
              disabled={broadcastMut.isPending || broadcast.title.trim().length < 2}
              onClick={() => broadcastMut.mutate()} className={btnPrimary}>
              <Send size={18} /> {broadcastMut.isPending ? "جارٍ الإرسال…" : "إرسال الإعلان"}
            </button>
          </div>
          {broadcastMut.isSuccess && (
            <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {broadcastMut.data.noteAr}</p>
          )}
          <ErrorNote error={broadcastMut.error} />
        </div>
      </section>

      {/* المحادثات والأسئلة بلا إجابة */}
      <section className={cardCls} aria-label="محادثات المساعد">
        <h2 className="font-black">المحادثات</h2>
        {data.conversations.length === 0
          ? <p className="mt-2 font-bold text-[var(--dim)]">لا محادثات بعد. جرّب المساعد من قسمه في حسابك، وستظهر محادثات الطلاب هنا.</p>
          : (
            <div className="mt-3 grid gap-2.5">
              {data.conversations.map((c) => (
                <article key={c.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black">{c.userName}</p>
                    <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 text-xs font-black">
                      {c.channel === "whatsapp" ? "واتساب الخاص" : "داخل المنصة"}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                      c.status === "human_handoff" ? "bg-[var(--amber-soft)]" : "bg-[var(--good-soft)]"}`}>
                      {c.status === "human_handoff" ? "مع الدعم البشري" : c.status === "closed" ? "مغلقة" : "مع المساعد"}
                    </span>
                    <span className="text-sm font-bold text-[var(--dim)]">
                      {c.messageCount} رسالة · {c.lastMessageAt.slice(0, 16).replace("T", " ")}
                    </span>
                  </div>
                  {c.handoffReason && <p className="mt-1 text-sm font-bold text-[var(--coral)]">{c.handoffReason}</p>}
                  <p className="mt-1 line-clamp-2 leading-relaxed text-[var(--dim)]">{c.lastBody}</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button type="button" className={btnGhost}
                      onClick={() => setOpenConversation(openConversation === c.id ? "" : c.id)}>
                      {openConversation === c.id ? "إخفاء المحادثة" : "مراجعة والرد"}
                    </button>
                    {c.status !== "human_handoff" && (
                      <button type="button" className={btnGhost} disabled={statusMut.isPending}
                        onClick={() => statusMut.mutate({ conversationId: c.id, status: "human_handoff" })}>
                        تحويل للدعم البشري
                      </button>
                    )}
                    {c.status === "human_handoff" && (
                      <button type="button" className={btnGhost} disabled={statusMut.isPending}
                        onClick={() => statusMut.mutate({ conversationId: c.id, status: "open" })}>
                        إعادة للمساعد
                      </button>
                    )}
                    {c.status !== "closed" && (
                      <button type="button" className={btnGhost} disabled={statusMut.isPending}
                        onClick={() => statusMut.mutate({ conversationId: c.id, status: "closed" })}>
                        إغلاق
                      </button>
                    )}
                  </div>
                  {openConversation === c.id && (
                    <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                      {conversationQ.isPending
                        ? <p className="font-bold text-[var(--dim)]">جارٍ تحميل المحادثة…</p>
                        : conversationQ.data?.messages.map((m) => (
                          <div key={m.id} className={`mb-2.5 max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                            m.direction === "in" ? "ms-auto bg-[var(--board)] text-white" : "bg-[var(--bg)] border border-[var(--border)]"}`}>
                            <p className="text-xs font-black opacity-80">
                              {m.sender === "student" ? "الطالب" : m.sender === "admin" ? "الدعم البشري" : "المساعد"}
                              {" · "}{m.createdAt.slice(0, 16).replace("T", " ")}
                              {m.direction === "out" ? ` · ${m.deliveryStatus}` : ""}
                              {!m.answered && m.direction === "in" ? " · بلا إجابة مؤكدة" : ""}
                            </p>
                            <p className="whitespace-pre-line font-bold leading-relaxed">{m.body}</p>
                            {m.error && <p className="mt-1 text-sm font-bold text-[var(--coral)]">{m.error}</p>}
                          </div>
                        ))}
                      <label className="mt-2 block">
                        <span className={labelCls}>رد الدعم البشري</span>
                        <textarea {...FIELDS.adminAssistantReply.body} rows={2} value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          className={`${inputCls} resize-y`} />
                      </label>
                      <button type="button" disabled={replyMut.isPending || !replyDraft.trim()}
                        onClick={() => replyMut.mutate()} className={`${btnPrimary} mt-2.5`}>
                        <Send size={17} /> إرسال الرد
                      </button>
                      {replyMut.isSuccess && (
                        <p className={successCls} role="status"><Check size={20} className="text-[var(--good)]" strokeWidth={3} /> {replyMut.data.noteAr}</p>
                      )}
                      <ErrorNote error={replyMut.error} />
                      <ErrorNote error={conversationQ.error} />
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        <ErrorNote error={statusMut.error} />
        {data.unanswered.length > 0 && (
          <>
            <h3 className="mt-5 font-black">أسئلة لم يستطع المساعد الإجابة عنها بثقة</h3>
            <div className="mt-2 grid gap-2">
              {data.unanswered.map((u) => (
                <p key={u.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 font-bold">
                  {u.body}
                  <span className="block text-sm text-[var(--dim)]">
                    {u.userName} · {u.channel === "whatsapp" ? "واتساب" : "داخل المنصة"} · {u.createdAt.slice(0, 16).replace("T", " ")}
                  </span>
                </p>
              ))}
            </div>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              أضف إجاباتها المعتمدة إلى قاعدة المعرفة أعلاه ليتعلمها المساعد فورًا.
            </p>
          </>
        )}
      </section>

    </div>
  );
}
