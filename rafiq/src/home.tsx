import { useState } from "react";
import { Q, ar, ayahNo, pageOf, suraFirstPage, suraLen, suraName, suraOf } from "./quran";
import { INTERVALS, isDue, setMemorized, setState, startOfDay, useStore, type Session } from "./store";
import { Icon, NumStar, Ring, Sheet, TopBar, fmtDate, fmtMins, go } from "./ui";
import { Empty } from "./mushaf";

const DAY = 86400000;
const pctOf = (s: Session) => (s.total ? Math.round((s.ok / s.total) * 100) : 0);
const ayatOf = (s: Session) => s.to - s.from + 1;

function streak(sessions: Session[]) {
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

export function HomePage() {
  const st = useStore((s) => s);
  const today = startOfDay();
  const todayAyat = st.sessions.filter((s) => s.at >= today).reduce((n, s) => n + ayatOf(s), 0);
  const goal = st.settings.dailyGoal;
  const due = Object.entries(st.hifz)
    .filter(([, r]) => isDue(r))
    .map(([k]) => +k)
    .sort((a, b) => st.hifz[a].due - st.hifz[b].due);
  const last = st.sessions[0];
  const nextFrom = last && ayahNo(last.to) < suraLen(last.sura) ? ayahNo(last.to) + 1 : null;
  const hour = new Date().getHours();
  const hello = hour < 12 ? "صباح الخير" : "مساء الخير";
  return (
    <div className="pb-28">
      <div className="pattern-bg rounded-b-[2rem] px-5 pt-[max(env(safe-area-inset-top),18px)] pb-6 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-gold-100/80">
              {hello}
              {st.settings.name ? `، ${st.settings.name}` : ""}
            </div>
            <h1 className="mt-0.5 text-2xl font-bold">رفيق الحفظ</h1>
            <div className="text-xs text-white/70">القرآن الكريم برواية حفص عن عاصم</div>
          </div>
          <span className="text-gold-300">
            <Ring pct={todayAyat / Math.max(1, goal)} size={74} stroke={7}>
              <span className="text-center leading-tight">
                <span className="block text-lg font-bold text-white">{ar(todayAyat)}</span>
                <span className="block text-[10px] text-white/70">من {ar(goal)} آية</span>
              </span>
            </Ring>
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Stat label="أيام متتالية" value={ar(streak(st.sessions))} icon="flame" />
          <Stat label="سور محفوظة" value={ar(Object.values(st.hifz).filter((r) => r.memorized).length)} icon="star" />
          <Stat label="جلسات تسميع" value={ar(st.sessions.length)} icon="mic" />
        </div>
      </div>

      <div className="-mt-4 space-y-4 px-4">
        <button onClick={() => go("#/setup")} className="btn-gold w-full !min-h-14 text-lg" data-testid="new-recite">
          <Icon name="mic" />
          تسميع جديد
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => go("#/test")} className="card flex items-center gap-2 p-3 text-start font-bold" data-testid="go-test">
            <span className="grid size-10 place-items-center rounded-2xl bg-gold-50 text-gold-700">
              <Icon name="bulb" className="size-5" />
            </span>
            اختبرني
          </button>
          <button onClick={() => go("#/weak")} className="card flex items-center gap-2 p-3 text-start font-bold">
            <span className="grid size-10 place-items-center rounded-2xl bg-rose-50 text-rose-600">
              <Icon name="repeat" className="size-5" />
            </span>
            مواضع أخطائي
          </button>
        </div>

        {last && nextFrom && (
          <button onClick={() => go(`#/setup/${last.sura}/${nextFrom}`)} className="card flex w-full items-center gap-3 p-4 text-start">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <Icon name="repeat" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold">تابع الحفظ</div>
              <div className="truncate text-sm text-stone-500">
                سورة {suraName(last.sura)} من الآية {ar(nextFrom)}
              </div>
            </div>
            <Icon name="next" className="size-5 text-stone-400" />
          </button>
        )}

        {st.lastRead && (
          <button onClick={() => go(`#/read/${st.lastRead!.page}/${st.lastRead!.ayah}`)} className="card flex w-full items-center gap-3 p-4 text-start">
            <span className="grid size-11 place-items-center rounded-2xl bg-gold-50 text-gold-700">
              <Icon name="book" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold">متابعة القراءة</div>
              <div className="truncate text-sm text-stone-500">
                سورة {suraName(suraOf(st.lastRead.ayah))} · الصفحة {ar(st.lastRead.page)}
              </div>
            </div>
            <Icon name="next" className="size-5 text-stone-400" />
          </button>
        )}

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold text-brand-900">مراجعة اليوم</h2>
            <button onClick={() => go("#/hifz")} className="text-sm font-bold text-brand-700">
              حفظي
            </button>
          </div>
          {due.length ? (
            <div className="card divide-y divide-stone-100">
              {due.slice(0, 6).map((s) => (
                <div key={s} className="flex items-center gap-3 px-4 py-3">
                  <NumStar n={s + 1} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">سورة {suraName(s)}</div>
                    <div className="text-xs text-stone-500">{st.hifz[s].last ? `آخر تسميع ${fmtDate(st.hifz[s].last)} · ${ar(st.hifz[s].best)}٪` : "لم تُسمَّع بعد"}</div>
                  </div>
                  <button onClick={() => go(`#/setup/${s}`)} className="chip bg-brand-700 text-white ring-brand-700">
                    سمِّع
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="card p-4 text-sm text-stone-500">
              {Object.keys(st.hifz).length ? "لا مراجعة مستحقة اليوم. أحسنت! 🌿" : "أضف السور التي تحفظها من «حفظي» ليذكّرك التطبيق بمراجعتها في وقتها."}
            </div>
          )}
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold text-brand-900">آخر التسميعات</h2>
            {st.sessions.length > 0 && (
              <button onClick={() => go("#/history")} className="text-sm font-bold text-brand-700">
                السجل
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
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-2 py-2">
      <div className="flex items-center justify-center gap-1 text-lg font-bold">
        <Icon name={icon} className="size-4 text-gold-300" />
        {value}
      </div>
      <div className="text-[11px] text-white/70">{label}</div>
    </div>
  );
}

export function SessionRow({ s }: { s: Session }) {
  const p = pctOf(s);
  return (
    <button onClick={() => go(`#/result/${s.id}`)} className="card flex w-full items-center gap-3 p-3 text-start">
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
      <Icon name="next" className="size-5 text-stone-300" />
    </button>
  );
}

export function HistoryPage() {
  const sessions = useStore((s) => s.sessions);
  return (
    <div className="pb-28">
      <TopBar title="سجل التسميع" sub={`${ar(sessions.length)} جلسة`} onBack={() => go("#/")} />
      <div className="space-y-2 px-4">{sessions.length ? sessions.map((s) => <SessionRow key={s.id} s={s} />) : <Empty icon="list" text="لا توجد جلسات بعد." />}</div>
    </div>
  );
}

export function HifzPage() {
  const hifz = useStore((s) => s.hifz);
  const [pick, setPick] = useState(false);
  const list = Object.keys(hifz)
    .map(Number)
    .sort((a, b) => a - b);
  const mem = list.filter((s) => hifz[s].memorized);
  const memAyat = mem.reduce((n, s) => n + suraLen(s), 0);
  return (
    <div className="pb-28">
      <TopBar
        title="حفظي ومراجعتي"
        sub={`${ar(mem.length)} سورة محفوظة · ${ar(memAyat)} آية`}
        right={
          <button onClick={() => setPick(true)} className="chip bg-brand-700 text-white ring-brand-700" data-testid="add-hifz">
            + أضف سوراً
          </button>
        }
      />
      <div className="space-y-4 px-4">
        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-bold text-brand-900">نسبة المحفوظ من القرآن</span>
            <span className="font-bold text-gold-700">{ar(((memAyat / 6236) * 100).toFixed(1))}٪</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-gradient-to-l from-brand-600 to-gold-500" style={{ width: `${(memAyat / 6236) * 100}%` }} />
          </div>
          <p className="mt-3 text-xs leading-6 text-stone-500">
            يذكّرك التطبيق بمراجعة كل سورة في وقتها: كلما أتقنت التسميع (٩٠٪ فأكثر) تباعدت المراجعة ({INTERVALS.map((d) => ar(d)).join("، ")} يوماً)، وإذا قلّت الدقة عن ٧٠٪ عادت المراجعة يومية.
          </p>
        </div>
        {list.length ? (
          <div className="card divide-y divide-stone-100">
            {list.map((s) => {
              const r = hifz[s];
              const dueNow = isDue(r);
              return (
                <div key={s} className="flex items-center gap-3 px-3 py-3">
                  <NumStar n={s + 1} className="size-10" tone={r.memorized ? "gold" : "green"} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-bold">
                      سورة {suraName(s)}
                      {dueNow && <span className="rounded-full bg-rose-50 px-2 text-[11px] text-rose-600">مستحقة</span>}
                    </div>
                    <div className="text-xs text-stone-500">
                      {r.last ? `أفضل نتيجة ${ar(r.best)}٪ · المراجعة ${dueNow ? "اليوم" : fmtDate(r.due)}` : "لم تُسمَّع بعد"}
                    </div>
                  </div>
                  <button onClick={() => go(`#/setup/${s}`)} className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-700" aria-label="سمِّع">
                    <Icon name="mic" className="size-5" />
                  </button>
                  <button onClick={() => go(`#/read/${suraFirstPage(s)}/${Q().suras[s][3]}`)} className="grid size-10 place-items-center rounded-full bg-gold-50 text-gold-700" aria-label="اقرأ">
                    <Icon name="book" className="size-5" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <Empty icon="star" text="اضغط «أضف سوراً» واختر السور التي تحفظها، أو ابدأ تسميعاً وستُضاف السورة تلقائياً." />
        )}
      </div>
      <Sheet open={pick} onClose={() => setPick(false)} title="السور التي أحفظها">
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
        <button className="btn-primary mt-4 w-full" onClick={() => setPick(false)}>
          تم
        </button>
      </Sheet>
    </div>
  );
}


// ---------------- test me: start from a random verse and continue ----------------
export function TestMePage() {
  const hifz = useStore((s) => s.hifz);
  const mem = Object.keys(hifz)
    .map(Number)
    .filter((s) => hifz[s].memorized);
  const [scope, setScope] = useState<"mem" | "sura" | "juz">(mem.length ? "mem" : "sura");
  const [sura, setSura] = useState(mem[0] ?? 77);
  const [juz, setJuz] = useState(30);
  const [count, setCount] = useState(2);
  const pick = () => {
    const pool: number[] = [];
    const addSura = (s: number) => {
      const [, n, , st] = Q().suras[s];
      for (let a = st; a < st + n; a++) pool.push(a);
    };
    if (scope === "mem") mem.forEach(addSura);
    else if (scope === "sura") addSura(sura);
    else {
      const j = Q().juz;
      for (let a = j[juz - 1]; a < (juz < 30 ? j[juz] : 6236); a++) pool.push(a);
    }
    if (!pool.length) return;
    const a = pool[Math.floor(Math.random() * pool.length)];
    const s = suraOf(a);
    const from = ayahNo(a);
    const to = Math.min(suraLen(s), from + count - 1);
    go(`#/recite/${s}/${from}/${to}/voice/test`);
  };
  return (
    <div className="pb-28">
      <TopBar title="اختبرني" sub="يعرض عليك بداية آية عشوائية وتكمل أنت غيباً" onBack={() => go("#/")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg rounded-3xl p-5 text-white">
          <Icon name="bulb" className="mb-2 size-8 text-gold-300" />
          <p className="text-sm leading-7 text-white/90">كما يفعل المحفِّظ: يقرأ عليك بداية آية من حفظك، فتكمل منها. يختبر هذا حفظك الحقيقي دون الاعتماد على تسلسل السورة.</p>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              ["mem", "ما أحفظه"],
              ["sura", "سورة"],
              ["juz", "جزء"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} disabled={k === "mem" && !mem.length} onClick={() => setScope(k)} className={`rounded-xl py-2.5 text-sm font-bold disabled:opacity-40 ${scope === k ? "bg-brand-700 text-white" : "text-stone-600"}`}>
              {l}
            </button>
          ))}
        </div>
        {scope === "mem" && <p className="text-sm text-stone-500">من {ar(mem.length)} سورة علّمتَها محفوظة.</p>}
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
        <div className="card p-4">
          <div className="mb-2 text-sm font-bold text-stone-600">كم آية تكمل؟</div>
          <div className="flex gap-2">
            {[1, 2, 3, 5].map((c) => (
              <button key={c} onClick={() => setCount(c)} className={`chip flex-1 ${count === c ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
                {ar(c)}
              </button>
            ))}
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
