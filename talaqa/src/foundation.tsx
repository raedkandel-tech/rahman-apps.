import { useEffect, useMemo, useRef, useState } from "react";
import type { Letter, Phrase, Unit } from "./content";
import { shuffle } from "./exercises";
import { t } from "./i18n";
import { ipaLetter, sfx, similarity, speak, stopSpeaking, words } from "./speech";
import { getState, setState, useStore } from "./store";
import { AccentSwitch, Feedback, Ipa, RepeatMic, ShareBtn, SpeakBtn, TopBar } from "./ui";
import { Pic } from "./pics";
import { sharePhrase } from "./shareui";

type Done = (score: number) => void;

/** Bottom action bar used by the step-by-step lessons. */
function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[var(--page-bg)] via-[var(--page-bg)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
      <div className="mx-auto flex max-w-xl gap-3">{children}</div>
    </div>
  );
}

function Intro({ unit, line }: { unit: Unit; line: string }) {
  return (
    <div className="card rise p-6 text-center">
      <Pic e={unit.emoji} className="pop mx-auto block h-20 w-20" />
      <h1 className="mt-3 text-2xl font-bold">{t(unit.titleAr, unit.title)}</h1>
      <div className="mt-1 text-center text-stone-500">{t(unit.title, unit.titleAr)}</div>
      <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-start leading-8 text-amber-950">
        <div className="mb-1 font-bold">💡 {t("فائدة قبل أن تبدأ", "A tip before you start")}</div>
        <div className="ar">{unit.tip}</div>
      </div>
      <p className="mt-4 text-sm text-stone-500">{line}</p>
      <div className="mt-4 flex items-center justify-center gap-2 text-sm text-stone-500">
        {t("اللهجة:", "Accent:")} <AccentSwitch />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Letters: name, sound, example word                                  */
/* ------------------------------------------------------------------ */
export function Letters({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const s = useStore();
  const letters = unit.letters!;
  const [i, setI] = useState(-1);
  const l = i >= 0 ? letters[i] : null;
  useEffect(() => {
    if (l && getState().settings.autoplay) {
      const tm = setTimeout(() => speak(l.up, { onEnd: () => setTimeout(() => speak(`${l.up} is for ${l.word}.`), 250) }), 250);
      return () => clearTimeout(tm);
    }
  }, [l]);
  useEffect(() => () => stopSpeaking(), []);
  const uk = s.settings.accent === "uk" && l?.nameUK;
  return (
    <div className="min-h-dvh">
      <TopBar progress={(i + 1) / (letters.length + 1)} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-32">
        {i < 0 || !l ? (
          <Intro unit={unit} line={t(`ستتعلم ${letters.length} حروف: اسم كل حرف، وصوته، وكلمة تبدأ به.`, `You will learn ${letters.length} letters: each letter's name, its sound and a word that starts with it.`)} />
        ) : (
          <div key={i} className="card rise p-5">
            <div className="mb-2 flex items-center justify-between text-sm text-stone-400">
              <span>{t(`الحرف ${i + 1} من ${letters.length}`, `Letter ${i + 1} of ${letters.length}`)}</span>
              <AccentSwitch text={l.up} />
            </div>
            <button type="button" className="pop mx-auto flex items-end justify-center gap-3 font-bold text-brand-700" dir="ltr" onClick={() => speak(l.up)} data-speak={l.up}>
              <span className="text-[110px] leading-none">{l.up}</span>
              <span className="text-[90px] leading-none text-brand-500">{l.low}</span>
            </button>
            <div className="mt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl bg-stone-50 p-3">
                <div className="text-xs text-stone-500">{t("اسم الحرف", "Letter name")}</div>
                <div className="en text-center text-lg font-bold">“{uk ? l.nameUK : l.name}”</div>
                {s.settings.ipa && ipaLetter(l.up) && <div className="ipa text-center text-sm">/{ipaLetter(l.up)}/</div>}
                <div className="mt-2 flex justify-center">
                  <SpeakBtn text={l.up} size="sm" />
                </div>
              </div>
              <div className="rounded-2xl bg-stone-50 p-3">
                <div className="text-xs text-stone-500">{t("صوته في الكلمات", "Its sound in words")}</div>
                <div className="ipa text-center text-2xl font-bold">/{l.sound}/</div>
                <div className="mt-1 text-xs text-stone-500">
                  {t("كما في", "as in")} <b className="en">{l.word}</b>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-4 rounded-2xl bg-amber-50 p-4">
              <Pic e={l.emoji} className="h-20 w-20 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="en text-2xl font-bold">
                  <span className="text-brand-700">{l.word[0]}</span>
                  {l.word.slice(1)}
                </div>
                <Ipa text={l.word} className="text-sm" />
                <div className="ar text-stone-600">{l.ar}</div>
              </div>
              <SpeakBtn text={`${l.up} is for ${l.word}.`} size="sm" slow={false} />
            </div>
            <div className="mt-3 flex justify-center">
              <ShareBtn onClick={() => sharePhrase(unit.id, { en: `${l.up} ${l.low} — ${l.word}`, ar: l.ar, emoji: l.emoji }, `${l.up} is for ${l.word}`)} />
            </div>
            <div className="mt-5 border-t border-stone-100 pt-4">
              <RepeatMic target={l.word} passAt={0.99} />
            </div>
          </div>
        )}
      </div>
      <BottomBar>
        {i >= 0 && (
          <button type="button" className="btn-soft" onClick={() => setI(i - 1)}>
            {t("السابق", "Back")}
          </button>
        )}
        <button type="button" className="btn-primary flex-1" onClick={() => (i + 1 < letters.length ? setI(i + 1) : onDone(1))}>
          {i < 0 ? t("ابدأ", "Start") : i + 1 < letters.length ? t("الحرف التالي", "Next letter") : t("أنهيت الحروف ✓", "Done ✓")}
        </button>
      </BottomBar>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Trace: write each letter with your finger                           */
/* ------------------------------------------------------------------ */
export function Trace({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const letters = unit.letters!;
  const [i, setI] = useState(0);
  const [cov, setCov] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [clearN, setClearN] = useState(0);
  const l = letters[i];
  const ok = cov >= 0.6;
  useEffect(() => {
    setCov(0);
    const tm = setTimeout(() => speak(l.up), 300);
    return () => clearTimeout(tm);
  }, [i, l]);
  useEffect(() => {
    if (ok) sfx("ok");
  }, [ok]);
  const next = (skip = false) => {
    const sk = skipped + (skip ? 1 : 0);
    setSkipped(sk);
    if (i + 1 < letters.length) setI(i + 1);
    else onDone(1 - sk / letters.length / 2);
  };
  return (
    <div className="min-h-dvh">
      <TopBar progress={i / letters.length} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-32">
        <h2 className="text-xl font-bold">{t("اكتب الحرف بإصبعك فوق الخط الرمادي", "Trace the letter with your finger")}</h2>
        <p className="mt-1 text-sm text-stone-500">{t("اكتب الحرف الكبير ثم الصغير. ابدأ من الأعلى إلى الأسفل.", "Write the capital, then the small letter. Start at the top.")}</p>
        <div className="card mt-3 overflow-hidden p-2">
          <TraceCanvas key={`${i}-${clearN}`} text={`${l.up}${l.low}`} onCoverage={setCov} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <SpeakBtn text={l.up} size="sm" slow={false} />
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-stone-200">
            <div className={`h-full rounded-full transition-all ${ok ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (cov / 0.6) * 100)}%` }} />
          </div>
          <button type="button" className="rounded-xl bg-white px-3 py-2 text-sm font-bold ring-1 ring-stone-200" onClick={() => setClearN(clearN + 1)}>
            {t("امسح", "Clear")} ↺
          </button>
        </div>
        {ok && <div className="pop mt-4 text-center text-lg font-bold text-emerald-700">{t("أحسنت! خطّ جميل ✍️", "Well done! Lovely writing ✍️")}</div>}
      </div>
      <BottomBar>
        {!ok && (
          <button type="button" className="btn-soft" onClick={() => next(true)}>
            {t("تخطَّ", "Skip")} ⏭
          </button>
        )}
        <button type="button" className="btn-primary flex-1" disabled={!ok} onClick={() => next()}>
          {i + 1 < letters.length ? t("الحرف التالي", "Next letter") : t("إنهاء ✓", "Finish ✓")}
        </button>
      </BottomBar>
    </div>
  );
}

function TraceCanvas({ text, onCoverage }: { text: string; onCoverage: (c: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.clientWidth;
    const H = 240;
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    const font = `700 ${Math.min(190, W / 1.6)}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
    // guide letters
    const drawGuide = (ctx: CanvasRenderingContext2D, color: string) => {
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = color;
      ctx.fillText(text, W / 2, H * 0.78);
    };
    // baseline / mid lines like a school notebook
    g.strokeStyle = "#e0f2fe";
    g.lineWidth = 2;
    for (const y of [H * 0.2, H * 0.48, H * 0.78]) {
      g.beginPath();
      g.moveTo(8, y);
      g.lineTo(W - 8, y);
      g.stroke();
    }
    drawGuide(g, "#e7e5e4");
    // the guide's pixels, sampled on a coarse grid, decide how much has been covered
    const m = document.createElement("canvas");
    m.width = W;
    m.height = H;
    const mg = m.getContext("2d")!;
    drawGuide(mg, "#000");
    const data = mg.getImageData(0, 0, W, H).data;
    const pts: [number, number][] = [];
    for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 5) if (data[(y * W + x) * 4 + 3] > 128) pts.push([x, y]);
    const hit = new Uint8Array(pts.length);
    let count = 0;
    const R = 16;
    // a coarse map of "near the letter", to tell tracing apart from scribbling everywhere
    const G = 8;
    const gw = Math.ceil(W / G),
      gh = Math.ceil(H / G);
    const near = new Uint8Array(gw * gh);
    for (const [x, y] of pts) {
      const cx = Math.floor(x / G),
        cy = Math.floor(y / G);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const nx = cx + dx,
          ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < gw && ny < gh) near[ny * gw + nx] = 1;
      }
    }
    let inked = 0,
      inside = 0;
    let last: [number, number] | null = null;
    const pos = (e: PointerEvent): [number, number] => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const mark = (x: number, y: number) => {
      inked++;
      if (near[Math.floor(y / G) * gw + Math.floor(x / G)]) inside++;
      for (let k = 0; k < pts.length; k++) {
        if (hit[k]) continue;
        const dx = pts[k][0] - x,
          dy = pts[k][1] - y;
        if (dx * dx + dy * dy <= R * R) {
          hit[k] = 1;
          count++;
        }
      }
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      last = pos(e);
      mark(...last);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const p = pos(e);
      g.strokeStyle = "#0d9488";
      g.lineWidth = 14;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      g.moveTo(...last);
      g.lineTo(...p);
      g.stroke();
      const steps = Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 6);
      for (let s = 1; s <= steps; s++) mark(last[0] + ((p[0] - last[0]) * s) / steps, last[1] + ((p[1] - last[1]) * s) / steps);
      last = p;
      const cov = pts.length ? count / pts.length : 0;
      // more than 40% of the ink away from the letter does not count
      onCoverage(inked > 20 && inside / inked < 0.6 ? Math.min(cov, 0.4) : cov);
    };
    const up = () => (last = null);
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, [text, onCoverage]);
  return <canvas ref={ref} data-trace={text} className="trace-canvas block h-[240px] w-full rounded-2xl bg-white" />;
}

/* ------------------------------------------------------------------ */
/* Spell: build the word from letter tiles                             */
/* ------------------------------------------------------------------ */
export function Spell({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const items = useMemo(() => shuffle(unit.phrases), [unit]);
  const [i, setI] = useState(0);
  const [built, setBuilt] = useState<number[]>([]);
  const [result, setResult] = useState<boolean | null>(null);
  const [wrong, setWrong] = useState(0);
  const p = items[i];
  const tiles = useMemo(() => {
    const letters = p.en.toLowerCase().replace(/[^a-z]/g, "").split("");
    const extra = shuffle("aeioustrnlmdbcgkpwy".split("").filter((c) => !letters.includes(c))).slice(0, 2);
    return shuffle([...letters, ...extra]);
  }, [p]);
  useEffect(() => {
    setBuilt([]);
    setResult(null);
    const tm = setTimeout(() => speak(p.en), 300);
    return () => clearTimeout(tm);
  }, [p]);
  useEffect(() => () => stopSpeaking(), []);
  const target = p.en.toLowerCase().replace(/[^a-z]/g, "");
  const typed = built.map((b) => tiles[b]).join("");
  const check = () => {
    const ok = typed === target;
    setResult(ok);
    sfx(ok ? "ok" : "bad");
    if (!ok) setWrong(wrong + 1);
    else speak(p.en);
  };
  const next = () => {
    if (i + 1 < items.length) setI(i + 1);
    else onDone((items.length - wrong) / items.length);
  };
  return (
    <div className="min-h-dvh">
      <TopBar progress={i / items.length} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-48" key={i} data-q="spell" data-a={target}>
        <h2 className="text-xl font-bold">{t("استمع واكتب الكلمة بالحروف", "Listen and spell the word")}</h2>
        <div className="card mt-3 flex items-center gap-4 p-4">
          <Pic e={p.emoji} className="h-20 w-20 shrink-0" />
          <div className="flex-1">
            <div className="ar text-lg font-bold">{p.ar}</div>
            <div className="text-sm text-stone-500">{t(`${target.length} حروف`, `${target.length} letters`)}</div>
          </div>
          <SpeakBtn text={p.en} />
        </div>
        <div className="mt-4 flex min-h-16 flex-wrap justify-center gap-2" dir="ltr">
          {target.split("").map((_, k) => (
            <button
              key={k}
              type="button"
              disabled={result !== null || built[k] === undefined}
              onClick={() => setBuilt(built.filter((_, j) => j !== k))}
              className={`grid h-14 w-11 place-items-center rounded-xl border-b-4 text-2xl font-bold ${built[k] !== undefined ? "border-brand-500 bg-white" : "border-stone-300 bg-stone-100"}`}
            >
              {built[k] !== undefined ? tiles[built[k]] : ""}
            </button>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2" dir="ltr">
          {tiles.map((c, k) => (
            <button
              key={k}
              type="button"
              disabled={built.includes(k) || result !== null || built.length >= target.length}
              className={`tile h-12 w-12 text-xl ${built.includes(k) ? "opacity-20" : ""}`}
              onClick={() => setBuilt([...built, k])}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      {result === null ? (
        <BottomBar>
          <button type="button" className="btn-primary flex-1" disabled={built.length !== target.length} onClick={check}>
            {t("تحقّق", "Check")}
          </button>
        </BottomBar>
      ) : (
        <Feedback ok={result} answer={p.en} sub={result ? undefined : p.ar} onNext={next} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Grammar: the rule, then examples to listen to                       */
/* ------------------------------------------------------------------ */
export function Grammar({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const rules = unit.rules!;
  const [i, setI] = useState(-1);
  const r = i >= 0 ? rules[i] : null;
  useEffect(() => () => stopSpeaking(), []);
  return (
    <div className="min-h-dvh">
      <TopBar progress={(i + 1) / (rules.length + 1)} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-32">
        {!r ? (
          <Intro unit={unit} line={t(`في هذا الدرس ${rules.length} قواعد مع أمثلة مسموعة.`, `This lesson has ${rules.length} rules with audio examples.`)} />
        ) : (
          <div key={i} className="rise">
            <div className="card p-5">
              <div className="text-xs font-bold text-amber-600">📐 {t(`القاعدة ${i + 1} من ${rules.length}`, `Rule ${i + 1} of ${rules.length}`)}</div>
              <h2 className="mt-1 text-2xl font-bold">{t(r.title, r.titleEn)}</h2>
              <div className="en text-stone-500">{r.titleEn}</div>
              <p className="ar mt-3 leading-8 text-stone-700">{r.body}</p>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <div className="font-bold">{t("أمثلة — اضغط لتسمع", "Examples — tap to listen")}</div>
              <AccentSwitch />
            </div>
            <div className="mt-2 flex flex-col gap-3">
              {r.examples.map((e) => (
                <div key={e.en} className="card flex items-center gap-3 p-4">
                  <SpeakBtn text={e.en} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="en text-lg font-medium">{e.en}</div>
                    <Ipa text={e.en} className="text-sm" />
                    <div className="ar text-sm text-stone-500">{e.ar}</div>
                  </div>
                  <button type="button" data-share aria-label={t("صورة للنشر", "Share image")} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-base" onClick={() => sharePhrase(unit.id, e)}>
                    📸
                  </button>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-sm text-stone-500">🗣️ {t("كرّر كل مثال بصوت عالٍ مرتين.", "Repeat each example aloud twice.")}</p>
          </div>
        )}
      </div>
      <BottomBar>
        {i >= 0 && (
          <button type="button" className="btn-soft" onClick={() => setI(i - 1)}>
            {t("السابق", "Back")}
          </button>
        )}
        <button type="button" className="btn-primary flex-1" onClick={() => (i + 1 < rules.length ? setI(i + 1) : onDone(1))}>
          {i < 0 ? t("ابدأ", "Start") : i + 1 < rules.length ? t("القاعدة التالية", "Next rule") : t("فهمت ✓", "Got it ✓")}
        </button>
      </BottomBar>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Read: a short passage, sentence by sentence                         */
/* ------------------------------------------------------------------ */
export function Read({ unit, onDone, onClose }: { unit: Unit; onDone: Done; onClose: () => void }) {
  const s = useStore();
  const sents = unit.reading!.sentences;
  const [showAr, setShowAr] = useState(false);
  const [playing, setPlaying] = useState(-1);
  const [heard, setHeard] = useState<Set<number>>(new Set());
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
      stopSpeaking();
    },
    [],
  );
  const say = (k: number, then?: () => void) => {
    setPlaying(k);
    setHeard((h) => new Set(h).add(k));
    speak(sents[k].en, {
      onEnd: () => {
        setPlaying(-1);
        then?.();
      },
    });
  };
  const playAll = () => {
    stop.current = false;
    const go = (k: number) => {
      if (stop.current || k >= sents.length) return;
      say(k, () => setTimeout(() => go(k + 1), 350));
    };
    go(0);
  };
  const setIpa = (ipa: boolean) => setState((x) => ({ ...x, settings: { ...x.settings, ipa } }));
  return (
    <div className="min-h-dvh">
      <TopBar progress={heard.size / sents.length} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-32">
        <div className="flex items-center gap-3">
          <Pic e={unit.emoji} className="mx-auto block h-12 w-12" />
          <div className="flex-1">
            <h1 className="en text-xl font-bold">{unit.reading!.title}</h1>
            <div className="ar text-sm text-stone-500">{unit.titleAr}</div>
          </div>
          <AccentSwitch />
        </div>
        <div className="ar mt-3 rounded-2xl bg-amber-50 p-3 text-sm leading-7 text-amber-950">💡 {unit.tip}</div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <button type="button" className="rounded-xl bg-brand-600 px-3 py-2 font-bold text-white" onClick={playAll}>
            ▶ {t("استمع للنص كاملاً", "Play the whole text")}
          </button>
          <button type="button" className={`rounded-xl px-3 py-2 font-bold ring-1 ${showAr ? "bg-amber-100 ring-amber-300" : "bg-white ring-stone-200"}`} onClick={() => setShowAr(!showAr)}>
            {t("الترجمة", "Translation")}
          </button>
          <button type="button" className={`rounded-xl px-3 py-2 font-bold ring-1 ${s.settings.ipa ? "bg-sky-100 ring-sky-300" : "bg-white ring-stone-200"}`} onClick={() => setIpa(!s.settings.ipa)}>
            {t("الكتابة الصوتية", "IPA")}
          </button>
        </div>
        <div className="card mt-3 divide-y divide-stone-100 p-2">
          {sents.map((x, k) => (
            <button key={k} type="button" data-speak={x.en} onClick={() => ((stop.current = true), say(k))} className={`block w-full rounded-xl p-3 text-start transition ${playing === k ? "bg-brand-50" : ""}`}>
              <div className={`en text-lg leading-8 ${playing === k ? "font-bold text-brand-800" : ""}`}>{x.en}</div>
              <Ipa text={x.en} className="text-sm" />
              {showAr && <div className="ar text-sm text-stone-500">{x.ar}</div>}
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-xs text-stone-500">{t("اضغط على أي جملة لسماعها. ثم اقرأ النص كاملاً بصوت عالٍ.", "Tap a sentence to hear it. Then read the whole text aloud.")}</p>
      </div>
      <BottomBar>
        <button type="button" className="btn-primary flex-1" onClick={() => onDone(1)}>
          {t("قرأت النص ✓ — إلى الأسئلة", "I've read it ✓ — to the questions")}
        </button>
      </BottomBar>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dictation: hear a sentence and write it                             */
/* ------------------------------------------------------------------ */
export function Dictation({ items, onDone, onClose }: { items: Phrase[]; onDone: Done; onClose: () => void }) {
  const list = useMemo(() => shuffle(items).slice(0, 5), [items]);
  const [i, setI] = useState(0);
  const [text, setText] = useState("");
  const [res, setRes] = useState<null | { score: number; hit: boolean[] }>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [hint, setHint] = useState(false);
  const p = list[i];
  useEffect(() => {
    setText("");
    setRes(null);
    setHint(false);
    const tm = setTimeout(() => speak(p.en), 350);
    return () => clearTimeout(tm);
  }, [p]);
  useEffect(() => () => stopSpeaking(), []);
  const check = () => {
    const r = similarity(p.en, text);
    // small spelling slips are fine, but every word should be there
    const ok = r.score >= 0.85;
    setRes(r);
    sfx(ok ? "ok" : "bad");
    setScores([...scores, hint ? r.score * 0.8 : r.score]);
  };
  const next = () => {
    if (i + 1 < list.length) setI(i + 1);
    else onDone(scores.reduce((a, b) => a + b, 0) / scores.length);
  };
  const tokens = p.en.split(" ");
  const ok = !!res && res.score >= 0.85;
  return (
    <div className="min-h-dvh">
      <TopBar progress={i / list.length} onClose={onClose} />
      <div className="mx-auto max-w-xl px-4 pb-48" key={i} data-q="dictation" data-a={p.en}>
        <h2 className="text-xl font-bold">{t("إملاء: استمع واكتب ما تسمعه", "Dictation: listen and write")}</h2>
        <div className="mt-4 flex items-center justify-center gap-3">
          <SpeakBtn text={p.en} size="lg" />
          <AccentSwitch />
        </div>
        {hint && (
          <div className="en mt-3 text-center text-stone-500">
            {p.en
              .split(" ")
              .map((w) => w[0] + w.slice(1).replace(/[A-Za-z]/g, "_"))
              .join("  ")}
          </div>
        )}
        <textarea
          dir="ltr"
          rows={3}
          value={text}
          autoCapitalize="sentences"
          autoCorrect="off"
          spellCheck={false}
          disabled={!!res}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("اكتب الجملة بالإنجليزية هنا…", "Type the sentence here…")}
          className="mt-4 w-full rounded-2xl bg-white p-4 text-lg outline-none ring-2 ring-stone-200 focus:ring-brand-500"
        />
        {!res && !hint && (
          <button type="button" className="mt-2 text-sm font-bold text-brand-700" onClick={() => setHint(true)}>
            💡 {t("تلميح: أظهر أول حرف من كل كلمة", "Hint: show the first letter of each word")}
          </button>
        )}
        {res && (
          <div className="card rise mt-4 p-4">
            <div className="text-sm text-stone-500">{t("الجملة الصحيحة:", "The sentence:")}</div>
            <div className="en mt-1 text-lg leading-8">
              {(() => {
                let wi = 0;
                return tokens.map((tk, k) => {
                  const n = words(tk).length;
                  const good = res.hit.slice(wi, wi + n).every(Boolean);
                  wi += n;
                  return (
                    <span key={k} className={good ? "text-emerald-700" : "rounded bg-rose-100 text-rose-700"}>
                      {tk}{" "}
                    </span>
                  );
                });
              })()}
            </div>
            <Ipa text={p.en} className="text-sm" />
            <div className="ar mt-1 text-sm text-stone-500">{p.ar}</div>
          </div>
        )}
      </div>
      {!res ? (
        <BottomBar>
          <button type="button" className="btn-primary flex-1" disabled={words(text).length === 0} onClick={check}>
            {t("تحقّق", "Check")}
          </button>
        </BottomBar>
      ) : (
        <Feedback ok={ok} sub={ok ? undefined : t(`كتبت ${Math.round(res.score * 100)}% من الكلمات صحيحة. الكلمات باللون الأحمر تحتاج انتباهاً.`, `${Math.round(res.score * 100)}% of the words were right. Check the red ones.`)} onNext={next} />
      )}
    </div>
  );
}

export type { Letter };
