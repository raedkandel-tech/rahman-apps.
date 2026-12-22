// Progress: statistics, achievements, and the summary of a "test me" series.
import { useEffect } from "react";
import { Q, ar, ayahNo, juzPages, suraName } from "./quran";
import { earn, getState, startOfDay, useStore, type Session, type State } from "./store";
import { Icon, Ring, TopBar, fmtMins, go, toast } from "./ui";
import { lastSeries } from "./series";
import { SessionRow } from "./home";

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
  { id: "first", name: "البداية المباركة", desc: "أول تسميع", icon: "mic", test: (s) => s.sessions.length >= 1 },
  { id: "perfect", name: "تسميع متقن", desc: "تسميع ٢٠ كلمة فأكثر بلا خطأ ولا تلميح", icon: "check", test: (s) => s.sessions.some((x) => x.total >= 20 && x.ok === x.total) },
  { id: "streak3", name: "ثلاثة أيام", desc: "تسميع ٣ أيام متتالية", icon: "flame", test: (s) => longestStreak(s.sessions) >= 3 },
  { id: "streak7", name: "أسبوع كامل", desc: "تسميع ٧ أيام متتالية", icon: "flame", test: (s) => longestStreak(s.sessions) >= 7 },
  { id: "streak30", name: "شهر من المواظبة", desc: "تسميع ٣٠ يوماً متتالية", icon: "flame", test: (s) => longestStreak(s.sessions) >= 30 },
  { id: "pages10", name: "عشر صفحات", desc: "١٠ صفحات محفوظة", icon: "book", test: (s) => memPages(s).length >= 10 },
  { id: "juz", name: "جزء كامل", desc: "حفظ جزء كامل", icon: "star", test: (s) => Array.from({ length: 30 }, (_, j) => j + 1).some((j) => juzPages(j).every((p) => s.pages[p]?.mem)) },
  { id: "pages100", name: "مئة صفحة", desc: "١٠٠ صفحة محفوظة", icon: "book", test: (s) => memPages(s).length >= 100 },
  { id: "half", name: "نصف القرآن", desc: "٣٠٢ صفحة محفوظة", icon: "star", test: (s) => memPages(s).length >= 302 },
  { id: "khatm", name: "خاتم القرآن", desc: "حفظ المصحف كاملاً ٦٠٤ صفحات", icon: "star", test: (s) => memPages(s).length >= 604 },
  { id: "test10", name: "مختبَر", desc: "١٠ أسئلة في «اختبرني»", icon: "bulb", test: (s) => s.sessions.filter((x) => x.variant === "test").length >= 10 },
  { id: "s100", name: "مئة تسميع", desc: "١٠٠ جلسة تسميع", icon: "repeat", test: (s) => s.sessions.length >= 100 },
  { id: "hours10", name: "عشر ساعات", desc: "١٠ ساعات من التسميع", icon: "clock", test: (s) => s.sessions.reduce((n, x) => n + x.secs, 0) >= 36000 },
];

/** award new achievements (call after each change of sessions or pages) */
export function useBadgeWatcher() {
  const n = useStore((s) => s.sessions.length + Object.keys(s.pages).length);
  useEffect(() => {
    const st = getState();
    if (!st.sessions.length && !Object.keys(st.pages).length) return;
    try {
      for (const b of BADGES) if (!st.badges[b.id] && b.test(st) && earn(b.id)) toast(`🏅 إنجاز جديد: ${b.name}`);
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
      <TopBar title="إنجازاتي" sub={`${ar(got)} من ${ar(BADGES.length)}`} onBack={() => go("#/")} />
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
      <TopBar title="إحصائياتي" onBack={() => go("#/")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg flex items-center gap-4 rounded-3xl p-5 text-white">
          <span className="text-gold-300">
            <Ring pct={mem.length / 604} size={92} stroke={9}>
              <span className="text-xl font-bold text-white">{ar(((mem.length / 604) * 100).toFixed(1))}٪</span>
            </Ring>
          </span>
          <div className="text-sm leading-7">
            <div className="text-lg font-bold">{ar(mem.length)} صفحة محفوظة</div>
            <div className="text-white/80">
              متقنة {ar(strong)} · تحتاج تقوية {ar(weak)}
            </div>
            <div className="text-white/80">أطول سلسلة أيام: {ar(longestStreak(ss))}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Box label="جلسات التسميع" value={ar(ss.length)} />
          <Box label="وقت التسميع" value={secs >= 3600 ? `${ar((secs / 3600).toFixed(1))} ساعة` : fmtMins(secs)} />
          <Box label="آيات سمّعتها" value={ar(ayat)} />
          <Box label="دقة التسميع" value={`${ar(acc)}٪`} />
        </div>
        <div className="card p-4">
          <div className="mb-3 font-bold text-brand-900">آخر ٧ أيام (آيات)</div>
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
          <div className="mb-3 font-bold text-brand-900">الأجزاء</div>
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
  const grade = avg >= 95 ? "ممتاز" : avg >= 85 ? "جيد جداً" : avg >= 70 ? "جيد" : "يحتاج مراجعة";
  return (
    <div className="pb-28">
      <TopBar title="نتيجة الاختبار" sub={`${ar(list.length)} أسئلة`} onBack={() => go("#/")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg flex items-center gap-4 rounded-3xl p-5 text-white">
          <span className="text-gold-300">
            <Ring pct={avg / 100} size={92} stroke={9}>
              <span className="text-2xl font-bold text-white" data-testid="series-avg">
                {ar(avg)}٪
              </span>
            </Ring>
          </span>
          <div>
            <div className="text-xl font-bold">{grade}</div>
            <div className="text-sm text-white/80">متوسط إتقانك في الأسئلة</div>
          </div>
        </div>
        <div className="space-y-2">
          {list.map((s) => (
            <SessionRow key={s.id} s={s} />
          ))}
        </div>
        <button className="btn-gold w-full" onClick={() => go("#/test")}>
          <Icon name="repeat" /> اختبار جديد
        </button>
      </div>
    </div>
  );
}

/** a sura and ayah as text, e.g. "البقرة ٢٥٥" */
export const where = (a: number) => `${suraName(Q().suras.findIndex((s) => a >= s[3] && a < s[3] + s[1]))} ${ar(ayahNo(a))}`;
