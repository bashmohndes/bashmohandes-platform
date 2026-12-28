import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen, Bookmark, Briefcase, Building2, Check, ChevronLeft, Clock, Cpu,
  Download, FlaskConical, GraduationCap, HeartPulse, Landmark, Languages, Leaf,
  Library, Lock, PenLine, Play, Plus, RotateCcw, Save, Scale, Search, Settings,
  Sparkles, Star, Stethoscope, Trash2, Trophy, Users, Volume2, X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
const FIELDS = actionFields<typeof Actions>();
import {
  ErrorNote, ListenBtn, ProgressBar, VoiceRecorder,
  btnGhost, btnPrimary, cardCls, inputCls, labelCls, speak, successCls, warnCls,
} from "./ui";
import type { PageId, Platform } from "./Platform";

type Catalog = ApiResponse<typeof api, "getTasahilCatalog">;
type FacultyData = ApiResponse<typeof api, "getTasahilFaculty">;
type DepartmentData = ApiResponse<typeof api, "getTasahilDepartment">;
type LessonData = ApiResponse<typeof api, "getTasahilLesson">["lesson"];
type Term = LessonData["terms"][number];
type View = "home" | "faculties" | "category" | "faculty" | "department" | "specialization" | "lesson" | "words" | "admin";
type FavKind = "faculties" | "departments" | "specs" | "lessons";

const ICONS: Record<string, React.ReactNode> = {
  engineering: <Cpu size={28} />, medicine: <Stethoscope size={28} />,
  arts: <Landmark size={28} />, business: <Briefcase size={28} />,
  law: <Scale size={28} />, science: <FlaskConical size={28} />,
  humanities: <Users size={28} />, language: <Languages size={28} />,
  education: <GraduationCap size={28} />, agriculture: <Leaf size={28} />,
};

function Breadcrumbs({ items }: { items: { label: string; onClick?: () => void }[] }) {
  return (
    <nav aria-label="موقعك داخل أكاديمية تساهيل" className="mt-5 flex flex-wrap items-center gap-1.5 text-sm font-black">
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="inline-flex items-center gap-1.5">
          {i > 0 && <ChevronLeft size={15} className="text-[var(--dim)]" aria-hidden />}
          {item.onClick
            ? <button type="button" onClick={item.onClick}
                className="min-h-11 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 transition hover:border-[var(--good)] active:scale-95">
                {item.label}
              </button>
            : <span aria-current="page" className="rounded-full bg-[var(--good-soft)] px-3.5 py-2">{item.label}</span>}
        </span>
      ))}
    </nav>
  );
}

