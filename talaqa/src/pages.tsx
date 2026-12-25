import { useEffect, useMemo, useState } from "react";
import {
  ALPHABET,
  allSpokenTexts,
  findLevel,
  findUnit,
  getProgram,
  levelKeys,
  levelProgress,
  levelTag,
  nextInLevel,
  nextKey,
  programKeys,
  PROGRAMS,
  STEP_META,
  stepKey,
  stepsFor,
  testKey,
  type Level,
  type Program,
  type StepKind,
} from "./content";
import { levelPool, makeLetterQuiz, makeQuiz, makeReadingQuiz, unitPool } from "./exercises";
import { Dictation, Grammar, Letters, Read, Spell, Trace } from "./foundation";
import { isEn, t } from "./i18n";
import { Dialogue, Learn, Quiz, Speak } from "./lessons";
import { Pic } from "./pics";
import { prefetchAudio, speak } from "./speech";
import { CloudCard, GoogleButton } from "./cloudui";
import { FluencyChart, Shadow, TalkRounds } from "./fluencyui";
import { addCards, dueCards, BADGES, complete, fullName, getState, normalize, replaceState, resetProgress, setState, today, useStore, type State } from "./store";
import { Bar, Confetti, go, openShare, ShareBtn, Stars } from "./ui";

export const keyHref = (k: string, prog: string) => {
  const [a, b] = k.split(":");
  return b === "test" ? `#/test/${prog}/${a}` : `#/lesson/${prog}/${a}/${b}`;
};
const isCefr = (l: Level) => /^(A0|[ABC][12])$/.test(levelTag(l));
/** "Level A1" for CEFR levels, "Stage 2" for the children's stages. */
export function levelName(l: Level) {
  if (l.id.startsWith("FW")) return t(`الأسبوع ${levelTag(l)}`, `Week ${levelTag(l)}`);
  return isCefr(l) ? t(`المستوى ${levelTag(l)}`, `Level ${levelTag(l)}`) : t(`المرحلة ${levelTag(l)}`, `Stage ${levelTag(l)}`);
}
const keyLabel = (k: string, prog: string) => {
  const [a, b] = k.split(":");
  if (b === "test") {
    const f = findLevel(a, prog);
    return f ? t(`اختبار ${levelName(f.level)}`, `${levelName(f.level)} test`) : "";
  }
  const u = findUnit(a, prog);
  const m = STEP_META[b as StepKind];
  return `${t(m?.ar, m?.en)} — ${u ? t(u.unit.titleAr, u.unit.title) : ""}`;
};
const pct = (x: number) => Math.round(x * 100);
const programProgress = (p: Program, done: Record<string, unknown>) => {
  const keys = programKeys(p);
  return keys.filter((k) => done[k]).length / keys.length;
};
/** Certificates earned: one for every level test passed. */
export function earnedCerts(s: State, only?: Program) {
  const out: { program: Program; level: Level; at: string; score: number; stars: number }[] = [];
  for (const p of only ? [only] : PROGRAMS)
    for (const l of p.levels) {
      const d = s.done[testKey(l.id)];
      if (d) out.push({ program: p, level: l, ...d });
    }
  return out;
}
const grad = (p: Program) => `linear-gradient(135deg, ${p.theme.from}, ${p.theme.to})`;

/* ------------------------------------------------------------------ */
/* Launcher: the five programs                                         */
/* ------------------------------------------------------------------ */
export function Launcher() {
  const s = useStore();
  const goalXp = s.daily.date === today() ? s.daily.xp : 0;
  const goalPct = Math.min(1, goalXp / s.goal);
  const certs = earnedCerts(s);
  const last = s.lastProg ? getProgram(s.lastProg) : null;
  const lastLevel = last && (last.levels.find((l) => l.id === s.lastLevel[last.id]) ?? last.levels[0]);
  const nk = last && lastLevel ? nextInLevel(lastLevel, s.done) ?? nextKey(last, s.done) : null;
  return (
    <div className="pb-28">
      <header className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 px-4 pb-20 pt-[max(16px,env(safe-area-inset-top))] text-white">
        <div className="pointer-events-none absolute -end-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-24 -start-10 h-56 w-56 rounded-full bg-teal-400/20" />
        <div className="relative mx-auto max-w-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <img src={s.logo || "./icon-192.png"} alt="" className="h-12 w-12 shrink-0 rounded-2xl bg-white object-contain p-1 shadow" />
              <div className="min-w-0">
                <div className="truncate text-lg font-bold">{s.org || t("طلاقة", "Talaqa")}</div>
                <div className="truncate text-xs text-white/75">{t("تعلّم الإنجليزية بثقة — للصغار والكبار", "Learn English with confidence — for kids and adults")}</div>
              </div>
            </div>
            <a href="#/settings" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10 text-xl ring-1 ring-white/15" aria-label={t("الإعدادات", "Settings")}>
              ⚙️
            </a>
          </div>
          <div className="mt-7 text-[26px] font-bold leading-tight">{t(`أهلاً ${s.first || "بك"} 👋`, `Hello ${s.first || "there"} 👋`)}</div>
          <div className="mt-1 text-sm text-white/80">{t("اختر برنامجك وابدأ — كل البرامج والمستويات مفتوحة لك", "Choose a program and start — every program and level is open")}</div>
        </div>
      </header>

      <div className="relative mx-auto -mt-14 max-w-xl px-4">
        <div className="card p-4">
          <div className="grid grid-cols-3 divide-x divide-stone-100 text-center rtl:divide-x-reverse">
            <Stat pic="🔥" value={s.streak.count} label={t("أيام متتالية", "Day streak")} />
            <Stat pic="⭐" value={s.xp} label={t("نقاط الخبرة", "XP")} />
            <a href="#/certs">
              <Stat pic="📜" value={certs.length} label={t("شهاداتي", "Certificates")} />
            </a>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <span className="shrink-0 text-xs font-bold text-stone-500">{t("هدف اليوم", "Today's goal")}</span>
            <Bar value={goalPct} color={goalPct >= 1 ? "#f59e0b" : "#0d9488"} />
            <span className="shrink-0 text-xs font-bold text-stone-600">{goalPct >= 1 ? t("✓ تم", "✓ Done") : `${goalXp}/${s.goal}`}</span>
          </div>
        </div>

        {last && nk && (
          <a href={keyHref(nk, last.id)} className="mt-4 flex items-center gap-3 overflow-hidden rounded-3xl p-3 text-white shadow-md" style={{ background: grad(last) }} data-continue>
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20">
              <Pic e={last.icon} className="h-9 w-9" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-white/80">
                {t("تابع من حيث توقفت", "Continue where you left off")} • {t(last.title, last.titleEn)}
              </span>
              <span className="block truncate font-bold">{keyLabel(nk, last.id)}</span>
            </span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-lg font-bold" style={{ color: last.theme.c700 }}>
              ▶
            </span>
          </a>
        )}

        {dueCards(s).length > 0 && (
          <a href="#/review" className="card mt-4 flex items-center gap-3 p-4" data-testid="review-link">
            <Pic e="🧠" className="h-12 w-12 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{t("مراجعة اليوم", "Today's review")}</span>
              <span className="block text-sm text-stone-500">{t(`${Math.min(20, dueCards(s).length)} عبارة تعود إليك قبل أن تنساها`, `${Math.min(20, dueCards(s).length)} phrases, back before you forget them`)}</span>
            </span>
            <span className="rounded-full bg-brand-600 px-3 py-1 text-sm font-bold text-white">{Math.min(20, dueCards(s).length)}</span>
          </a>
        )}

        <h2 className="mb-3 mt-7 flex items-center justify-between">
          <span className="text-lg font-bold">{t("البرامج", "Programs")}</span>
          <span className="text-xs text-stone-500">{t(`${PROGRAMS.length} برامج • من الصفر حتى الطلاقة`, `${PROGRAMS.length} programs • from zero to fluency`)}</span>
        </h2>
        <div className="flex flex-col gap-4">
          {PROGRAMS.map((p) => (
            <ProgramCard key={p.id} p={p} s={s} />
          ))}
        </div>
        <p className="mt-6 text-center text-xs leading-6 text-stone-400">{t("كل مستوى تنجح في اختباره يمنحك شهادة باسمك الثلاثي يمكنك طباعتها ونشرها.", "Each level test you pass gives you a certificate with your full name to print and share.")}</p>
      </div>
    </div>
  );
}
function Stat({ pic, value, label }: { pic: string; value: number; label: string }) {
  return (
    <div className="px-1">
      <Pic e={pic} className="mx-auto block h-7 w-7" />
      <div className="mt-1 text-xl font-bold">{value}</div>
      <div className="text-[11px] text-stone-500">{label}</div>
    </div>
  );
}

