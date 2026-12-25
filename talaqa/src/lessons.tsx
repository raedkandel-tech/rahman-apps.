import { useEffect, useMemo, useRef, useState } from "react";
import type { Level, Unit } from "./content";
import { checkBuild, levelPool, shuffle, type Q } from "./exercises";
import { canListen, listen, listenErrorText, sfx, speak, stopListening, stopSpeaking, words } from "./speech";
import { t } from "./i18n";
import { getState } from "./store";
import { AccentSwitch, Feedback, Ipa, RepeatMic, ShareBtn, SpeakBtn, TopBar } from "./ui";
import { Pic } from "./pics";
import { shareDialogue, sharePhrase } from "./shareui";
import { analyse, startTalk } from "./fluency";
import { AnalysisCard } from "./fluencyui";
import { addTalk } from "./store";

type Done = (score: number) => void;

/* ------------------------------------------------------------------ */
/* 1. Learn the phrases                                                */
/* ------------------------------------------------------------------ */
export function Learn({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const [i, setI] = useState(-1); // -1 = intro card
  const p = i >= 0 ? unit.phrases[i] : null;
  useEffect(() => {
    if (p && getState().settings.autoplay) {
      const t = setTimeout(() => speak(p.en), 250);
      return () => clearTimeout(t);
    }
  }, [p]);
  useEffect(() => () => stopSpeaking(), []);
  return (
    <div className="min-h-dvh">
      <TopBar progress={(i + 1) / (unit.phrases.length + 1)} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-32">
        {i < 0 ? (
          <div className="card rise p-6 text-center">
            <Pic e={unit.emoji} className="pop mx-auto block h-20 w-20" />
            <h1 className="mt-3 text-2xl font-bold">{t(unit.titleAr, unit.title)}</h1>
            <div className="mt-1 text-center text-stone-500">{t(unit.title, unit.titleAr)}</div>
            <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-start leading-8 text-amber-950">
              <div className="mb-1 font-bold">💡 {t("فائدة قبل أن تبدأ", "A tip before you start")}</div>
              <div className="ar">{unit.tip}</div>
            </div>
            <p className="mt-4 text-sm text-stone-500">{t(`ستتعلم ${unit.phrases.length} عبارات. استمع لكل عبارة، ثم كرّرها بصوتك.`, `You will learn ${unit.phrases.length} items. Listen to each one, then repeat it aloud.`)}</p>
            <div className="mt-4 flex items-center justify-center gap-2 text-sm text-stone-500">{t("اللهجة:", "Accent:")} <AccentSwitch /></div>
          </div>
        ) : (
          p && (
            <div key={i} className="card rise p-6">
              <div className="mb-2 flex items-center justify-between text-sm text-stone-400">
                <span>{t(`العبارة ${i + 1} من ${unit.phrases.length}`, `${i + 1} of ${unit.phrases.length}`)}</span>
                <AccentSwitch text={p.en} />
              </div>
              {p.emoji && <Pic e={p.emoji} className="pop mx-auto mb-3 block h-28 w-28 drop-shadow-sm" />}
              <div className={`en font-bold leading-relaxed ${p.emoji ? "text-center text-4xl" : "text-2xl"}`}>{p.en}</div>
              <Ipa text={p.en} className={`mt-1 text-lg ${p.emoji ? "text-center" : ""}`} />
              <div className={`ar tr mt-2 text-lg text-stone-600 ${p.emoji ? "text-center" : ""}`}>{p.ar}</div>
              <div className="mt-5 flex justify-center">
                <SpeakBtn text={p.en} size="lg" />
              </div>
              <div className="mt-4 flex justify-center">
                <ShareBtn onClick={() => sharePhrase(unit.id, p)} />
              </div>
              <div className="mt-6 border-t border-stone-100 pt-5">
                <RepeatMic target={p.en} />
                {!canListen() && <p className="text-center text-sm text-stone-500">🗣️ {t("كرّر العبارة بصوت مسموع 3 مرات قبل أن تنتقل.", "Say it aloud 3 times before moving on.")}</p>}
              </div>
            </div>
          )
        )}
      </div>
      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-[var(--page-bg)] via-[var(--page-bg)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
        <div className="mx-auto flex max-w-xl gap-3">
          {i >= 0 && (
            <button type="button" className="btn-soft" onClick={() => setI(i - 1)}>
              {t("السابق", "Back")}
            </button>
          )}
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => (i + 1 < unit.phrases.length ? setI(i + 1) : onDone(1))}
          >
            {i < 0 ? t("ابدأ التعلّم", "Start learning") : i + 1 < unit.phrases.length ? t("التالي", "Next") : t("أنهيت ✓", "Done ✓")}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Quiz (practice and level tests)                                  */
/* ------------------------------------------------------------------ */
export function Quiz({ questions, onDone, onClose, title }: { questions: Q[]; onDone: Done; onClose: () => void; title?: string }) {
  const [queue, setQueue] = useState<Q[]>(questions);
  const [pos, setPos] = useState(0);
  const [firstWrong, setFirstWrong] = useState<Set<Q>>(new Set());
  const [result, setResult] = useState<null | boolean>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [built, setBuilt] = useState<number[]>([]);
  const [shake, setShake] = useState(false);
  const q = queue[pos];

  useEffect(() => {
    setPicked(null);
    setBuilt([]);
    setResult(null);
    if (q && (q.type === "listen" || q.type === "hearLetter") && getState().settings.autoplay) {
      const t = setTimeout(() => speak(q.en), 300);
      return () => clearTimeout(t);
    }
  }, [q, pos]);
  useEffect(() => () => stopSpeaking(), []);
  if (!q) return null;

  const answerText = q.type === "build" ? q.en : q.type === "fill" ? q.en : q.answer;
  const check = () => {
    let ok = false;
    if (q.type === "build") ok = checkBuild(q, built.map((b) => q.tiles[b]));
    else ok = picked === q.answer;
    setResult(ok);
    sfx(ok ? "ok" : "bad");
    if (ok && q.type !== "listen" && q.type !== "hearLetter") speak(q.en);
    if (!ok) {
      setShake(true);
      setTimeout(() => setShake(false), 400);
      if (!firstWrong.has(q)) {
        setFirstWrong(new Set(firstWrong).add(q));
        setQueue([...queue, q]); // try it again at the end
      }
    }
  };
  const next = () => {
    if (pos + 1 < queue.length) setPos(pos + 1);
    else onDone((questions.length - firstWrong.size) / questions.length);
  };
  const ready = q.type === "build" ? built.length > 0 : picked !== null;

  return (
    <div className="min-h-dvh">
      <TopBar progress={pos / queue.length} onClose={onClose} right={title ? <span className="shrink-0 text-sm font-bold text-stone-500">{title}</span> : undefined} />
      <div className={`mx-auto max-w-xl px-4 pb-48 ${shake ? "shake" : ""}`} key={pos} data-q={q.type} data-a={q.type === "build" ? JSON.stringify(q.answer) : q.answer}>
        {firstWrong.has(q) && pos >= questions.length && <div className="mb-2 text-sm font-bold text-amber-600">🔁 {t("لنحاول هذا مرة أخرى", "Let's try this one again")}</div>}
        {q.type === "listen" && (
          <>
            <h2 className="mb-4 text-xl font-bold">{t("استمع واختر ما سمعته", "Listen and choose what you hear")}</h2>
            <div className="mb-5 flex justify-center">
              <SpeakBtn text={q.en} size="lg" />
            </div>
            <Options opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} en />
          </>
        )}
        {q.type === "meaning" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("ما معنى هذه الجملة؟", "What does this mean?")}</h2>
            <div className="card mb-5 flex items-center gap-3 p-4">
              <SpeakBtn text={q.en} size="sm" slow={false} />
              <div className="en flex-1 text-lg font-medium">{q.en}</div>
            </div>
            <Options opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} />
          </>
        )}
        {q.type === "reverse" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("كيف تقول هذا بالإنجليزية؟", "How do you say this in English?")}</h2>
            <div className="ar card mb-5 p-4 text-lg font-medium">{q.ar}</div>
            <Options opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} en />
          </>
        )}
        {q.type === "fill" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("أكمل الكلمة الناقصة", "Fill in the missing word")}</h2>
            <div className="card mb-2 p-4">
              <div className="en text-lg leading-9">
                {q.before}{" "}
                <span className={`inline-block min-w-16 rounded-lg border-b-2 px-2 text-center font-bold ${picked ? "border-brand-500 text-brand-700" : "border-stone-300 text-transparent"}`}>{picked || "____"}</span>{" "}
                {q.after}
              </div>
              <div className="ar mt-2 text-sm text-stone-500">{q.ar}</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {q.options.map((o) => (
                <button key={o} type="button" disabled={result !== null} className={`opt en text-center ${cls(o, picked, result, q.answer)}`} onClick={() => setPicked(o)}>
                  {o}
                </button>
              ))}
            </div>
          </>
        )}
        {q.type === "picture" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("ما اسم هذه الصورة؟", "What is this?")}</h2>
            <div className="card mb-5 grid place-items-center p-6 text-8xl">{q.emoji}</div>
            <Options opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} en />
          </>
        )}
        {q.type === "first" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("بأي حرف تبدأ هذه الكلمة؟", "Which letter does it start with?")}</h2>
            <div className="card mb-5 flex flex-col items-center gap-2 p-5">
              <div className="text-7xl">{q.emoji}</div>
              <SpeakBtn text={q.en} size="sm" slow={false} />
            </div>
            <LetterOptions opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} />
          </>
        )}
        {q.type === "hearLetter" && (
          <>
            <h2 className="mb-4 text-xl font-bold">{t("استمع: أي حرف تسمع؟", "Listen: which letter is it?")}</h2>
            <div className="mb-5 flex justify-center">
              <SpeakBtn text={q.en} size="lg" />
            </div>
            <LetterOptions opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} />
          </>
        )}
        {q.type === "case" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("اختر الحرف الصغير المطابق", "Pick the matching small letter")}</h2>
            <div className="card mb-5 grid place-items-center p-5 text-7xl font-bold text-brand-700" dir="ltr">{q.en}</div>
            <LetterOptions opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} />
          </>
        )}
        {q.type === "mcq" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("أجب عن السؤال حسب النص", "Answer from the text")}</h2>
            <div className="card mb-5 p-4">
              <div className="flex items-center gap-3">
                <SpeakBtn text={q.en} size="sm" slow={false} />
                <div className="en flex-1 text-lg font-medium">{q.en}</div>
              </div>
              <div className="ar mt-1 text-sm text-stone-500">{q.ar}</div>
            </div>
            <Options opts={q.options} picked={picked} setPicked={setPicked} result={result} answer={q.answer} en />
          </>
        )}
        {q.type === "build" && (
          <>
            <h2 className="mb-3 text-xl font-bold">{t("رتّب الكلمات لتكوين الجملة", "Put the words in order")}</h2>
            <div className="ar card mb-4 p-4 text-lg font-medium">{q.ar}</div>
            <div className="en flex min-h-24 flex-wrap content-start gap-2 rounded-2xl border-2 border-dashed border-stone-300 p-3" dir="ltr">
              {built.map((b, i) => (
                <button key={i} type="button" className="tile" disabled={result !== null} onClick={() => setBuilt(built.filter((_, j) => j !== i))}>
                  {q.tiles[b]}
                </button>
              ))}
            </div>
            <div className="en mt-5 flex flex-wrap justify-center gap-2" dir="ltr">
              {q.tiles.map((t, i) => (
                <button key={i} type="button" disabled={built.includes(i) || result !== null} className={`tile ${built.includes(i) ? "opacity-20" : ""}`} onClick={() => setBuilt([...built, i])}>
                  {t}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {result === null ? (
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-[var(--page-bg)] via-[var(--page-bg)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
          <div className="mx-auto max-w-xl">
            <button type="button" className="btn-primary w-full" disabled={!ready} onClick={check}>
              {t("تحقّق", "Check")}
            </button>
          </div>
        </div>
      ) : (
        <Feedback ok={result} answer={answerText} sub={result ? undefined : q.type === "meaning" ? q.en : ["case", "hearLetter", "first"].includes(q.type) ? undefined : q.ar} onNext={next} />
      )}
    </div>
  );
}

function cls(o: string, picked: string | null, result: boolean | null, answer: string) {
  if (result === null) return o === picked ? "opt-picked" : "";
  if (o === answer) return "opt-right";
  if (o === picked) return "opt-wrong";
  return "opacity-60";
}
function LetterOptions({ opts, picked, setPicked, result, answer }: { opts: string[]; picked: string | null; setPicked: (s: string) => void; result: boolean | null; answer: string }) {
  return (
    <div className="grid grid-cols-2 gap-3" dir="ltr">
      {opts.map((o) => (
        <button key={o} type="button" disabled={result !== null} className={`opt py-5 text-center text-4xl font-bold ${cls(o, picked, result, answer)}`} onClick={() => setPicked(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}
function Options({ opts, picked, setPicked, result, answer, en }: { opts: string[]; picked: string | null; setPicked: (s: string) => void; result: boolean | null; answer: string; en?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {opts.map((o) => (
        <button key={o} type="button" disabled={result !== null} className={`opt ${en ? "en" : "ar"} ${cls(o, picked, result, answer)}`} onClick={() => setPicked(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Role-play conversation                                           */
/* ------------------------------------------------------------------ */
export function Dialogue({ unit, level, onDone, onClose }: { unit: Unit; level: Level; onDone: Done; onClose: () => void }) {
  const lines = unit.dialogue!.lines;
  const [shown, setShown] = useState(0); // lines revealed
  const [stage, setStage] = useState<"intro" | "choose" | "say" | "end">("intro");
  const [mistakes, setMistakes] = useState<Set<number>>(new Set());
  const [wrongPick, setWrongPick] = useState<string | null>(null);
  const [showAr, setShowAr] = useState<Set<number>>(new Set());
  const bottom = useRef<HTMLDivElement>(null);
  const youCount = lines.filter((l) => l.you).length;
  const pool = useMemo(() => levelPool(level).map((p) => p.en), [level]);
  const cur = lines[shown];
  const options = useMemo(() => {
    if (!cur?.you) return [];
    const others = shuffle(lines.filter((l) => l.you && l.en !== cur.en).map((l) => l.en).concat(shuffle(pool).slice(0, 4))).filter((x) => x !== cur.en);
    return shuffle([cur.en, ...[...new Set(others)].slice(0, 2)]);
  }, [cur, lines, pool]);

  // reveal partner lines one by one, speaking each
  useEffect(() => {
    if (stage === "intro" || stage === "end") return;
    if (shown >= lines.length) {
      setStage("end");
      return;
    }
    if (!lines[shown].you) {
      let cancelled = false;
      let moved = false;
      const advance = () => {
        if (cancelled || moved) return;
        moved = true;
        setTimeout(() => !cancelled && setShown((s) => s + 1), 350);
      };
      const t = setTimeout(() => speak(lines[shown].en, { onEnd: advance }), 400);
      // if the phone's voice never reports "finished", move on anyway
      const guard = setTimeout(advance, 1500 + lines[shown].en.split(" ").length * 550);
      return () => {
        cancelled = true;
        clearTimeout(t);
        clearTimeout(guard);
      };
    }
    if (stage !== "say") setStage("choose");
  }, [shown, stage, lines]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [shown, stage, wrongPick]);
  useEffect(() => () => stopSpeaking(), []);

  const visible = lines.slice(0, stage === "say" ? shown + 1 : shown);
  const score = (youCount - mistakes.size) / youCount;

  return (
    <div className="min-h-dvh">
      <TopBar progress={shown / lines.length} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-72">
        <div className="card mb-4 p-4">
          <div className="text-sm text-stone-500">🎬 {t("المشهد", "The scene")}</div>
          <div className="ar font-medium">{unit.dialogue!.scene}</div>
          <div className="mt-1 text-sm text-stone-500">
            {t("أنت تتحدث مع:", "You are talking to:")} <span className="en font-bold">{unit.dialogue!.partner}</span>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {visible.map((l, i) => (
            <div key={i} className={`flex rise ${l.you ? "justify-start" : "justify-end"}`}>
              <button
                type="button"
                onClick={() => {
                  speak(l.en);
                  setShowAr(new Set(showAr).add(i));
                }}
                className={`max-w-[85%] rounded-3xl px-4 py-3 text-start ${l.you ? "rounded-br-md bg-brand-600 text-white" : "rounded-bl-md bg-white shadow"}`}
              >
                <div className={`mb-0.5 text-xs ${l.you ? "text-brand-100" : "text-stone-400"}`}>{l.you ? t("أنت", "You") : unit.dialogue!.partner}</div>
                <div className="en">{l.en}</div>
                {(showAr.has(i) || l.you) && <div className={`ar tr mt-1 text-sm ${l.you ? "text-brand-100" : "text-stone-500"}`}>{l.ar}</div>}
              </button>
            </div>
          ))}
          {stage !== "intro" && shown < lines.length && !lines[shown].you && (
            <div className="flex justify-end">
              <div className="rounded-3xl bg-white px-4 py-3 text-stone-400 shadow">• • •</div>
            </div>
          )}
        </div>
        <p className="mt-3 text-center text-xs text-stone-400">{t("اضغط على أي رسالة لسماعها وعرض ترجمتها", "Tap any message to hear it and see the translation")}</p>
        <div ref={bottom} />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[var(--page-bg)] via-[var(--page-bg)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
        <div className="mx-auto max-w-xl">
          {stage === "intro" && (
            <button type="button" className="btn-primary w-full" onClick={() => setStage("choose")}>
              {t("ابدأ المحادثة 💬", "Start the conversation 💬")}
            </button>
          )}
          {stage === "choose" && cur?.you && (
            <div className="rise">
              <div className="mb-2 rounded-2xl bg-white p-3 text-sm shadow">
                <span className="text-stone-500">{t("قُل:", "Say:")} </span>
                <span className="ar font-medium">{cur.ar}</span>
              </div>
              <div className="flex flex-col gap-2" data-a={cur.en}>
                {options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={`opt en py-3 text-[15px] ${wrongPick === o ? "opt-wrong shake" : ""}`}
                    onClick={() => {
                      if (o === cur.en) {
                        sfx("ok");
                        setWrongPick(null);
                        setStage("say");
                        speak(cur.en);
                      } else {
                        sfx("bad");
                        setWrongPick(o);
                        setMistakes(new Set(mistakes).add(shown));
                      }
                    }}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          )}
          {stage === "say" && cur && (
            <div className="card rise p-4">
              <div className="mb-2 text-center text-sm font-bold text-stone-600">{t("قلها الآن بصوتك 🎙️", "Now say it aloud 🎙️")}</div>
              <RepeatMic target={cur.en} />
              <button
                type="button"
                className="btn-primary mt-3 w-full"
                onClick={() => {
                  stopListening();
                  setStage("choose");
                  setShown(shown + 1);
                }}
              >
                {t("متابعة", "Continue")}
              </button>
            </div>
          )}
          {stage === "end" && (
            <div className="card rise p-4 text-center">
              <Pic e="🎉" className="mx-auto block h-12 w-12" />
              <div className="mt-1 font-bold">{t("أكملت المحادثة!", "Conversation complete!")}</div>
              <div className="mt-2">
                <ShareBtn onClick={() => shareDialogue(unit)} label={t("صورة المحادثة للنشر", "Share the conversation")} />
              </div>
              <div className="mt-1 text-sm text-stone-500">
                {t(`الإجابات الصحيحة من أول محاولة: ${youCount - mistakes.size} من ${youCount}`, `Right first time: ${youCount - mistakes.size} of ${youCount}`)}
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="btn-soft flex-1"
                  onClick={() => {
                    // replay the whole conversation
                    let k = 0;
                    const play = () => k < lines.length && speak(lines[k].en, { onEnd: () => (k++, setTimeout(play, 300)) });
                    play();
                  }}
                >
                  🔊 {t("استمع للمحادثة كاملة", "Play the whole conversation")}
                </button>
                <button type="button" className="btn-primary flex-1" onClick={() => onDone(score)}>
                  {t("إنهاء", "Finish")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Free speaking                                                    */
/* ------------------------------------------------------------------ */
export function Speak({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [err, setErr] = useState("");
  const [reveal, setReveal] = useState(false);
  const [aloud, setAloud] = useState(false);
  const [rates, setRates] = useState<number[]>([]);
  const [secs, setSecs] = useState(0);
  const talkRef = useRef<(() => Promise<void>) | null>(null);
  const [pauses, setPauses] = useState(0);
  const p = unit.prompts![i];
  const an = useMemo(() => (reveal ? analyse(text, { secs, pauses, targets: unit.talk?.targets, expectSecs: 30 }) : null), [reveal]); // eslint-disable-line
  useEffect(() => {
    setText("");
    setSecs(0);
    setPauses(0);
    setReveal(false);
    setAloud(false);
    setErr("");
    if (getState().settings.autoplay) {
      const t = setTimeout(() => speak(p.q), 300);
      return () => clearTimeout(t);
    }
  }, [i, p]);
  useEffect(
    () => () => {
      stopSpeaking();
      void talkRef.current?.();
      stopListening();
    },
    [],
  );
  const wc = words(text).length;
  const canReveal = wc >= 3 || aloud;

  const rate = (r: number) => {
    if (an && an.words >= 3) {
      addTalk({ unit: unit.id, secs: an.secs, words: an.words, wpm: an.wpm, fillers: an.fillers, pauses: an.pauses, score: an.score });
      r = (r + an.score) / 2;
    }
    const all = [...rates, r];
    setRates(all);
    if (i + 1 < unit.prompts!.length) setI(i + 1);
    else onDone(all.reduce((a, b) => a + b, 0) / all.length);
  };

  return (
    <div className="min-h-dvh">
      <TopBar progress={i / unit.prompts!.length} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-10" key={i}>
        <div className="mb-3 text-sm text-stone-500">
          {t(`السؤال ${i + 1} من ${unit.prompts!.length} — أجب بجمل كاملة، وحاول أن تتكلم 20 ثانية على الأقل`, `Question ${i + 1} of ${unit.prompts!.length} — answer in full sentences and try to speak for at least 20 seconds`)}
        </div>
        <div className="card rise p-5">
          <div className="flex items-start gap-3">
            <SpeakBtn text={p.q} size="sm" slow={false} />
            <div className="flex-1">
              <div className="en text-xl font-bold">{p.q}</div>
              <div className="ar tr mt-1 text-stone-500">{p.ar}</div>
            </div>
          </div>
        </div>

        <div className="card mt-4 p-5">
          {canListen() && (
            <div className="mb-3 flex flex-col items-center gap-2">
              <button
                type="button"
                className={`grid h-20 w-20 place-items-center rounded-full text-4xl text-white ${listening ? "listening bg-rose-500" : "bg-rose-400"}`}
                onClick={async () => {
                  if (listening) return talkRef.current?.();
                  setErr("");
                  setListening(true);
                  const t0 = Date.now();
                  const c = startTalk({ base: text, onText: setText, onPauses: (n) => setPauses((x) => Math.max(x, n)), onError: (e) => setErr(listenErrorText(e)) });
                  talkRef.current = async () => {
                    const r = await c.stop();
                    setSecs((x) => x + (Date.now() - t0) / 1000);
                    if (r.text) setText(r.text);
                    setListening(false);
                  };
                }}
              >
                {listening ? "⏹" : "🎤"}
              </button>
              <div className="text-sm text-stone-500">{listening ? t("أتكلم… اضغط للإيقاف عندما تنتهي", "Speaking… tap to stop when you finish") : t("اضغط وأجب بصوتك", "Tap and answer aloud")}</div>
              {err && <div className="rounded-xl bg-amber-50 p-2 text-center text-sm text-amber-800">{err}</div>}
            </div>
          )}
          <textarea
            dir="ltr"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={canListen() ? t("سيظهر كلامك هنا… أو اكتب إجابتك", "Your words appear here… or type your answer") : t("اكتب إجابتك بالإنجليزية، ثم اقرأها بصوت عالٍ", "Type your answer in English, then read it aloud")}
            className="w-full rounded-2xl bg-stone-50 p-3 text-start outline-none ring-1 ring-stone-200 focus:ring-brand-500"
          />
          <div className="mt-2 flex items-center justify-between text-sm text-stone-500">
            <span>{t("عدد الكلمات:", "Words:")} {wc}</span>
            {!aloud && wc < 3 && (
              <button type="button" className="font-bold text-brand-700" onClick={() => setAloud(true)}>
                {t("أجبت بصوت عالٍ دون تسجيل ✓", "I answered aloud ✓")}
              </button>
            )}
          </div>
          {!reveal && (
            <button type="button" className="btn-primary mt-4 w-full" disabled={!canReveal} onClick={async () => { if (listening) await talkRef.current?.(); setReveal(true); }}>
              {t("قارن بإجابة نموذجية", "Compare with a model answer")}
            </button>
          )}
        </div>

        {reveal && (
          <div className="card rise mt-4 p-5">
            {an && an.words >= 3 && <AnalysisCard a={an} targets={unit.talk?.targets} />}
            <div className="mb-2 mt-4 font-bold text-emerald-700">✨ {t("إجابة نموذجية", "Model answer")}</div>
            <div className="en leading-8">{p.sample}</div>
            <div className="mt-3 flex justify-center">
              <SpeakBtn text={p.sample} />
            </div>
            <div className="mt-4 rounded-2xl bg-stone-50 p-3 text-sm text-stone-600">{t("اقرأ الإجابة النموذجية بصوت عالٍ مرة واحدة، والتقط منها عبارة جديدة تستخدمها.", "Read the model answer aloud once and pick up one new phrase from it.")}</div>
            <div className="mt-4 text-center font-bold">{t("كيف كانت إجابتك؟", "How did you do?")}</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button type="button" className="btn-soft flex-col py-2 text-sm" onClick={() => rate(0.6)}>
                <span className="text-2xl">😅</span>{t("صعبة", "Hard")}
              </button>
              <button type="button" className="btn-soft flex-col py-2 text-sm" onClick={() => rate(0.8)}>
                <span className="text-2xl">🙂</span>{t("جيدة", "Good")}
              </button>
              <button type="button" className="btn-soft flex-col py-2 text-sm" onClick={() => rate(1)}>
                <span className="text-2xl">🤩</span>{t("ممتازة", "Great")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
