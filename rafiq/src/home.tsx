import { useState } from "react";
import { EN, L, LOCALE, PCT } from "./i18n";
import { Q, ar, ayahIndex, ayahNo, juzPages, pageLabel, pageOf, pageRange, suraLen, suraName, suraOf, suraTitle } from "./quran";
import { DAY, deleteSessions, getState, khatmaToday, planIndex, planPortion, setMemorized, setPagesMemorized, setState, startOfDay, useStore, type Session } from "./store";
import { TafsirSheet, shareAyah } from "./reader";
import { duePages } from "./srs";
import { startSeries } from "./series";
import { streakOf } from "./progress";
import { Icon, Ring, Sheet, TopBar, fmtDate, fmtMins, go } from "./ui";
import { Empty } from "./mushaf";
import { deleteRecordings } from "./recordings";
import { BackupCard, EngineBanner } from "./extras";

const pctOf = (s: Session) => (s.total ? Math.round((s.ok / s.total) * 100) : 0);
const ayatOf = (s: Session) => s.to - s.from + 1;

/** pages due for review today, in order */
export function reviewQueue() {
  return duePages(getState().pages);
}

/** well-known ayat for "ayah of the day" (sura, ayah) — the text itself comes from the verified mushaf data */
const DAILY: [number, number][] = [
  [2, 255], [2, 286], [3, 8], [3, 190], [13, 28], [2, 152], [2, 186], [39, 53], [94, 5], [65, 3], [20, 114], [17, 9], [29, 69], [2, 201], [3, 139],
  [14, 7], [16, 97], [33, 41], [40, 60], [73, 4], [54, 17], [25, 74], [59, 21], [38, 29], [47, 24], [2, 45], [2, 153], [3, 200], [8, 2], [57, 16],
];
export const dailyAyah = (t = Date.now()) => {
  const [s, n] = DAILY[Math.floor(startOfDay(t) / DAY) % DAILY.length];
  return ayahIndex(s - 1, n);
};