function ProgramCard({ p, s }: { p: Program; s: State }) {
  const prog = programProgress(p, s.done);
  const certs = earnedCerts(s, p).length;
  return (
    <a href={`#/p/${p.id}`} className="relative block overflow-hidden rounded-[28px] p-5 text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,.35)] transition active:scale-[.98]" style={{ background: grad(p) }} data-program={p.id}>
      <div className="pointer-events-none absolute -end-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
      <div className="relative flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            {p.kids && <span className="rounded-full bg-white/25 px-2 py-0.5">🧒 {t("للأطفال", "For kids")}</span>}
            {!p.kids && <span className="rounded-full bg-white/20 px-2 py-0.5">🧑 {t("للكبار", "For adults")}</span>}
            <span className="rounded-full bg-white/20 px-2 py-0.5" dir="ltr">
              {p.range}
            </span>
          </div>
          <div className="mt-2 text-xl font-bold leading-snug">{t(p.title, p.titleEn)}</div>
          <div className="mt-1 line-clamp-2 text-[13px] leading-5 text-white/85">{t(p.subtitle, p.subtitleEn)}</div>
        </div>
        <div className="relative h-24 w-24 shrink-0">
          <div className="absolute inset-2 rounded-[26px] bg-white/15" />
          <Pic e={p.pics[0]} className={`absolute start-3 top-3 h-16 w-16 drop-shadow ${p.kids ? "floaty" : ""}`} />
          <Pic e={p.pics[1]} className="absolute -bottom-1 end-0 h-9 w-9 drop-shadow" />
          <Pic e={p.pics[2]} className="absolute -top-1 end-0 h-7 w-7 drop-shadow" />
        </div>
      </div>
      <div className="relative mt-4 flex items-center gap-3 text-xs font-bold">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/25">
          <div className="h-full rounded-full bg-white" style={{ width: `${pct(prog)}%` }} />
        </div>
        <span>{pct(prog)}%</span>
        <span className="rounded-full bg-white/20 px-2 py-0.5">
          {p.levels.length} {t("مستويات", "levels")}
        </span>
        {certs > 0 && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-amber-950">📜 {certs}</span>}
      </div>
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Program home: hero, level chips, units (nothing is locked)          */
/* ------------------------------------------------------------------ */
const TINTS = ["#fef3c7", "#dcfce7", "#e0f2fe", "#fce7f3", "#ede9fe", "#ffedd5"];

export function ProgramHome({ progId, levelId }: { progId: string; levelId?: string }) {
  const s = useStore();
  const p = getProgram(progId);
  const initial = p.levels.find((l) => l.id === levelId) ?? p.levels.find((l) => l.id === s.lastLevel[p.id]) ?? p.levels.find((l) => levelProgress(l, s.done) < 1) ?? p.levels[0];
  const [sel, setSel] = useState(initial.id);
  const lv = p.levels.find((l) => l.id === sel) ?? p.levels[0];
  useEffect(() => {
    if (getState().lastProg !== p.id || getState().lastLevel[p.id] !== lv.id) setState((x) => ({ ...x, lastProg: p.id, lastLevel: { ...x.lastLevel, [p.id]: lv.id } }));
    document.getElementById(`chip-${lv.id}`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [p.id, lv.id]);
  const prog = programProgress(p, s.done);
  const certs = earnedCerts(s, p);
  const units = p.levels.reduce((a, l) => a + l.units.length, 0);
  const lp = levelProgress(lv, s.done);
  const nk = nextInLevel(lv, s.done);
  const passed = s.done[testKey(lv.id)];
  return (
    <div className="pb-28">
      <header className="relative overflow-hidden rounded-b-[36px] px-4 pb-6 pt-[max(12px,env(safe-area-inset-top))] text-white" style={{ background: grad(p) }}>
        <div className="pointer-events-none absolute -end-14 -top-10 h-48 w-48 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-20 start-10 h-40 w-40 rounded-full bg-white/10" />
        {p.pics.slice(0, p.kids ? 6 : 4).map((e, i) => (
          <span key={e} className="pointer-events-none absolute" style={{ insetInlineEnd: `${[6, 30, 18, 46, 4, 38][i]}%`, top: `${[22, 12, 62, 54, 78, 84][i]}%` }}>
            <Pic e={e} className={p.kids ? "floaty h-12 w-12 opacity-40" : "h-10 w-10 opacity-20"} />
          </span>
        ))}
        <div className="relative mx-auto max-w-xl">
          <div className="flex items-center justify-between">
            <a href="#/" className="flex items-center gap-1 rounded-2xl bg-white/15 px-3 py-2 text-sm font-bold ring-1 ring-white/20" data-back>
              {isEn() ? "←" : "→"} {t("البرامج", "Programs")}
            </a>
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold" dir="ltr">
              {p.range}
            </span>
          </div>
          <div className="mt-5 flex items-center gap-4">
            <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[24px] bg-white/20 ring-1 ring-white/30">
              <Pic e={p.icon} className={`h-12 w-12 ${p.kids ? "floaty" : ""}`} />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-tight">{t(p.title, p.titleEn)}</h1>
              <p className="mt-1 text-[13px] leading-5 text-white/85">{t(p.subtitle, p.subtitleEn)}</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px]">
            {[
              [p.levels.length, t("مستويات", "levels")],
              [units, t("وحدة", "units")],
              [`${pct(prog)}%`, t("منجز", "done")],
              [certs.length, t("شهادات", "certificates")],
            ].map(([v, l]) => (
              <div key={String(l)} className="rounded-2xl bg-white/15 px-1 py-2">
                <div className="text-lg font-bold leading-6">{v}</div>
                <div className="text-white/80">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* level chips */}
      <div className="sticky top-0 z-10 bg-[var(--page-bg)]/95 pb-2 pt-[max(10px,env(safe-area-inset-top))] backdrop-blur">
        <div className="no-scrollbar mx-auto flex max-w-xl gap-2 overflow-x-auto px-4 py-1" role="tablist">
          {p.levels.map((l) => {
            const on = l.id === lv.id;
            const lpp = levelProgress(l, s.done);
            const got = !!s.done[testKey(l.id)];
            return (
              <button
                key={l.id}
                id={`chip-${l.id}`}
                type="button"
                role="tab"
                aria-selected={on}
                data-level={l.id}
                onClick={() => setSel(l.id)}
                className={`min-w-[64px] shrink-0 rounded-2xl px-3 py-2 text-center transition ${on ? "bg-brand-600 text-white shadow-[0_6px_16px_-6px_var(--color-brand-600)]" : "bg-white text-stone-700 ring-1 ring-stone-200"}`}
              >
                <div className="text-base font-bold leading-5" dir="ltr">
                  {p.kids && !isCefr(l) ? `${t("مرحلة", "Stage")} ${levelTag(l)}` : levelTag(l)}
                </div>
                <div className={`text-[10px] ${on ? "text-white/85" : "text-stone-400"}`}>{got ? "🏆" : `${pct(lpp)}%`}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-xl px-4">
        {/* level overview */}
        <section className="card mt-2 overflow-hidden" key={lv.id}>
          <div className="h-1.5" style={{ background: grad(p) }} />
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-brand-700">{levelName(lv)}</div>
                <h2 className="text-xl font-bold">{t(lv.nameAr, lv.name)}</h2>
                <div className="text-sm text-stone-500">{t(lv.name, lv.nameAr)}</div>
              </div>
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-lg font-bold text-brand-700" dir="ltr">
                {passed ? <Pic e="🏆" className="h-9 w-9" /> : levelTag(lv)}
              </span>
            </div>
            <p className="mt-2 text-sm leading-6 text-stone-600">{t(lv.desc, lv.descEn || lv.desc)}</p>
            <div className="mt-3 flex items-center gap-3">
              <Bar value={lp} />
              <span className="shrink-0 text-xs font-bold text-stone-500">{pct(lp)}%</span>
            </div>
            {nk ? (
              <a href={keyHref(nk, p.id)} className="btn-primary mt-4 flex w-full" data-next>
                <span className="min-w-0 truncate">
                  ▶ {lp === 0 ? t("ابدأ:", "Start:") : t("تابع:", "Continue:")} {keyLabel(nk, p.id)}
                </span>
              </a>
            ) : (
              <div className="mt-4 rounded-2xl bg-amber-50 p-3 text-center text-sm font-bold text-amber-700">👑 {t("أتممت هذا المستوى كاملاً! يمكنك المراجعة في أي وقت.", "You finished this whole level! Review any time.")}</div>
            )}
          </div>
        </section>

        {p.note && <p className="mt-3 rounded-2xl bg-brand-50 p-3 text-xs leading-6 text-brand-900">ℹ️ {t(p.note, p.noteEn || p.note)}</p>}

        {/* units */}
        <div className="mt-4 flex flex-col gap-3">
          {lv.units.map((u, ui) => {
            const steps = stepsFor(u);
            const uDone = steps.every((st) => s.done[stepKey(u.id, st)]);
            return (
              <div key={u.id} className="card p-4" data-unit={u.id}>
                <div className="flex items-center gap-3">
                  <span className={`grid shrink-0 place-items-center rounded-2xl ${p.kids ? "h-[72px] w-[72px]" : "h-14 w-14"}`} style={{ background: TINTS[ui % TINTS.length] }}>
                    <Pic e={u.emoji} className={p.kids ? "h-12 w-12" : "h-9 w-9"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-stone-400">{t(`الوحدة ${ui + 1}`, `Unit ${ui + 1}`)}</div>
                    <div className={`font-bold leading-snug ${p.kids ? "text-lg" : ""}`}>{t(u.titleAr, u.title)}</div>
                    <div className="truncate text-xs text-stone-500">{u.title}</div>
                  </div>
                  {uDone && <Pic e="✅" className="h-6 w-6 shrink-0" />}
                </div>
                <div className={`mt-3 grid gap-2 ${steps.length === 3 ? "grid-cols-3" : "grid-cols-4"}`}>
                  {steps.map((kind) => {
                    const st = STEP_META[kind];
                    const k = stepKey(u.id, kind);
                    const d = s.done[k];
                    const cur = k === nk;
                    return (
                      <a
                        key={kind}
                        href={keyHref(k, p.id)}
                        data-step={k}
                        className={`relative flex flex-col items-center rounded-2xl p-2 text-center ring-2 transition active:scale-95 ${cur ? "bg-brand-50 ring-brand-500" : d ? "bg-amber-50 ring-amber-200" : "bg-white ring-stone-100"}`}
                      >
                        {cur && <span className="absolute -top-2.5 rounded-full bg-brand-600 px-2 text-[10px] font-bold text-white">{t("التالي", "Next")}</span>}
                        <span className="text-2xl">{st.icon}</span>
                        <span className="mt-1 text-[11px] font-medium leading-tight">{t(st.ar, st.en)}</span>
                        {d && <Stars n={d.stars} size="text-[9px]" />}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* level test and certificate */}
          <a href={keyHref(testKey(lv.id), p.id)} className={`card flex items-center gap-3 p-4 ${testKey(lv.id) === nk ? "ring-2 ring-amber-400" : ""}`} data-test={lv.id}>
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-amber-100">
              <Pic e="🏁" className="h-9 w-9" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold">{t(`اختبار ${levelName(lv)}`, `${levelName(lv)} test`)}</div>
              <div className="text-xs leading-5 text-stone-500">
                {passed ? t("اجتزته — أعد المحاولة متى شئت لتحسين نتيجتك", "Passed — retake it any time to improve your score") : t("اجتز 80% واحصل على شهادة المستوى باسمك الثلاثي", "Score 80% and earn the level certificate with your full name")}
              </div>
            </div>
            {passed && <Stars n={passed.stars} size="text-sm" />}
          </a>
          {passed && (
            <a href={`#/cert/${p.id}/${lv.id}`} className="flex items-center gap-3 rounded-3xl bg-gradient-to-l from-amber-300 to-amber-200 p-4 font-bold text-amber-950 shadow-sm" data-cert={lv.id}>
              <Pic e="📜" className="h-10 w-10" />
              <span className="flex-1">
                {t("شهادة", "Certificate")} {levelName(lv)}
                <span className="block text-xs font-medium text-amber-900/80">{t("عرض • طباعة • مشاركة", "View • print • share")}</span>
              </span>
              <span>{isEn() ? "→" : "←"}</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lesson & test runners                                               */
/* ------------------------------------------------------------------ */
type Outcome = { key: string; score: number; stars: number; xp: number; pass: boolean; badges: string[]; level?: string; title: string };

const PASS: Record<StepKind | "test", number> = { shadow: 0.4, talk: 0, learn: 0, practice: 0.6, dialogue: 0.5, speak: 0, letters: 0, trace: 0, spell: 0.6, grammar: 0, read: 0, dictation: 0.6, test: 0.8 };
const NO_SCORE: string[] = ["learn", "letters", "grammar", "read"];
const starsFor = (score: number) => (score >= 0.9 ? 3 : score >= 0.75 ? 2 : 1);

function finish(key: string, kind: StepKind | "test", score: number, base: number, title: string, levelId?: string): Outcome {
  const pass = score >= PASS[kind];
  const stars = NO_SCORE.includes(kind) ? 3 : kind === "speak" ? (score >= 0.95 ? 3 : score >= 0.75 ? 2 : 1) : starsFor(score);
  if (!pass) return { key, score, stars: 0, xp: 0, pass, badges: [], title };
  const again = !!getState().done[key];
  const xp = Math.round((base + (NO_SCORE.includes(kind) ? 0 : stars * 5)) * (again ? 0.5 : 1));
  const extra = [...(score === 1 && !NO_SCORE.includes(kind) && kind !== "speak" && kind !== "trace" ? ["perfect"] : []), ...(kind === "test" && levelId ? [levelId] : [])];
  const badges = complete(key, score, stars, xp, extra);
  return { key, score, stars, xp, pass, badges, level: kind === "test" ? levelId : undefined, title };
}

export function LessonPage({ progId, unitId, kind }: { progId: string; unitId: string; kind: StepKind }) {
  const f = findUnit(unitId, progId);
  const key = stepKey(unitId, kind);
  const [out, setOut] = useState<Outcome | null>(null);
  const [run, setRun] = useState(0);
  const questions = useMemo(() => {
    if (!f || kind !== "practice") return [];
    const u = f.unit;
    if (u.kind === "letters") return makeLetterQuiz(u.letters!, ALPHABET);
    if (u.kind === "reading") return makeReadingQuiz(u, levelPool(f.level));
    return makeQuiz(unitPool(u), levelPool(f.level), 10, u.kind === "words");
  }, [f, kind, run]);
  if (!f || !stepsFor(f.unit).includes(kind)) return <NotFound />;
  const close = () => go(`#/p/${f.program.id}`);
  const title = `${t(STEP_META[kind].ar, STEP_META[kind].en)} — ${t(f.unit.titleAr, f.unit.title)}`;
  const done = (score: number) => setOut(finish(key, kind, score, kind === "speak" || kind === "talk" ? 15 : 10, title));
  if (out) return <Result out={out} program={f.program} level={f.level} onRetry={() => (setOut(null), setRun(run + 1))} />;
  const k = `${key}-${run}`;
  if (kind === "practice") return <Quiz key={k} questions={questions} onDone={done} onClose={close} />;
  if (kind === "dialogue") return <Dialogue key={k} unit={f.unit} level={f.level} onDone={done} onClose={close} />;
  if (kind === "letters") return <Letters key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "trace") return <Trace key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "spell") return <Spell key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "grammar") return <Grammar key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "read") return <Read key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "dictation") return <Dictation key={k} items={f.unit.phrases} onDone={done} onClose={close} />;
  if (kind === "shadow") return <Shadow key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "talk") return <TalkRounds key={k} unit={f.unit} onDone={done} onClose={close} />;
  if (kind === "learn") {
    const learned = (sc: number) => {
      if (!f.program.kids) addCards(f.unit.phrases.map((p) => p.en));
      done(sc);
    };
    return <Learn key={k} unit={f.unit} onDone={learned} onClose={close} />;
  }
  return <Speak key={k} unit={f.unit} onDone={done} onClose={close} />;
}

export function TestPage({ progId, levelId }: { progId: string; levelId: string }) {
  const f = findLevel(levelId, progId);
  const key = testKey(levelId);
  const [out, setOut] = useState<Outcome | null>(null);
  const [run, setRun] = useState(0);
  const [started, setStarted] = useState(false);
  const questions = useMemo(() => {
    if (!f) return [];
    if (f.level.id === "F1") return makeLetterQuiz(ALPHABET, ALPHABET).concat(makeLetterQuiz(ALPHABET, ALPHABET)).slice(0, 15);
    return makeQuiz(levelPool(f.level), levelPool(f.level), 15, f.level.id === "F2");
  }, [f, run]);
  if (!f) return <NotFound />;
  const p = f.program;
  const close = () => go(`#/p/${p.id}`);
  if (out) return <Result out={out} program={p} level={f.level} onRetry={() => (setOut(null), setRun(run + 1), setStarted(false))} />;
  if (!started)
    return (
      <div className="mx-auto grid min-h-dvh max-w-xl place-items-center px-4">
        <div className="card rise w-full overflow-hidden text-center">
          <div className="p-6 text-white" style={{ background: grad(p) }}>
            <Pic e="🏁" className="mx-auto block h-16 w-16" />
            <h1 className="mt-3 text-2xl font-bold">{t(`اختبار ${levelName(f.level)}`, `${levelName(f.level)} test`)}</h1>
            <div className="text-sm text-white/85">
              {t(f.level.nameAr, f.level.name)} • {t(p.title, p.titleEn)}
            </div>
          </div>
          <div className="p-6">
            <p className="leading-7 text-stone-600">{t(`${questions.length} سؤالاً من كل وحدات المستوى. تحتاج 80% لتنجح وتحصل على شهادة باسمك الثلاثي.`, `${questions.length} questions from every unit. You need 80% to pass and earn a certificate with your full name.`)}</p>
            <div className="mt-6 flex gap-3">
              <button type="button" className="btn-soft flex-1" onClick={close}>
                {t("رجوع", "Back")}
              </button>
              <button type="button" className="btn-primary flex-1" onClick={() => setStarted(true)}>
                {t("ابدأ الاختبار", "Start the test")}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  return <Quiz key={run} questions={questions} title={levelTag(f.level)} onClose={close} onDone={(score) => setOut(finish(key, "test", score, 50, t(`اختبار ${levelName(f.level)} — ${f.level.nameAr}`, `${levelName(f.level)} test — ${f.level.name}`), levelId))} />;
}

function Result({ out, program, level, onRetry }: { out: Outcome; program: Program; level: Level; onRetry: () => void }) {
  const s = useStore();
  const nk = nextInLevel(level, s.done) ?? nextKey(program, s.done);
  const home = `#/p/${program.id}`;
  useEffect(() => {
    if (out.pass) import("./speech").then((m) => m.sfx("win"));
  }, [out.pass]);
  const goalHit = s.daily.xp >= s.goal && s.daily.xp - out.xp < s.goal;
  const shareResult = () =>
    openShare({
      title: t("صورة الإنجاز", "Achievement image"),
      file: `talaqa-${out.key.replace(":", "-")}.png`,
      make: () => import("./share").then((m) => m.resultImage(program, level, out.title, out.score, out.stars, !!out.level)),
    });
  return (
    <div className="mx-auto grid min-h-dvh max-w-xl place-items-center px-4 py-8">
      {out.pass && <Confetti />}
      <div className="card w-full p-6 text-center">
        {out.pass ? (
          <>
            <Pic e={out.level ? "🏆" : out.stars === 3 ? "🌟" : "🎉"} className="pop mx-auto block h-24 w-24" />
            <h1 className="mt-3 text-2xl font-bold">{out.level ? t(`مبارك! اجتزت ${levelName(level)}`, `Congratulations! You passed ${levelName(level)}`) : out.stars === 3 ? t("أداء رائع!", "Brilliant!") : t("أحسنت!", "Well done!")}</h1>
            <div className="mt-3">
              <Stars n={out.stars} size="text-4xl" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-amber-50 p-3">
                <div className="text-2xl font-bold text-amber-600">+{out.xp}</div>
                <div className="text-xs text-stone-500">{t("نقاط خبرة", "XP")}</div>
              </div>
              <div className="rounded-2xl bg-brand-50 p-3">
                <div className="text-2xl font-bold text-brand-700">{pct(out.score)}%</div>
                <div className="text-xs text-stone-500">{t("الدقة", "Accuracy")}</div>
              </div>
            </div>
            {goalHit && <div className="pop mt-4 rounded-2xl bg-orange-50 p-3 font-bold text-orange-600">🔥 {t(`حققت هدفك اليومي! استمر غداً للحفاظ على سلسلتك (${s.streak.count} يوم)`, `Daily goal reached! Come back tomorrow to keep your ${s.streak.count}-day streak`)}</div>}
            {out.badges
              .filter((b) => BADGES[b])
              .map((b) => (
                <div key={b} className="pop mt-3 flex items-center gap-3 rounded-2xl bg-violet-50 p-3 text-start">
                  <span className="text-3xl">{BADGES[b].icon}</span>
                  <div>
                    <div className="font-bold text-violet-800">
                      {t("وسام جديد:", "New badge:")} {t(BADGES[b].name, BADGES[b].nameEn)}
                    </div>
                    <div className="text-xs text-stone-500">{t(BADGES[b].desc, BADGES[b].descEn)}</div>
                  </div>
                </div>
              ))}
            {out.level && (
              <a href={`#/cert/${program.id}/${out.level}`} className="btn-gold mt-5 flex w-full" data-cert-link>
                📜 {t("استلم شهادتك", "Get your certificate")}
              </a>
            )}
            {nk && (
              <a href={keyHref(nk, program.id)} className="btn-primary mt-3 flex w-full">
                <span className="truncate">
                  {t("التالي:", "Next:")} {keyLabel(nk, program.id)}
                </span>
              </a>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn-soft" onClick={shareResult} data-share-result>
                📸 {t("صورة للنشر", "Share image")}
              </button>
              <a href={home} className="btn-soft">
                {t("رجوع للبرنامج", "Back")}
              </a>
            </div>
          </>
        ) : (
          <>
            <Pic e="💪" className="mx-auto block h-20 w-20" />
            <h1 className="mt-3 text-2xl font-bold">{t("قاربت! حاول مرة أخرى", "So close! Try again")}</h1>
            <p className="mt-2 text-stone-600">
              {(() => {
                const need = out.key.endsWith(":test") ? "80" : out.key.endsWith(":dialogue") ? "50" : "60";
                return t(`نتيجتك ${pct(out.score)}%. تحتاج ${need}% لإتمام هذه الخطوة.`, `You scored ${pct(out.score)}%. You need ${need}% to complete this step.`);
              })()}
            </p>
            <p className="mt-1 text-sm text-stone-500">{t("كل محاولة تقوّي ذاكرتك. راجع ثم أعد المحاولة — أنت تتحسّن!", "Every try makes your memory stronger. Review, then try again — you're improving!")}</p>
            <button type="button" className="btn-primary mt-6 w-full" onClick={onRetry}>
              {t("أعد المحاولة 🔁", "Try again 🔁")}
            </button>
            <a href={home} className="btn-soft mt-3 flex w-full">
              {t("رجوع للبرنامج", "Back to the program")}
            </a>
          </>
        )}
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="p-8 text-center">
      {t("الصفحة غير موجودة", "Page not found")} —{" "}
      <a className="text-brand-700 underline" href="#/">
        {t("الرئيسية", "Home")}
      </a>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Certificates                                                        */
/* ------------------------------------------------------------------ */
/** Three-part name (and gender) fields, used in onboarding, settings and before a certificate. */
export function NameFields({ compact = false }: { compact?: boolean }) {
  const s = useStore();
  const set = (k: "first" | "father" | "family", v: string) => setState((x) => ({ ...x, [k]: v, ...(k === "first" ? { name: v } : {}) }));
  const field = (k: "first" | "father" | "family", ar: string, en: string, ph: string, phEn: string) => (
    <label className="block">
      <span className="text-xs font-bold text-stone-500">{t(ar, en)}</span>
      <input data-name={k} className="mt-1 w-full rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200 focus:outline-none focus:ring-2 focus:ring-brand-500" value={s[k]} placeholder={t(ph, phEn)} onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  return (
    <div className="space-y-3">
      <div className={`grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-3"}`}>
        {field("first", "الاسم", "First name", "مثال: أحمد", "e.g. Ahmad")}
        {field("father", "اسم الأب", "Father's name", "مثال: محمد", "e.g. Mohammad")}
        {field("family", "الكنية / العائلة", "Family name", "مثال: الخطيب", "e.g. Al-Khatib")}
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm font-bold">
        {(
          [
            ["m", "طالب", "Male"],
            ["f", "طالبة", "Female"],
          ] as const
        ).map(([g, a, e]) => (
          <button key={g} type="button" onClick={() => setState((x) => ({ ...x, gender: g }))} className={`rounded-xl p-2.5 ring-2 ${s.gender === g ? "bg-brand-50 ring-brand-500" : "ring-stone-200"}`}>
            {t(a, e)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CertificatePage({ progId, levelId }: { progId: string; levelId: string }) {
  const s = useStore();
  const f = findLevel(levelId, progId);
  const d = f && s.done[testKey(levelId)];
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [msg, setMsg] = useState("");
  const name = fullName(s);
  // keep the name form open while the learner types (it would vanish after the first letter of the last part)
  const [askName] = useState(() => [s.first, s.father, s.family].filter((x) => x.trim()).length < 3);
  useEffect(() => {
    if (!f || !d) return;
    let url = "";
    let off = false;
    const tm = setTimeout(() => {
      import("./share").then((m) =>
        m.certificateImage({ program: f.program, level: f.level, ...d }).then((blob) => {
          url = URL.createObjectURL(blob);
          if (!off) setImg({ blob, url });
        }),
      );
    }, 300);
    return () => {
      off = true;
      clearTimeout(tm);
      if (url) URL.revokeObjectURL(url);
    };
  }, [levelId, name, s.gender, s.org, s.logo, d?.at, d?.score]);
  if (!f) return <NotFound />;
  const back = `#/p/${f.program.id}`;
  if (!d)
    return (
      <div className="mx-auto grid min-h-dvh max-w-xl place-items-center px-4 pb-24">
        <div className="card p-6 text-center">
          <Pic e="📜" className="mx-auto block h-16 w-16" />
          <h1 className="mt-3 text-xl font-bold">{t("لم تحصل على هذه الشهادة بعد", "You haven't earned this certificate yet")}</h1>
          <p className="mt-2 text-stone-600">{t(`اجتز اختبار ${levelName(f.level)} بنسبة 80% لتحصل عليها.`, `Pass the ${levelName(f.level)} test with 80% to earn it.`)}</p>
          <a href={keyHref(testKey(levelId), f.program.id)} className="btn-primary mt-5 flex">
            {t("ابدأ الاختبار", "Start the test")}
          </a>
        </div>
      </div>
    );
  const file = `talaqa-certificate-${levelId}.png`;
  return (
    <div className="mx-auto max-w-2xl px-4 pb-28 pt-[max(16px,env(safe-area-inset-top))]">
      <div className="no-print mb-3 flex items-center justify-between gap-2">
        <a href={back} className="btn-soft">
          {isEn() ? "←" : "→"} {t("رجوع", "Back")}
        </a>
        <a href="#/certs" className="text-sm font-bold text-brand-700">
          {t("كل شهاداتي", "All my certificates")}
        </a>
      </div>
      {askName && (
        <div className="no-print card mb-4 p-4" data-name-form>
          <div className="mb-3 font-bold">✍️ {t("أكمل اسمك الثلاثي ليُكتب على الشهادة", "Complete your full name for the certificate")}</div>
          <NameFields compact />
        </div>
      )}
      <div className="cert-print overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-stone-200">
        {img ? <img src={img.url} alt={t("الشهادة", "Certificate")} className="block w-full" data-cert-img /> : <div className="grid aspect-[2000/1414] place-items-center text-stone-400">{t("جارٍ تجهيز الشهادة…", "Preparing the certificate…")}</div>}
      </div>
      {msg && <div className="no-print mt-3 rounded-xl bg-emerald-50 p-2 text-center text-sm font-bold text-emerald-700">{msg}</div>}
      <div className="no-print mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={!img}
          onClick={async () => {
            if (!img) return;
            const m = await import("./share");
            if ((await m.shareBlob(img.blob, file)) === "saved") setMsg(t("تم حفظ الشهادة ✓", "Certificate saved ✓"));
          }}
        >
          📤 {t("مشاركة", "Share")}
        </button>
        <button
          type="button"
          className="btn-soft"
          disabled={!img}
          onClick={async () => {
            if (!img) return;
            (await import("./share")).saveBlob(img.blob, file);
            setMsg(t("تم حفظ الشهادة ✓", "Certificate saved ✓"));
          }}
        >
          ⬇️ {t("حفظ", "Save")}
        </button>
        <button type="button" className="btn-soft" disabled={!img} onClick={() => print()}>
          🖨️ {t("طباعة", "Print")}
        </button>
      </div>
      <p className="no-print mt-3 text-center text-xs leading-5 text-stone-500">{t("يظهر في الشهادة شعار جهتك واسمها إن أضفتهما من الإعدادات.", "Your institute's logo and name appear on the certificate if you add them in Settings.")}</p>
    </div>
  );
}

export function CertificatesList() {
  const s = useStore();
  const all = earnedCerts(s);
  const total = PROGRAMS.reduce((a, p) => a + p.levels.length, 0);
  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-[max(16px,env(safe-area-inset-top))]">
      <h1 className="text-2xl font-bold">{t("شهاداتي", "My certificates")}</h1>
      <p className="mt-1 text-sm text-stone-500">
        {t(`حصلت على ${all.length} من ${total} شهادة. كل اختبار مستوى تجتازه يمنحك شهادة باسمك الثلاثي.`, `You have ${all.length} of ${total} certificates. Each level test you pass gives you one with your full name.`)}
      </p>
      {all.length === 0 && (
        <div className="card mt-5 p-6 text-center">
          <Pic e="🎓" className="mx-auto block h-16 w-16" />
          <div className="mt-2 font-bold">{t("لا توجد شهادات بعد", "No certificates yet")}</div>
          <p className="mt-1 text-sm text-stone-500">{t("ادخل أي برنامج، وأنهِ وحداته، ثم اجتز اختبار المستوى.", "Open any program, finish its units, then pass the level test.")}</p>
          <a href="#/" className="btn-primary mt-4 flex">
            {t("اختر برنامجاً", "Choose a program")}
          </a>
        </div>
      )}
      {PROGRAMS.map((p) => {
        const mine = all.filter((c) => c.program.id === p.id);
        if (!mine.length) return null;
        return (
          <section key={p.id} className="mt-6">
            <div className="mb-2 flex items-center gap-2 font-bold">
              <Pic e={p.icon} className="h-6 w-6" /> {t(p.title, p.titleEn)}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {mine.map((c) => (
                <a key={c.level.id} href={`#/cert/${p.id}/${c.level.id}`} className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200" data-cert-tile={c.level.id}>
                  <div className="relative grid h-24 place-items-center text-white" style={{ background: grad(p) }}>
                    <span className="text-3xl font-bold" dir="ltr">
                      {levelTag(c.level)}
                    </span>
                    <Pic e="📜" className="absolute bottom-2 end-2 h-7 w-7" />
                  </div>
                  <div className="p-3">
                    <div className="truncate text-sm font-bold">{t(c.level.nameAr, c.level.name)}</div>
                    <div className="text-[11px] text-stone-500">{new Date(c.at).toLocaleDateString(isEn() ? "en-GB" : "ar-SY")}</div>
                    <Stars n={c.stars} size="text-xs" />
                  </div>
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Profile: stats and badges                                           */
/* ------------------------------------------------------------------ */
export function Profile() {
  const s = useStore();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { k, xp: s.history[k] || 0, name: d.toLocaleDateString(isEn() ? "en" : "ar", { weekday: "short" }) };
  });
  const max = Math.max(s.goal, ...days.map((d) => d.xp));
  const doneCount = Object.keys(s.done).length;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-[max(16px,env(safe-area-inset-top))]">
      <h1 className="text-2xl font-bold">{t("إنجازاتي", "My progress")}</h1>
      {fullName(s) && <div className="text-sm text-stone-500">{fullName(s)}</div>}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <StatBox icon="🔥" value={s.streak.count} label={t("أيام متتالية", "Day streak")} sub={t(`الأفضل: ${s.streak.best}`, `Best: ${s.streak.best}`)} />
        <StatBox icon="⭐" value={s.xp} label={t("نقاط الخبرة", "XP")} />
        <StatBox icon="✅" value={doneCount} label={t("خطوة منجزة", "Steps done")} />
      </div>
      <div className="card mt-4 p-4">
        <div className="mb-3 font-bold">{t("آخر 7 أيام", "Last 7 days")}</div>
        <div className="flex h-36 items-end gap-2">
          {days.map((d) => (
            <div key={d.k} className="flex flex-1 flex-col items-center gap-1">
              <div className="text-[10px] text-stone-500">{d.xp || ""}</div>
              <div className="w-full rounded-t-lg" style={{ height: `${Math.max(4, (d.xp / max) * 100)}px`, background: d.xp >= s.goal ? "#f59e0b" : d.xp ? "#14b8a6" : "#e7e5e4" }} />
              <div className="text-[10px] text-stone-500">{d.name}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="card mt-4 p-4">
        <div className="mb-3 font-bold">🎤 {t("طلاقتك في الكلام", "Your speaking fluency")}</div>
        <FluencyChart talks={s.talks || []} />
      </div>
      <div className="card mt-4 p-4">
        <div className="mb-3 font-bold">{t("التقدّم في البرامج", "Progress by program")}</div>
        {PROGRAMS.map((p) => {
          const pp = programProgress(p, s.done);
          return (
            <div key={p.id} className="mb-2">
              <button type="button" className="flex w-full items-center gap-3 py-1 text-start" onClick={() => setOpen(open === p.id ? null : p.id)}>
                <Pic e={p.icon} className="h-7 w-7 shrink-0" />
                <span className="w-28 shrink-0 truncate text-sm font-bold">{t(p.title, p.titleEn)}</span>
                <Bar value={pp} color={p.theme.c500} />
                <span className="w-10 shrink-0 text-xs text-stone-500">{pct(pp)}%</span>
              </button>
              {open === p.id && (
                <div className="mb-2 ms-10 mt-1 space-y-1.5">
                  {p.levels.map((l) => (
                    <div key={l.id} className="flex items-center gap-2 text-xs">
                      <span className="w-12 shrink-0 font-bold" dir="ltr">
                        {levelTag(l)}
                      </span>
                      <Bar value={levelProgress(l, s.done)} color={p.theme.c500} />
                      <span className="w-9 shrink-0 text-stone-500">{pct(levelProgress(l, s.done))}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="card mt-4 p-4">
        <div className="mb-3 font-bold">
          {t("الأوسمة", "Badges")} ({s.badges.filter((b) => BADGES[b]).length}/{Object.keys(BADGES).length})
        </div>
        <div className="grid grid-cols-3 gap-3">
          {Object.entries(BADGES).map(([id, b]) => {
            const has = s.badges.includes(id);
            return (
              <div key={id} className={`rounded-2xl p-3 text-center ${has ? "bg-amber-50" : "bg-stone-50 opacity-50 grayscale"}`}>
                <div className="text-3xl">{has ? b.icon : "🔒"}</div>
                <div className="mt-1 text-xs font-bold">{t(b.name, b.nameEn)}</div>
                <div className="mt-0.5 text-[10px] leading-4 text-stone-500">{t(b.desc, b.descEn)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function StatBox({ icon, value, label, sub }: { icon: string; value: number; label: string; sub?: string }) {
  return (
    <div className="card p-3 text-center">
      <Pic e={icon} className="mx-auto block h-7 w-7" />
      <div className="text-xl font-bold">{value}</div>
      <div className="text-xs text-stone-500">{label}</div>
      {sub && <div className="text-[10px] text-stone-400">{sub}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
async function shareFile(name: string, data: string) {
  const blob = new Blob([data], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if ((e as Error).name === "AbortError") return false;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

/** Logo and institute name printed on certificates and share images. */
function BrandSettings({ setMsg }: { setMsg: (m: string) => void }) {
  const s = useStore();
  return (
    <div className="card mt-4 space-y-3 p-4" data-brand>
      <div className="font-bold">🏷️ {t("الشعار واسم الجهة", "Logo and institute")}</div>
      <p className="text-sm leading-6 text-stone-500">{t("يظهران في الشهادات وفي صور النشر على وسائل التواصل. مناسب للمدارس والمعاهد والمراكز.", "They appear on certificates and on the images you share. Ideal for schools, institutes and centres.")}</p>
      <div className="flex items-center gap-3">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-stone-50 ring-1 ring-stone-200">
          {s.logo ? <img src={s.logo} alt="" className="max-h-full max-w-full object-contain" data-logo-preview /> : <span className="text-xs text-stone-400">{t("بلا شعار", "No logo")}</span>}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <label className="btn-soft w-full text-sm">
            📷 {s.logo ? t("تغيير الشعار", "Change logo") : t("إضافة شعار", "Add a logo")}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              data-logo-input
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const logo = await (await import("./share")).logoFromFile(file);
                  setState((x) => ({ ...x, logo }));
                  setMsg(t("تم حفظ الشعار ✓", "Logo saved ✓"));
                } catch {
                  setMsg(t("⚠️ تعذّر قراءة الصورة. جرّب صورة PNG أو JPG.", "⚠️ Couldn't read that image. Try a PNG or JPG."));
                }
              }}
            />
          </label>
          {s.logo && (
            <button type="button" className="text-sm font-bold text-rose-600" onClick={() => setState((x) => ({ ...x, logo: "" }))}>
              {t("حذف الشعار", "Remove logo")}
            </button>
          )}
        </div>
      </div>
      <label className="block">
        <span className="text-xs font-bold text-stone-500">{t("اسم الجهة (اختياري)", "Institute name (optional)")}</span>
        <input data-org className="mt-1 w-full rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200" value={s.org} placeholder={t("مثال: معهد النور لتعليم اللغات", "e.g. Al-Noor Language Institute")} onChange={(e) => setState((x) => ({ ...x, org: e.target.value }))} />
      </label>
      <p className="text-xs text-stone-400">{t("نصيحة: استخدم شعاراً بخلفية شفافة (PNG) ليظهر بأجمل شكل.", "Tip: a logo with a transparent background (PNG) looks best.")}</p>
    </div>
  );
}

export function Settings() {
  const s = useStore();
  const [msg, setMsg] = useState("");
  const [dl, setDl] = useState<{ done: number; total: number } | null>(null);
  const set = (patch: Partial<typeof s.settings>) => setState((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const downloadAudio = async () => {
    const accent = s.settings.accent;
    setDl({ done: 0, total: 1 });
    const { failed } = await prefetchAudio(allSpokenTexts(), accent, (done, total) => setDl({ done, total }));
    setDl(null);
    if (failed) setMsg(t(`⚠️ لم يكتمل التنزيل (${failed} ملف). تأكد من الاتصال وأعد المحاولة.`, `⚠️ Download incomplete (${failed} files). Check your connection and try again.`));
    else {
      set({ offline: [...new Set([...getState().settings.offline, accent])] });
      setMsg(t("تم تنزيل كل الأصوات ✓ يعمل التطبيق الآن بالصوت دون إنترنت.", "All audio downloaded ✓ The app now plays sound with no internet."));
    }
  };
  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-[max(16px,env(safe-area-inset-top))]">
      <h1 className="text-2xl font-bold">{t("الإعدادات", "Settings")}</h1>
      {msg && <div className="mt-3 rounded-2xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</div>}

      <div className="card mt-4 space-y-4 p-4">
        <div>
          <span className="text-sm font-bold">🌐 {t("لغة الواجهة", "App language")}</span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ["ar", "العربية"],
                ["en", "English"],
              ] as const
            ).map(([k, n]) => (
              <button key={k} type="button" onClick={() => set({ lang: k })} className={`rounded-xl p-3 font-bold ring-2 ${s.settings.lang === k ? "bg-brand-50 ring-brand-500" : "ring-stone-200"}`}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="text-sm font-bold">🪪 {t("اسمك الثلاثي (يُكتب في الشهادات)", "Your full name (printed on certificates)")}</span>
          <div className="mt-2">
            <NameFields />
          </div>
        </div>
        <div>
          <span className="text-sm font-bold">{t("هدفك اليومي", "Daily goal")}</span>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {GOALS.map(([g, n, ne]) => (
              <button key={g} type="button" onClick={() => setState((x) => ({ ...x, goal: g }))} className={`rounded-xl p-2 text-sm ring-2 ${s.goal === g ? "bg-brand-50 font-bold ring-brand-500" : "ring-stone-200"}`}>
                {t(n, ne)}
                <div className="text-xs text-stone-500">{t(`${g} نقطة`, `${g} XP`)}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <BrandSettings setMsg={setMsg} />

      <div className="card mt-4 space-y-4 p-4">
        <div className="font-bold">🔊 {t("الصوت والنطق", "Sound and pronunciation")}</div>
        <div>
          <span className="text-sm">{t("اللهجة المسموعة", "Accent")}</span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ["us", "🇺🇸", "أمريكية", "American"],
                ["uk", "🇬🇧", "بريطانية", "British"],
              ] as const
            ).map(([k, f, n, ne]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  set({ accent: k });
                  speak("Hello! Welcome to Talaqa. Let's practise English together.", { accent: k });
                }}
                className={`rounded-xl p-3 font-bold ring-2 ${s.settings.accent === k ? "bg-brand-50 ring-brand-500" : "ring-stone-200"}`}
              >
                <span className="text-2xl">{f}</span> {t(n, ne)}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-stone-500">{t("كل الجمل مسجّلة مسبقاً بصوت أمريكي وصوت بريطاني، وتعمل حتى مع وضع الصامت.", "Every sentence is pre-recorded in an American and a British voice, and plays even in silent mode.")}</p>
        </div>
        <label className="block">
          <span className="text-sm">
            {t("سرعة الصوت", "Speed")}: {s.settings.rate.toFixed(2)}×
          </span>
          <input type="range" min={0.6} max={1.2} step={0.05} value={s.settings.rate} onChange={(e) => set({ rate: +e.target.value })} className="w-full accent-teal-600" />
        </label>
        <button type="button" className="btn-soft w-full" onClick={() => speak("Hello! Welcome to Talaqa. Let's practise English together.")}>
          ▶ {t("جرّب الصوت", "Test the sound")}
        </button>
        <Toggle label={t("إظهار الكتابة الصوتية (IPA) بالنطق الأمريكي", "Show American IPA transcription")} on={s.settings.ipa} set={(v) => set({ ipa: v })} />
        <Toggle label={t("إخفاء الترجمة العربية (تظهر عند لمسها) — للمتقدمين", "Hide the Arabic translation (tap to show) — for advanced learners")} on={!!s.settings.hideAr} set={(v) => set({ hideAr: v })} />
        <Toggle label={t("تشغيل الجمل تلقائياً", "Play sentences automatically")} on={s.settings.autoplay} set={(v) => set({ autoplay: v })} />
        <Toggle label={t("المؤثرات الصوتية", "Sound effects")} on={s.settings.sounds} set={(v) => set({ sounds: v })} />
      </div>

      <div className="card mt-4 space-y-3 p-4">
        <div className="font-bold">📥 {t("الأصوات دون إنترنت", "Offline audio")}</div>
        <p className="text-sm leading-6 text-stone-500">
          {t(
            "كل صوت تسمعه يُحفظ تلقائياً. لتنزيل كل أصوات التطبيق مرة واحدة (حوالي 25 ميغابايت لكل لهجة) اضغط الزر وأنت متصل بالإنترنت.",
            "Each sound you play is saved automatically. To download all the app's audio at once (about 25 MB per accent), tap the button while online.",
          )}
        </p>
        {s.settings.offline.length > 0 && (
          <p className="text-xs font-bold text-emerald-700">
            ✓ {t("تم التنزيل:", "Downloaded:")} {s.settings.offline.map((a) => (a === "us" ? "🇺🇸" : "🇬🇧")).join(" ")}
          </p>
        )}
        {dl ? (
          <div>
            <div className="mb-1 text-sm">
              {t("جارٍ التنزيل…", "Downloading…")} {dl.done}/{dl.total}
            </div>
            <Bar value={dl.done / dl.total} />
          </div>
        ) : (
          <button type="button" className="btn-primary w-full" onClick={downloadAudio}>
            {t(`تنزيل كل الأصوات (${s.settings.accent === "us" ? "الأمريكية" : "البريطانية"})`, `Download all audio (${s.settings.accent === "us" ? "American" : "British"})`)}
          </button>
        )}
      </div>

      <CloudCard />
      <div className="card mt-4 space-y-3 p-4">
        <div className="font-bold">💾 {t("النسخ الاحتياطي", "Backup")}</div>
        <p className="text-sm text-stone-500">{t("تقدّمك محفوظ على هذا الجوال فقط. احفظ نسخة في «الملفات» أو أرسلها لنفسك، لتستعيدها إذا غيّرت الجوال.", "Your progress is stored on this phone only. Save a copy to Files or send it to yourself, so you can restore it on a new phone.")}</p>
        {s.lastBackup && (
          <p className="text-xs text-stone-400">
            {t("آخر نسخة:", "Last backup:")} {new Date(s.lastBackup).toLocaleDateString(isEn() ? "en-GB" : "ar-SY")}
          </p>
        )}
        <button
          type="button"
          className="btn-primary w-full"
          onClick={async () => {
            const at = new Date().toISOString();
            setState((x) => ({ ...x, lastBackup: at }));
            const ok = await shareFile(`talaqa-backup-${today()}.json`, JSON.stringify(getState()));
            if (ok) setMsg(t("تم تجهيز ملف النسخة الاحتياطية ✓", "Backup file ready ✓"));
          }}
        >
          {t("حفظ نسخة احتياطية", "Save a backup")}
        </button>
        <label className="btn-soft w-full">
          {t("استعادة من ملف", "Restore from a file")}
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const next = normalize(JSON.parse(await file.text()));
                if (!confirm(t("سيتم استبدال تقدّمك الحالي بالتقدّم الموجود في الملف. متابعة؟", "Your current progress will be replaced by the one in the file. Continue?"))) return;
                replaceState(next);
                setMsg(t("تمت استعادة تقدّمك بنجاح ✓", "Progress restored ✓"));
              } catch {
                setMsg(t("⚠️ هذا الملف ليس نسخة احتياطية صحيحة من «طلاقة».", "⚠️ This file is not a valid Talaqa backup."));
              }
            }}
          />
        </label>
      </div>

      <div className="card mt-4 space-y-3 p-4">
        <div className="font-bold">📲 {t("تثبيت التطبيق", "Install the app")}</div>
        <p className="text-sm leading-7 text-stone-600">
          {t("آيفون: افتح الرابط في Safari ← زر المشاركة ↑ ← «إضافة إلى الشاشة الرئيسية».", "iPhone: open the link in Safari → Share ↑ → “Add to Home Screen”.")}
          <br />
          {t("أندرويد: افتح الرابط في Chrome ← القائمة ⋮ ← «تثبيت التطبيق».", "Android: open the link in Chrome → menu ⋮ → “Install app”.")}
          <br />
          {t("يعمل بعدها دون إنترنت. ميزة التعرّف على الصوت (الميكروفون) فقط تحتاج إنترنت.", "It then works offline. Only speech recognition (the microphone) needs the internet.")}
        </p>
      </div>

      <div className="card mt-4 p-4">
        <button
          type="button"
          className="w-full rounded-2xl p-3 font-bold text-rose-600 ring-1 ring-rose-200"
          onClick={() => {
            if (confirm(t("سيُحذف كل تقدّمك ونقاطك وأوسمتك. هل أنت متأكد؟", "All your progress, XP and badges will be deleted. Are you sure?")) && confirm(t("تأكيد أخير: لا يمكن التراجع. احفظ نسخة احتياطية أولاً إن أردت.", "Last check: this can't be undone. Save a backup first if you like."))) {
              resetProgress();
              setMsg(t("تمت إعادة البدء من الصفر.", "Started again from zero."));
            }
          }}
        >
          {t("البدء من جديد (حذف التقدّم)", "Start over (delete progress)")}
        </button>
      </div>
      <p className="mt-6 text-center text-xs text-stone-400">{t("طلاقة — الإصدار 3.0", "Talaqa — version 3.0")}</p>
      <p className="mt-1 text-center text-[10px] text-stone-400" dir="ltr">
        Pictures: Twemoji © Twitter / X and contributors, CC-BY 4.0
      </p>
    </div>
  );
}
const GOALS: [number, string, string, string, string][] = [
  [20, "خفيف", "Light", "حوالي 5 دقائق", "about 5 minutes"],
  [30, "عادي", "Regular", "حوالي 10 دقائق", "about 10 minutes"],
  [50, "جادّ", "Serious", "حوالي 15 دقيقة", "about 15 minutes"],
  [80, "مكثّف", "Intense", "حوالي 25 دقيقة", "about 25 minutes"],
];
function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" className="flex w-full items-center justify-between gap-3 text-start" onClick={() => set(!on)}>
      <span className="text-sm">{label}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand-600" : "bg-stone-300"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "start-6" : "start-1"}`} />
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Onboarding                                                          */
/* ------------------------------------------------------------------ */
export function Onboarding() {
  const s = useStore();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState(30);
  const setLang = (lang: "ar" | "en") => setState((x) => ({ ...x, settings: { ...x.settings, lang } }));
  const begin = () => {
    setState((x) => ({ ...x, goal, started: true, name: x.first.trim() }));
    speak("Welcome! Let's begin.");
    go("#/");
  };
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-10">
      {step === 0 && (
        <div className="rise text-center">
          <div className="mb-4 inline-flex rounded-xl bg-stone-200/70 p-1 text-sm font-bold">
            <button type="button" className={`rounded-lg px-4 py-1.5 ${s.settings.lang === "ar" ? "bg-white shadow" : "text-stone-500"}`} onClick={() => setLang("ar")}>
              العربية
            </button>
            <button type="button" className={`rounded-lg px-4 py-1.5 ${s.settings.lang === "en" ? "bg-white shadow" : "text-stone-500"}`} onClick={() => setLang("en")}>
              English
            </button>
          </div>
          <img src="./icon-192.png" alt="" className="mx-auto h-24 w-24 rounded-3xl shadow-lg" />
          <h1 className="mt-5 text-3xl font-bold text-brand-900">{t("طلاقة", "Talaqa")}</h1>
          <p className="mt-2 text-lg text-stone-600">{t("ستة برامج لتعلّم الإنجليزية — للصغار والكبار، من الصفر حتى الطلاقة", "Six English programs — for kids and adults, from zero to fluency")}</p>
          <div className="mt-6 space-y-2.5 text-start">
            {PROGRAMS.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-2xl p-3 text-white shadow-sm" style={{ background: grad(p) }}>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20">
                  <Pic e={p.icon} className="h-8 w-8" />
                </span>
                <div className="min-w-0">
                  <div className="font-bold">
                    {t(p.title, p.titleEn)}{" "}
                    <span className="text-xs font-medium text-white/80" dir="ltr">
                      {p.range}
                    </span>
                  </div>
                  <div className="line-clamp-1 text-xs text-white/85">{t(p.subtitle, p.subtitleEn)}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-stone-500">{t("كل البرامج والمستويات مفتوحة • شهادة باسمك بعد كل مستوى • صور للنشر", "Everything is open • a certificate with your name after each level • images to share")}</p>
          <button type="button" className="btn-primary mt-6 w-full" onClick={() => setStep(1)}>
            {t("لنبدأ ←", "Let's go →")}
          </button>
          <div className="mt-3">
            <GoogleButton label={t("الدخول بجيميل (يعيد تقدّمك ويحفظه تلقائياً)", "Continue with Google (keeps your progress safe)")} />
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="rise">
          <h2 className="text-2xl font-bold">{t("ما اسمك الثلاثي؟", "What's your full name?")}</h2>
          <p className="mt-1 text-stone-500">{t("سيُكتب في شهاداتك. يمكنك تعديله لاحقاً من الإعدادات.", "It will be printed on your certificates. You can change it later in Settings.")}</p>
          <div className="mt-4">
            <NameFields />
          </div>
          <h2 className="mt-8 text-2xl font-bold">{t("كم تريد أن تتدرب يومياً؟", "How much do you want to practise each day?")}</h2>
          <div className="mt-4 flex flex-col gap-2">
            {GOALS.map(([g, n, ne, d, de]) => (
              <button key={g} type="button" onClick={() => setGoal(g)} className={`opt flex justify-between ${goal === g ? "opt-picked" : ""}`}>
                <span className="font-bold">{t(n, ne)}</span>
                <span className="text-stone-500">{t(d, de)}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary mt-8 w-full" onClick={begin} data-begin>
            {t("ابدأ التعلّم", "Start learning")}
          </button>
          <label className="mt-4 block text-center text-sm text-brand-700">
            {t("عندي نسخة احتياطية — استعادتها", "I have a backup — restore it")}
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  replaceState({ ...normalize(JSON.parse(await f.text())), started: true });
                  go("#/");
                } catch {
                  alert(t("هذا الملف ليس نسخة احتياطية صحيحة.", "This file is not a valid backup."));
                }
              }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
