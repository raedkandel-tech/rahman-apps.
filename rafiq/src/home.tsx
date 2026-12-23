import { useState } from "react";
import { Q, ar, ayahIndex, ayahNo, juzPages, pageLabel, pageOf, pageRange, suraLen, suraName, suraOf } from "./quran";
import { DAY, deleteSessions, getState, khatmaToday, planIndex, planPortion, setMemorized, setPagesMemorized, setState, startOfDay, useStore, type Session } from "./store";
import { TafsirSheet, shareAyah } from "./reader";
import { duePages } from "./srs";
import { startSeries } from "./series";
import { streakOf } from "./progress";
import { Icon, Ring, Sheet, TopBar, fmtDate, fmtMins, go } from "./ui";
import { Empty } from "./mushaf";
import { deleteRecordings } from "./recordings";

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
  const todayAyat = st.sessions.filter((s) => s.at >= today).reduce((n, s) => n + ayatOf(s), 0);
  const goal = st.settings.dailyGoal;
  const due = duePages(st.pages);
  const doneToday = Object.values(st.pages).filter((r) => r.last >= today).length;
  const memCount = Object.values(st.pages).filter((r) => r.mem).length;
  const last = st.sessions.find((s) => s.variant !== "test");
  const nextFrom = last && ayahNo(last.to) < suraLen(last.sura) ? ayahNo(last.to) + 1 : null;
  const hour = new Date().getHours();
  const hello = hour < 5 ? "طابت ليلتك" : hour < 12 ? "صباح الخير" : hour < 18 ? "طاب يومك" : "مساء الخير";
  const streak = streakOf(st.sessions);
  const readToday = st.reads?.[today]?.length ?? 0;
  const kt = st.khatma ? khatmaToday(st.khatma) : null;
  const por = st.plan ? planPortion(st.plan) : null;
  const planDoneToday = !!st.plan && st.sessions.some((s) => s.at >= today && s.variant === "hide" && st.plan && planIndex(st.plan, s.to) >= 0 && planIndex(st.plan, s.to) < st.plan.done);
  const da = dailyAyah();
  const hijri = new Date().toLocaleDateString("ar-SY-u-ca-islamic-umalqura-nu-arab", { day: "numeric", month: "long", year: "numeric" });
  const greg = new Date().toLocaleDateString("ar-SY-u-nu-arab", { weekday: "long", day: "numeric", month: "long" });

  // today's tasks, like a teacher's daily plan
  const tasks: { icon: string; tone: string; title: string; sub: string; done: boolean; act: string; href: string; testid?: string }[] = [
    due.length
      ? { icon: "repeat", tone: "bg-gold-50 text-gold-700", title: "مراجعة المحفوظ", sub: `${ar(due.length)} ${due.length <= 10 && due.length > 2 ? "صفحات" : "صفحة"} مستحقة اليوم${doneToday ? ` · أنجزت ${ar(doneToday)}` : ""}`, done: false, act: "ابدأ", href: `#/rp/${due[0]}/voice`, testid: "start-review" }
      : { icon: "repeat", tone: "bg-gold-50 text-gold-700", title: "مراجعة المحفوظ", sub: memCount ? (doneToday ? `أنجزت ${ar(doneToday)} صفحة اليوم` : "لا مراجعة مستحقة اليوم") : "علّم ما تحفظه ليذكّرك بمراجعته", done: memCount > 0, act: memCount ? "حفظي" : "أضف", href: "#/hifz" },
    por
      ? { icon: "target", tone: "bg-brand-50 text-brand-700", title: "حفظ جديد", sub: `سورة ${suraName(suraOf(por[0]))} ${ar(ayahNo(por[0]))}–${ar(ayahNo(por[1]))}`, done: planDoneToday, act: planDoneToday ? "المزيد" : "احفظ", href: "#/plan", testid: "go-plan" }
      : { icon: "target", tone: "bg-brand-50 text-brand-700", title: "خطة حفظ", sub: st.plan ? `أتممت ${st.plan.label}` : "آيات جديدة كل يوم بالترتيب", done: !!st.plan, act: st.plan ? "عرض" : "أنشئ", href: "#/plan", testid: "go-plan" },
    kt
      ? { icon: "book", tone: "bg-sky-50 text-sky-700", title: "وِرد التلاوة", sub: kt.done ? "أتممت وِرد اليوم" : `ص ${ar(kt.from)}–${ar(kt.to)} · بقي ${ar(kt.left)} صفحة`, done: kt.done, act: kt.done ? "اقرأ" : "اقرأ", href: kt.done ? "#/khatma" : `#/read/${st.khatma!.pos}`, testid: "go-khatma" }
      : { icon: "book", tone: "bg-sky-50 text-sky-700", title: "ختمة القراءة", sub: readToday ? `قرأت ${ar(readToday)} صفحة اليوم` : "اختم القرآن في مدة تختارها", done: false, act: "ابدأ", href: "#/khatma", testid: "go-khatma" },
  ];
  const doneN = tasks.filter((t) => t.done).length;

  return (
    <div className="pb-28">
      <div className="pattern-bg relative overflow-hidden rounded-b-[2.25rem] px-5 pt-[max(env(safe-area-inset-top),16px)] pb-14 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] text-gold-100/80">
              {hello}
              {st.settings.name ? `، ${st.settings.name}` : ""}
            </div>
            <h1 className="mt-0.5 text-[26px] font-bold leading-tight">رفيق الحفظ</h1>
            <div className="mt-1 text-xs text-white/70">
              {greg} · {hijri}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => go("#/stats")} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold ring-1 ring-white/15" aria-label="الأيام المتتالية">
              <Icon name="flame" className="size-4 text-gold-300" />
              {ar(streak)}
            </button>
            <button onClick={() => go("#/settings")} className="grid size-9 place-items-center rounded-full bg-white/10 ring-1 ring-white/15" aria-label="الإعدادات">
              <Icon name="gear" className="size-5" />
            </button>
          </div>
        </div>
        <WeekDots sessions={st.sessions} />
      </div>

      <div className="relative z-10 -mt-10 space-y-5 px-4">
        {/* today's goals */}
        <section className="card overflow-hidden" data-testid="today">
          <div className="flex items-center gap-4 border-b border-stone-100 p-4">
            <span className="text-brand-600">
              <Ring pct={todayAyat / Math.max(1, goal)} size={64} stroke={7}>
                <span className="text-center leading-tight">
                  <span className="block text-base font-bold text-stone-800">{ar(todayAyat)}</span>
                  <span className="block text-[9px] text-stone-500">/{ar(goal)} آية</span>
                </span>
              </Ring>
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-brand-900">خطة اليوم</div>
              <div className="text-sm text-stone-500">
                {doneN === tasks.length ? "أتممت مهام اليوم، تقبّل الله منك 🌿" : `أنجزت ${ar(doneN)} من ${ar(tasks.length)} مهام`}
              </div>
              <div className="mt-2 flex gap-1">
                {tasks.map((t, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${t.done ? "bg-brand-600" : "bg-stone-200"}`} />
                ))}
              </div>
            </div>
          </div>
          <div className="divide-y divide-stone-100">
            {tasks.map((t) => (
              <button key={t.title} onClick={() => go(t.href)} className="flex w-full items-center gap-3 px-4 py-3 text-start" data-testid={t.testid}>
                <span className={`relative grid size-11 shrink-0 place-items-center rounded-2xl ${t.tone}`}>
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
                <span className={`chip shrink-0 ${t.done ? "bg-white text-brand-700 ring-stone-200" : "bg-brand-700 text-white ring-brand-700"}`}>{t.act}</span>
              </button>
            ))}
          </div>
        </section>

        {/* quick actions */}
        <section className="grid grid-cols-4 gap-y-4" data-testid="quick">
          <Quick icon="mic" label="تسميع" href="#/setup" tone="bg-brand-700 text-white" testid="new-recite" />
          <Quick icon="bulb" label="اختبرني" href="#/test" tone="bg-gold-500 text-white" testid="go-test" />
          <Quick icon="headphones" label="استماع" href={`#/read/${st.lastRead?.page ?? 1}`} tone="bg-sky-600 text-white" />
          <Quick icon="users" label="مع شيخي" href="#/school" tone="bg-emerald-600 text-white" testid="go-school" />
          <Quick icon="search" label="بحث" href="#/search" tone="bg-white text-brand-700 ring-1 ring-stone-200" />
          <Quick icon="sparkle" label="التجويد" href="#/tajweed" tone="bg-white text-brand-700 ring-1 ring-stone-200" />
          <Quick icon="chart" label="إحصائياتي" href="#/stats" tone="bg-white text-brand-700 ring-1 ring-stone-200" />
          <Quick icon="star" label="إنجازاتي" href="#/badges" tone="bg-white text-brand-700 ring-1 ring-stone-200" />
        </section>

        {/* continue */}
        {(st.lastRead || (last && nextFrom)) && (
          <section className="grid grid-cols-2 gap-3">
            {st.lastRead && (
              <button onClick={() => go(`#/read/${st.lastRead!.page}/${st.lastRead!.ayah}`)} className="card p-4 text-start" data-testid="continue-read">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold text-gold-700">
                  <Icon name="book" className="size-4" />
                  متابعة القراءة
                </div>
                <div className="truncate font-bold">سورة {suraName(suraOf(st.lastRead.ayah))}</div>
                <div className="text-xs text-stone-500">الصفحة {ar(st.lastRead.page)}</div>
              </button>
            )}
            {last && nextFrom && (
              <button onClick={() => go(`#/setup/${last.sura}/${nextFrom}`)} className="card p-4 text-start">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold text-brand-700">
                  <Icon name="mic" className="size-4" />
                  تابع التسميع
                </div>
                <div className="truncate font-bold">سورة {suraName(last.sura)}</div>
                <div className="text-xs text-stone-500">من الآية {ar(nextFrom)}</div>
              </button>
            )}
          </section>
        )}

        {/* ayah of the day */}
        <section className="card overflow-hidden" data-testid="daily-ayah">
          <div className="flex items-center justify-between bg-gold-50 px-4 py-2.5">
            <span className="flex items-center gap-2 text-sm font-bold text-gold-700">
              <Icon name="sparkle" className="size-4" />
              آية اليوم
            </span>
            <span className="text-xs text-stone-500">
              {suraName(suraOf(da))} · {ar(ayahNo(da))}
            </span>
          </div>
          <div className="quran px-4 pt-3 !text-[22px] !leading-[2.1] text-stone-800">{Q().ayat[da]}</div>
          <div className="flex gap-2 p-3 pt-1">
            <button className="chip bg-white ring-stone-200" onClick={() => setTafsir(da)}>
              التفسير
            </button>
            <button className="chip bg-white ring-stone-200" onClick={() => go(`#/read/${pageOf(da)}/${da}`)}>
              في المصحف
            </button>
            <button className="chip ms-auto bg-white ring-stone-200" onClick={() => shareAyah(da)} aria-label="مشاركة">
              <Icon name="share" className="size-4" />
            </button>
          </div>
        </section>

        {/* recent */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold text-brand-900">آخر التسميعات</h2>
            {st.sessions.length > 0 && (
              <button onClick={() => go("#/history")} className="text-sm font-bold text-brand-700">
                السجل كاملاً
              </button>
            )}
          </div>
          {st.sessions.length ? (
            <div className="space-y-2">
              {st.sessions.slice(0, 3).map((s) => (
                <SessionRow key={s.id} s={s} />
              ))}
            </div>
          ) : (
            <div className="card p-5 text-sm leading-7 text-stone-600">
              <b className="text-brand-800">كيف يعمل التسميع؟</b>
              <br />
              ١. اختر السورة والآيات. ٢. اضغط الميكروفون واقرأ غيباً. ٣. تظهر الكلمات كلما قرأتها صحيحة، وإذا أخطأت أو تركت كلمة ينبّهك التطبيق ويُظهر لك الصواب باللون الأحمر.
            </div>
          )}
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

/** this week (Saturday to Friday): a dot for each day with a recitation */
function WeekDots({ sessions }: { sessions: Session[] }) {
  const today = startOfDay();
  const dow = (new Date(today).getDay() + 1) % 7; // Saturday = 0
  const days = new Set(sessions.map((s) => startOfDay(s.at)));
  const names = ["سبت", "أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة"];
  return (
    <div className="mt-4 flex justify-between gap-1">
      {names.map((n, k) => {
        const d = today + (k - dow) * DAY;
        const on = days.has(d);
        return (
          <div key={k} className="flex flex-1 flex-col items-center gap-1">
            <span className={`grid size-7 place-items-center rounded-full text-[11px] ${on ? "bg-gold-500 text-white" : d === today ? "ring-2 ring-gold-300" : "bg-white/10"}`}>{on ? "✓" : ""}</span>
            <span className={`text-[10px] ${d === today ? "font-bold text-gold-100" : "text-white/60"}`}>{n}</span>
          </div>
        );
      })}
    </div>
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
          <span className="text-[11px] font-bold text-stone-700">{ar(p)}٪</span>
        </Ring>
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">
          سورة {suraName(s.sura)} <span className="text-sm font-normal text-stone-500">({ar(ayahNo(s.from))}–{ar(ayahNo(s.to))})</span>
        </div>
        <div className="text-xs text-stone-500">
          {fmtDate(s.at)} · {fmtMins(s.secs)} · {s.mode === "voice" ? "بالصوت" : "ذاتي"} · {ar(s.err + s.skip)} خطأ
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
        title="سجل التسميع"
        sub={`${ar(sessions.length)} جلسة`}
        onBack={() => go("#/")}
        right={
          sessions.length > 0 && (
            <button onClick={() => (setEdit(!edit), setSel([]))} className={`chip ${edit ? "bg-stone-800 text-white ring-stone-800" : "bg-white text-rose-600 ring-rose-200"}`} data-testid="history-edit">
              {edit ? "تم" : "حذف"}
            </button>
          )
        }
      />
      <div className="space-y-2 px-4">
        {sessions.length ? (
          sessions.map((s) => <SessionRow key={s.id} s={s} sel={sel.includes(s.id)} onSel={edit ? () => setSel(sel.includes(s.id) ? sel.filter((x) => x !== s.id) : [...sel, s.id]) : undefined} />)
        ) : (
          <Empty icon="list" text="لا توجد جلسات بعد." />
        )}
      </div>
      {edit && (
        <div className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-lg gap-2 border-t border-stone-200 bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur">
          <button className="btn-primary flex-1 !bg-rose-600" disabled={!sel.length} onClick={() => setAsk("sel")} data-testid="delete-selected">
            حذف المحدَّد ({ar(sel.length)})
          </button>
          <button className="btn-soft flex-1 !text-rose-600" onClick={() => setAsk("all")} data-testid="delete-all">
            حذف السجل كله
          </button>
        </div>
      )}
      <Sheet open={ask !== null} onClose={() => setAsk(null)} title={ask === "all" ? "حذف السجل كله؟" : `حذف ${ar(sel.length)} من الجلسات؟`}>
        <p className="mb-4 text-sm leading-7 text-stone-600">تُحذف الجلسات وتسجيلاتها الصوتية من هذا الجهاز. يبقى تقدّمك في الحفظ والمراجعة كما هو.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary !bg-rose-600" onClick={del} data-testid="confirm-delete">
            حذف
          </button>
          <button className="btn-soft" onClick={() => setAsk(null)}>
            إلغاء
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
        title="حفظي ومراجعتي"
        sub={`${ar(mem.length)} صفحة محفوظة من ٦٠٤`}
        right={
          <button onClick={() => setPick(true)} className="chip bg-brand-700 text-white ring-brand-700" data-testid="add-hifz">
            + سور
          </button>
        }
      />
      <div className="space-y-4 px-4">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => go("#/plan")} className="card flex items-center gap-2 p-3 text-start font-bold" data-testid="hifz-plan">
            <span className="grid size-10 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <Icon name="target" className="size-5" />
            </span>
            خطة الحفظ
          </button>
          <button onClick={() => go("#/weak")} className="card flex items-center gap-2 p-3 text-start font-bold">
            <span className="grid size-10 place-items-center rounded-2xl bg-rose-50 text-rose-600">
              <Icon name="repeat" className="size-5" />
            </span>
            مواضع أخطائي
          </button>
        </div>
        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-bold text-brand-900">نسبة المحفوظ من القرآن</span>
            <span className="font-bold text-gold-700">{ar(((mem.length / 604) * 100).toFixed(1))}٪</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-gradient-to-l from-brand-600 to-gold-500" style={{ width: `${(mem.length / 604) * 100}%` }} />
          </div>
          <p className="mt-3 text-xs leading-6 text-stone-500">
            لكل صفحة موعد مراجعة خاص بها: كلما سمّعتها متقنة (٩٠٪ فأكثر) تباعد موعدها (يوم، ثم ٣ أيام، ثم أسبوع فأكثر)، وإذا ضعفت (أقل من ٧٥٪) عادت في اليوم التالي. لا يزيد ما يُعرض عليك على {ar(perDay)} صفحات جديدة في اليوم.
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-stone-500">
            <Legend c="bg-brand-600" t="متقنة" />
            <Legend c="bg-gold-500" t="متوسطة" />
            <Legend c="bg-rose-500" t="ضعيفة" />
            <Legend c="bg-stone-200" t="محفوظة لم تُسمَّع" />
            <Legend c="bg-white ring-1 ring-stone-200" t="غير محفوظة" />
          </div>
        </div>

        <div className="card p-4">
          <div className="mb-3 flex items-center gap-2">
            <select value={juz} onChange={(e) => setJuz(+e.target.value)} className="flex-1 rounded-2xl bg-stone-50 px-3 py-2 font-bold ring-1 ring-stone-200" data-testid="juz-select">
              {Array.from({ length: 30 }, (_, i) => (
                <option key={i} value={i + 1}>
                  الجزء {ar(i + 1)}
                </option>
              ))}
            </select>
            <button className={`chip ${allOn ? "bg-white ring-stone-200" : "bg-brand-700 text-white ring-brand-700"}`} onClick={() => setPagesMemorized(ps, !allOn)} data-testid="juz-all">
              {allOn ? "إلغاء الكل" : "أحفظه كله"}
            </button>
          </div>
          <p className="mb-2 text-xs text-stone-500">اضغط على الصفحة لتعلّمها محفوظة أو لتسمّعها.</p>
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
          مواضع أخطائي
        </button>
      </div>

      <Sheet open={sel !== null} onClose={() => setSel(null)} title={sel !== null ? `الصفحة ${ar(sel)} · ${pageLabel(sel)}` : ""}>
        {sel !== null && (
          <div className="space-y-3">
            {r?.mem && (
              <div className="rounded-2xl bg-stone-50 p-3 text-sm text-stone-600">
                {r.last ? `آخر تسميع ${fmtDate(r.last)} بنتيجة ${ar(r.score)}٪ · ` : "لم تُسمَّع بعد · "}
                المراجعة {isPageDue(r) ? "اليوم" : fmtDate(r.due)}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button className="btn-primary" onClick={() => go(`#/rp/${sel}/voice`)}>
                <Icon name="mic" className="size-5" /> سمِّعها
              </button>
              <button className="btn-soft" onClick={() => go(`#/read/${sel}`)}>
                <Icon name="book" className="size-5" /> اقرأها
              </button>
              <button
                className="btn-soft col-span-2"
                onClick={() => {
                  setPagesMemorized([sel], !r?.mem);
                  setSel(null);
                }}
                data-testid="toggle-page"
              >
                {r?.mem ? "ليست محفوظة" : "علّمها محفوظة"}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={pick} onClose={() => setPick(false)} title="السور التي أحفظها">
        <SuraPicker />
        <button className="btn-primary mt-4 w-full" onClick={() => setPick(false)}>
          تم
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
          جزء عمّ كاملاً
        </button>
        <button className="chip flex-1 bg-white ring-stone-200" onClick={() => Q().suras.forEach((_, i) => i >= 66 && i < 77 && setMemorized(i, true))}>
          جزء تبارك
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {Q().suras.map((s, i) => {
          const on = !!hifz[i]?.memorized;
          return (
            <button key={i} onClick={() => setMemorized(i, !on)} className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-start text-sm ring-1 ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
              <span className={`text-xs ${on ? "text-gold-300" : "text-stone-400"}`}>{ar(i + 1)}</span>
              <span className="truncate font-bold">{s[0]}</span>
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
      label = "من حفظك";
    } else if (scope === "sura") {
      const [, len, , st] = Q().suras[sura];
      for (let a = st; a < st + len; a++) pool.push(a);
      label = `سورة ${suraName(sura)}`;
    } else {
      const j = Q().juz;
      for (let a = j[juz - 1]; a < (juz < 30 ? j[juz] : 6236); a++) pool.push(a);
      label = `الجزء ${ar(juz)}`;
    }
    const r = startSeries(pool, n, count, label);
    if (r) go(r);
  };
  return (
    <div className="pb-28">
      <TopBar title="اختبرني" sub="بداية آية عشوائية وتكمل أنت غيباً" onBack={() => go("#/")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg rounded-3xl p-5 text-white">
          <Icon name="bulb" className="mb-2 size-8 text-gold-300" />
          <p className="text-sm leading-7 text-white/90">كما يفعل الشيخ: يقرأ عليك بداية آية من حفظك فتكمل منها، ثم ينتقل إلى موضع آخر. في النهاية ترى نتيجتك في كل الأسئلة. يختبر هذا حفظك الحقيقي دون الاعتماد على تسلسل السورة.</p>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              ["mem", "ما أحفظه"],
              ["sura", "سورة"],
              ["juz", "جزء"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} disabled={k === "mem" && !memP.length} onClick={() => setScope(k)} className={`rounded-xl py-2.5 text-sm font-bold disabled:opacity-40 ${scope === k ? "bg-brand-700 text-white" : "text-stone-600"}`}>
              {l}
            </button>
          ))}
        </div>
        {scope === "mem" && <p className="text-sm text-stone-500">من {ar(memP.length)} صفحة علّمتَها محفوظة.</p>}
        {scope === "sura" && (
          <select value={sura} onChange={(e) => setSura(+e.target.value)} className="w-full rounded-2xl bg-white px-4 py-3 font-bold ring-1 ring-stone-200">
            {Q().suras.map((s, i) => (
              <option key={i} value={i}>
                {ar(i + 1)}. سورة {s[0]}
              </option>
            ))}
          </select>
        )}
        {scope === "juz" && (
          <select value={juz} onChange={(e) => setJuz(+e.target.value)} className="w-full rounded-2xl bg-white px-4 py-3 font-bold ring-1 ring-stone-200">
            {Array.from({ length: 30 }, (_, i) => (
              <option key={i} value={i + 1}>
                الجزء {ar(i + 1)}
              </option>
            ))}
          </select>
        )}
        <div className="card space-y-4 p-4">
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">عدد الأسئلة</div>
            <div className="flex gap-2">
              {[1, 3, 5, 10].map((c) => (
                <button key={c} onClick={() => setN(c)} className={`chip flex-1 ${n === c ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`} data-testid={`n-${c}`}>
                  {ar(c)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">كم آية تكمل في كل سؤال؟</div>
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
          اختبرني الآن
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
        title="مواضع أخطائي"
        sub="الكلمات التي تكرر خطؤك فيها في التسميع"
        onBack={() => go("#/hifz")}
        right={
          list.length > 0 && (
            <button
              className="chip bg-white text-rose-600 ring-stone-200"
              onClick={() => {
                if (confirm("مسح سجل الأخطاء؟")) setState((s) => void (s.weak = {}));
              }}
            >
              مسح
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
                  سورة {suraName(suraOf(a))} · الآية {ar(ayahNo(a))}
                </span>
                <span className="rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-600">{ar(total)} مرة</span>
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
                  سمِّعها
                </button>
                <button className="chip bg-white ring-stone-200" onClick={() => go(`#/read/${pageOf(a)}/${a}`)}>
                  في المصحف
                </button>
              </div>
            </div>
          ))
        ) : (
          <Empty icon="check" text="لا أخطاء مسجّلة بعد. ستظهر هنا الكلمات التي تخطئ فيها أثناء التسميع لتراجعها." />
        )}
      </div>
    </div>
  );
}
