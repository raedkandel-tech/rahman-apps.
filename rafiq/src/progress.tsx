// Progress: statistics, achievements, and the summary of a "test me" series.
import { useEffect } from "react";
import { Q, ar, ayahNo, juzPages, suraName } from "./quran";
import { earn, getState, startOfDay, useStore, type Session, type State } from "./store";
import { Icon, Ring, TopBar, fmtMins, go, toast } from "./ui";
import { lastSeries } from "./series";
import { SessionRow } from "./home";
import { EN, L, LOCALE, PCT } from "./i18n";

const DAY = 86400000;
const pct = (s: Session) => (s.total ? Math.round((s.ok / s.total) * 100) : 0);

export function streakOf(sessions: Session[]) {
  const days = new Set(sessions.map((s) => startOfDay(s.at)));
  let d = startOfDay();
  if (!days.has(d)) d -= DAY;
  let n = 0;
  while (days.has(d)) {
    n++;
    d -= DAY;
  }
  return n;
}
function longestStreak(sessions: Session[]) {
  const days = [...new Set(sessions.map((s) => startOfDay(s.at)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i && Math.round((d - days[i - 1]) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}
const memPages = (st: State) => Object.entries(st.pages).filter(([, r]) => r.mem).map(([p]) => +p);

// ---------------- achievements ----------------
type Badge = { id: string; name: string; desc: string; icon: string; test: (st: State) => boolean };
export const BADGES: Badge[] = [
  { id: "first", name: L("البداية المباركة", "A blessed start"), desc: L("أول تسميع", "First recitation"), icon: "mic", test: (s) => s.sessions.length >= 1 },
  { id: "perfect", name: L("تسميع متقن", "Flawless"), desc: L("تسميع 20 كلمة فأكثر بلا خطأ ولا تلميح", "20+ words with no mistake or hint"), icon: "check", test: (s) => s.sessions.some((x) => x.total >= 20 && x.ok === x.total) },
  { id: "streak3", name: L("ثلاثة أيام", "Three days"), desc: L("تسميع 3 أيام متتالية", "Recite 3 days in a row"), icon: "flame", test: (s) => longestStreak(s.sessions) >= 3 },
  { id: "streak7", name: L("أسبوع كامل", "A full week"), desc: L("تسميع 7 أيام متتالية", "Recite 7 days in a row"), icon: "flame", test: (s) => longestStreak(s.sessions) >= 7 },
  { id: "streak30", name: L("شهر من المواظبة", "A steady month"), desc: L("تسميع 30 يوماً متتالية", "Recite 30 days in a row"), icon: "flame", test: (s) => longestStreak(s.sessions) >= 30 },
  { id: "pages10", name: L("عشر صفحات", "Ten pages"), desc: L("10 صفحات محفوظة", "10 pages memorized"), icon: "book", test: (s) => memPages(s).length >= 10 },
  { id: "juz", name: L("جزء كامل", "A whole juz"), desc: L("حفظ جزء كامل", "Memorize a whole juz"), icon: "star", test: (s) => Array.from({ length: 30 }, (_, j) => j + 1).some((j) => juzPages(j).every((p) => s.pages[p]?.mem)) },
  { id: "pages100", name: L("مئة صفحة", "A hundred pages"), desc: L("100 صفحة محفوظة", "100 pages memorized"), icon: "book", test: (s) => memPages(s).length >= 100 },
  { id: "half", name: L("نصف القرآن", "Half the Quran"), desc: L("302 صفحة محفوظة", "302 pages memorized"), icon: "star", test: (s) => memPages(s).length >= 302 },
  { id: "khatm", name: L("خاتم القرآن", "The whole Quran"), desc: L("حفظ المصحف كاملاً 604 صفحات", "All 604 pages memorized"), icon: "star", test: (s) => memPages(s).length >= 604 },
  { id: "test10", name: L("مختبَر", "Tested"), desc: L("10 أسئلة في «اختبرني»", "10 questions in «Test me»"), icon: "bulb", test: (s) => s.sessions.filter((x) => x.variant === "test").length >= 10 },
  { id: "s100", name: L("مئة تسميع", "A hundred recitations"), desc: L("100 جلسة تسميع", "100 recitation sessions"), icon: "repeat", test: (s) => s.sessions.length >= 100 },
  { id: "hours10", name: L("عشر ساعات", "Ten hours"), desc: L("10 ساعات من التسميع", "10 hours of recitation"), icon: "clock", test: (s) => s.sessions.reduce((n, x) => n + x.secs, 0) >= 36000 },
];

/** award new achievements (call after each change of sessions or pages) */
export function useBadgeWatcher() {
  const n = useStore((s) => s.sessions.length + Object.keys(s.pages).length);
  useEffect(() => {
    const st = getState();
    if (!st.sessions.length && !Object.keys(st.pages).length) return;
    try {
      for (const b of BADGES) if (!st.badges[b.id] && b.test(st) && earn(b.id)) toast(L(`🏅 إنجاز جديد: ${b.name}`, `🏅 New achievement: ${b.name}`));
    } catch {
      /* the Quran data is not loaded yet */
    }
  }, [n]);
}

export function BadgesPage() {
  const badges = useStore((s) => s.badges);
  const got = BADGES.filter((b) => badges[b.id]).length;
  return (
    <div className="pb-28">
      <TopBar title={L("إنجازاتي", "Achievements")} sub={L(`${ar(got)} من ${ar(BADGES.length)}`, `${got} of ${BADGES.length}`)} onBack={() => go("#/settings")} />
      <div className="grid grid-cols-2 gap-3 px-4">
        {BADGES.map((b) => {
          const on = !!badges[b.id];
          return (
            <div key={b.id} className={`card p-4 text-center ${on ? "" : "opacity-50 grayscale"}`} data-testid={`badge-${b.id}`}>
              <span className={`mx-auto mb-2 grid size-14 place-items-center rounded-full ${on ? "bg-gold-500 text-white" : "bg-stone-100 text-stone-400"}`}>
                <Icon name={b.icon} className="size-7" />
              </span>
              <div className="font-bold">{b.name}</div>
              <div className="mt-1 text-xs text-stone-500">{b.desc}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- statistics ----------------
export function StatsPage() {
  const st = useStore((s) => s);
  const mem = memPages(st);
  const ss = st.sessions;
  const secs = ss.reduce((n, s) => n + s.secs, 0);
  const ayat = ss.reduce((n, s) => n + s.to - s.from + 1, 0);
  const words = ss.reduce((n, s) => n + s.total, 0);
  const acc = words ? Math.round((ss.reduce((n, s) => n + s.ok, 0) / words) * 100) : 0;
  const today = startOfDay();
  const week = Array.from({ length: 7 }, (_, k) => {
    const d = today - (6 - k) * DAY;
    const list = ss.filter((s) => s.at >= d && s.at < d + DAY);
    return { d, ayat: list.reduce((n, s) => n + s.to - s.from + 1, 0), secs: list.reduce((n, s) => n + s.secs, 0) };
  });
  const max = Math.max(1, ...week.map((w) => w.ayat));
  const strong = mem.filter((p) => (st.pages[p].score ?? -1) >= 90).length;
  const weak = mem.filter((p) => st.pages[p].score >= 0 && st.pages[p].score < 75).length;
  const juzDone = Array.from({ length: 30 }, (_, j) => juzPages(j + 1)).map((ps) => ps.filter((p) => st.pages[p]?.mem).length / ps.length);
  return (
    <div className="pb-28">
      <TopBar title={L("إحصائياتي", "My statistics")} onBack={() => go("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg flex items-center gap-4 rounded-3xl p-5 text-white">
          <span className="text-gold-300">
            <Ring pct={mem.length / 604} size={92} stroke={9}>
              <span className="text-xl font-bold text-white">{ar(((mem.length / 604) * 100).toFixed(1))}{PCT}</span>
            </Ring>
          </span>
          <div className="text-sm leading-7">
            <div className="text-lg font-bold">{L(`${ar(mem.length)} صفحة محفوظة`, `${mem.length} pages memorized`)}</div>
            <div className="text-white/80">
              {L(`متقنة ${ar(strong)} · تحتاج تقوية ${ar(weak)}`, `Strong ${strong} · need work ${weak}`)}
            </div>
            <div className="text-white/80">{L("أطول سلسلة أيام:", "Longest streak:")} {ar(longestStreak(ss))}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Box label={L("جلسات التسميع", "Sessions")} value={ar(ss.length)} />
          <Box label={L("وقت التسميع", "Time reciting")} value={secs >= 3600 ? L(`${ar((secs / 3600).toFixed(1))} ساعة`, `${(secs / 3600).toFixed(1)} h`) : fmtMins(secs)} />
          <Box label={L("آيات سمّعتها", "Ayat recited")} value={ar(ayat)} />
          <Box label={L("دقة التسميع", "Accuracy")} value={`${ar(acc)}%`} />
        </div>
        <div className="card p-4">
          <div className="mb-3 font-bold text-brand-900">{L("آخر 7 أيام (آيات)", "Last 7 days (ayat)")}</div>
          <div className="flex h-32 items-end gap-2">
            {week.map((w) => (
              <div key={w.d} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-stone-500">{w.ayat ? ar(w.ayat) : ""}</span>
                <div className="w-full rounded-t-lg bg-brand-600" style={{ height: `${(w.ayat / max) * 90 + (w.ayat ? 4 : 1)}px` }} />
                <span className="text-[10px] text-stone-500">{new Date(w.d).toLocaleDateString("ar-SY", { weekday: "short" })}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-4">
          <div className="mb-3 font-bold text-brand-900">{L("الأجزاء", "Juz")}</div>
          <div className="grid grid-cols-6 gap-2">
            {juzDone.map((f, j) => (
              <button key={j} onClick={() => go(`#/hifz/${j + 1}`)} className="relative overflow-hidden rounded-xl bg-stone-100 py-2 text-center text-xs font-bold">
                <span className="absolute inset-x-0 bottom-0 bg-brand-500/40" style={{ height: `${f * 100}%` }} />
                <span className="relative">{ar(j + 1)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4 text-center">
      <div className="text-xl font-bold text-brand-800">{value}</div>
      <div className="text-xs text-stone-500">{label}</div>
    </div>
  );
}

// ---------------- summary of a test series ----------------
export function TestSummaryPage() {
  const ids = lastSeries();
  const sessions = useStore((s) => s.sessions);
  const list = ids.map((id) => sessions.find((s) => s.id === id)).filter(Boolean) as Session[];
  if (!list.length) return null;
  const avg = Math.round(list.reduce((n, s) => n + pct(s), 0) / list.length);
  const grade = avg >= 95 ? L("ممتاز", "Excellent") : avg >= 85 ? L("جيد جداً", "Very good") : avg >= 70 ? L("جيد", "Good") : L("يحتاج مراجعة", "Needs review");
  return (
    <div className="pb-28">
      <TopBar title={L("نتيجة الاختبار", "Test result")} sub={L(`${ar(list.length)} أسئلة`, `${list.length} questions`)} onBack={() => go("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg flex items-center gap-4 rounded-3xl p-5 text-white">
          <span className="text-gold-300">
            <Ring pct={avg / 100} size={92} stroke={9}>
              <span className="text-2xl font-bold text-white" data-testid="series-avg">
                {ar(avg)}{PCT}
              </span>
            </Ring>
          </span>
          <div>
            <div className="text-xl font-bold">{grade}</div>
            <div className="text-sm text-white/80">{L("متوسط إتقانك في الأسئلة", "Your average across the questions")}</div>
          </div>
        </div>
        <div className="space-y-2">
          {list.map((s) => (
            <SessionRow key={s.id} s={s} />
          ))}
        </div>
        <button className="btn-gold w-full" onClick={() => go("#/test")}>
          <Icon name="repeat" /> {L("اختبار جديد", "New test")}
        </button>
      </div>
    </div>
  );
}

/** a sura and ayah as text, e.g. "البقرة ٢٥٥" */
export const where = (a: number) => `${suraName(Q().suras.findIndex((s) => a >= s[3] && a < s[3] + s[1]))} ${ar(ayahNo(a))}`;
