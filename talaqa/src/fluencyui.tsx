// Fluency course screens: the speaking report, shadowing, three speaking rounds, the daily review
// and the progress chart.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Unit } from "./content";
import { ALL_LEVELS } from "./content";
import { analyse, startTalk, type Analysis } from "./fluency";
import { t } from "./i18n";
import { Pic } from "./pics";
import { bestMatch, canListen, listen, listenErrorText, sfx, speak, stopListening, stopSpeaking } from "./speech";
import { addTalk, dueCards, gradeCard, useStore, type Talk } from "./store";
import { Bar, go, Ipa, RepeatMic, SpeakBtn, TopBar } from "./ui";

type Done = (score: number) => void;
const pct = (x: number) => Math.round(x * 100);

/* ------------------------------------------------------------------ */
/* The speaking report shown after every answer                        */
/* ------------------------------------------------------------------ */
export function AnalysisCard({ a, targets = [] }: { a: Analysis; targets?: string[] }) {
  const tone = a.score >= 0.8 ? "text-emerald-700" : a.score >= 0.6 ? "text-amber-700" : "text-rose-700";
  const box = (v: string | number, label: string, warn = false) => (
    <div className={`rounded-xl p-2 text-center ${warn ? "bg-rose-50" : "bg-stone-50"}`}>
      <div className={`text-xl font-bold ${warn ? "text-rose-600" : "text-stone-800"}`}>{v}</div>
      <div className="text-[11px] text-stone-500">{label}</div>
    </div>
  );
  return (
    <div className="card rise mt-4 p-5" data-testid="analysis">
      <div className="flex items-center justify-between">
        <div className="font-bold">📊 {t("تقرير كلامك", "Your speaking report")}</div>
        <div className={`text-2xl font-extrabold ${tone}`} data-testid="fluency-score">{pct(a.score)}%</div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {box(a.wpm || "—", t("كلمة/دقيقة", "words/min"), !!a.wpm && (a.wpm < 90 || a.wpm > 175))}
        {box(a.words, t("كلمة", "words"))}
        {box(a.secs ? `${a.secs}″` : "—", t("مدة الكلام", "time"))}
        {box(a.fillers, "um / uh / like", a.fillers >= 4)}
        {box(a.pauses, t("توقف طويل", "long pauses"), a.pauses >= 3)}
        {box(a.repeats, t("تكرار", "repeats"), a.repeats >= 3)}
      </div>
      <div className="mt-3 text-sm">
        <span className="text-stone-500">{t("أدوات الربط:", "Linkers:")}</span>{" "}
        {a.linkers.length ? <span className="en font-semibold text-emerald-700">{a.linkers.join(", ")}</span> : <span className="text-rose-600">{t("لا شيء", "none")}</span>}
        <span className="mx-2 text-stone-300">|</span>
        <span className="text-stone-500">{t("تنوّع المفردات:", "Variety:")}</span> <b>{pct(a.variety)}%</b>
      </div>
      {targets.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1" dir="ltr">
          {targets.map((x) => (
            <span key={x} className={`rounded-lg px-2 py-0.5 text-xs ${a.targetsUsed.includes(x) ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-500"}`}>
              {a.targetsUsed.includes(x) ? "✓ " : ""}{x}
            </span>
          ))}
        </div>
      )}
      <ul className="mt-3 space-y-1 text-sm leading-6 text-stone-700">
        {a.tips.map((x) => <li key={x}>💡 {x}</li>)}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shadowing: hear a sentence and say it straight away, same rhythm    */
/* ------------------------------------------------------------------ */
export function Shadow({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const lines = unit.shadow ?? [];
  const [i, setI] = useState(-1);
  const [scores, setScores] = useState<number[]>([]);
  const [rec, setRec] = useState<"idle" | "play" | "on">("idle");
  const [res, setRes] = useState<{ score: number; text: string } | null>(null);
  const [err, setErr] = useState("");
  const line = i >= 0 ? lines[i] : "";
  useEffect(() => () => (stopSpeaking(), stopListening()), []);
  useEffect(() => { setRes(null); setErr(""); setRec("idle"); }, [i]);
  // listen, then the mic opens by itself as soon as the voice stops
  const shadowOnce = () => {
    setErr(""); setRes(null); setRec("play");
    speak(line, {
      onEnd: async () => {
        if (!canListen()) return setRec("idle");
        setRec("on");
        const r = await listen();
        setRec("idle");
        if (r.error) return setErr(listenErrorText(r.error));
        const m = bestMatch(line, r.texts);
        setRes({ score: m.score, text: m.text });
        sfx(m.score >= 0.7 ? "ok" : "bad");
      },
    });
  };
  const next = () => {
    const all = [...scores, res ? res.score : 0.7];
    setScores(all);
    if (i + 1 < lines.length) setI(i + 1);
    else onDone(all.reduce((a, b) => a + b, 0) / all.length);
  };
  return (
    <div className="min-h-dvh">
      <TopBar progress={(i + 1) / (lines.length + 1)} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-10">
        {i < 0 ? (
          <div className="card rise p-6 text-center">
            <Pic e="🔁" className="mx-auto block h-16 w-16" />
            <h1 className="mt-3 text-2xl font-bold">{t("المحاكاة (Shadowing)", "Shadowing")}</h1>
            <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-start leading-8 text-amber-950">
              {t("تسمع الجملة فيفتح الميكروفون فوراً: أعدها بنفس السرعة والنبرة كأنك ظلّ المتحدث. لا تتوقف لتفكر في المعنى، قلّد الإيقاع. هذا يدرّب فمك على سرعة الكلام الطبيعية.", "You hear a sentence and the mic opens at once: say it back with the same speed and tune, like the speaker's shadow. Don't stop to think; copy the rhythm. This trains your mouth for natural speed.")}
            </div>
            <p className="mt-3 text-sm text-stone-500">{t(`${lines.length} جمل من نص واحد. كرّر كل جملة حتى 80% أو أكثر.`, `${lines.length} sentences from one passage. Repeat each one until you reach 80%+.`)}</p>
            <button type="button" className="btn-primary mt-5 w-full" onClick={() => setI(0)}>{t("ابدأ", "Start")}</button>
          </div>
        ) : (
          <div key={i} className="card rise p-6">
            <div className="mb-2 text-sm text-stone-400">{t(`الجملة ${i + 1} من ${lines.length}`, `${i + 1} of ${lines.length}`)}</div>
            <div className="en text-xl font-bold leading-relaxed" data-testid="shadow-line">{line}</div>
            <Ipa text={line} className="mt-1" />
            <div className="mt-5 flex flex-col items-center gap-2">
              <button type="button" data-testid="shadow-go" disabled={rec !== "idle"}
                className={`grid h-20 w-20 place-items-center rounded-full text-4xl text-white ${rec === "on" ? "listening bg-rose-500" : rec === "play" ? "bg-brand-500" : "bg-brand-600"}`}
                onClick={shadowOnce}>
                {rec === "play" ? "🔊" : rec === "on" ? "🎤" : "▶️"}
              </button>
              <div className="text-sm text-stone-500">{rec === "play" ? t("استمع…", "Listen…") : rec === "on" ? t("الآن أنت! أعدها فوراً", "Now you! Say it straight away") : t("اضغط: استمع ثم أعد", "Tap: listen, then repeat")}</div>
              <SpeakBtn text={line} size="sm" />
            </div>
            {err && <div className="mt-3 rounded-xl bg-amber-50 p-2 text-center text-sm text-amber-800">{err}</div>}
            {res && (
              <div className="rise mt-4 rounded-2xl bg-stone-50 p-3 text-center">
                <div className="text-lg font-bold">{res.score >= 0.8 ? "🌟" : res.score >= 0.6 ? "👍" : "💪"} {pct(res.score)}%</div>
                <div className="en mt-1 text-xs text-stone-400">“{res.text}”</div>
              </div>
            )}
            {!canListen() && <p className="mt-3 text-center text-sm text-stone-500">🗣️ {t("قل الجملة مع الصوت مباشرة 3 مرات، ثم انتقل.", "Say it along with the voice 3 times, then move on.")}</p>}
            <button type="button" className="btn-primary mt-5 w-full" data-testid="shadow-next" onClick={next}>
              {i + 1 < lines.length ? t("التالي", "Next") : t("أنهيت ✓", "Done ✓")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Three rounds on one topic, each shorter (4-3-2 technique)           */
/* ------------------------------------------------------------------ */
const ROUNDS = [120, 90, 60];
export function TalkRounds({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const tk = unit.talk!;
  const [round, setRound] = useState(-1);
  const [left, setLeft] = useState(ROUNDS[0]);
  const [on, setOn] = useState(false);
  const [text, setText] = useState("");
  const [pauses, setPauses] = useState(0);
  const [err, setErr] = useState("");
  const [results, setResults] = useState<Analysis[]>([]);
  const [showSample, setShowSample] = useState(false);
  const ctl = useRef<ReturnType<typeof startTalk> | null>(null);
  const t0 = useRef(0);
  const cur = results[round];
  useEffect(() => () => { ctl.current?.stop(); stopSpeaking(); }, []);
  useEffect(() => {
    if (!on) return;
    const h = setInterval(() => {
      const l = ROUNDS[round] - Math.floor((Date.now() - t0.current) / 1000);
      setLeft(Math.max(0, l));
      if (l <= 0) void stop();
    }, 250);
    return () => clearInterval(h);
  });
  const begin = () => {
    setErr(""); setText(""); setPauses(0); setLeft(ROUNDS[round]);
    t0.current = Date.now();
    setOn(true);
    if (canListen()) ctl.current = startTalk({ onText: setText, onPauses: setPauses, onError: (e) => setErr(listenErrorText(e)) });
  };
  const stop = async () => {
    if (!on) return;
    setOn(false);
    const secs = (Date.now() - t0.current) / 1000;
    const r = ctl.current ? await ctl.current.stop() : null;
    ctl.current = null;
    const said = (r?.text || text).trim();
    const a = analyse(said, { secs: r?.secs ?? secs, pauses: r?.pauses ?? pauses, targets: tk.targets, expectSecs: ROUNDS[round] });
    const all = [...results];
    all[round] = a;
    setResults(all);
    addTalk({ unit: unit.id, secs: a.secs, words: a.words, wpm: a.wpm, fillers: a.fillers, pauses: a.pauses, score: a.score });
  };
  const finish = () => {
    const done = results.filter(Boolean);
    onDone(done.length ? Math.max(...done.map((x) => x.score)) : 0);
  };
  return (
    <div className="min-h-dvh">
      <TopBar progress={(round + 1) / 4} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-10">
        <div className="card rise p-5">
          <div className="flex items-start gap-3">
            <SpeakBtn text={tk.topic} size="sm" slow={false} />
            <div className="flex-1">
              <div className="en text-lg font-bold" data-testid="talk-topic">{tk.topic}</div>
              <div className="ar tr mt-1 text-sm text-stone-500">{tk.ar}</div>
            </div>
          </div>
          <div className="mt-3 text-xs text-stone-500">{t("حاول أن تستعمل:", "Try to use:")}</div>
          <div className="mt-1 flex flex-wrap gap-1" dir="ltr">{tk.targets.map((x) => <span key={x} className="rounded-lg bg-brand-50 px-2 py-0.5 text-xs text-brand-800">{x}</span>)}</div>
        </div>

        {round < 0 ? (
          <div className="card rise mt-4 p-5 text-center">
            <div className="rounded-2xl bg-amber-50 p-4 text-start leading-8 text-amber-950">
              {t("تتكلم عن الموضوع نفسه 3 مرات: دقيقتان، ثم دقيقة ونصف، ثم دقيقة. في كل جولة قل الأفكار نفسها بسرعة وسلاسة أكبر. هذه أسرع طريقة مجرّبة لرفع الطلاقة، لأن عقلك يتحرر من البحث عن الكلمات ويركّز على الانسياب.", "You talk about the same topic 3 times: 2 minutes, then 1½, then 1. Each round, say the same ideas faster and more smoothly. It's a proven way to build fluency: your brain stops hunting for words and focuses on flow.")}
            </div>
            <button type="button" className="btn-primary mt-5 w-full" data-testid="talk-start" onClick={() => setRound(0)}>{t("ابدأ الجولة الأولى", "Start round 1")}</button>
          </div>
        ) : (
          <div className="card mt-4 p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="font-bold">{t(`الجولة ${round + 1} من 3`, `Round ${round + 1} of 3`)}</div>
              <div className={`en text-2xl font-extrabold tabular-nums ${left <= 10 && on ? "text-rose-600" : "text-brand-700"}`} data-testid="talk-timer">
                {Math.floor((on ? left : ROUNDS[round]) / 60)}:{String((on ? left : ROUNDS[round]) % 60).padStart(2, "0")}
              </div>
            </div>
            {on && <Bar value={1 - left / ROUNDS[round]} />}
            {!cur && (
              <div className="mt-4 flex flex-col items-center gap-2">
                <button type="button" data-testid="talk-mic" className={`grid h-20 w-20 place-items-center rounded-full text-4xl text-white ${on ? "listening bg-rose-500" : "bg-rose-400"}`} onClick={() => (on ? void stop() : begin())}>
                  {on ? "⏹" : "🎤"}
                </button>
                <div className="text-sm text-stone-500">{on ? t("تكلّم بلا توقف… اضغط للإنهاء", "Keep talking… tap to finish") : t("اضغط وابدأ الكلام", "Tap and start talking")}</div>
                {err && <div className="rounded-xl bg-amber-50 p-2 text-center text-sm text-amber-800">{err}</div>}
                {(on || !canListen()) && (
                  <textarea dir="ltr" value={text} onChange={(e) => setText(e.target.value)} rows={4} data-testid="talk-text"
                    placeholder={canListen() ? t("كلامك يظهر هنا…", "Your words appear here…") : t("بلا ميكروفون: تكلّم بصوت عالٍ، ثم اكتب ما قلته باختصار.", "No mic: speak aloud, then type what you said.")}
                    className="mt-2 w-full rounded-2xl bg-stone-50 p-3 text-start outline-none ring-1 ring-stone-200" />
                )}
                {on && <div className="text-xs text-stone-400">{t("توقفات طويلة:", "Long pauses:")} {pauses}</div>}
              </div>
            )}
            {cur && (
              <>
                <AnalysisCard a={cur} targets={tk.targets} />
                {round > 0 && results[round - 1] && results[round - 1].wpm > 0 && cur.wpm > 0 && (
                  <div className="mt-3 rounded-2xl bg-brand-50 p-3 text-center text-sm font-bold text-brand-800">
                    {cur.wpm >= results[round - 1].wpm ? "📈" : "📉"} {t(`السرعة: ${results[round - 1].wpm} ← ${cur.wpm} كلمة/دقيقة`, `Speed: ${results[round - 1].wpm} → ${cur.wpm} wpm`)}
                  </div>
                )}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button type="button" className="btn-soft" onClick={() => { const r = [...results]; r.splice(round, 1); setResults(r); }}>{t("أعد الجولة", "Redo round")}</button>
                  {round < 2 ? (
                    <button type="button" className="btn-primary" data-testid="talk-next" onClick={() => setRound(round + 1)}>{t("الجولة التالية", "Next round")}</button>
                  ) : (
                    <button type="button" className="btn-primary" data-testid="talk-done" onClick={finish}>{t("أنهيت ✓", "Done ✓")}</button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
        <button type="button" className="mt-4 w-full text-sm text-stone-500 underline" onClick={() => setShowSample(!showSample)}>{showSample ? t("إخفاء النموذج", "Hide the model") : t("اعرض كلاماً نموذجياً", "Show a model answer")}</button>
        {showSample && (
          <div className="card rise mt-2 p-5">
            <div className="en leading-8">{tk.sample}</div>
            <div className="mt-3 flex justify-center"><SpeakBtn text={tk.sample} /></div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Daily review (spaced repetition)                                    */
/* ------------------------------------------------------------------ */
let phraseMap: Map<string, { en: string; ar: string }> | null = null;
export const phraseOf = (en: string) => {
  if (!phraseMap) {
    phraseMap = new Map();
    for (const l of ALL_LEVELS) for (const u of l.units) for (const p of u.phrases) phraseMap.set(p.en, p);
  }
  return phraseMap.get(en);
};
export function ReviewPage() {
  const s = useStore();
  const [list] = useState(() => dueCards(s).filter((e) => phraseOf(e)).slice(0, 20));
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const [good, setGood] = useState(0);
  const en = list[i];
  const p = en ? phraseOf(en)! : null;
  useEffect(() => setShow(false), [i]);
  useEffect(() => () => stopSpeaking(), []);
  const grade = (knew: boolean) => {
    gradeCard(en, knew);
    if (knew) setGood(good + 1);
    setI(i + 1);
  };
  if (!list.length || !p)
    return (
      <div className="mx-auto grid min-h-dvh max-w-xl place-items-center px-4">
        <div className="card rise w-full p-6 text-center" data-testid="review-done">
          <Pic e={list.length ? "🎉" : "✅"} className="mx-auto block h-20 w-20" />
          <h1 className="mt-3 text-2xl font-bold">{list.length ? t("أنهيت مراجعة اليوم!", "Today's review is done!") : t("لا مراجعة اليوم", "Nothing to review today")}</h1>
          <p className="mt-2 text-stone-600">
            {list.length
              ? t(`تذكّرت ${good} من ${list.length}. ما نسيته سيعود غداً، وما تذكّرته يعود بعد أيام أطول.`, `You remembered ${good} of ${list.length}. Forgotten ones come back tomorrow; remembered ones later.`)
              : t("كل عبارة تتعلمها تدخل المراجعة تلقائياً وتعود إليك في الوقت المناسب قبل أن تنساها.", "Every phrase you learn joins the review and comes back just before you'd forget it.")}
          </p>
          <button type="button" className="btn-primary mt-5 w-full" onClick={() => go("#/")}>{t("رجوع", "Back")}</button>
        </div>
      </div>
    );
  return (
    <div className="min-h-dvh">
      <TopBar progress={i / list.length} onClose={() => go("#/")} />
      <div className="mx-auto max-w-xl px-4 pb-10">
        <div className="mb-2 text-sm text-stone-500">{t(`مراجعة ${i + 1} من ${list.length} — كيف تقولها بالإنجليزية؟`, `Review ${i + 1} of ${list.length} — how do you say it in English?`)}</div>
        <div key={i} className="card rise p-6" data-testid="review-card">
          <div className="text-xl font-bold leading-relaxed">{p.ar}</div>
          {!show ? (
            <>
              <p className="mt-4 text-sm text-stone-500">{t("قلها بصوتك أولاً، ثم اعرض الجواب.", "Say it aloud first, then show the answer.")}</p>
              <button type="button" className="btn-primary mt-4 w-full" data-testid="review-show" onClick={() => { setShow(true); speak(p.en); }}>{t("اعرض الجواب", "Show the answer")}</button>
            </>
          ) : (
            <>
              <div className="en mt-4 text-2xl font-bold text-brand-800">{p.en}</div>
              <div className="mt-3 flex justify-center"><SpeakBtn text={p.en} /></div>
              <div className="mt-4"><RepeatMic target={p.en} /></div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button type="button" className="btn-soft" data-testid="review-no" onClick={() => grade(false)}>😕 {t("لم أتذكّرها", "Forgot")}</button>
                <button type="button" className="btn-primary" data-testid="review-yes" onClick={() => grade(true)}>😊 {t("تذكّرتها", "Knew it")}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Progress chart: speed and fluency score per day                     */
/* ------------------------------------------------------------------ */
export function FluencyChart({ talks }: { talks: Talk[] }) {
  const days = useMemo(() => {
    const m = new Map<string, Talk[]>();
    for (const x of talks) {
      const d = x.at.slice(0, 10);
      m.set(d, [...(m.get(d) ?? []), x]);
    }
    return [...m].slice(-14).map(([d, xs]) => {
      const sp = xs.filter((x) => x.wpm > 0);
      return { d, wpm: sp.length ? Math.round(sp.reduce((a, x) => a + x.wpm, 0) / sp.length) : 0, score: xs.reduce((a, x) => a + x.score, 0) / xs.length, n: xs.length };
    });
  }, [talks]);
  if (!days.length) return <p className="text-sm text-stone-500">{t("تكلّم في أي درس محادثة أو في كورس الطلاقة، فيظهر تقدّمك هنا.", "Speak in any conversation lesson or the fluency course and your progress shows here.")}</p>;
  const max = Math.max(160, ...days.map((x) => x.wpm));
  const first = days[0], last = days[days.length - 1];
  return (
    <div data-testid="fluency-chart">
      <div className="flex h-36 items-end gap-1" dir="ltr">
        {days.map((x) => (
          <div key={x.d} className="flex flex-1 flex-col items-center gap-1">
            <div className="text-[10px] font-bold text-stone-600">{x.wpm || ""}</div>
            <div className="w-full rounded-t-md" style={{ height: `${Math.max(4, (x.wpm / max) * 100)}px`, background: `hsl(${Math.round(x.score * 120)} 65% 45%)` }} title={`${pct(x.score)}%`} />
            <div className="text-[9px] text-stone-400">{x.d.slice(5)}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-stone-500">{t("الأعمدة = كلمة في الدقيقة، واللون = جودة الطلاقة (أخضر أفضل). المتحدث الطبيعي: 120–150.", "Bars = words per minute; colour = fluency quality (green is better). Natural speakers: 120–150.")}</p>
      {days.length > 1 && first.wpm > 0 && last.wpm > 0 && (
        <p className="mt-1 text-sm font-bold text-brand-800">{t(`من ${first.wpm} إلى ${last.wpm} كلمة/دقيقة`, `From ${first.wpm} to ${last.wpm} wpm`)}</p>
      )}
    </div>
  );
}