function FavStar({ active, label, onToggle, busy }: {
  active: boolean; label: string; onToggle: () => void; busy: boolean;
}) {
  return (
    <button type="button" aria-pressed={active} aria-label={label} disabled={busy} onClick={(e) => { e.stopPropagation(); onToggle(); }}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 disabled:opacity-50 ${active ? "border-[var(--chalk)] bg-[var(--amber-soft)] text-[#8a6108]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
      <Star size={19} fill={active ? "currentColor" : "none"} />
    </button>
  );
}

export function TasahilPage(props: {
  platform: Platform; token?: string; go: (p: PageId) => void;
  goPay?: (level: "TASAHIL") => void;
}) {
  const qc = useQueryClient();
  const [view, setView] = useState<View>("home");
  const [categoryId, setCategoryId] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [specializationId, setSpecializationId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [search, setSearch] = useState("");
  const catalogQ = useQuery({
    queryKey: ["tasahil-catalog", props.token ?? ""],
    queryFn: () => api.getTasahilCatalog({ token: props.token }),
  });
  const catalog = catalogQ.data;
  const invalidate = () => { void qc.invalidateQueries({ queryKey: ["tasahil-catalog"] }); };
  const favMut = useMutation({
    mutationFn: (a: { kind: FavKind; id: string }) =>
      api.toggleTasahilFavorite({ token: props.token, kind: a.kind, id: a.id }),
    onSuccess: invalidate,
  });
  const setSpecMut = useMutation({
    mutationFn: (id: string) => api.setTasahilSpec({ token: props.token, specId: id }),
    onSuccess: invalidate,
  });
  const searchQ = useQuery({
    queryKey: ["tasahil-search", search.trim()],
    queryFn: () => api.searchTasahil({ token: props.token, query: search.trim() }),
    enabled: search.trim().length >= 2,
  });
  const facultyQ = useQuery({
    queryKey: ["tasahil-faculty", facultyId, props.token ?? ""],
    queryFn: () => api.getTasahilFaculty({ token: props.token, facultyId }),
    enabled: Boolean(facultyId) && (view === "faculty" || view === "department" || view === "specialization"),
  });
  const deptQ = useQuery({
    queryKey: ["tasahil-department", facultyId, deptId, specializationId, props.token ?? ""],
    queryFn: () => api.getTasahilDepartment({ token: props.token, facultyId, deptId, specializationId }),
    enabled: Boolean(facultyId && deptId) && (view === "department" || view === "specialization"),
  });

  const goView = (v: View) => { setView(v); window.scrollTo({ top: 0 }); };
  const openCategory = (id: string) => { setCategoryId(id); goView("category"); };
  const openFaculty = (id: string, catId?: string) => {
    if (catId) setCategoryId(catId);
    setFacultyId(id); setDeptId(""); goView("faculty");
  };
  const openDept = (fId: string, dId: string, catId?: string) => {
    if (catId) setCategoryId(catId);
    setFacultyId(fId); setDeptId(dId); setSpecializationId(""); goView("department");
  };
  const openSpecialization = (id: string) => { setSpecializationId(id); goView("specialization"); };
  const openLesson = (id: string) => { setLessonId(id); goView("lesson"); };
  // زر الاشتراك داخل تساهيل ينقل الطالب مباشرة لصفحة دفع تساهيل
  const subscribe = () => props.goPay ? props.goPay("TASAHIL") : props.go("fees");

  if (catalogQ.isPending) return <p className="py-16 text-center font-bold text-[var(--dim)]">جارٍ فتح أكاديمية تساهيل العلمي…</p>;
  if (!catalog) return (
    <div className="pt-8"><ErrorNote error={catalogQ.error} />
      <button type="button" onClick={() => void catalogQ.refetch()} className={`${btnPrimary} mt-4`}>حاول مرة أخرى</button>
    </div>
  );

  const category = catalog.categories.find((c) => c.id === categoryId);
  const facultyCard = catalog.categories.flatMap((c) => c.faculties.map((f) => ({ ...f, categoryId: c.id, categoryAr: c.ar })))
    .find((f) => f.id === facultyId);
  const myFaculty = catalog.categories.flatMap((c) => c.faculties)
    .find((f) => f.specId === catalog.mySpec);
  const favFacultyCards = catalog.categories.flatMap((c) => c.faculties.map((f) => ({ ...f, categoryId: c.id })))
    .filter((f) => catalog.favorites.faculties.includes(f.id));
  const toggleFav = (kind: FavKind, id: string) => {
    if (!props.platform.me) { props.go("account"); return; }
    favMut.mutate({ kind, id });
  };
  const crumbs: { label: string; onClick?: () => void }[] = [
    { label: "أكاديمية تساهيل", onClick: view !== "home" ? () => goView("home") : undefined },
  ];
  if (view === "faculties") crumbs.push({ label: "الكليات" });
  if ((view === "category" || view === "faculty" || view === "department" || view === "specialization") && category) {
    crumbs.push({ label: "الكليات", onClick: () => goView("faculties") });
    crumbs.push(view === "category"
      ? { label: category.ar }
      : { label: category.ar, onClick: () => goView("category") });
  }
  if ((view === "faculty" || view === "department" || view === "specialization") && facultyCard) {
    crumbs.push(view === "faculty"
      ? { label: facultyCard.ar }
      : { label: facultyCard.ar, onClick: () => goView("faculty") });
  }
  if ((view === "department" || view === "specialization") && facultyQ.data) {
    const dept = facultyQ.data.departments.find((d) => d.id === deptId);
    if (dept) crumbs.push(view === "department"
      ? { label: `قسم ${dept.ar}` }
      : { label: `قسم ${dept.ar}`, onClick: () => goView("department") });
  }
  if (view === "specialization" && deptQ.data?.specialization) {
    crumbs.push({ label: deptQ.data.specialization.ar });
  }
  if (view === "words") crumbs.push({ label: "قاموسي العلمي" });
  if (view === "admin") crumbs.push({ label: "إدارة محتوى تساهيل" });

  const openSearchResult = (r: NonNullable<typeof searchQ.data>["results"][number]) => {
    setSearch("");
    if (r.kind === "category") openCategory(r.categoryId);
    else if (r.kind === "faculty") openFaculty(r.facultyId, r.categoryId);
    else if (r.kind === "department") openDept(r.facultyId, r.deptId, r.categoryId);
    else if (r.kind === "specialization" || r.kind === "course") {
      setCategoryId(r.categoryId); setFacultyId(r.facultyId); setDeptId(r.deptId);
      setSpecializationId(r.specializationId); goView("specialization");
    }
    else if (r.lessonId) {
      if (r.facultyId) {
        setFacultyId(r.facultyId); setDeptId(r.deptId); setCategoryId(r.categoryId);
        setSpecializationId(r.specializationId);
      }
      if (catalog.hasAccess) openLesson(r.lessonId); else subscribe();
    } else if (r.specId) openFaculty(r.facultyId || r.specId, r.categoryId);
  };

  return (
    <div className="pt-5">
      {/* ترويسة الأكاديمية */}
      <section className="overflow-hidden rounded-[28px] text-white shadow-[0_10px_30px_rgba(10,74,48,.35)]"
        style={{ background: "linear-gradient(150deg, var(--board) 0%, var(--board-2) 100%)" }}>
        <div className="p-6 sm:p-9">
          <p className="en text-sm font-black tracking-wide text-[var(--chalk)]" dir="ltr">TASAHIL SCIENTIFIC ACADEMY</p>
          <h1 className="mt-2 text-3xl font-black leading-snug sm:text-4xl">أكاديمية تساهيل العلمي</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed opacity-95">
            جامعة إلكترونية لإنجليزية تخصصك: اختر كليتك، ثم قسمك، ثم تخصصك، ثم مقررك،
            وادرس منهجك من الأساسيات حتى الممارسة المهنية — الإنجليزية أولًا وشرح عربي يسهّل كل خطوة.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5 text-sm font-black">
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">{catalog.treeTotals.faculties} كلية</span>
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">{catalog.treeTotals.departments} قسمًا</span>
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">{catalog.treeTotals.publishedLessons} درسًا منشورًا</span>
            <span className="rounded-full bg-white/15 px-3.5 py-1.5">{catalog.treeTotals.inPrepLessons} درسًا متقدمًا قيد الإعداد</span>
            {catalog.hasAccess
              ? <span className="rounded-full bg-[var(--chalk)] px-3.5 py-1.5 text-[#241a02]">
                  {props.platform.access.allAccess ? "مفتوحة لك ضمن وصولك الشامل" : "اشتراكك مفعّل"} — أكملت {catalog.progress.completed} درسًا
                </span>
              : <span className="rounded-full bg-white/15 px-3.5 py-1.5">
                  الاشتراك: {catalog.price.feeSdg ? `${catalog.price.feeSdg.toLocaleString("ar-SD")} جنيه سوداني` : "الرسوم تُعلن فور ضبطها من الإدارة"}
                  {catalog.price.usd ? ` · ${catalog.price.usd.toLocaleString("ar-SD")} دولار` : ""} · {catalog.price.durationDays} يومًا
                  {props.platform.offers?.enabled
                    ? ` · مشمولة في العرض الترحيبي الشامل، وبعده خصم دائم ${props.platform.offers.postPercent}%`
                    : ""}
                </span>}
          </div>
          {/* البحث الذكي */}
          <label className="relative mt-6 block max-w-2xl">
            <span className="sr-only">ابحث عن كلية أو قسم أو تخصص أو مقرر أو درس أو مصطلح</span>
            <Search size={20} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input {...FIELDS.searchTasahil.query} value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالعربية أو الإنجليزية… مثال: Calibration، المعايرة، طب القلب، القانون الجنائي"
              className="min-h-[56px] w-full rounded-2xl border-2 border-transparent bg-white py-3 pe-4 ps-12 text-base font-bold text-[#17202a] outline-none focus:border-[var(--chalk)]" />
          </label>
          {search.trim().length >= 2 && (
            <div className="mt-3 max-w-2xl rounded-3xl bg-white p-3 text-[#17202a] shadow-xl" role="region" aria-label="نتائج البحث في تساهيل">
              {searchQ.isPending
                ? <p className="p-3 font-bold text-[var(--dim)]">جارٍ البحث في الكليات والأقسام والدروس والمصطلحات…</p>
                : (searchQ.data?.results.length ?? 0) === 0
                  ? <p className="p-3 font-bold text-[var(--dim)]">لا نتائج مطابقة — جرّب كلمة أخرى بالعربية أو الإنجليزية.</p>
                  : (
                    <ul className="grid max-h-[420px] gap-1 overflow-y-auto">
                      {searchQ.data?.results.map((r, i) => (
                        <li key={`${r.kind}-${r.lessonId}-${r.facultyId}-${r.deptId}-${i}`}>
                          <button type="button" onClick={() => openSearchResult(r)}
                            className="w-full rounded-2xl px-3.5 py-3 text-start transition hover:bg-[#f0f7f2] active:scale-[.99]">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-xs font-black">
                                {r.kind === "category" ? "تصنيف" : r.kind === "faculty" ? "كلية"
                                  : r.kind === "department" ? "قسم" : r.kind === "specialization" ? "تخصص" : r.kind === "course" ? "مقرر"
                                  : r.kind === "term" ? "مصطلح" : "درس"}
                              </span>
                              {r.status === "in_preparation" && (
                                <span className="rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-xs font-black">قيد الإعداد</span>
                              )}
                              <span className="font-black">{r.titleAr || r.titleEn}</span>
                              <span className="en text-sm font-bold text-[#5b6b7c]" dir="ltr">{r.titleEn}</span>
                            </span>
                            <span className="mt-0.5 block text-sm font-bold text-[#5b6b7c]">{r.pathAr}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
              <ErrorNote error={searchQ.error} />
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => goView("faculties")}
              className="inline-flex min-h-[56px] items-center gap-2.5 rounded-2xl bg-[var(--chalk)] px-7 py-3 text-lg font-black text-[#241a02] shadow-[0_4px_0_rgba(0,0,0,.3)] transition active:translate-y-[2px] active:shadow-none">
              <Library size={22} /> الكليات <span className="en" dir="ltr">FACULTIES</span>
            </button>
            {catalog.hasAccess && catalog.lastLesson && (
              <button type="button" onClick={() => openLesson(catalog.lastLesson?.id ?? "")}
                className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-white/50 px-6 py-3 font-black text-white transition active:scale-95">
                <Play size={19} /> متابعة دراستي
              </button>
            )}
            <button type="button" onClick={() => goView("words")}
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-white/50 px-6 py-3 font-black text-white transition active:scale-95">
              <Bookmark size={19} /> قاموسي العلمي{catalog.progress.dueWords ? ` (${catalog.progress.dueWords} مستحقة)` : ""}
            </button>
            {!catalog.hasAccess && (
              <button type="button" onClick={subscribe}
                className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-white/50 px-6 py-3 font-black text-white transition active:scale-95">
                <Lock size={18} /> ادفع واشترك في أكاديمية تساهيل
              </button>
            )}
          </div>
        </div>
        <nav aria-label="أقسام أكاديمية تساهيل" className="flex flex-wrap gap-2 border-t border-white/20 bg-black/15 px-4 py-3 sm:px-6">
          {([
            ["home", "الرئيسية", <Library key="i" size={17} />],
            ["faculties", "الكليات FACULTIES", <Building2 key="i" size={17} />],
            ["words", "قاموسي والمراجعة اليومية", <Bookmark key="i" size={17} />],
            ...(catalog.isOwner ? [["admin", "إدارة مناهج تساهيل", <Settings key="i" size={17} />] as const] : []),
          ] as [View, string, React.ReactNode][]).map(([v, label, icon]) => (
            <button key={v} type="button" aria-current={view === v ? "page" : undefined}
              onClick={() => goView(v)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 font-black transition active:scale-95 ${view === v ? "bg-[var(--chalk)] text-[#241a02]" : "bg-white/10 text-white hover:bg-white/20"}`}>
              {icon} {label}
            </button>
          ))}
        </nav>
      </section>

      {view !== "lesson" && <Breadcrumbs items={crumbs} />}
      <ErrorNote error={favMut.error ?? setSpecMut.error} />

      {view === "lesson" && (
        <TasahilLessonView token={props.token} lessonId={lessonId} go={props.go} goPay={props.goPay}
          isFavorite={catalog.favorites.lessons.includes(lessonId)}
          onToggleFavorite={() => toggleFav("lessons", lessonId)} favBusy={favMut.isPending}
          onBack={() => goView(specializationId ? "specialization" : deptId ? "department" : facultyId ? "faculty" : "home")} onDone={invalidate} />
      )}
      {view === "words" && <TasahilWordsView token={props.token} hasAccess={catalog.hasAccess} go={props.go} me={Boolean(props.platform.me)} onChanged={invalidate} />}
      {view === "admin" && catalog.isOwner && <TasahilAdmin catalog={catalog} token={props.token} onChanged={invalidate} />}

      {view === "faculties" && (
        <section className="mt-6" aria-label="تصنيفات الكليات">
          <h2 className="text-2xl font-black">الكليات <span className="en text-lg text-[var(--dim)]" dir="ltr">FACULTIES</span></h2>
          <p className="mt-1 text-[var(--dim)]">اختر تصنيفًا لتظهر كلياته فقط، ثم ادخل كليتك وقسمك وتخصصك ومقررك.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {catalog.categories.map((c) => (
              <button key={c.id} type="button" onClick={() => openCategory(c.id)}
                className="rounded-[28px] border-2 border-[var(--border)] bg-[var(--surface)] p-6 text-start shadow-[0_4px_16px_rgba(15,23,42,.06)] transition hover:border-[var(--good)] active:translate-y-[2px]">
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--good-soft)] text-[var(--board)]">
                  {ICONS[c.icon] ?? <Landmark size={28} />}
                </span>
                <span className="mt-4 block text-xl font-black leading-snug">{c.ar}</span>
                <span className="en mt-1 block text-sm font-black text-[var(--dim)]" dir="ltr">{c.en}</span>
                <span className="mt-2 block leading-relaxed text-[var(--dim)]">{c.descAr}</span>
                <span className="mt-4 flex flex-wrap gap-2 text-sm font-black">
                  <span className="rounded-full bg-[var(--bg)] px-3 py-1.5">{c.faculties.length} كلية</span>
                  <span className="rounded-full bg-[var(--bg)] px-3 py-1.5">
                    {c.faculties.reduce((n, f) => n + f.deptCount, 0)} قسمًا
                  </span>
                </span>
                <span className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white">
                  استعراض الكليات <ChevronLeft size={18} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {view === "category" && category && (
        <section className="mt-6" aria-label={category.ar}>
          <h2 className="text-2xl font-black">{category.ar}</h2>
          <p className="en mt-0.5 font-black text-[var(--dim)]" dir="ltr">{category.en}</p>
          <p className="mt-1 text-[var(--dim)]">{category.descAr}</p>
          {[...new Set(category.faculties.map((f) => f.groupAr))].map((group) => (
            <div key={group} className="mt-7">
              <h3 className="text-lg font-black">{group}</h3>
              <div className="mt-3 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {category.faculties.filter((f) => f.groupAr === group).map((f) => (
                  <article key={f.id} className="flex flex-col rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_2px_10px_rgba(15,23,42,.05)]">
                    <div className="flex items-start gap-3">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--good-soft)] text-[var(--board)]">
                        {ICONS[f.icon] ?? <Landmark size={26} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-black leading-snug">{f.ar}</h4>
                        <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{f.en}</p>
                      </div>
                      <FavStar active={catalog.favorites.faculties.includes(f.id)}
                        label={`حفظ ${f.ar} في المفضلة`} busy={favMut.isPending}
                        onToggle={() => toggleFav("faculties", f.id)} />
                    </div>
                    <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-[var(--dim)]">{f.descAr}</p>
                    <p className="mt-3 text-sm font-black text-[var(--dim)]">
                      {f.deptCount} قسمًا · {f.publishedLessons} درسًا منشورًا · {f.inPrepLessons} قيد الإعداد
                      {catalog.mySpec && f.specId === catalog.mySpec ? " · كليتي المختارة" : ""}
                    </p>
                    <button type="button" onClick={() => openFaculty(f.id, category.id)}
                      className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white transition active:translate-y-[2px]">
                      استعراض الأقسام <ChevronLeft size={18} />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          ))}
          {catalog.customItems.filter((i) => i.kind === "faculty" && (i.parentId === category.id || i.parentId === "")).length > 0 && (
            <div className="mt-7">
              <h3 className="text-lg font-black">كليات أضافتها الإدارة</h3>
              <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
                {catalog.customItems.filter((i) => i.kind === "faculty" && (i.parentId === category.id || i.parentId === "")).map((i) => (
                  <article key={i.id} className={cardCls}>
                    <h4 className="font-black">{i.titleAr || i.titleEn}</h4>
                    <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{i.titleEn}</p>
                    <div className="mt-3 grid gap-2">
                      {catalog.customItems.filter((x) => (x.kind === "spec" || x.kind === "department") && x.parentId === i.id).map((s) => (
                        <p key={s.id} className="rounded-2xl bg-[var(--bg)] px-4 py-3 font-black">
                          {s.titleAr || s.titleEn} <span className="en block text-sm text-[var(--dim)]" dir="ltr">{s.titleEn}</span>
                        </p>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {(view === "faculty" || view === "department" || view === "specialization") && (
        facultyQ.isPending
          ? <p className="py-14 text-center font-bold text-[var(--dim)]">جارٍ تحميل أقسام الكلية ومقرراتها…</p>
          : !facultyQ.data
            ? <div className="pt-6"><ErrorNote error={facultyQ.error} />
                <button type="button" onClick={() => goView("faculties")} className={`${btnGhost} mt-4`}>عودة إلى الكليات</button></div>
            : view === "faculty"
              ? <TasahilFacultyView data={facultyQ.data} catalog={catalog}
                  onDept={(dId) => openDept(facultyId, dId)}
                  onChoose={() => setSpecMut.mutate(facultyQ.data?.specId ?? "")}
                  choosing={setSpecMut.isPending} subscribe={subscribe}
                  toggleFav={toggleFav} favBusy={favMut.isPending} />
              : deptQ.isPending
                ? <p className="py-14 text-center font-bold text-[var(--dim)]">جارٍ تحميل تخصصات القسم ومقرراته…</p>
                : !deptQ.data
                  ? <div className="pt-6"><ErrorNote error={deptQ.error} />
                      <button type="button" onClick={() => goView("faculty")} className={`${btnGhost} mt-4`}>عودة إلى أقسام الكلية</button></div>
                  : view === "department"
                    ? <TasahilSpecializationsView data={deptQ.data} onSpecialization={openSpecialization} />
                    : <TasahilDepartmentView data={deptQ.data} catalog={catalog}
                        openLesson={(id) => catalog.hasAccess ? openLesson(id) : subscribe()} />
      )}

      {view === "home" && (
        <>
          {/* متابعة الدراسة وآخر ما درسته */}
          {(catalog.lastLesson || catalog.myCourses.length > 0) && (
            <section className="mt-7 grid gap-4 lg:grid-cols-2" aria-label="متابعة دراستي">
              {catalog.lastLesson && (
                <article className={cardCls}>
                  <h2 className="flex items-center gap-2 text-xl font-black"><Clock size={21} className="text-[var(--good)]" /> آخر ما درسته</h2>
                  <p className="mt-2 font-black">{catalog.lastLesson.titleAr}</p>
                  <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{catalog.lastLesson.titleEn}</p>
                  <p className="mt-1 text-sm font-bold text-[var(--dim)]">{catalog.lastLesson.pathAr}</p>
                  <button type="button" onClick={() => catalog.hasAccess && catalog.lastLesson ? openLesson(catalog.lastLesson.id) : subscribe()}
                    className={`${btnPrimary} mt-4`}>
                    <Play size={19} /> أكمل من حيث توقفت
                  </button>
                </article>
              )}
              {catalog.myCourses.length > 0 && (
                <article className={cardCls}>
                  <h2 className="flex items-center gap-2 text-xl font-black"><BookOpen size={21} className="text-[var(--good)]" /> مقرراتي التي بدأتها</h2>
                  <div className="mt-3 grid gap-3">
                    {catalog.myCourses.slice(0, 4).map((c) => (
                      <button key={c.specId} type="button" disabled={!c.facultyId}
                        onClick={() => c.facultyId && openFaculty(c.facultyId)}
                        className="rounded-2xl bg-[var(--bg)] p-4 text-start transition hover:ring-2 hover:ring-[var(--good)] active:translate-y-[1px] disabled:opacity-70">
                        <span className="flex items-center justify-between gap-3 font-black">
                          <span>{c.specAr}</span>
                          <span className="text-sm text-[var(--dim)]">{c.completed}/{c.total} درسًا · {c.total ? Math.round((c.completed / c.total) * 100) : 0}%</span>
                        </span>
                        <span className="mt-2 block"><ProgressBar value={c.completed} total={c.total} color="var(--good)" /></span>
                      </button>
                    ))}
                  </div>
                </article>
              )}
            </section>
          )}

          {/* كلياتي المفضلة والمقترحة */}
          {(favFacultyCards.length > 0 || catalog.recommended.length > 0 || myFaculty) && (
            <section className="mt-8" aria-label="كليات مقترحة ومفضلة">
              <h2 className="text-2xl font-black">{favFacultyCards.length > 0 ? "كلياتي المفضلة والمقترحة لك" : "تخصصات مقترحة لك"}</h2>
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {myFaculty && (
                  <button type="button" onClick={() => openFaculty(myFaculty.id)}
                    className="rounded-[24px] border-2 border-[var(--good)] bg-[var(--good-soft)] p-5 text-start transition active:translate-y-[2px]">
                    <GraduationCap size={26} className="text-[var(--board)]" />
                    <span className="mt-2 block font-black">كليتي المختارة: {myFaculty.ar}</span>
                    <span className="en block text-sm font-bold text-[var(--dim)]" dir="ltr">{myFaculty.en}</span>
                  </button>
                )}
                {favFacultyCards.map((f) => (
                  <button key={f.id} type="button" onClick={() => openFaculty(f.id, f.categoryId)}
                    className="rounded-[24px] border-2 border-[var(--chalk)] bg-[var(--surface)] p-5 text-start transition active:translate-y-[2px]">
                    <Star size={24} className="text-[#8a6108]" fill="currentColor" />
                    <span className="mt-2 block font-black">{f.ar}</span>
                    <span className="en block text-sm font-bold text-[var(--dim)]" dir="ltr">{f.en}</span>
                  </button>
                ))}
                {catalog.recommended.map((r) => (
                  <button key={r.specId} type="button" disabled={!r.facultyId}
                    onClick={() => r.facultyId && openFaculty(r.facultyId)}
                    className="rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 text-start transition hover:border-[var(--good)] active:translate-y-[2px] disabled:opacity-60">
                    <Sparkles size={24} className="text-[var(--coral)]" />
                    <span className="mt-2 block font-black">{r.ar}</span>
                    <span className="en block text-sm font-bold text-[var(--dim)]" dir="ltr">{r.en}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* المراحل: تأسيس + جامعية + مهنية */}
          <section className="mt-10" aria-label="مراحل أكاديمية تساهيل">
            <h2 className="text-2xl font-black">قبل تخصصك: مراحل التأسيس</h2>
            <p className="mt-1 text-[var(--dim)]">من الصفر إلى الجامعة: تأسيس عام، إنجليزية جامعية، ثم كليتك وتخصصك، وإنجليزية مهنية لسوق العمل.</p>
            <div className="mt-4 grid gap-4">
              {catalog.stages.map((stage, si) => {
                const done = stage.lessons.filter((l) => l.completed).length;
                return (
                  <article key={stage.id} className={cardCls}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--board)] font-black text-white">{si + 1}</span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-lg font-black">{stage.ar} <span className="en text-base text-[var(--dim)]">· {stage.en}</span></h3>
                        <p className="text-sm font-bold text-[var(--dim)]">{stage.lessons.length} درسًا منشورًا{catalog.hasAccess ? ` · أكملت ${done}` : ""}</p>
                      </div>
                    </div>
                    {catalog.hasAccess && <div className="mt-3"><ProgressBar value={done} total={stage.lessons.length} color="var(--good)" /></div>}
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {stage.lessons.map((l) => (
                        <button key={l.id} type="button"
                          onClick={() => catalog.hasAccess ? openLesson(l.id) : subscribe()}
                          className="flex min-h-[52px] items-center gap-2.5 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-start font-bold transition hover:border-[var(--good)] active:translate-y-[2px]">
                          {l.completed
                            ? <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--good)] text-white"><Check size={15} /></span>
                            : catalog.hasAccess
                              ? <BookOpen size={18} className="shrink-0 text-[var(--good)]" />
                              : <Lock size={17} className="shrink-0 text-[var(--dim)]" />}
                          <span className="min-w-0">
                            <span className="en block truncate font-black" dir="ltr">{l.titleEn}</span>
                            <span className="block truncate text-sm text-[var(--dim)]">{l.titleAr} · {l.minutes} دقيقة{l.totalQuestions ? ` · أفضل نتيجة ${l.bestScore}/${l.totalQuestions}` : ""}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className={`${cardCls} mt-8`} aria-label="كيف تدرس في تساهيل">
            <h2 className="flex items-center gap-2 text-xl font-black"><Sparkles size={21} className="text-[var(--coral)]" /> كيف تدرس في تساهيل؟</h2>
            <ol className="mt-3 grid gap-2.5 leading-relaxed sm:grid-cols-2">
              {[
                "اضغط «الكليات FACULTIES» واختر تصنيفك: هندسي وتكنولوجي، طبي وصحي، أو أدبي وعلمي وإداري.",
                "ادخل كليتك ثم قسمك ثم تخصصك، وستجد مقرراتك بوحداتها ودروسها وإنجازك في كل مقرر.",
                "الدروس المنشورة تفتح فورًا لاشتراكك؛ والدروس المتقدمة «قيد الإعداد» معلنة بصراحة وتُنشر بعد مراجعتها — لا نعرض منهجًا غير مكتمل على أنه مكتمل.",
                "اضغط أي مصطلح إنجليزي في الدرس لتظهر بطاقته الكاملة: معنى وتعريف ومرادفات وأضداد ونطق وIPA ومثال وسياق أكاديمي ومهني.",
                "احفظ كلياتك وأقسامك ودروسك المفضلة بالنجمة، وكلماتك الصعبة في قاموسك العلمي للمراجعة اليومية بالتكرار المتباعد.",
                "ابحث بالعربية أو الإنجليزية عن أي مصطلح مثل Calibration وسيظهر موقعه كاملًا داخل الهيكل وينقلك إلى درسه مباشرة.",
              ].map((t, i) => (
                <li key={t} className="flex gap-2.5 rounded-2xl bg-[var(--bg)] p-3.5 font-bold">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--board)] text-sm font-black text-white">{i + 1}</span>{t}
                </li>
              ))}
            </ol>
            {!catalog.hasAccess && (
              <p className={warnCls}>
                أنت ترى الآن كتالوج الأكاديمية وكلياتها وأقسامها وأسعارها. محتوى الدروس والمصطلحات والتمارين يُفتح
                بعد الاشتراك في «أكاديمية تساهيل العلمي» واعتماد الإدارة للدفع — والتحقق يتم على الخادم، لا بإخفاء الأزرار فقط.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function TasahilFacultyView(props: {
  data: FacultyData; catalog: Catalog;
  onDept: (deptId: string) => void; onChoose: () => void; choosing: boolean;
  subscribe: () => void; toggleFav: (kind: FavKind, id: string) => void; favBusy: boolean;
}) {
  const d = props.data;
  const isMine = props.catalog.mySpec !== "" && props.catalog.mySpec === d.specId;
  const customDepts = props.catalog.customItems
    .filter((i) => (i.kind === "department" || i.kind === "spec") && (i.parentId === d.facultyId || i.parentId === d.specId));
  return (
    <section className="mt-6" aria-label={`أقسام ${d.facultyAr}`}>
      <div className={cardCls}>
        <p className="text-sm font-black text-[var(--dim)]">{d.categoryAr} · <span className="en" dir="ltr">{d.categoryEn}</span></p>
        <h2 className="mt-1 text-2xl font-black sm:text-3xl">{d.facultyAr}</h2>
        <p className="en mt-0.5 text-lg font-bold text-[var(--dim)]" dir="ltr">{d.facultyEn}</p>
        <p className="mt-3 leading-relaxed text-[var(--dim)]">{d.descAr}</p>
        <p className="mt-3 font-black">
          {d.departments.length} قسمًا · كل قسم بتخصصه ومقرراته ووحداته ودروسه المنشورة وقيد الإعداد المعلنة بصراحة.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {!isMine
            ? <button type="button" disabled={props.choosing} onClick={props.onChoose} className={btnPrimary}>
                <GraduationCap size={19} /> {props.choosing ? "جارٍ الحفظ…" : "اختر هذه كليتي الجامعية"}
              </button>
            : <p className={successCls}><Check size={18} /> هذه كليتك المختارة — تظهر لك أولًا في الأكاديمية.</p>}
          {!d.hasAccess && (
            <button type="button" onClick={props.subscribe} className={btnGhost}>
              <Lock size={18} /> ادفع واشترك لفتح دروس هذه الكلية
            </button>
          )}
        </div>
      </div>
      <h3 className="mt-7 text-xl font-black">أقسام الكلية</h3>
      <div className="mt-3 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {d.departments.map((dept) => {
          const pct = dept.publishedLessons ? Math.round((dept.completedLessons / dept.publishedLessons) * 100) : 0;
          return (
            <article key={dept.id} className="flex flex-col rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_2px_10px_rgba(15,23,42,.05)]">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h4 className="font-black leading-snug">قسم {dept.ar}</h4>
                  <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{dept.en}</p>
                </div>
                <FavStar active={props.catalog.favorites.departments.includes(dept.id)}
                  label={`حفظ قسم ${dept.ar} في المفضلة`} busy={props.favBusy}
                  onToggle={() => props.toggleFav("departments", dept.id)} />
              </div>
              <p className="mt-2.5 flex-1 text-sm font-bold leading-relaxed text-[var(--dim)]">
                تخصص {dept.ar}: {dept.courseCount} مقررات · {dept.publishedLessons} درسًا منشورًا · {dept.inPrepLessons} درسًا متقدمًا قيد الإعداد
                {d.hasAccess ? ` · أكملت ${dept.completedLessons} (${pct}%)` : ""}
              </p>
              {d.hasAccess && <div className="mt-2"><ProgressBar value={dept.completedLessons} total={dept.publishedLessons} color="var(--good)" /></div>}
              <button type="button" onClick={() => props.onDept(dept.id)}
                className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white transition active:translate-y-[2px]">
                استعراض التخصصات <ChevronLeft size={18} />
              </button>
            </article>
          );
        })}
        {customDepts.map((i) => (
          <article key={i.id} className="rounded-[24px] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-5">
            <h4 className="font-black">{i.titleAr || i.titleEn}</h4>
            <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{i.titleEn}</p>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">قسم/تخصص أضافته الإدارة من نظام إدارة المناهج.</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function TasahilSpecializationsView(props: {
  data: DepartmentData; onSpecialization: (id: string) => void;
}) {
  const dept = props.data.dept;
  return (
    <section className="mt-6" aria-label={`تخصصات قسم ${dept.ar}`}>
      <div className={cardCls}>
        <p className="text-sm font-black text-[var(--dim)]">
          {props.data.categoryAr} ← {props.data.facultyAr} ← قسم {dept.ar}
        </p>
        <h2 className="mt-1 text-2xl font-black sm:text-3xl">قسم {dept.ar}</h2>
        <p className="en mt-0.5 text-lg font-bold text-[var(--dim)]" dir="ltr">{dept.en} Department</p>
        <p className="mt-3 leading-relaxed text-[var(--dim)]">
          اختر تخصصك الدقيق داخل القسم لتظهر مقرراته ووحداته ودروسه المنشورة وقيد الإعداد وإنجازك في كل مقرر.
        </p>
        <p className="mt-3 inline-flex rounded-full bg-[var(--amber-soft)] px-3.5 py-1.5 text-sm font-black">
          حالة المحتوى: {dept.contentStatusAr}
        </p>
      </div>
      <h3 className="mt-7 text-xl font-black">تخصصات القسم</h3>
      <div className="mt-3 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {props.data.specializations.map((sp) => (
          <article key={sp.id} className="flex flex-col rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_2px_10px_rgba(15,23,42,.05)]">
            <GraduationCap size={26} className="text-[var(--board)]" />
            <h4 className="mt-2 font-black leading-snug">{sp.ar}</h4>
            <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{sp.en}</p>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--dim)]">{sp.descAr}</p>
            <button type="button" onClick={() => props.onSpecialization(sp.id)}
              className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white transition active:translate-y-[2px]">
              استعراض المقررات <ChevronLeft size={18} />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function TasahilDepartmentView(props: {
  data: DepartmentData; catalog: Catalog;
  openLesson: (id: string) => void;
}) {
  const dept = props.data.dept;
  const customLessons = props.catalog.customItems
    .filter((i) => i.kind === "lesson" && (i.parentId === dept.id || i.parentId === dept.specId));
  return (
    <section className="mt-6" aria-label={`منهج تخصص ${dept.ar}`}>
      <div className={cardCls}>
        <p className="text-sm font-black text-[var(--dim)]">
          {props.data.categoryAr} ← {props.data.facultyAr} ← قسم {dept.ar} ← {props.data.specialization?.ar ?? `تخصص ${dept.ar}`}
        </p>
        <h2 className="mt-1 text-2xl font-black sm:text-3xl">{props.data.specialization?.ar ?? `تخصص ${dept.ar}`}</h2>
        <p className="en mt-0.5 text-lg font-bold text-[var(--dim)]" dir="ltr">{props.data.specialization?.en ?? `${dept.en} Specialization`}</p>
        <p className="mt-3 leading-relaxed text-[var(--dim)]">
          منهج التخصص كاملًا أمامك: {dept.courses.length} مقررات بوحداتها ودروسها. الدروس المنشورة
          ({dept.publishedLessons}) تدرسها الآن بأهداف وشرح إنجليزي وتسهيل عربي ومصطلحات ببطاقات كاملة
          وتمارين واختبار قصير وكتابة ومحادثة، والدروس المتقدمة ({dept.inPrepLessons}) معلنة «قيد الإعداد»
          وتُنشر تباعًا بعد مراجعتها العلمية واللغوية — لا نعرضها على أنها مكتملة.
          {props.data.hasAccess ? ` أنجزت ${dept.completedLessons} من الدروس المنشورة.` : ""}
        </p>
        {props.data.hasAccess && (
          <div className="mt-3"><ProgressBar value={dept.completedLessons} total={dept.publishedLessons} color="var(--good)" /></div>
        )}
      </div>

      {dept.courses.map((course) => {
        const lessons = course.units.flatMap((u) => u.lessons);
        const published = lessons.filter((l) => l.status === "published");
        const done = published.filter((l) => l.completed).length;
        const pct = published.length ? Math.round((done / published.length) * 100) : 0;
        return (
          <article key={course.id} className={`${cardCls} mt-6`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-[var(--dim)]">مقرر</p>
                <h3 className="text-xl font-black leading-snug">{course.ar}</h3>
                <p className="en text-sm font-bold text-[var(--dim)]" dir="ltr">{course.en}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{course.descAr}</p>
              </div>
              <span className="rounded-full bg-[var(--bg)] px-3.5 py-1.5 text-sm font-black">
                {published.length} منشورًا · {lessons.length - published.length} قيد الإعداد
                {props.data.hasAccess ? ` · إنجازك ${pct}%` : ""}
              </span>
            </div>
            {props.data.hasAccess && <div className="mt-3"><ProgressBar value={done} total={published.length} color="var(--good)" /></div>}
            {course.units.map((unit) => (
              <div key={unit.en} className="mt-5">
                <h4 className="font-black">{unit.ar} <span className="en text-sm font-bold text-[var(--dim)]" dir="ltr">· {unit.en}</span></h4>
                <div className="mt-2.5 grid gap-2">
                  {unit.lessons.map((l, i) => l.status === "in_preparation" ? (
                    <div key={l.id} aria-label={`${l.titleAr} — قيد الإعداد`}
                      className="flex min-h-[56px] items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 opacity-80">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--amber-soft)] font-black">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-black">{l.titleAr}</span>
                        <span className="en block truncate text-sm font-bold text-[var(--dim)]" dir="ltr">{l.titleEn}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[var(--amber-soft)] px-3 py-1 text-xs font-black">قيد الإعداد</span>
                    </div>
                  ) : (
                    <button key={l.id} type="button" onClick={() => props.openLesson(l.id)}
                      className="flex min-h-[56px] items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-start transition hover:border-[var(--good)] active:translate-y-[2px]">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-black ${l.completed ? "bg-[var(--good)] text-white" : "bg-[var(--good-soft)] text-[var(--board)]"}`}>
                        {l.completed ? <Check size={17} /> : props.data.hasAccess ? i + 1 : <Lock size={15} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-black">{l.titleAr}</span>
                        <span className="en block truncate text-sm font-bold text-[var(--dim)]" dir="ltr">{l.titleEn}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[var(--good-soft)] px-3 py-1 text-xs font-black">منشور</span>
                      <span className="hidden shrink-0 text-sm font-black text-[var(--dim)] sm:block">
                        {l.minutes} دقيقة{l.totalQuestions ? ` · ${l.bestScore}/${l.totalQuestions}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </article>
        );
      })}

      {customLessons.length > 0 && (
        <article className={`${cardCls} mt-6`}>
          <h3 className="text-xl font-black">دروس ومواد أضافتها الإدارة لهذا التخصص</h3>
          <div className="mt-3 grid gap-2">
            {customLessons.map((i) => (
              <button key={i.id} type="button" onClick={() => props.openLesson(`custom-${i.id}`)}
                className="flex min-h-[56px] items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-start font-black transition hover:border-[var(--good)] active:translate-y-[2px]">
                <BookOpen size={18} className="shrink-0 text-[var(--good)]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{i.titleAr || i.titleEn}</span>
                  <span className="en block truncate text-sm font-bold text-[var(--dim)]" dir="ltr">{i.titleEn}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[var(--good-soft)] px-3 py-1 text-xs font-black">منشور</span>
              </button>
            ))}
          </div>
        </article>
      )}
    </section>
  );
}

/* نص إنجليزي مصطلحاته قابلة للضغط */
function ClickableText({ text, terms, onTerm }: { text: string; terms: Term[]; onTerm: (t: Term) => void }) {
  const parts = useMemo(() => {
    const sorted = [...terms].sort((a, b) => b.word.length - a.word.length);
    let segments: { text: string; term?: Term }[] = [{ text }];
    for (const term of sorted) {
      const re = new RegExp(`(${term.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
      const next: { text: string; term?: Term }[] = [];
      for (const seg of segments) {
        if (seg.term) { next.push(seg); continue; }
        seg.text.split(re).forEach((piece) => {
          if (!piece) return;
          next.push(piece.toLowerCase() === term.word.toLowerCase() ? { text: piece, term } : { text: piece });
        });
      }
      segments = next;
    }
    return segments;
  }, [text, terms]);
  return (
    <p className="en text-lg leading-relaxed" dir="ltr">
      {parts.map((p, i) => p.term
        ? <button key={i} type="button" onClick={() => onTerm(p.term as Term)}
            aria-label={`شرح مصطلح ${p.term.word}`}
            className="rounded-md bg-[var(--amber-soft)] px-1 font-black text-[var(--text)] underline decoration-[var(--chalk)] decoration-2 underline-offset-4 transition hover:brightness-95">
            {p.text}
          </button>
        : <span key={i}>{p.text}</span>)}
    </p>
  );
}

function TermCardModal(props: {
  term: Term; status?: string; onClose: () => void;
  onWord: (action: "save" | "difficult" | "known" | "remove") => void; busy: boolean;
}) {
  const t = props.term;
  const rows: [string, string, boolean][] = [
    ["المعنى بالعربية Arabic Meaning", t.ar, false],
    ["التعريف بالإنجليزية English Definition", t.definitionEn, true],
    ["الشرح بالعربية Arabic Explanation", t.explanationAr, false],
    ["مرادفات إنجليزية English Synonyms", t.synonymsEn, true],
    ["مرادفات عربية Arabic Synonyms", t.synonymsAr, false],
    ["الأضداد Antonyms", t.antonyms, true],
    ["نوع الكلمة Word Type", t.type, true],
    ["مصطلحات مرتبطة Related Technical Terms", t.related, true],
    ["الاستخدام الأكاديمي Academic Context", t.academicUse, true],
    ["الاستخدام المهني Professional Context", t.professionalUse, true],
    ...(t.definitionAr ? [["التعريف بالعربية Arabic Definition", t.definitionAr, false] as [string, string, boolean]] : []),
    ...(t.abbreviation && t.abbreviation !== "—" ? [["الاختصار Abbreviation", t.abbreviation, true] as [string, string, boolean]] : []),
    ...(t.wordFamily ? [["العائلة اللغوية Word Family", t.wordFamily, true] as [string, string, boolean]] : []),
    ...(t.confusables ? [["فروق متقاربة لا تخلط بينها Confusables", t.confusables, false] as [string, string, boolean]] : []),
    ...(t.commonMistakes ? [["أخطاء شائعة Common Mistakes", t.commonMistakes, false] as [string, string, boolean]] : []),
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      role="dialog" aria-modal="true" aria-label={`بطاقة مصطلح ${t.word}`}>
      <button type="button" aria-label="إغلاق بطاقة المصطلح" onClick={props.onClose} className="absolute inset-0 h-full w-full" />
      <div className="slide-in relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-[var(--surface)] p-6 pb-safe shadow-2xl sm:rounded-[28px]">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="en text-3xl font-black leading-tight" dir="ltr">{t.word}</p>
            <p className="mt-1 text-lg font-black text-[var(--good)]">{t.ar}</p>
            <p className="mt-1 font-bold text-[var(--dim)]">
              النطق Pronunciation: {t.ipa ? <span className="en" dir="ltr">{t.ipa}</span> : "استمع بالصوت أسفل البطاقة"} · {t.type}
            </p>
          </div>
          <button type="button" aria-label="إغلاق" onClick={props.onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border)] active:scale-95 transition">
            <X size={19} />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <ListenBtn text={t.word} />
          <ListenBtn text={t.word} slow />
          <ListenBtn text={t.exampleEn} label="استمع إلى جملة المثال" />
        </div>
        <dl className="mt-5 grid gap-3">
          {rows.map(([label, value, ltr]) => (
            <div key={label} className="rounded-2xl bg-[var(--bg)] p-3.5">
              <dt className="text-sm font-black text-[var(--dim)]">{label}</dt>
              <dd className={ltr ? "en mt-0.5 font-bold leading-relaxed" : "mt-0.5 font-bold leading-relaxed"} dir={ltr ? "ltr" : undefined}>{value}</dd>
            </div>
          ))}
          <div className="rounded-2xl border-2 border-[var(--good)] bg-[var(--good-soft)] p-3.5">
            <dt className="text-sm font-black">جملة مثال Example Sentence</dt>
            <dd className="en mt-0.5 font-bold leading-relaxed" dir="ltr">{t.exampleEn}</dd>
            <dd className="mt-1 font-bold leading-relaxed">{t.exampleAr}</dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button type="button" disabled={props.busy} onClick={() => props.onWord("save")}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white transition active:scale-95 disabled:opacity-60">
            <Bookmark size={17} /> {props.status === "saved" ? "محفوظة في قاموسي" : "احفظ في قاموسي العلمي"}
          </button>
          <button type="button" disabled={props.busy} onClick={() => props.onWord("difficult")}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-[var(--coral)] px-5 py-2.5 font-black transition active:scale-95 disabled:opacity-60">
            كلمة صعبة
          </button>
          <button type="button" disabled={props.busy} onClick={() => props.onWord("known")}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-[var(--good)] px-5 py-2.5 font-black transition active:scale-95 disabled:opacity-60">
            <Check size={17} /> أعرفها
          </button>
          {props.status && (
            <button type="button" disabled={props.busy} onClick={() => props.onWord("remove")}
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-[var(--border)] px-5 py-2.5 font-black text-[var(--dim)] transition active:scale-95 disabled:opacity-60">
              إزالة من قاموسي
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TasahilLessonView(props: {
  token?: string; lessonId: string; go: (p: PageId) => void;
  goPay?: (level: "TASAHIL") => void;
  isFavorite: boolean; onToggleFavorite: () => void; favBusy: boolean;
  onBack: () => void; onDone: () => void;
}) {
  const qc = useQueryClient();
  const [term, setTerm] = useState<Term | null>(null);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [writing, setWriting] = useState("");
  const [transcript, setTranscript] = useState("");
  const lessonQ = useQuery({
    queryKey: ["tasahil-lesson", props.lessonId, props.token ?? ""],
    queryFn: () => api.getTasahilLesson({ token: props.token, lessonId: props.lessonId }),
  });
  const wordMut = useMutation({
    mutationFn: (a: { word: string; ar: string; action: "save" | "difficult" | "known" | "remove" }) =>
      api.tasahilWordAction({ token: props.token, word: a.word, ar: a.ar, action: a.action, grade: "good" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["tasahil-lesson"] });
      void qc.invalidateQueries({ queryKey: ["tasahil-words"] });
      props.onDone();
    },
  });
  const completeMut = useMutation({
    mutationFn: (a: { score: number; total: number }) =>
      api.completeTasahilLesson({ token: props.token, lessonId: props.lessonId, ...a }),
    onSuccess: props.onDone,
  });
  const writingMut = useMutation({
    mutationFn: (prompt: string) => api.gradeWriting({ token: props.token, level: "TASAHIL", prompt, text: writing }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["platform"] }); },
  });
  const speakingMut = useMutation({
    mutationFn: (prompt: string) => api.gradeSpeaking({ token: props.token, level: "TASAHIL", prompt, transcript }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["platform"] }); },
  });

  if (lessonQ.isPending) return <p className="py-14 text-center font-bold text-[var(--dim)]">جارٍ تحميل الدرس من الخادم…</p>;
  if (!lessonQ.data) return (
    <div className="pt-6">
      <div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <Lock size={40} className="mx-auto text-[var(--coral)]" />
        <h2 className="mt-3 text-xl font-black">هذا الدرس لطلاب أكاديمية تساهيل المفعّلين</h2>
        <ErrorNote error={lessonQ.error} />
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => props.goPay ? props.goPay("TASAHIL") : props.go("fees")} className={btnPrimary}>ادفع واشترك في تساهيل</button>
          <button type="button" onClick={props.onBack} className={btnGhost}>عودة</button>
        </div>
      </div>
    </div>
  );
  const lesson = lessonQ.data.lesson;
  const wordStates = new Map(lessonQ.data.wordStates.map((w) => [w.wordKey, w.status]));
  const score = lesson.exercises.filter((e, i) => picks[i] === e.answer).length;
  const allAnswered = lesson.exercises.every((_, i) => picks[i] !== undefined);

  return (
    <section className="mt-6" aria-label={`درس ${lesson.titleAr}`}>
      <Breadcrumbs items={[
        ...lessonQ.data.path.map((label) => ({ label, onClick: props.onBack })),
        { label: lesson.titleAr },
      ]} />
      <article className={`${cardCls} mt-3`}>
        <div className="flex items-start gap-3">
          <p className="min-w-0 flex-1 text-sm font-black text-[var(--dim)]">{lesson.unitAr} · <span className="en" dir="ltr">{lesson.unit}</span> · {lesson.minutes} دقيقة · درس منشور</p>
          <FavStar active={props.isFavorite} label="حفظ هذا الدرس في المفضلة" busy={props.favBusy} onToggle={props.onToggleFavorite} />
        </div>
        {lessonQ.data.media.imageUrl && (
          <img src={lessonQ.data.media.imageUrl} alt={`صورة توضيحية لدرس ${lesson.titleAr}`}
            className="mt-4 max-h-80 w-full rounded-3xl object-cover" loading="lazy" />
        )}
        {lessonQ.data.media.videoUrl && (
          <video src={lessonQ.data.media.videoUrl} controls controlsList="nodownload" disablePictureInPicture className="mt-4 w-full rounded-3xl" aria-label={`فيديو درس ${lesson.titleAr}`} />
        )}
        {lessonQ.data.media.audioUrl && (
          <audio src={lessonQ.data.media.audioUrl} controls controlsList="nodownload" className="mt-4 w-full" aria-label={`صوت درس ${lesson.titleAr}`} />
        )}
        {lessonQ.data.media.fileUrl && lessonQ.data.media.downloadable && (
          <a href={lessonQ.data.media.fileUrl} download target="_blank" rel="noreferrer"
            className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--board)] px-5 py-2.5 font-black text-white transition active:scale-95">
            <Download size={18} /> تنزيل مادة الدرس التي سمحت الإدارة بتنزيلها
          </a>
        )}
        <h2 className="mt-1.5 text-2xl font-black leading-snug sm:text-3xl">{lesson.titleAr}</h2>
        <p className="en mt-0.5 text-lg font-bold text-[var(--dim)]" dir="ltr">{lesson.titleEn}</p>

        <h3 className="mt-6 font-black">أهداف التعلم Learning Objectives</h3>
        <ul className="mt-2 grid gap-1.5">
          {lesson.objectives.map((o) => (
            <li key={o} className="en flex gap-2 font-bold leading-relaxed" dir="ltr">
              <Check size={17} className="mt-1 shrink-0 text-[var(--good)]" /> {o}
            </li>
          ))}
        </ul>

        <h3 className="mt-6 font-black">المقدمة Introduction</h3>
        <div className="mt-2"><ClickableText text={lesson.introEn} terms={lesson.terms} onTerm={setTerm} /></div>
        <div className="mt-3"><ListenBtn text={`${lesson.titleEn}. ${lesson.introEn}`} label="استمع إلى مقدمة الدرس" /></div>

        <h3 className="mt-6 font-black">الشرح الأكاديمي Academic Explanation <span className="text-sm text-[var(--dim)]">(اضغط أي مصطلح مظلل لشرحه)</span></h3>
        <div className="mt-2"><ClickableText text={lesson.explanationEn} terms={lesson.terms} onTerm={setTerm} /></div>

        <h3 className="mt-6 font-black">التسهيل بالعربية</h3>
        <p className="mt-2 text-lg leading-relaxed">{lesson.facilitationAr}</p>

        <h3 className="mt-6 font-black">المصطلحات الأساسية Key Terms</h3>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {lesson.terms.map((t) => (
            <button key={t.word} type="button" onClick={() => setTerm(t)}
              aria-label={`بطاقة مصطلح ${t.word}`}
              className="flex min-h-[58px] items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-start transition hover:border-[var(--chalk)] active:translate-y-[2px]">
              <span className="min-w-0 flex-1">
                <span className="en block truncate font-black" dir="ltr">{t.word}{t.ipa ? `  ${t.ipa}` : ""}</span>
                <span className="block truncate text-sm font-bold text-[var(--dim)]">{t.ar}</span>
              </span>
              {wordStates.has(t.word.toLowerCase()) && (
                <span className="shrink-0 rounded-full bg-[var(--good-soft)] px-2.5 py-1 text-xs font-black">
                  {wordStates.get(t.word.toLowerCase()) === "difficult" ? "صعبة" : wordStates.get(t.word.toLowerCase()) === "known" ? "أعرفها" : "محفوظة"}
                </span>
              )}
              <Volume2 size={17} className="shrink-0 text-[var(--dim)]" />
            </button>
          ))}
        </div>

        <h3 className="mt-6 font-black">جمل أكاديمية من التخصص Academic Sentences</h3>
        <div className="mt-3 grid gap-2.5">
          {lesson.sentences.map((s) => (
            <div key={s.en} className="rounded-2xl bg-[var(--bg)] p-4">
              <ClickableText text={s.en} terms={lesson.terms} onTerm={setTerm} />
              <p className="mt-1 font-bold text-[var(--dim)]">{s.ar}</p>
              <button type="button" onClick={() => speak(s.en)} aria-label={`استمع إلى: ${s.en}`}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--chalk)] px-4 py-1.5 text-sm font-black text-[#241a02] active:scale-95 transition">
                <Volume2 size={15} /> استمع وكرر
              </button>
            </div>
          ))}
        </div>
      </article>

      {/* التدريبات والاختبار القصير */}
      <article className={`${cardCls} mt-5`}>
        <h3 className="text-xl font-black">تدريبات عملية واختبار قصير</h3>
        <p className="mt-1 font-bold text-[var(--dim)]">اختيار من متعدد · صح وخطأ · أكمل الفراغ · ترجمة — أجب عن الكل ثم سلّم لتُحفظ نتيجتك.</p>
        <div className="mt-4 grid gap-5">
          {lesson.exercises.map((e, i) => (
            <fieldset key={i} className="rounded-2xl bg-[var(--bg)] p-4">
              <legend className="px-1 font-black">
                {i + 1}. {e.type === "mcq" ? "اختيار من متعدد" : e.type === "true_false" ? "صح أم خطأ" : e.type === "fill_blank" ? "أكمل الفراغ" : "ترجمة"}
              </legend>
              <p className="font-bold leading-relaxed">{e.q}</p>
              <div className="mt-3 grid gap-2">
                {e.options.map((opt, oi) => {
                  const picked = picks[i] === oi;
                  const state = submitted
                    ? oi === e.answer ? "border-[var(--good)] bg-[var(--good-soft)]"
                      : picked ? "border-[var(--coral)] bg-[var(--amber-soft)]" : "border-[var(--border)] bg-[var(--surface)]"
                    : picked ? "border-[var(--board)] bg-[var(--good-soft)]" : "border-[var(--border)] bg-[var(--surface)]";
                  return (
                    <button key={oi} type="button" aria-pressed={picked} disabled={submitted}
                      onClick={() => setPicks((p) => ({ ...p, [i]: oi }))}
                      className={`min-h-12 rounded-2xl border-2 px-4 py-2.5 text-start font-bold transition active:translate-y-[1px] ${state}`}>
                      {opt}
                    </button>
                  );
                })}
              </div>
              {submitted && (
                <p className={`mt-3 font-black ${picks[i] === e.answer ? "text-[var(--good)]" : "text-[var(--coral)]"}`}>
                  {picks[i] === e.answer ? "صح! أحسنت." : `الإجابة الصحيحة: ${e.options[e.answer]}`} <span className="block text-sm font-bold text-[var(--dim)]">{e.explain}</span>
                </p>
              )}
            </fieldset>
          ))}
        </div>
        {!submitted ? (
          <button type="button" disabled={!allAnswered || completeMut.isPending}
            onClick={() => { setSubmitted(true); completeMut.mutate({ score, total: lesson.exercises.length }); }}
            className={`${btnPrimary} mt-5`}>
            <Trophy size={19} /> {allAnswered ? "سلّم الاختبار القصير واحفظ نتيجتي" : `أجب عن كل الأسئلة (${Object.keys(picks).length}/${lesson.exercises.length})`}
          </button>
        ) : (
          <div className="mt-5">
            <p className={successCls}>
              <Trophy size={19} /> نتيجتك {score} من {lesson.exercises.length}
              {completeMut.data?.completed ? " — أُكمل الدرس وحُفظ تقدمك." : " — راجع الشرح وحاول مرة أخرى لإكمال الدرس (النصف فأكثر)."}
            </p>
            <button type="button" onClick={() => { setPicks({}); setSubmitted(false); }} className={`${btnGhost} mt-3`}>
              <RotateCcw size={17} /> إعادة التدريبات
            </button>
          </div>
        )}
        <ErrorNote error={completeMut.error} />
      </article>

      {/* كتابة ومحادثة */}
      <article className={`${cardCls} mt-5`}>
        <h3 className="flex items-center gap-2 text-xl font-black"><PenLine size={20} className="text-[var(--good)]" /> مهمة الكتابة Writing Task</h3>
        <p className="en mt-2 font-bold leading-relaxed" dir="ltr">{lesson.writingPrompt}</p>
        <label className="mt-3 block">
          <span className={labelCls}>اكتب إجابتك بالإنجليزية (30 حرفًا على الأقل)</span>
          <textarea {...FIELDS.gradeWriting.text} value={writing} onChange={(e) => setWriting(e.target.value)} rows={5} dir="ltr"
            className={`${inputCls} en`} placeholder="Write your paragraph here…" />
        </label>
        <button type="button" disabled={writingMut.isPending || writing.trim().length < 30}
          onClick={() => writingMut.mutate(lesson.writingPrompt)} className={`${btnPrimary} mt-3`}>
          {writingMut.isPending ? "جارٍ التصحيح…" : "صحّح كتابتي واحفظ النتيجة"}
        </button>
        {writingMut.data && <p className={successCls}><Check size={18} /> صُححت كتابتك وحُفظت نتيجتها في حسابك — التفاصيل في صفحة الاختبارات والتقييم.</p>}
        <ErrorNote error={writingMut.error} />

        <h3 className="mt-8 text-xl font-black">مهمة المحادثة Speaking Task</h3>
        <p className="en mt-2 font-bold leading-relaxed" dir="ltr">{lesson.speakingPrompt}</p>
        <div className="mt-3">
          <VoiceRecorder target={lesson.sentences[0]?.en ?? lesson.titleEn} onTranscript={setTranscript} />
        </div>
        <label className="mt-3 block">
          <span className={labelCls}>النص المسموع من تسجيلك (يُقيَّم من النص، دون ادعاء تحليل صوتي للنطق)</span>
          <textarea {...FIELDS.gradeSpeaking.transcript} value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={3} dir="ltr"
            className={`${inputCls} en`} placeholder="Your spoken answer will appear here, or type it…" />
        </label>
        <button type="button" disabled={speakingMut.isPending || transcript.trim().length < 3}
          onClick={() => speakingMut.mutate(lesson.speakingPrompt)} className={`${btnPrimary} mt-3`}>
          {speakingMut.isPending ? "جارٍ التقييم…" : "قيّم محادثتي واحفظ النتيجة"}
        </button>
        {speakingMut.data && <p className={successCls}><Check size={18} /> قُيّمت محادثتك من النص المسموع وحُفظت نتيجتها — التفاصيل في صفحة الاختبارات والتقييم.</p>}
        <ErrorNote error={speakingMut.error} />
      </article>

      <article className={`${cardCls} mt-5`}>
        <h3 className="text-xl font-black">ملخص الدرس وواجبك</h3>
        <p className="mt-2 leading-relaxed">{lesson.summaryAr}</p>
        <p className="mt-2 font-bold text-[var(--dim)]">
          واجب منزلي: احفظ مصطلحات الدرس في قاموسك العلمي، واكتب فقرة الكتابة، وسجّل محادثتك — ثم راجع كلماتك
          المستحقة غدًا في «قاموسي العلمي والمراجعة اليومية». ومشروع تطبيقي: لخّص صفحة من مرجع تخصصك مستخدمًا خمسة مصطلحات من هذا الدرس.
        </p>
        <button type="button" onClick={props.onBack} className={`${btnGhost} mt-4`}>عودة إلى منهج التخصص والدرس التالي</button>
      </article>

      {term && (
        <TermCardModal term={term} status={wordStates.get(term.word.toLowerCase())}
          busy={wordMut.isPending} onClose={() => setTerm(null)}
          onWord={(action) => wordMut.mutate({ word: term.word, ar: term.ar, action })} />
      )}
      <ErrorNote error={wordMut.error} />
    </section>
  );
}

function TasahilWordsView(props: {
  token?: string; hasAccess: boolean; go: (p: PageId) => void; me: boolean; onChanged: () => void;
}) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"due" | "saved" | "difficult" | "known" | "all">("due");
  const [revealed, setRevealed] = useState<string>("");
  const wordsQ = useQuery({
    queryKey: ["tasahil-words", props.token ?? ""],
    queryFn: () => api.getTasahilWords({ token: props.token }),
    enabled: props.hasAccess,
  });
  const reviewMut = useMutation({
    mutationFn: (a: { word: string; ar: string; grade: "again" | "hard" | "good" | "easy" }) =>
      api.tasahilWordAction({ token: props.token, word: a.word, ar: a.ar, action: "review", grade: a.grade }),
    onSuccess: () => {
      setRevealed("");
      void qc.invalidateQueries({ queryKey: ["tasahil-words"] });
      props.onChanged();
    },
  });
  if (!props.hasAccess) return (
    <div className="pt-6">
      <div className={`${cardCls} mx-auto max-w-xl text-center`}>
        <Lock size={40} className="mx-auto text-[var(--coral)]" />
        <h2 className="mt-3 text-xl font-black">قاموسك العلمي لطلاب تساهيل المفعّلين</h2>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">اشترك في أكاديمية تساهيل العلمي لتبني قاموسك الخاص: كلمات محفوظة وصعبة ومراجعة يومية بالتكرار المتباعد.</p>
        <button type="button" onClick={() => props.go(props.me ? "fees" : "account")} className={`${btnPrimary} mt-5`}>
          {props.me ? "الرسوم وإكمال الاشتراك" : "إنشاء حساب والاشتراك"}
        </button>
      </div>
    </div>
  );
  const words = wordsQ.data?.words ?? [];
  const shown = words.filter((w) =>
    filter === "all" ? true : filter === "due" ? w.due : w.status === filter);
  const counts = {
    due: words.filter((w) => w.due).length,
    saved: words.filter((w) => w.status === "saved").length,
    difficult: words.filter((w) => w.status === "difficult").length,
    known: words.filter((w) => w.status === "known").length,
    all: words.length,
  };
  return (
    <section className="mt-6" aria-label="قاموسي العلمي والمراجعة اليومية">
      <h2 className="text-2xl font-black">قاموسي العلمي والمراجعة اليومية</h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        سجل كلماتك التي تعلمتها وقائمة كلماتك الصعبة. راجع المستحقة اليوم: حاول تذكّر المعنى قبل كشفه،
        ثم قيّم نفسك بصدق — «نسيت» تعيدها غدًا، و«سهلة» تباعد مراجعتها أكثر (تكرار متباعد).
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {([
          ["due", `مستحقة اليوم (${counts.due})`], ["saved", `محفوظة (${counts.saved})`],
          ["difficult", `صعبة (${counts.difficult})`], ["known", `أعرفها (${counts.known})`],
          ["all", `الكل (${counts.all})`],
        ] as [typeof filter, string][]).map(([f, label]) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`min-h-11 rounded-full border-2 px-4 py-2 font-black transition active:scale-95 ${filter === f ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>
      {wordsQ.isPending ? <p className="py-10 text-center font-bold text-[var(--dim)]">جارٍ تحميل قاموسك…</p>
        : shown.length === 0 ? (
          <p className={`${cardCls} mt-5 text-center font-bold text-[var(--dim)]`}>
            {filter === "due" ? "لا كلمات مستحقة للمراجعة الآن — أحسنت! ادرس درسًا جديدًا واحفظ مصطلحاته."
              : "لا كلمات هنا بعد. افتح أي درس واضغط مصطلحًا ثم «احفظ في قاموسي العلمي»."}
          </p>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {shown.map((w) => (
              <article key={w.wordKey} className={cardCls}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="en text-2xl font-black" dir="ltr">{w.word}</p>
                    {revealed === w.wordKey || filter !== "due"
                      ? <p className="mt-1 text-lg font-black text-[var(--good)]">{w.ar || "—"}</p>
                      : <button type="button" onClick={() => setRevealed(w.wordKey)}
                          className="mt-1 font-black text-[var(--coral)] underline">حاول التذكّر أولًا… اكشف المعنى</button>}
                    <p className="mt-1 text-sm font-bold text-[var(--dim)]">
                      {w.status === "difficult" ? "كلمة صعبة" : w.status === "known" ? "أعرفها" : "محفوظة"} ·
                      مراجعات {w.reviews} · الفترة الحالية {w.intervalDays} {w.intervalDays === 1 ? "يوم" : "أيام"} ·
                      {w.due ? " مستحقة الآن" : ` التالية ${w.dueAt.slice(0, 10)}`}
                    </p>
                  </div>
                  <button type="button" onClick={() => speak(w.word)} aria-label={`استمع إلى نطق ${w.word}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--chalk)] text-[#241a02] active:scale-95 transition">
                    <Volume2 size={18} />
                  </button>
                </div>
                {(revealed === w.wordKey || filter !== "due") && (
                  <div className="mt-4 grid grid-cols-4 gap-2">
                    {([
                      ["again", "نسيت"], ["hard", "صعبة"], ["good", "جيدة"], ["easy", "سهلة"],
                    ] as ["again" | "hard" | "good" | "easy", string][]).map(([grade, label]) => (
                      <button key={grade} type="button" disabled={reviewMut.isPending}
                        onClick={() => reviewMut.mutate({ word: w.word, ar: w.ar, grade })}
                        className="min-h-11 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-2 py-2 font-black transition hover:border-[var(--good)] active:scale-95 disabled:opacity-60">
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      <ErrorNote error={wordsQ.error ?? reviewMut.error} />
    </section>
  );
}

export function TasahilAdmin({ catalog, token, onChanged }: { catalog: Catalog; token?: string; onChanged: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    id: "", kind: "lesson" as "category" | "faculty" | "department" | "spec" | "subfield" | "course" | "unit" | "lesson" | "term" | "file" | "exam",
    parentId: "", titleEn: "", titleAr: "", status: "draft" as "published" | "draft",
    objectives: "", explanationEn: "", facilitationAr: "", summaryAr: "",
    videoUrl: "", audioUrl: "", imageUrl: "", fileUrl: "", downloadable: false,
  });
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const listQ = useQuery({ queryKey: ["tasahil-admin", token ?? ""], queryFn: () => api.adminTasahilList({ token }) });
  const upsertMut = useMutation({
    mutationFn: () => api.adminTasahilUpsert({
      token,
      id: form.id, kind: form.kind, parentId: form.parentId.trim(),
      titleEn: form.titleEn.trim(), titleAr: form.titleAr.trim(), status: form.status, sortOrder: 0,
      bodyJson: JSON.stringify({
        objectives: form.objectives, explanationEn: form.explanationEn,
        facilitationAr: form.facilitationAr, summaryAr: form.summaryAr,
        introEn: form.explanationEn, writingPrompt: "", speakingPrompt: "",
        videoUrl: form.videoUrl.trim(), audioUrl: form.audioUrl.trim(),
        imageUrl: form.imageUrl.trim(), fileUrl: form.fileUrl.trim(),
        downloadable: form.downloadable ? "1" : "",
      }),
    }),
    onSuccess: () => {
      setNotice(form.status === "published" ? "نُشر العنصر وأصبح ظاهرًا في الأكاديمية." : "حُفظ كمسودة للمراجعة قبل النشر.");
      setForm({ ...form, id: "", titleEn: "", titleAr: "", objectives: "", explanationEn: "", facilitationAr: "", summaryAr: "", videoUrl: "", audioUrl: "", imageUrl: "", fileUrl: "", downloadable: false });
      void qc.invalidateQueries({ queryKey: ["tasahil-admin"] });
      onChanged();
    },
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => api.adminTasahilDelete({ token, id }),
    onSuccess: () => {
      setConfirmDelete("");
      void qc.invalidateQueries({ queryKey: ["tasahil-admin"] });
      onChanged();
    },
  });
  const specIds = catalog.faculties.flatMap((f) => f.specs.map((s) => s.id));
  const parentIds = [
    ...catalog.categories.map((c) => c.id),
    ...catalog.categories.flatMap((c) => c.faculties.map((f) => f.id)),
    ...specIds,
    ...catalog.customItems.map((i) => i.id),
  ];
  const KIND_AR: Record<string, string> = {
    category: "تصنيف كليات", faculty: "كلية", department: "قسم", spec: "تخصص",
    subfield: "تخصص فرعي", course: "مقرر", unit: "وحدة", lesson: "درس",
    term: "مصطلح", file: "ملف/مرجع", exam: "اختبار",
  };
  return (
    <section className="mt-6" aria-label="إدارة محتوى أكاديمية تساهيل">
      <h2 className="text-2xl font-black">إدارة محتوى تساهيل — نظام إدارة المناهج</h2>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        أدر الهيكل كاملًا دون تعديل البرمجة: تصنيف، كلية، قسم، تخصص، مقرر، وحدة، درس، مصطلح، ملف/مرجع أو اختبار.
        احفظ مسودة أولًا لمراجعة الجودة العلمية والترجمة، ثم انشر. الأب: كلية جديدة أبها تصنيف
        (engineering-faculties / medical-faculties / arts-faculties)، وقسم جديد أبه معرّف الكلية،
        ودرس جديد أبه معرّف القسم أو التخصص (مثال biomedical-engineering). دروس «قيد الإعداد» المتقدمة
        تُستبدل هنا بدروس منشورة بعد مراجعتها. أسعار الأكاديمية ومدتها من «الإدارة ← الأسعار والرسوم».
      </p>
      <form noValidate className={`${cardCls} mt-5 grid gap-4`}
        onSubmit={(e) => {
          e.preventDefault();
          if (form.titleEn.trim().length < 2) { setNotice("اكتب العنوان بالإنجليزية أولًا."); return; }
          setNotice(""); upsertMut.mutate();
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className={labelCls}>نوع العنصر</span>
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })} className={inputCls}>
              <option value="category">تصنيف كليات</option>
              <option value="faculty">كلية</option>
              <option value="department">قسم</option>
              <option value="spec">تخصص</option>
              <option value="subfield">تخصص فرعي</option>
              <option value="course">مقرر / مادة</option>
              <option value="unit">وحدة دراسية</option>
              <option value="lesson">درس</option>
              <option value="term">مصطلح</option>
              <option value="file">ملف / مرجع</option>
              <option value="exam">اختبار</option>
            </select></label>
          <label><span className={labelCls}>المعرّف الأب (كلية/تخصص)</span>
            <input {...FIELDS.adminTasahilUpsert.parentId} value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}
              list="tasahil-parents" dir="ltr" className={`${inputCls} en`} placeholder="biomedical-engineering" />
            <datalist id="tasahil-parents">
              {parentIds.map((id) => <option key={id} value={id} />)}
            </datalist></label>
          <label><span className={labelCls}>العنوان بالإنجليزية *</span>
            <input {...FIELDS.adminTasahilUpsert.titleEn} value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              dir="ltr" className={`${inputCls} en`} placeholder="Advanced Medical Imaging" /></label>
          <label><span className={labelCls}>العنوان بالعربية</span>
            <input {...FIELDS.adminTasahilUpsert.titleAr} value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })}
              className={inputCls} placeholder="التصوير الطبي المتقدم" /></label>
        </div>
        {form.kind === "lesson" && (
          <>
            <label><span className={labelCls}>أهداف التعلم (هدف في كل سطر، بالإنجليزية)</span>
              <textarea value={form.objectives} onChange={(e) => setForm({ ...form, objectives: e.target.value })}
                rows={3} dir="ltr" className={`${inputCls} en`} /></label>
            <label><span className={labelCls}>الشرح الأكاديمي بالإنجليزية</span>
              <textarea value={form.explanationEn} onChange={(e) => setForm({ ...form, explanationEn: e.target.value })}
                rows={5} dir="ltr" className={`${inputCls} en`} /></label>
            <label><span className={labelCls}>التسهيل والشرح بالعربية</span>
              <textarea value={form.facilitationAr} onChange={(e) => setForm({ ...form, facilitationAr: e.target.value })}
                rows={4} className={inputCls} /></label>
            <label><span className={labelCls}>ملخص الدرس بالعربية</span>
              <textarea value={form.summaryAr} onChange={(e) => setForm({ ...form, summaryAr: e.target.value })}
                rows={2} className={inputCls} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelCls}>رابط فيديو الدرس (اختياري)</span>
                <input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  dir="ltr" className={`${inputCls} en`} placeholder="https://…" /></label>
              <label><span className={labelCls}>رابط صوت الدرس (اختياري)</span>
                <input value={form.audioUrl} onChange={(e) => setForm({ ...form, audioUrl: e.target.value })}
                  dir="ltr" className={`${inputCls} en`} placeholder="https://…" /></label>
              <label><span className={labelCls}>رابط صورة توضيحية (اختياري)</span>
                <input value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  dir="ltr" className={`${inputCls} en`} placeholder="https://…" /></label>
              <label><span className={labelCls}>رابط ملف/مرجع الدرس (اختياري)</span>
                <input value={form.fileUrl} onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
                  dir="ltr" className={`${inputCls} en`} placeholder="https://…" /></label>
            </div>
            <label className="flex min-h-12 items-center gap-3 font-black">
              <input type="checkbox" checked={form.downloadable}
                onChange={(e) => setForm({ ...form, downloadable: e.target.checked })}
                className="h-6 w-6 accent-[#0b6e3f]" />
              السماح للطالب بتنزيل ملف هذا الدرس
            </label>
          </>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 font-black">
            الحالة:
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as typeof form.status })}
              className="min-h-12 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-black">
              <option value="draft">مسودة للمراجعة</option>
              <option value="published">منشور</option>
            </select>
          </label>
          <button type="submit" disabled={upsertMut.isPending} className={btnPrimary}>
            {form.id ? <Save size={18} /> : <Plus size={18} />}
            {upsertMut.isPending ? "جارٍ الحفظ…" : form.id ? "حفظ التعديل" : "إضافة العنصر"}
          </button>
          {form.id && (
            <button type="button" className={btnGhost}
              onClick={() => setForm({ ...form, id: "", titleEn: "", titleAr: "" })}>إلغاء التعديل</button>
          )}
        </div>
        {notice && <p className={successCls}><Check size={18} /> {notice}</p>}
        <ErrorNote error={upsertMut.error} />
      </form>

      <h3 className="mt-8 text-xl font-black">عناصر المحتوى المضافة ({listQ.data?.items.length ?? 0})</h3>
      {listQ.isPending ? <p className="py-6 font-bold text-[var(--dim)]">جارٍ التحميل…</p>
        : (listQ.data?.items.length ?? 0) === 0
          ? <p className="mt-2 font-bold text-[var(--dim)]">لا عناصر مضافة بعد — المنهج الأساسي الكامل يعمل، وأضف هنا التوسعات والمراجعات.</p>
          : (
            <div className="mt-3 grid gap-2.5">
              {listQ.data?.items.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-4">
                  <span className={`rounded-full px-3 py-1 text-xs font-black ${i.status === "published" ? "bg-[var(--good-soft)]" : "bg-[var(--amber-soft)]"}`}>
                    {i.status === "published" ? "منشور" : "مسودة"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-black">{i.titleAr || i.titleEn} <span className="en text-sm text-[var(--dim)]">· {i.titleEn}</span></span>
                    <span className="block text-sm font-bold text-[var(--dim)]">
                      {KIND_AR[i.kind] ?? i.kind}
                      {i.parentId ? ` · الأب: ${i.parentId}` : ""} · آخر تحديث {i.updatedAt.slice(0, 10)}
                    </span>
                  </span>
                  <button type="button" className={btnGhost}
                    onClick={() => {
                      let body: Record<string, string> = {};
                      try { body = JSON.parse(i.bodyJson) as Record<string, string>; } catch { body = {}; }
                      setForm({
                        id: i.id, kind: i.kind as typeof form.kind, parentId: i.parentId,
                        titleEn: i.titleEn, titleAr: i.titleAr, status: i.status as typeof form.status,
                        objectives: body.objectives ?? "", explanationEn: body.explanationEn ?? "",
                        facilitationAr: body.facilitationAr ?? "", summaryAr: body.summaryAr ?? "",
                        videoUrl: body.videoUrl ?? "", audioUrl: body.audioUrl ?? "",
                        imageUrl: body.imageUrl ?? "", fileUrl: body.fileUrl ?? "",
                        downloadable: body.downloadable === "1",
                      });
                      window.scrollTo({ top: 0 });
                    }}>تعديل</button>
                  {confirmDelete === i.id ? (
                    <>
                      <button type="button" disabled={deleteMut.isPending} onClick={() => deleteMut.mutate(i.id)}
                        className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--coral)] px-4 py-2.5 font-black text-white active:scale-95 transition">
                        تأكيد الحذف
                      </button>
                      <button type="button" className={btnGhost} onClick={() => setConfirmDelete("")}>إلغاء</button>
                    </>
                  ) : (
                    <button type="button" aria-label={`حذف ${i.titleEn}`} onClick={() => setConfirmDelete(i.id)}
                      className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[var(--border)] text-[var(--coral)] active:scale-95 transition">
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
      <ErrorNote error={listQ.error ?? deleteMut.error} />

      <h3 className="mt-8 text-xl font-black">تقدم طلاب تساهيل</h3>
      {(listQ.data?.studentProgress.length ?? 0) === 0
        ? <p className="mt-2 font-bold text-[var(--dim)]">لا تقدم مسجل بعد في الأكاديمية.</p>
        : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {listQ.data?.studentProgress.map((s) => (
              <div key={s.userId} className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="font-black">{s.userName}</p>
                <p className="mt-0.5 font-bold text-[var(--dim)]">دروس مكتملة {s.completedLessons} · كلمات في قاموسه {s.savedWords}</p>
              </div>
            ))}
          </div>
        )}
      <p className="mt-6 flex items-center gap-2 font-bold text-[var(--dim)]">
        <HeartPulse size={17} /> إدارة المدرسين والمراجعين ومراجعة الجودة تتم من لوحة إدارة المنصة وغرفة الإدارة الخاصة، والمحتوى هنا يبقى مسودة حتى تعتمده وتنشره بنفسك.
      </p>
    </section>
  );
}
