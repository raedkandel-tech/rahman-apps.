// Goals, like a teacher's plan: a khatma (reading the whole Quran in N days) and a memorization plan
// (a few new ayat a day, in order, with listening and recitation for each day's portion).
import { useEffect, useState } from "react";
import { Q, ar, arQ, ayahIndex, ayahNo, juzOf, pageLabel, suraLen, suraName, suraOf, suraTitle } from "./quran";
import { DAY, getState, khatmaToday, planPortion, planTotal, setKhatma, setPlan, startOfDay, useStore, type HifzPlan } from "./store";
import { Icon, Ring, Sheet, TopBar, back, go, toast } from "./ui";
import { PlayerOptions } from "./reader";
import { playAyat, stopAudio } from "./audio";
import { EN, L, LOCALE, PCT } from "./i18n";

const dateAr = (t: number) => new Date(t).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });

// ---------------- khatma ----------------
export function KhatmaPage() {
  const k = useStore((s) => s.khatma);
  const last = useStore((s) => s.lastRead);
  const [days, setDays] = useState(30);
  const [from, setFrom] = useState<"start" | "here">("start");
  if (!k)
    return (
      <div className="pb-28">
        <TopBar title={L("ختمة القراءة", "Reading khatma")} sub={L("اقرأ القرآن كاملاً في مدة تختارها", "Read the whole Quran in the time you choose")} onBack={() => back("#/settings")} />
        <div className="space-y-4 px-4">
          <div className="card p-4">
            <div className="mb-2 font-bold text-brand-900">{L("في كم يوماً تريد أن تختم؟", "In how many days?")}</div>
            <div className="grid grid-cols-4 gap-2">
              {[7, 10, 15, 20, 30, 40, 60, 90].map((d) => (
                <button key={d} onClick={() => setDays(d)} className={`rounded-2xl py-3 text-center ring-1 ${days === d ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`} data-testid={`khatma-${d}`}>
                  <div className="text-lg font-bold">{ar(d)}</div>
                  <div className="text-[11px] opacity-80">{L("يوماً", "days")}</div>
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-stone-600">
              {L("وِردك اليومي:", "Daily portion:")} <b className="text-brand-800">{L(`${ar(Math.ceil(604 / days))} صفحة`, `${Math.ceil(604 / days)} pages`)}</b> {L("تقريباً", "about")} ({ar(Math.round((604 / days / 20) * 10) / 10)} {L("جزء", "juz")})
            </p>
          </div>
          {last && last.page > 1 && (
            <div className="card p-4">
              <div className="mb-2 font-bold text-brand-900">{L("من أين تبدأ؟", "Where to start?")}</div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setFrom("start")} className={`chip !py-3 ${from === "start" ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
                  {L("من الفاتحة", "From al-Fatiha")}
                </button>
                <button onClick={() => setFrom("here")} className={`chip !py-3 ${from === "here" ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
                  {L("من الصفحة", "From page")} {ar(last.page)}
                </button>
              </div>
            </div>
          )}
          <button
            className="btn-primary w-full"
            data-testid="khatma-start"
            onClick={() => {
              const f = from === "here" && last ? last.page : 1;
              setKhatma({ start: startOfDay(), days, from: f, pos: f, done: 0 });
              toast(L("بدأت الختمة، بارك الله فيك", "Khatma started — may Allah bless you"));
            }}
          >
            <Icon name="book" className="size-5" />
            {L("ابدأ الختمة", "Start the khatma")}
          </button>
          <p className="px-1 text-xs leading-6 text-stone-500">{L("تُحسب الصفحة مقروءة بعد بقائك عليها في المصحف قليلاً أو انتقالك إلى ما بعدها، فتتقدّم الختمة وحدها وأنت تقرأ.", "A page counts as read after you stay on it a little or move past it, so the khatma moves on by itself as you read.")}</p>
        </div>
      </div>
    );
  const t = khatmaToday(k);
  const read = k.pos - 1 - (k.from - 1);
  const total = 604 - (k.from - 1);
  const endDate = k.start + (k.days - 1) * DAY;
  return (
    <div className="pb-28">
      <TopBar title={L("ختمة القراءة", "Reading khatma")} sub={L(`ختمة في ${ar(k.days)} يوماً${k.done ? ` · أتممت ${ar(k.done)} ختمة` : ""}`, `In ${k.days} days${k.done ? ` · ${k.done} completed` : ""}`)} onBack={() => back("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="card flex items-center gap-4 p-5" data-testid="khatma-card">
          <span className="text-brand-600">
            <Ring pct={read / total} size={96} stroke={9}>
              <span className="text-center leading-tight">
                <span className="block text-xl font-bold text-stone-800">{ar(Math.round((read / total) * 100))}{PCT}</span>
                <span className="block text-[10px] text-stone-500">{L("من الختمة", "of the khatma")}</span>
              </span>
            </Ring>
          </span>
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            <div className="font-bold text-brand-900">{L(`اليوم ${ar(Math.min(t.day, k.days))} من ${ar(k.days)}`, `Day ${Math.min(t.day, k.days)} of ${k.days}`)}</div>
            <div className="text-stone-600">{L(`قرأت ${ar(read)} من ${ar(total)} صفحة`, `Read ${read} of ${total} pages`)}</div>
            <div className="text-stone-500">{L("الختم المتوقّع:", "Expected end:")} {dateAr(endDate)}</div>
            {t.behind > 0 && <div className="font-bold text-rose-600">{L(`متأخر ${ar(t.behind)} صفحة عن الخطة`, `${t.behind} pages behind`)}</div>}
          </div>
        </div>
        <div className="card p-4">
          <div className="mb-1 text-sm text-stone-500">{L("وِرد اليوم", "Today's portion")}</div>
          {t.done ? (
            <div className="text-lg font-bold text-brand-700">{L("أتممت وِرد اليوم ✓", "Today's portion done ✓")}</div>
          ) : (
            <>
              <div className="text-lg font-bold text-stone-800">
                {L(`من الصفحة ${ar(t.from)} إلى ${ar(t.to)}`, `Pages ${t.from}–${t.to}`)} <span className="text-sm font-normal text-stone-500">({L(`${ar(t.left)} صفحة`, `${t.left} pages`)})</span>
              </div>
              <div className="truncate text-sm text-stone-500">{pageLabel(t.from)}</div>
            </>
          )}
          <button className="btn-gold mt-3 w-full" onClick={() => go(`#/read/${k.pos}`)} data-testid="khatma-read">
            <Icon name="book" className="size-5" />
            {t.done ? L("واصل القراءة", "Keep reading") : L("اقرأ وِرد اليوم", "Read today's portion")}
          </button>
        </div>
        <button
          className="btn-soft w-full text-rose-600"
          onClick={() => {
            if (confirm(L("إلغاء الختمة الحالية؟", "Cancel the current khatma?"))) setKhatma(null);
          }}
        >
          {L("إلغاء الختمة", "Cancel the khatma")}
        </button>
      </div>
    </div>
  );
}

// ---------------- memorization plan ----------------
type Target = { label: string; segs: [number, number][] };
function juzSegs(j: number): [number, number][] {
  const J = Q().juz;
  const a = J[j - 1];
  const b = j < 30 ? J[j] - 1 : Q().ayat.length - 1;
  const out: [number, number][] = [];
  for (let x = a; x <= b; ) {
    const s = suraOf(x);
    const end = Math.min(b, Q().suras[s][3] + Q().suras[s][1] - 1);
    out.push([x, end]);
    x = end + 1;
  }
  return out;
}

export function PlanPage() {
  const plan = useStore((s) => s.plan);
  if (!plan) return <PlanSetup />;
  return <PlanView plan={plan} />;
}

function PlanSetup() {
  const [kind, setKind] = useState<"juz" | "sura">("juz");
  const [juz, setJuz] = useState(30);
  const [sura, setSura] = useState(17);
  const [rev, setRev] = useState(true);
  const [per, setPer] = useState(5);
  const target: Target =
    kind === "juz"
      ? { label: L(`الجزء ${ar(juz)}`, `Juz ${juz}`), segs: rev ? juzSegs(juz).reverse() : juzSegs(juz) }
      : { label: suraTitle(sura), segs: [[ayahIndex(sura, 1), ayahIndex(sura, suraLen(sura))]] };
  const total = target.segs.reduce((n, [a, b]) => n + b - a + 1, 0);
  const chip = (on: boolean) => `chip !py-2.5 ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`;
  return (
    <div className="pb-28">
      <TopBar title={L("خطة الحفظ", "Memorization plan")} sub={L("مقدار جديد كل يوم، تسمعه ثم تسمِّعه", "A new portion every day: listen, then recite")} onBack={() => back("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="card space-y-3 p-4">
          <div className="font-bold text-brand-900">{L("ماذا تريد أن تحفظ؟", "What do you want to memorize?")}</div>
          <div className="grid grid-cols-2 gap-2">
            <button className={chip(kind === "juz")} onClick={() => setKind("juz")}>
              {L("جزءاً", "A juz")}
            </button>
            <button className={chip(kind === "sura")} onClick={() => setKind("sura")}>
              {L("سورة", "A sura")}
            </button>
          </div>
          {kind === "juz" ? (
            <>
              <select value={juz} onChange={(e) => setJuz(+e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="plan-juz">
                {Array.from({ length: 30 }, (_, i) => 30 - i).map((j) => (
                  <option key={j} value={j}>
                    {L("الجزء", "Juz")} {ar(j)}
                    {j === 30 ? L(" (جزء عمّ)", " (Amma)") : j === 29 ? L(" (جزء تبارك)", " (Tabarak)") : ""}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <button className={chip(rev)} onClick={() => setRev(true)}>
                  {L("من آخر سورة فيه", "From its last sura")}
                </button>
                <button className={chip(!rev)} onClick={() => setRev(false)}>
                  {L("بترتيب المصحف", "In mushaf order")}
                </button>
              </div>
            </>
          ) : (
            <select value={sura} onChange={(e) => setSura(+e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200">
              {Q().suras.map((s, i) => (
                <option key={i} value={i}>
                  {ar(i + 1)}. {suraTitle(i)} ({ar(s[1])} {L("آية", "ayat")})
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="card space-y-3 p-4">
          <div className="font-bold text-brand-900">{L("كم آية جديدة كل يوم؟", "How many new ayat a day?")}</div>
          <div className="grid grid-cols-6 gap-1.5">
            {[2, 3, 5, 7, 10, 15].map((n) => (
              <button key={n} className={chip(per === n)} onClick={() => setPer(n)} data-testid={`per-${n}`}>
                {ar(n)}
              </button>
            ))}
          </div>
          <p className="text-sm text-stone-600">
            {target.label}: {L(`${ar(total)} آية، تُتمّها في نحو`, `${total} ayat, done in about`)} <b className="text-brand-800">{L(`${ar(Math.ceil(total / per))} يوماً`, `${Math.ceil(total / per)} days`)}</b> {L("بإذن الله.", "in sha Allah.")}
          </p>
        </div>
        <button
          className="btn-primary w-full"
          data-testid="plan-start"
          onClick={() => {
            setPlan({ segs: target.segs, per, done: 0, start: startOfDay(), label: target.label });
            toast(L("أُنشئت خطة الحفظ", "Plan created"));
          }}
        >
          <Icon name="target" className="size-5" />
          {L("ابدأ الخطة", "Start the plan")}
        </button>
      </div>
    </div>
  );
}

function PlanView({ plan }: { plan: HifzPlan }) {
  const reciter = useStore((s) => s.settings.reciter);
  const [opts, setOpts] = useState(false);
  const [playing, setPlaying] = useState(-1);
  useEffect(() => () => stopAudio(), []);
  const total = planTotal(plan);
  const por = planPortion(plan);
  const daysLeft = Math.ceil((total - plan.done) / plan.per);
  if (!por)
    return (
      <div className="pb-28">
        <TopBar title={L("خطة الحفظ", "Memorization plan")} sub={plan.label} onBack={() => back("#/settings")} />
        <div className="space-y-4 px-4">
          <div className="card p-6 text-center">
            <div className="text-4xl">🎉</div>
            <div className="mt-2 text-lg font-bold text-brand-800">{L("أتممت حفظ", "You memorized")} {plan.label}</div>
            <p className="mt-1 text-sm text-stone-500">{L("بارك الله فيك. علّم صفحاته محفوظة من «حفظي» لتدخل في المراجعة اليومية.", "May Allah bless you. Mark its pages as memorized in «My hifz» so they join the daily review.")}</p>
          </div>
          <button className="btn-primary w-full" onClick={() => setPlan(null)}>
            {L("خطة جديدة", "New plan")}
          </button>
        </div>
      </div>
    );
  const s = suraOf(por[0]);
  return (
    <div className="pb-28">
      <TopBar title={L("خطة الحفظ", "Memorization plan")} sub={L(`${plan.label} · ${ar(plan.per)} آيات يومياً`, `${plan.label} · ${plan.per} ayat a day`)} onBack={() => back("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-bold text-brand-900">
              {L(`حفظت ${ar(plan.done)} من ${ar(total)} آية`, `${plan.done} of ${total} ayat memorized`)}
            </span>
            <span className="text-stone-500">{L(`بقي نحو ${ar(daysLeft)} يوماً`, `about ${daysLeft} days left`)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-gradient-to-l from-brand-500 to-brand-700" style={{ width: `${(plan.done / total) * 100}%` }} />
          </div>
        </div>
        <div className="card overflow-hidden" data-testid="plan-today">
          <div className="pattern-bg px-4 py-3 text-white">
            <div className="text-xs text-gold-100/80">{L("حفظ اليوم", "Today's portion")}</div>
            <div className="text-lg font-bold">
              {suraTitle(s)} · {L("الآيات", "ayat")} {ar(ayahNo(por[0]))}–{ar(ayahNo(por[1]))}
            </div>
            <div className="text-xs text-white/70">{L("الجزء", "Juz")} {ar(juzOf(por[0]))}</div>
          </div>
          <div className="quran max-h-64 overflow-y-auto px-4 py-3 !text-[22px] text-stone-800">
            {Array.from({ length: por[1] - por[0] + 1 }, (_, k) => por[0] + k).map((a) => (
              <span key={a} className={playing === a ? "rounded-md bg-brand-100" : ""}>
                {Q().ayat[a]} <span className="ayah-mark">{"\u06DD" + arQ(ayahNo(a))}</span>{" "}
              </span>
            ))}
          </div>
          <div className="space-y-2 p-4 pt-0">
            <p className="text-xs leading-6 text-stone-500">{L("1. استمع إليها مكرَّرة حتى تألفها. 2. اقرأها نظراً. 3. سمِّعها غيباً، فإذا نجحت بنسبة 80% فأكثر انتقلت الخطة إلى ما بعدها.", "1. Listen to it repeated until it is familiar. 2. Read it from the page. 3. Recite it from memory; at 80% or more the plan moves on.")}</p>
            <div className="grid grid-cols-2 gap-2">
              {playing >= 0 ? (
                <button
                  className="btn-soft text-rose-600"
                  onClick={() => {
                    stopAudio();
                    setPlaying(-1);
                  }}
                >
                  <Icon name="stop" className="size-5" />
                  {L("إيقاف", "Stop")}
                </button>
              ) : (
                <button className="btn-soft" onClick={() => setOpts(true)} data-testid="plan-listen">
                  <Icon name="headphones" className="size-5 text-brand-700" />
                  {L("استمع مكرَّراً", "Listen repeated")}
                </button>
              )}
              <button className="btn-soft" onClick={() => go(`#/recite/${s}/${ayahNo(por[0])}/${ayahNo(por[1])}/voice/follow`)}>
                <Icon name="eye" className="size-5 text-brand-700" />
                {L("اقرأها نظراً", "Read it")}
              </button>
            </div>
            <button className="btn-gold w-full" onClick={() => go(`#/recite/${s}/${ayahNo(por[0])}/${ayahNo(por[1])}/voice/hide`)} data-testid="plan-recite">
              <Icon name="mic" className="size-5" />
              {L("سمِّعها غيباً", "Recite it")}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn-soft"
            onClick={() => {
              setPlan({ ...plan, done: Math.min(total, plan.done + (por[1] - por[0] + 1)) });
              toast(L("انتقلت إلى المقطع التالي", "Moved to the next portion"));
            }}
          >
            {L("أحفظها، التالي", "I know it — next")}
          </button>
          <button
            className="btn-soft text-rose-600"
            onClick={() => {
              if (confirm(L("حذف خطة الحفظ؟", "Delete the memorization plan?"))) setPlan(null);
            }}
          >
            {L("حذف الخطة", "Delete the plan")}
          </button>
        </div>
      </div>
      <Sheet open={opts} onClose={() => setOpts(false)} title={L("الاستماع والتكرار", "Listen and repeat")}>
        <PlayerOptions
          range={por}
          onPlay={(f, t) => {
            setOpts(false);
            playAyat(reciter, f, t, setPlaying, () => toast(L("تعذّر تشغيل التلاوة — تحتاج إلى اتصال بالإنترنت", "Could not play — needs an internet connection")), getState().settings.play);
          }}
        />
      </Sheet>
    </div>
  );
}