export function HomePage() {
  const st = useStore((s) => s);
  const [tafsir, setTafsir] = useState<number | null>(null);
  const today = startOfDay();
  const due = duePages(st.pages);
  const doneToday = Object.values(st.pages).filter((r) => r.last >= today).length;
  const memCount = Object.values(st.pages).filter((r) => r.mem).length;
  const last = st.sessions.find((s) => s.variant !== "test");
  const nextFrom = last && ayahNo(last.to) < suraLen(last.sura) ? ayahNo(last.to) + 1 : null;
  const hour = new Date().getHours();
  const hello = hour < 5 ? L("طابت ليلتك", "Good night") : hour < 12 ? L("صباح الخير", "Good morning") : hour < 18 ? L("طاب يومك", "Good afternoon") : L("مساء الخير", "Good evening");
  const streak = streakOf(st.sessions);
  const kt = st.khatma ? khatmaToday(st.khatma) : null;
  const por = st.plan ? planPortion(st.plan) : null;
  const planDoneToday = !!st.plan && st.sessions.some((s) => s.at >= today && s.variant === "hide" && st.plan && planIndex(st.plan, s.to) >= 0 && planIndex(st.plan, s.to) < st.plan.done);
  const da = dailyAyah();
  const hijri = new Date().toLocaleDateString(EN ? "en-GB-u-ca-islamic-umalqura" : "ar-SY-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric" });
  const greg = new Date().toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });

  // today's three tasks, like a teacher's daily plan
  const tasks: { icon: string; tone: string; title: string; sub: string; done: boolean; href: string; testid?: string }[] = [
    {
      icon: "repeat",
      tone: "bg-gold-50 text-gold-700",
      title: L("مراجعة المحفوظ", "Review"),
      sub: due.length
        ? L(`${ar(due.length)} صفحة اليوم`, `${due.length} page${due.length > 1 ? "s" : ""} today`)
        : memCount
          ? doneToday
            ? L("أنجزت مراجعة اليوم", "Today's review is done")
            : L("لا مراجعة اليوم", "Nothing due today")
          : L("علّم ما تحفظه", "Mark what you know"),
      done: !due.length && memCount > 0,
      href: due.length ? `#/rp/${due[0]}/voice` : "#/hifz",
      testid: "start-review",
    },
    {
      icon: "target",
      tone: "bg-brand-50 text-brand-700",
      title: L("حفظ جديد", "New memorization"),
      sub: por ? `${suraName(suraOf(por[0]))} ${ar(ayahNo(por[0]))}–${ar(ayahNo(por[1]))}` : L("أنشئ خطة حفظ", "Make a plan"),
      done: planDoneToday,
      href: "#/plan",
      testid: "go-plan",
    },
    {
      icon: "book",
      tone: "bg-sky-50 text-sky-700",
      title: L("وِرد التلاوة", "Daily reading"),
      sub: kt ? (kt.done ? L("أتممت وِرد اليوم", "Done for today") : L(`بقي ${ar(kt.left)} صفحة`, `${kt.left} pages left`)) : L("ابدأ ختمة", "Start a khatma"),
      done: !!kt?.done,
      href: kt && !kt.done ? `#/read/${st.khatma!.pos}` : "#/khatma",
      testid: "go-khatma",
    },
  ];
  const doneN = tasks.filter((t) => t.done).length;
  const readPage = st.lastRead?.page ?? 1;

  return (
    <div className="pb-28">
      <div className="pattern-bg relative overflow-hidden rounded-b-[2.25rem] px-5 pt-[max(env(safe-area-inset-top),16px)] pb-16 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] text-gold-100/80">
              {hello}
              {st.settings.name ? L(`، ${st.settings.name}`, `, ${st.settings.name}`) : ""}
            </div>
            <h1 className="mt-0.5 text-[28px] font-bold leading-tight">{L("رفيق الحفظ", "Rafiq al-Hifz")}</h1>
            <div className="mt-1 text-xs text-white/70">
              {greg} · {hijri}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {streak > 0 && (
              <button onClick={() => go("#/stats")} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold ring-1 ring-white/15" aria-label={L("الأيام المتتالية", "Day streak")}>
                <Icon name="flame" className="size-4 text-gold-300" />
                {ar(streak)}
              </button>
            )}
            <button onClick={() => go("#/settings")} className="grid size-9 place-items-center rounded-full bg-white/10 ring-1 ring-white/15" aria-label={L("الإعدادات", "Settings")}>
              <Icon name="gear" className="size-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative z-10 -mt-12 space-y-5 px-4">
        <EngineBanner />
        {/* the two things most opened: read on, recite */}
        <section className="grid grid-cols-2 gap-3">
          <button onClick={() => go(st.lastRead ? `#/read/${st.lastRead.page}/${st.lastRead.ayah}` : "#/read/1")} className="card flex flex-col items-start gap-3 p-4 text-start" data-testid="continue-read">
            <span className="grid size-11 place-items-center rounded-2xl bg-sky-50 text-sky-700">
              <Icon name="book" className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-stone-900">{st.lastRead ? L("تابع القراءة", "Continue reading") : L("افتح المصحف", "Open the mushaf")}</span>
              <span className="block truncate text-xs text-stone-500">
                {suraName(suraOf(pageRange(readPage)[0]))} · {L("ص", "p.")} {ar(readPage)}
              </span>
            </span>
          </button>
          <button onClick={() => go(last && nextFrom ? `#/setup/${last.sura}/${nextFrom}` : "#/setup")} className="card flex flex-col items-start gap-3 bg-brand-700 p-4 text-start text-white" data-testid="new-recite">
            <span className="grid size-11 place-items-center rounded-2xl bg-white/15">
              <Icon name="mic" className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">{last && nextFrom ? L("تابع التسميع", "Continue reciting") : L("ابدأ التسميع", "Start reciting")}</span>
              <span className="block truncate text-xs text-white/70">
                {last && nextFrom ? L(`${suraName(last.sura)} من الآية ${ar(nextFrom)}`, `${suraName(last.sura)} from ayah ${nextFrom}`) : L("اقرأ غيباً ويتابعك", "Recite, it follows you")}
              </span>
            </span>
          </button>
        </section>

        {/* today */}
        <section className="card overflow-hidden" data-testid="today">
          <div className="flex items-center justify-between px-4 pt-4 pb-1">
            <h2 className="font-bold text-brand-900">{L("اليوم", "Today")}</h2>
            <span className="text-xs text-stone-500">{doneN === tasks.length ? L("أتممت مهام اليوم 🌿", "All done today 🌿") : L(`${ar(doneN)} من ${ar(tasks.length)}`, `${doneN} of ${tasks.length}`)}</span>
          </div>
          <div className="divide-y divide-stone-100">
            {tasks.map((t) => (
              <button key={t.title} onClick={() => go(t.href)} className="flex w-full items-center gap-3 px-4 py-3 text-start" data-testid={t.testid}>
                <span className={`relative grid size-10 shrink-0 place-items-center rounded-2xl ${t.tone}`}>
                  <Icon name={t.icon} className="size-5" />
                  {t.done && (
                    <span className="absolute -end-1 -top-1 grid size-5 place-items-center rounded-full bg-brand-600 text-white ring-2 ring-white">
                      <Icon name="check" className="size-3" />
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{t.title}</div>
                  <div className="truncate text-xs text-stone-500">{t.sub}</div>
                </div>
                <Icon name="next" className="size-5 shrink-0 text-stone-300" />
              </button>
            ))}
          </div>
        </section>

        {/* quick actions */}
        <section className="grid grid-cols-4 gap-2" data-testid="quick">
          <Quick icon="bulb" label={L("اختبرني", "Test me")} href="#/test" tone="bg-gold-500 text-white" testid="go-test" />
          <Quick icon="headphones" label={L("استماع", "Listen")} href={`#/read/${readPage}`} tone="bg-sky-600 text-white" />
          <Quick icon="star" label={L("حفظي", "My hifz")} href="#/hifz" tone="bg-brand-600 text-white" />
          <Quick icon="users" label={L("مع شيخي", "My teacher")} href="#/school" tone="bg-emerald-600 text-white" testid="go-school" />
        </section>

        {/* ayah of the day */}
        <BackupCard />
        <section className="card overflow-hidden" data-testid="daily-ayah">
          <div className="flex items-center justify-between px-4 pt-3">
            <span className="flex items-center gap-2 text-sm font-bold text-gold-700">
              <Icon name="sparkle" className="size-4" />
              {L("آية اليوم", "Ayah of the day")}
            </span>
            <span className="text-xs text-stone-500">
              {suraName(suraOf(da))} · {ar(ayahNo(da))}
            </span>
          </div>
          <button onClick={() => setTafsir(da)} className="quran block w-full px-4 pt-2 pb-3 !text-[22px] !leading-[2.1] text-stone-800">
            {Q().ayat[da]}
          </button>
          <div className="flex gap-2 px-3 pb-3">
            <button className="chip bg-white ring-stone-200" onClick={() => setTafsir(da)}>
              {L("التفسير", "Tafsir")}
            </button>
            <button className="chip bg-white ring-stone-200" onClick={() => go(`#/read/${pageOf(da)}/${da}`)}>
              {L("في المصحف", "In the mushaf")}
            </button>
            <button className="chip ms-auto bg-white ring-stone-200" onClick={() => shareAyah(da)} aria-label={L("مشاركة", "Share")}>
              <Icon name="share" className="size-4" />
            </button>
          </div>
        </section>
      </div>
      <TafsirSheet ayah={tafsir} onChange={setTafsir} />
    </div>
  );
}

function Quick({ icon, label, href, tone, testid }: { icon: string; label: string; href: string; tone: string; testid?: string }) {
  return (
    <button onClick={() => go(href)} className="flex flex-col items-center gap-1.5" data-testid={testid}>
      <span className={`grid size-14 place-items-center rounded-[1.35rem] shadow-sm ${tone}`}>
        <Icon name={icon} className="size-6" />
      </span>
      <span className="text-xs font-bold text-stone-700">{label}</span>
    </button>
  );
}

/** a page number coloured by how well it is memorized */
export function PageBadge({ p, score, small }: { p: number; score: number; small?: boolean }) {
  const c = score < 0 ? "bg-stone-100 text-stone-500" : score >= 90 ? "bg-brand-600 text-white" : score >= 75 ? "bg-gold-500 text-white" : "bg-rose-500 text-white";
  return <span className={`grid shrink-0 place-items-center rounded-xl font-bold ${small ? "size-9 text-xs" : "size-10 text-sm"} ${c}`}>{ar(p)}</span>;
}

export function SessionRow({ s, sel, onSel }: { s: Session; sel?: boolean; onSel?: () => void }) {
  const p = pctOf(s);
  return (
    <button onClick={() => (onSel ? onSel() : go(`#/result/${s.id}`))} className={`card flex w-full items-center gap-3 p-3 text-start ${sel ? "ring-2 ring-rose-400" : ""}`} data-testid="session-row">
      {onSel && <span className={`grid size-6 shrink-0 place-items-center rounded-md ring-2 ${sel ? "bg-rose-500 text-white ring-rose-500" : "ring-stone-300"}`}>{sel && <Icon name="check" className="size-4" />}</span>}
      <span className={p >= 90 ? "text-brand-600" : p >= 70 ? "text-gold-500" : "text-rose-500"}>
        <Ring pct={p / 100} size={46} stroke={5}>
          <span className="text-[11px] font-bold text-stone-700">{ar(p)}{PCT}</span>
        </Ring>
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">
          {suraTitle(s.sura)} <span className="text-sm font-normal text-stone-500">({ar(ayahNo(s.from))}–{ar(ayahNo(s.to))})</span>
        </div>
        <div className="text-xs text-stone-500">
          {fmtDate(s.at)} · {fmtMins(s.secs)} · {s.mode === "voice" ? L("بالصوت", "voice") : L("ذاتي", "self")} · {ar(s.err + s.skip)} {L("خطأ", "mistakes")}
        </div>
      </div>
      {!onSel && <Icon name="next" className="size-5 text-stone-300" />}
    </button>
  );
}

export function HistoryPage() {
  const sessions = useStore((s) => s.sessions);
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [ask, setAsk] = useState<"sel" | "all" | null>(null);
  const del = () => {
    const ids = ask === "all" ? "all" : sel;
    deleteSessions(ids);
    deleteRecordings(ids);
    setSel([]);
    setAsk(null);
    setEdit(false);
  };
  return (
    <div className="pb-36">
      <TopBar
        title={L("سجل التسميع", "Recitation history")}
        sub={L(`${ar(sessions.length)} جلسة`, `${sessions.length} sessions`)}
        onBack={() => go("#/")}
        right={
          sessions.length > 0 && (
            <button onClick={() => (setEdit(!edit), setSel([]))} className={`chip ${edit ? "bg-stone-800 text-white ring-stone-800" : "bg-white text-rose-600 ring-rose-200"}`} data-testid="history-edit">
              {edit ? L("تم", "Done") : L("حذف", "Delete")}
            </button>
          )
        }
      />
      <div className="space-y-2 px-4">
        {sessions.length ? (
          sessions.map((s) => <SessionRow key={s.id} s={s} sel={sel.includes(s.id)} onSel={edit ? () => setSel(sel.includes(s.id) ? sel.filter((x) => x !== s.id) : [...sel, s.id]) : undefined} />)
        ) : (
          <Empty icon="list" text={L("لا توجد جلسات بعد.", "No sessions yet.")} />
        )}
      </div>
      {edit && (
        <div className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-lg gap-2 border-t border-stone-200 bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur">
          <button className="btn-primary flex-1 !bg-rose-600" disabled={!sel.length} onClick={() => setAsk("sel")} data-testid="delete-selected">
            {L("حذف المحدَّد", "Delete selected")} ({ar(sel.length)})
          </button>
          <button className="btn-soft flex-1 !text-rose-600" onClick={() => setAsk("all")} data-testid="delete-all">
            {L("حذف السجل كله", "Delete all")}
          </button>
        </div>
      )}
      <Sheet open={ask !== null} onClose={() => setAsk(null)} title={ask === "all" ? L("حذف السجل كله؟", "Delete all history?") : L(`حذف ${ar(sel.length)} من الجلسات؟`, `Delete ${sel.length} sessions?`)}>
        <p className="mb-4 text-sm leading-7 text-stone-600">{L("تُحذف الجلسات وتسجيلاتها الصوتية من هذا الجهاز. يبقى تقدّمك في الحفظ والمراجعة كما هو.", "Sessions and their recordings are deleted from this device. Your memorization and review progress stays.")}</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary !bg-rose-600" onClick={del} data-testid="confirm-delete">
            {L("حذف", "Delete")}
          </button>
          <button className="btn-soft" onClick={() => setAsk(null)}>
            {L("إلغاء", "Cancel")}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

export function HifzPage({ juz: j0 }: { juz?: number }) {
  const pages = useStore((s) => s.pages);
  const perDay = useStore((s) => s.settings.perDay);
  const [pick, setPick] = useState(false);
  const [juz, setJuz] = useState(j0 ?? 30);
  const [sel, setSel] = useState<number | null>(null);
  const mem = Object.keys(pages).map(Number).filter((p) => pages[p].mem);
  const ps = juzPages(juz);
  const allOn = ps.every((p) => pages[p]?.mem);
  const r = sel !== null ? pages[sel] : undefined;
  return (
    <div className="pb-28">
      <TopBar
        title={L("حفظي ومراجعتي", "My hifz and review")}
        sub={L(`${ar(mem.length)} صفحة محفوظة من 604`, `${mem.length} of 604 pages memorized`)}
        right={
          <button onClick={() => setPick(true)} className="chip bg-brand-700 text-white ring-brand-700" data-testid="add-hifz">
            {L("+ سور", "+ Suras")}
          </button>
        }
      />
      <div className="space-y-4 px-4">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => go("#/plan")} className="card flex items-center gap-2 p-3 text-start font-bold" data-testid="hifz-plan">
            <span className="grid size-10 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <Icon name="target" className="size-5" />
            </span>
            {L("خطة الحفظ", "Memorization plan")}
          </button>
          <button onClick={() => go("#/weak")} className="card flex items-center gap-2 p-3 text-start font-bold">
            <span className="grid size-10 place-items-center rounded-2xl bg-rose-50 text-rose-600">
              <Icon name="repeat" className="size-5" />
            </span>
            {L("مواضع أخطائي", "My weak spots")}
          </button>
        </div>
        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-bold text-brand-900">{L("نسبة المحفوظ من القرآن", "Quran memorized")}</span>
            <span className="font-bold text-gold-700">{ar(((mem.length / 604) * 100).toFixed(1))}{PCT}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-gradient-to-l from-brand-600 to-gold-500" style={{ width: `${(mem.length / 604) * 100}%` }} />
          </div>
          <p className="mt-3 text-xs leading-6 text-stone-500">
            {L(`لكل صفحة موعد مراجعة خاص بها: كلما سمّعتها متقنة (90% فأكثر) تباعد موعدها (يوم، ثم 3 أيام، ثم أسبوع فأكثر)، وإذا ضعفت (أقل من 75%) عادت في اليوم التالي. لا يزيد ما يُعرض عليك على ${ar(perDay)} صفحات جديدة في اليوم.`, `Each page has its own review date: recited well (90%+) it moves further (1 day, 3 days, a week and more); weak (under 75%) it comes back tomorrow. At most ${perDay} new pages a day.`)}
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-stone-500">
            <Legend c="bg-brand-600" t={L("متقنة", "Strong")} />
            <Legend c="bg-gold-500" t={L("متوسطة", "Medium")} />
            <Legend c="bg-rose-500" t={L("ضعيفة", "Weak")} />
            <Legend c="bg-stone-200" t={L("محفوظة لم تُسمَّع", "Memorized, not recited")} />
            <Legend c="bg-white ring-1 ring-stone-200" t={L("غير محفوظة", "Not memorized")} />
          </div>
        </div>

        <div className="card p-4">
          <div className="mb-3 flex items-center gap-2">
            <select value={juz} onChange={(e) => setJuz(+e.target.value)} className="flex-1 rounded-2xl bg-stone-50 px-3 py-2 font-bold ring-1 ring-stone-200" data-testid="juz-select">
              {Array.from({ length: 30 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {L("الجزء", "Juz")} {ar(i + 1)}
                </option>
              ))}
            </select>
            <button className={`chip ${allOn ? "bg-white ring-stone-200" : "bg-brand-700 text-white ring-brand-700"}`} onClick={() => setPagesMemorized(ps, !allOn)} data-testid="juz-all">
              {allOn ? L("إلغاء الكل", "Clear all") : L("أحفظه كله", "I know it all")}
            </button>
          </div>
          <p className="mb-2 text-xs text-stone-500">{L("اضغط على الصفحة لتعلّمها محفوظة أو لتسمّعها.", "Tap a page to mark it memorized or recite it.")}</p>
          <div className="grid grid-cols-6 gap-2" data-testid="page-grid">
            {ps.map((p) => {
              const x = pages[p];
              const on = x?.mem;
              const c = !on ? "bg-white text-stone-400 ring-1 ring-stone-200" : x.score < 0 ? "bg-stone-200 text-stone-700" : x.score >= 90 ? "bg-brand-600 text-white" : x.score >= 75 ? "bg-gold-500 text-white" : "bg-rose-500 text-white";
              return (
                <button key={p} onClick={() => setSel(p)} className={`relative rounded-xl py-2 text-sm font-bold ${c}`} data-page={p}>
                  {ar(p)}
                  {on && isPageDue(x) && <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-rose-500 ring-2 ring-white" />}
                </button>
              );
            })}
          </div>
        </div>
        <button className="btn-soft w-full" onClick={() => go("#/weak")}>
          <Icon name="repeat" className="size-5 text-rose-500" />
          {L("مواضع أخطائي", "My weak spots")}
        </button>
      </div>

      <Sheet open={sel !== null} onClose={() => setSel(null)} title={sel !== null ? `${L("الصفحة", "Page")} ${ar(sel)} · ${pageLabel(sel)}` : ""}>
        {sel !== null && (
          <div className="space-y-3">
            {r?.mem && (
              <div className="rounded-2xl bg-stone-50 p-3 text-sm text-stone-600">
                {r.last ? L(`آخر تسميع ${fmtDate(r.last)} بنتيجة ${ar(r.score)}% · `, `Last recited ${fmtDate(r.last)} at ${r.score}% · `) : L("لم تُسمَّع بعد · ", "Not recited yet · ")}
                {L("المراجعة", "Review")} {isPageDue(r) ? L("اليوم", "today") : fmtDate(r.due)}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button className="btn-primary" onClick={() => go(`#/rp/${sel}/voice`)}>
                <Icon name="mic" className="size-5" /> {L("سمِّعها", "Recite")}
              </button>
              <button className="btn-soft" onClick={() => go(`#/read/${sel}`)}>
                <Icon name="book" className="size-5" /> {L("اقرأها", "Read")}
              </button>
              <button
                className="btn-soft col-span-2"
                onClick={() => {
                  setPagesMemorized([sel], !r?.mem);
                  setSel(null);
                }}
                data-testid="toggle-page"
              >
                {r?.mem ? L("ليست محفوظة", "Not memorized") : L("علّمها محفوظة", "Mark memorized")}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={pick} onClose={() => setPick(false)} title={L("السور التي أحفظها", "Suras I know")}>
        <SuraPicker />
        <button className="btn-primary mt-4 w-full" onClick={() => setPick(false)}>
          {L("تم", "Done")}
        </button>
      </Sheet>
    </div>
  );
}
const Legend = ({ c, t }: { c: string; t: string }) => (
  <span className="flex items-center gap-1">
    <span className={`size-3 rounded ${c}`} />
    {t}
  </span>
);
const isPageDue = (r: { due: number }) => r.due <= startOfDay() + DAY - 1;

function SuraPicker() {
  const hifz = useStore((s) => s.hifz);
  return (
    <>
      <div className="mb-3 flex gap-2">
        <button className="chip flex-1 bg-white ring-stone-200" onClick={() => Q().suras.forEach((_, i) => i >= 77 && setMemorized(i, true))}>
          {L("جزء عمّ كاملاً", "All of juz Amma")}
        </button>
        <button className="chip flex-1 bg-white ring-stone-200" onClick={() => Q().suras.forEach((_, i) => i >= 66 && i < 77 && setMemorized(i, true))}>
          {L("جزء تبارك", "Juz Tabarak")}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {Q().suras.map((s, i) => {
          const on = !!hifz[i]?.memorized;
          return (
            <button key={i} onClick={() => setMemorized(i, !on)} className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-start text-sm ring-1 ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
              <span className={`text-xs ${on ? "text-gold-300" : "text-stone-400"}`}>{ar(i + 1)}</span>
              <span className="truncate font-bold">{suraName(i)}</span>
              {on && <Icon name="check" className="ms-auto size-4" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------------- test me: start from a random verse and continue ----------------
export function TestMePage() {
  const pages = useStore((s) => s.pages);
  const memP = Object.keys(pages).map(Number).filter((p) => pages[p].mem);
  const [scope, setScope] = useState<"mem" | "sura" | "juz">(memP.length ? "mem" : "sura");
  const [sura, setSura] = useState(77);
  const [juz, setJuz] = useState(30);
  const [count, setCount] = useState(2);
  const [n, setN] = useState(5);
  const pick = () => {
    const pool: number[] = [];
    let label = "";
    if (scope === "mem") {
      for (const p of memP) {
        const [a, b] = pageRange(p);
        for (let x = a; x < b; x++) pool.push(x);
      }
      label = L("من حفظك", "From your hifz");
    } else if (scope === "sura") {
      const [, len, , st] = Q().suras[sura];
      for (let a = st; a < st + len; a++) pool.push(a);
      label = suraTitle(sura);
    } else {
      const j = Q().juz;
      for (let a = j[juz - 1]; a < (juz < 30 ? j[juz] : 6236); a++) pool.push(a);
      label = L(`الجزء ${ar(juz)}`, `Juz ${juz}`);
    }
    const r = startSeries(pool, n, count, label);
    if (r) go(r);
  };
  return (
    <div className="pb-28">
      <TopBar title={L("اختبرني", "Test me")} sub={L("بداية آية عشوائية وتكمل أنت غيباً", "A random ayah start; you continue from memory")} onBack={() => go("#/")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg rounded-3xl p-5 text-white">
          <Icon name="bulb" className="mb-2 size-8 text-gold-300" />
          <p className="text-sm leading-7 text-white/90">{L("كما يفعل الشيخ: يقرأ عليك بداية آية من حفظك فتكمل منها، ثم ينتقل إلى موضع آخر. في النهاية ترى نتيجتك في كل الأسئلة. يختبر هذا حفظك الحقيقي دون الاعتماد على تسلسل السورة.", "Like a teacher: you hear the start of an ayah from your hifz and continue, then it moves elsewhere. At the end you see your result for every question. This tests real memorization, not the sura's flow.")}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              ["mem", L("ما أحفظه", "My hifz")],
              ["sura", L("سورة", "Sura")],
              ["juz", L("جزء", "Juz")],
            ] as const
          ).map(([k, l]) => (
            <button key={k} disabled={k === "mem" && !memP.length} onClick={() => setScope(k)} className={`rounded-xl py-2.5 text-sm font-bold disabled:opacity-40 ${scope === k ? "bg-brand-700 text-white" : "text-stone-600"}`}>
              {l}
            </button>
          ))}
        </div>
        {scope === "mem" && <p className="text-sm text-stone-500">{L(`من ${ar(memP.length)} صفحة علّمتَها محفوظة.`, `From ${memP.length} pages you marked memorized.`)}</p>}
        {scope === "sura" && (
          <select value={sura} onChange={(e) => setSura(+e.target.value)} className="w-full rounded-2xl bg-white px-4 py-3 font-bold ring-1 ring-stone-200">
            {Q().suras.map((s, i) => (
              <option key={i} value={i}>
                {ar(i + 1)}. {suraTitle(i)}
              </option>
            ))}
          </select>
        )}
        {scope === "juz" && (
          <select value={juz} onChange={(e) => setJuz(+e.target.value)} className="w-full rounded-2xl bg-white px-4 py-3 font-bold ring-1 ring-stone-200">
            {Array.from({ length: 30 }, (_, i) => (
              <option key={i} value={i + 1}>
                {L("الجزء", "Juz")} {ar(i + 1)}
              </option>
            ))}
          </select>
        )}
        <div className="card space-y-4 p-4">
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">{L("عدد الأسئلة", "Questions")}</div>
            <div className="flex gap-2">
              {[1, 3, 5, 10].map((c) => (
                <button key={c} onClick={() => setN(c)} className={`chip flex-1 ${n === c ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`} data-testid={`n-${c}`}>
                  {ar(c)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">{L("كم آية تكمل في كل سؤال؟", "Ayat to continue per question")}</div>
            <div className="flex gap-2">
              {[1, 2, 3, 5].map((c) => (
                <button key={c} onClick={() => setCount(c)} className={`chip flex-1 ${count === c ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
                  {ar(c)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <button onClick={pick} className="btn-gold w-full text-lg" data-testid="test-go">
          <Icon name="repeat" />
          {L("اختبرني الآن", "Test me now")}
        </button>
      </div>
    </div>
  );
}

// ---------------- words I often get wrong ----------------
export function WeakPage() {
  const weak = useStore((s) => s.weak);
  const byAyah = new Map<number, Map<number, number>>();
  Object.entries(weak).forEach(([k, n]) => {
    const [a, i] = k.split(":").map(Number);
    if (!byAyah.has(a)) byAyah.set(a, new Map());
    byAyah.get(a)!.set(i, n);
  });
  const list = [...byAyah.entries()]
    .map(([a, m]) => ({ a, m, total: [...m.values()].reduce((x, y) => x + y, 0) }))
    .sort((x, y) => y.total - x.total)
    .slice(0, 60);
  return (
    <div className="pb-28">
      <TopBar
        title={L("مواضع أخطائي", "My weak spots")}
        sub={L("الكلمات التي تكرر خطؤك فيها في التسميع", "Words you often get wrong")}
        onBack={() => go("#/hifz")}
        right={
          list.length > 0 && (
            <button
              className="chip bg-white text-rose-600 ring-stone-200"
              onClick={() => {
                if (confirm(L("مسح سجل الأخطاء؟", "Clear the mistakes list?"))) setState((s) => void (s.weak = {}));
              }}
            >
              {L("مسح", "Clear")}
            </button>
          )
        }
      />
      <div className="space-y-3 px-4">
        {list.length ? (
          list.map(({ a, m, total }) => (
            <div key={a} className="card p-4">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-bold text-brand-800">
                  {suraTitle(suraOf(a))} · {L("الآية", "ayah")} {ar(ayahNo(a))}
                </span>
                <span className="rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-600">{ar(total)}{L(" مرة", "×")}</span>
              </div>
              <p className="quran !text-[21px] !text-start">
                {Q()
                  .ayat[a].split(" ")
                  .map((w, i) => (
                    <span key={i} className={m.has(i) ? "w-err" : ""}>
                      {w}{" "}
                    </span>
                  ))}
              </p>
              <div className="mt-2 flex gap-2">
                <button className="chip bg-brand-700 text-white ring-brand-700" onClick={() => go(`#/recite/${suraOf(a)}/${ayahNo(a)}/${ayahNo(a)}/voice`)}>
                  {L("سمِّعها", "Recite")}
                </button>
                <button className="chip bg-white ring-stone-200" onClick={() => go(`#/read/${pageOf(a)}/${a}`)}>
                  {L("في المصحف", "In the mushaf")}
                </button>
              </div>
            </div>
          ))
        ) : (
          <Empty icon="check" text={L("لا أخطاء مسجّلة بعد. ستظهر هنا الكلمات التي تخطئ فيها أثناء التسميع لتراجعها.", "No mistakes yet. Words you get wrong while reciting will appear here for review.")} />
        )}
      </div>
    </div>
  );
}
