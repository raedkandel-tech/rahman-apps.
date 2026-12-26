import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Q, ar, arQ, ayahIndex, ayahNo, hasBasmalaHeader, keysOf, pageLabel, pageOf, pageRange, suraLen, suraName, suraOf, words as ayahWords, suraTitle, suraNameAr } from "./quran";
import { ayahTajweed, pieces, RULES } from "./tajweed";
import { nextInSeries, seriesActive } from "./series";
import { reviewQueue } from "./home";
import { align, tokenize, type Mark, type Word } from "./match";
import { Listener, beep, bell, buzz, canListen, type ListenError, type ListenState } from "./listen";
import { ENGINE, QuranListener, canRunModel, loadModel, modelDownloaded, modelState, useModelState, type ModelId } from "./asr/engine";
import { deleteRecordings, getRecording, saveRecording } from "./recordings";
import { deleteSessions, getState, recordSession, setSetting, startOfDay, useStore, type Mistake, type Session } from "./store";
import { getMe, useMe } from "./cloud";
import { sendFromSession } from "./school";
import { Icon, Ring, Sheet, Toggle, TopBar, back, fmtMins, go, toast } from "./ui";
import { playAyat, stopAudio } from "./audio";
import { Empty } from "./mushaf";
import { MushafPage, usePageReady, type WordLook } from "./mushafpage";
import { EN, L, LOCALE, PCT } from "./i18n";

// ---------------- choose what to recite ----------------
export function SetupPage({ sura: s0, from: f0 }: { sura?: number; from?: number }) {
  const settings = useStore((s) => s.settings);
  const [sura, setSura] = useState(s0 ?? getState().sessions[0]?.sura ?? 0);
  const n = suraLen(sura);
  const [from, setFrom] = useState(f0 ?? 1);
  const [to, setTo] = useState(n);
  const [mode, setMode] = useState<"voice" | "self">(canListen() || canRunModel() ? "voice" : "self");
  const [variant, setVariant] = useState<"hide" | "follow">("hide");
  useEffect(() => {
    if (from > suraLen(sura)) setFrom(1);
    setTo(suraLen(sura));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sura]);
  const fixedTo = Math.max(to, from);
  const count = fixedTo - from + 1;
  const nums = Array.from({ length: n }, (_, i) => i + 1);
  return (
    <div className="pb-32">
      <TopBar title={L("تسميع جديد", "New recitation")} sub={L("اختر السورة والآيات ثم ابدأ القراءة غيباً", "Choose the sura and ayat, then recite from memory")} onBack={() => back("#/")} />
      <div className="space-y-4 px-4">
        <div className="card space-y-3 p-4">
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">{L("السورة", "Sura")}</span>
            <select value={sura} onChange={(e) => setSura(+e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 text-lg font-bold ring-1 ring-stone-200" data-testid="sura">
              {Q().suras.map((s, i) => (
                <option key={i} value={i}>
                  {ar(i + 1)}. {suraTitle(i)} ({ar(s[1])} {L("آية", "ayat")})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-stone-600">{L("من الآية", "From ayah")}</span>
              <select value={from} onChange={(e) => setFrom(+e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 font-bold ring-1 ring-stone-200" data-testid="from">
                {nums.map((x) => (
                  <option key={x} value={x}>
                    {ar(x)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-stone-600">{L("إلى الآية", "To ayah")}</span>
              <select value={fixedTo} onChange={(e) => setTo(+e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 font-bold ring-1 ring-stone-200" data-testid="to">
                {nums
                  .filter((x) => x >= from)
                  .map((x) => (
                    <option key={x} value={x}>
                      {ar(x)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <p className="quran line-clamp-1 !text-[19px] !text-start text-stone-500">{Q().ayat[ayahIndex(sura, from)]}</p>
          <p className="text-xs text-stone-500">{ar(count)} {L("آية", "ayat")}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <ModeCard on={mode === "voice"} disabled={!canListen() && !canRunModel()} onClick={() => setMode("voice")} icon="mic" title={L("تسميع بالصوت", "By voice")} sub={canListen() || canRunModel() ? L("اقرأ والتطبيق يتابعك وينبّهك عند الخطأ", "Recite; the app follows and tells you of mistakes") : L("غير مدعوم في هذا المتصفح", "Not supported in this browser")} />
          <ModeCard on={mode === "self"} onClick={() => setMode("self")} icon="eye" title={L("تسميع ذاتي", "By yourself")} sub={L("اكشف الكلمات بنفسك وعلِّم أخطاءك", "Reveal the words yourself and mark your mistakes")} />
        </div>

        {mode === "voice" && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
            {(
              [
                ["hide", L("الآيات مخفية (حفظ)", "Ayat hidden (memorization)")],
                ["follow", L("الآيات ظاهرة (تلاوة)", "Ayat shown (reading)")],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setVariant(k)} className={`rounded-xl py-2.5 text-sm font-bold ${variant === k ? "bg-brand-700 text-white" : "text-stone-600"}`}>
                {l}
              </button>
            ))}
          </div>
        )}
        {mode === "voice" && <EngineNote />}
        <div className="card divide-y divide-stone-100 px-4">
          {mode === "voice" && (
            <p className="rounded-2xl bg-sky-50 px-4 py-3 text-xs leading-6 text-sky-900" data-testid="voice-limits">
              {L(
                "يتحقق التطبيق من الكلمات وترتيبها ومن الكلمات المتروكة. أما الحركات الدقيقة وأحكام التجويد فقد لا يميّزها، فاعرض تلاوتك على شيخك («مع شيخي»).",
                "The app checks the words, their order and missed words. Exact vowels and tajweed rules may not be caught — have a teacher hear you («My teacher»).",
              )}
            </p>
          )}
          {mode === "voice" && <Toggle on={settings.stopOnError} onChange={(v) => setSetting("stopOnError", v)} label={L("التوقف عند كل خطأ", "Stop at every mistake")} sub={L("يتوقف الاستماع ويعرض لك الصواب حتى تتابع", "Listening pauses and shows the right word until you go on")} />}
          <Toggle on={settings.firstWord} onChange={(v) => setSetting("firstWord", v)} label={L("إظهار أول كلمة من كل آية", "Show the first word of each ayah")} sub={L("عون للمبتدئ على تذكّر بدايات الآيات", "Helps beginners remember how ayat start")} />
        </div>
        <button className="btn-primary w-full text-lg" onClick={() => go(`#/recite/${sura}/${from}/${fixedTo}/${mode}${mode === "voice" && variant === "follow" ? "/follow" : ""}`)} data-testid="start">
          <Icon name={mode === "voice" ? "mic" : "eye"} />
          {L("ابدأ التسميع", "Start reciting")}
        </button>
      </div>
    </div>
  );
}

/** only while the listening engine is being prepared (the first time the app is opened) */
function EngineNote() {
  const ms = useModelState();
  if (!canRunModel() || ms.status === "ready" || ms.status === "none") return null;
  const pct = ms.total ? Math.round((ms.loaded / ms.total) * 100) : 0;
  return (
    <div className="rounded-2xl bg-gold-50 px-4 py-3 text-xs text-stone-700 ring-1 ring-gold-100">
      {ms.status === "error" ? L("تعذّر تجهيز الاستماع — تأكد من الإنترنت ثم أعد فتح التطبيق.", "Could not prepare listening — check the internet, then open the app again.") : <>{L("جارٍ تجهيز الاستماع لأول مرة…", "Preparing listening for the first time…")} {pct > 0 && pct < 100 ? `${ar(pct)}${PCT}` : ""}</>}
    </div>
  );
}

function ModeCard({ on, disabled, onClick, icon, title, sub }: { on: boolean; disabled?: boolean; onClick: () => void; icon: string; title: string; sub: string }) {
  return (
    <button disabled={disabled} onClick={onClick} className={`rounded-3xl p-4 text-start ring-2 transition disabled:opacity-50 ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
      <Icon name={icon} className={`mb-2 size-7 ${on ? "text-gold-300" : "text-brand-700"}`} />
      <div className="font-bold">{title}</div>
      <div className={`mt-1 text-xs ${on ? "text-white/80" : "text-stone-500"}`}>{sub}</div>
    </button>
  );
}

// ---------------- the recitation ----------------
type DWord = Word & { text: string; first: boolean; last: boolean };

export type Variant = "hide" | "follow" | "test";
/** recite a page of the mushaf (may cover two suras) */
export function RecitePagePage({ page, mode, variant }: { page: number; mode: "voice" | "self"; variant?: Variant }) {
  const [a0, a1] = pageRange(page);
  return <RecitePage a0={a0} a1={a1 - 1} mode={mode} variant={variant} page={page} />;
}

export function RecitePage({ a0, a1, mode, variant: variant0 = "hide", page }: { a0: number; a1: number; mode: "voice" | "self"; variant?: Variant; page?: number }) {
  // the ayat can be shown or hidden during the recitation (button in the top bar)
  const [variant, setVariant] = useState<Variant>(variant0);
  const sura = suraOf(a0);
  const from = ayahNo(a0);
  const to = suraOf(a1) === sura ? ayahNo(a1) : suraLen(sura);
  const settings = useStore((s) => s.settings);
  // one engine: the Quran engine on the phone; the phone's own service only where it cannot run
  // the phone's own speech recognition takes over when the Quran engine cannot run on this phone
  const [useDevice, setUseDevice] = useState(false);
  // Google's engine (the same as Talaqa's): fast and accurate while online; the Quran engine on the phone when offline
  const [online, setOnline] = useState(() => navigator.onLine);
  const [netFail, setNetFail] = useState(false);
  useEffect(() => {
    const up = () => { setOnline(true); setNetFail(false); };
    const down = () => setOnline(false);
    addEventListener("online", up); addEventListener("offline", down);
    return () => { removeEventListener("online", up); removeEventListener("offline", down); };
  }, []);
  const fast = settings.listen !== "phone" && canListen() && online && !netFail;
  const engine = mode === "voice" ? (fast ? "device" : canRunModel() && !useDevice ? ENGINE : canListen() ? "device" : ENGINE) : "device";
  const autoStart = useRef(false);
  const ms = useModelState();
  const [modelBusy, setModelBusy] = useState(false);
  const W: DWord[] = useMemo(() => {
    const out: DWord[] = [];
    for (let a = a0; a <= a1; a++) {
      const ws = ayahWords(a);
      const ks = keysOf(a);
      ws.forEach((text, i) => out.push({ ayah: a, i, keys: ks[i], text, first: i === 0, last: i === ws.length - 1 }));
    }
    return out;
  }, [a0, a1]);
  const n = W.length;

  // "test me": the first words are given, the reciter continues
  const given = variant === "test" ? Math.min(2, n - 1) : 0;
  const initial = () => Array.from({ length: n }, (_, k): Mark | null => (k < given ? { st: "auto" } : null));
  const committed = useRef<(Mark | null)[]>(initial());
  const seg = useRef({ from: given, sid: -1, tokStart: 0, closed: true, fin: "", mid: "" });
  const [view, setView] = useState<(Mark | null)[]>(initial);
  const [pos, setPos] = useState(given);
  const [heard, setHeard] = useState("");
  const [lstate, setLstate] = useState<ListenState>("off");
  const [lerr, setLerr] = useState<ListenError | "model" | null>(null);
  const [lost, setLost] = useState(false);
  const [lastErr, setLastErr] = useState<number | null>(null);
  const [paused, setPaused] = useState<number | null>(null); // stop-on-error: index of the mistake
  const [shake, setShake] = useState(0);
  const [confirmExit, setConfirmExit] = useState(false);
  const [done, setDone] = useState(false);
  const [listenAyah, setListenAyah] = useState(-1);
  const started = useRef(Date.now());
  const errCount = useRef(0);
  const listener = useRef<Listener | QuranListener | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // listening follows the memorization only (the words), not the details of pronunciation and tajweed
  const tol = settings.precision ?? 1;
  // the printed mushaf pages this recitation covers: hidden words keep their place on the page
  const mPages = useMemo(() => {
    const out: number[] = [];
    for (let p = pageOf(a0); p <= pageOf(a1); p++) out.push(p);
    return out;
  }, [a0, a1]);
  const qs = usePageReady(mPages, settings.tajweed);
  const qpc = qs === "ok";
  const wIdx = useMemo(() => {
    const m = new Map<string, number>();
    W.forEach((w, k) => m.set(`${w.ayah}:${w.i}`, k));
    return m;
  }, [W]);
  const ctrl = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [pageH, setPageH] = useState(560);
  useEffect(() => {
    const f = () => setPageH(Math.max(430, innerHeight - (top.current?.offsetHeight ?? 70) - (ctrl.current?.offsetHeight ?? 220) - 28));
    f();
    const ro = new ResizeObserver(f);
    if (ctrl.current) ro.observe(ctrl.current);
    addEventListener("resize", f);
    return () => {
      ro.disconnect();
      removeEventListener("resize", f);
    };
  }, []);

  const anyCommitted = () => committed.current.some(Boolean);
  const compute = useCallback(
    (final: boolean) => {
      const sg = seg.current;
      const toks = tokenize(sg.fin + " " + sg.mid).slice(sg.tokStart);
      return align(W, sg.from, toks, final, tol, sg.from === 0 && !anyCommitted());
    },
    [W, tol],
  );
  const merged = (live: Mark[] | null, liveFrom: number) => {
    const v = committed.current.slice();
    if (live) live.forEach((m, k) => (v[liveFrom + k] = m));
    return v;
  };

  const feedback = useCallback(
    (v: (Mark | null)[]) => {
      let errs = 0;
      let lastE = -1;
      v.forEach((m, k) => {
        if (m && (m.st === "err" || m.st === "skip")) {
          errs++;
          lastE = k;
        }
      });
      if (errs > errCount.current) {
        const s = getState().settings;
        if (s.sound) beep("err");
        if (s.vibrate) buzz(150);
        setShake((x) => x + 1);
        setLastErr(lastE);
        errCount.current = errs;
        return lastE;
      }
      errCount.current = errs;
      return -1;
    },
    [],
  );

  const finish = useCallback(
    (v0: (Mark | null)[]) => {
      if (done) return;
      // ended early: score only what was recited, up to the last word reached
      let last = -1;
      v0.forEach((m, k) => {
        if (m && m.st !== "auto") last = k;
      });
      const inSeries = variant === "test" && !!seriesActive();
      if (last < 0 && !inSeries) {
        toast(L("لم يُحفظ شيء — لم تُسمِّع أي كلمة بعد", "Nothing saved — no words recited yet"));
        back("#/");
        return;
      }
      // a «test me» question left blank still counts as not known
      if (inSeries) last = v0.length - 1;
      const v = v0.map((m, k) => (k > last ? ({ st: "auto" } as Mark) : m));
      const aEnd = W[last].ayah;
      setDone(true);
      listener.current?.stop();
      const s = getState().settings;
      if (s.sound) beep("done");
      const mistakes: Mistake[] = [];
      let ok = 0,
        err = 0,
        skip = 0,
        hint = 0,
        total = 0;
      const pages: Record<number, number> = {};
      v.forEach((m, k) => {
        if (!W[k].keys.length || m?.st === "auto") return;
        total++;
        const pg = pageOf(W[k].ayah);
        pages[pg] = (pages[pg] || 0) + 1;
        const st = m?.st ?? "skip";
        if (st === "ok") ok++;
        else if (st === "err") err++;
        else if (st === "skip") skip++;
        else if (st === "hint") hint++;
        if (st === "err" || st === "skip" || st === "hint") mistakes.push({ ayah: W[k].ayah, i: W[k].i, st, said: m?.said });
      });
      const sess: Session = {
        id: Date.now().toString(36),
        at: Date.now(),
        sura,
        from: a0,
        to: Math.min(a1, aEnd),
        mode,
        variant,
        pages,
        total,
        ok,
        err,
        skip,
        hint,
        secs: Math.round((Date.now() - started.current) / 1000),
        mistakes,
      };
      recordSession(sess);
      const l = listener.current;
      if (l instanceof QuranListener && s.record) {
        const b = l.recording();
        if (b) saveRecording(sess.id, b);
      }
      const next = variant === "test" && seriesActive() ? nextInSeries(sess) : null;
      setTimeout(() => go(next ?? `#/result/${sess.id}`), 900);
    },
    [W, a0, a1, done, mode, sura, variant],
  );

  /** close the current listening segment: its result becomes fixed */
  const closeSegment = useCallback(
    (final: boolean) => {
      const sg = seg.current;
      if (sg.closed) return;
      const r = compute(final);
      r.marks.forEach((m, k) => (committed.current[sg.from + k] = m));
      sg.from = r.pos;
      sg.closed = true;
      sg.tokStart = tokenize(sg.fin + " " + sg.mid).length;
    },
    [compute],
  );

  const refresh = useCallback(() => {
    const sg = seg.current;
    const live = sg.closed ? null : compute(!sg.mid);
    const v = merged(live?.marks ?? null, sg.from);
    setView(v);
    const p = live ? live.pos : sg.from;
    setPos(p);
    setLost(!!live?.lost);
    const e = feedback(v);
    if (p >= n) {
      finish(v);
      return;
    }
    if (e >= 0 && getState().settings.stopOnError && mode === "voice") {
      listener.current?.stop();
      closeSegment(true);
      setPaused(e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compute, feedback, finish, n, mode, closeSegment]);

  // ---- speech ----
  const onText = useCallback(
    (sid: number, fin: string, mid: string) => {
      const sg = seg.current;
      if (sid !== sg.sid) {
        // a new recognition run: fix what the previous one heard, start a fresh segment
        closeSegment(true);
        sg.sid = sid;
        sg.tokStart = 0;
        sg.closed = false;
      }
      sg.fin = fin;
      sg.mid = mid;
      // a long recitation: fix the words well behind the reciter, so the alignment stays short and quick
      const finToks = tokenize(fin).slice(sg.tokStart);
      if (finToks.length > 45) {
        const r = align(W, sg.from, finToks, false, tol, sg.from === 0 && !anyCommitted());
        const keep = r.marks.length - 20;
        if (keep > 10 && !r.lost) {
          r.marks.slice(0, keep).forEach((m, k) => (committed.current[sg.from + k] = m));
          sg.from += keep;
          sg.tokStart += r.tokAt[keep - 1];
        }
      }
      const all = (fin + " " + mid).trim().split(/\s+/);
      setHeard(all.slice(-8).join(" "));
      refresh();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [closeSegment, refresh, W, tol],
  );
  useEffect(() => {
    if (mode !== "voice") return;
    const args = [(sid: number, f: string, m: string) => onTextRef.current(sid, f, m), (s: ListenState) => setLstate(s), (e: ListenError | "model") => {
      // Google's engine lost the internet: carry on at once with the engine on the phone
      if (e === "network" && engine === "device" && canRunModel()) { autoStart.current = true; setNetFail(true); return; }
      setLerr(e);
    }] as const;
    // a change of engine mid-recitation: keep what was heard so far, the new engine goes on from there
    if (listener.current) { closeRef.current(true); seg.current.sid = -1; refreshRef.current(); }
    const l = engine === "device" ? new Listener(args[0], args[1], args[2]) : new QuranListener(args[0], args[1], args[2]);
    listener.current = l;
    if (autoStart.current) {
      autoStart.current = false;
      l.start();
    }
    return () => l.stop();
  }, [mode, engine]);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const closeRef = useRef(closeSegment);
  closeRef.current = closeSegment;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // keep the screen on while reciting
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      lock?.release().catch(() => {});
      stopAudio();
    };
  }, []);
  useEffect(() => {
    if (qpc) document.querySelector("[data-testid=recite] .qpc-cursor")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    else endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos]);

  // the engine is on the phone: load it into memory now, so it is ready when the reciter presses the microphone
  useEffect(() => {
    if (mode === "voice" && engine !== "device") loadModel(engine as ModelId).catch(() => {});
  }, [mode, engine]);

  const startListening = async () => {
    setLerr(null);
    setPaused(null);
    stopAudio();
    setListenAyah(-1);
    // the bell rings at the touch itself (a phone allows sound only then); the microphone opens once it has rung,
    // because opening the microphone turns the phone's sound down
    const rung = settings.sound ? bell() : Promise.resolve();
    if (engine !== "device" && modelState().status !== "ready") {
      setModelBusy(true);
      try {
        await loadModel(engine as ModelId);
      } catch {
        setModelBusy(false);
        if (canListen()) {
          // carry on with the phone's own recognition
          autoStart.current = true;
          setUseDevice(true);
          return;
        }
        setLerr("model");
        return;
      }
      setModelBusy(false);
    }
    await rung;
    const l = listener.current;
    if (l instanceof QuranListener) l.start(settings.sound ? 0.12 : 0);
    else l?.start();
  };
  const stopListening = () => {
    listener.current?.stop();
  };
  // when listening ends (the last words may arrive just after the button), fix the segment
  useEffect(() => {
    if (lstate === "off" && !seg.current.closed) {
      closeSegment(true);
      refresh();
    }
  }, [lstate, closeSegment, refresh]);

  // ---- help buttons ----
  const reveal = (count: "word" | "ayah") => {
    const sg = seg.current;
    if (!sg.closed) {
      // keep what was matched so far, skip the words already heard
      const r = compute(false);
      r.marks.forEach((m, k) => (committed.current[sg.from + k] = m));
      sg.from = r.pos;
      sg.tokStart = tokenize(sg.fin + " " + sg.mid).length;
    }
    let p = sg.from;
    if (p >= n) return;
    const ayah = W[p].ayah;
    do {
      committed.current[p] = W[p].keys.length ? { st: mode === "self" ? "ok" : "hint" } : { st: "auto" };
      p++;
    } while (count === "ayah" && p < n && W[p].ayah === ayah);
    while (p < n && !W[p].keys.length) committed.current[p++] = { st: "auto" };
    sg.from = p;
    refresh();
  };
  const toggleMistake = (k: number) => {
    if (mode !== "self" || k >= seg.current.from) return;
    const m = committed.current[k];
    if (!m || m.st === "auto") return;
    committed.current[k] = { st: m.st === "ok" ? "err" : "ok" };
    refresh();
  };
  const listenTo = (ayah: number) => {
    if (listenAyah >= 0) {
      stopAudio();
      setListenAyah(-1);
      return;
    }
    playAyat(settings.reciter, ayah, ayah, setListenAyah, () => toast(L("تعذّر تشغيل التلاوة — تحتاج إلى اتصال بالإنترنت", "Could not play — needs an internet connection")));
  };

  const total = W.filter((w) => w.keys.length).length;
  const revealed = view.filter((m) => m && m.st !== "auto").length;
  const errs = view.filter((m) => m && (m.st === "err" || m.st === "skip")).length;
  const listening = lstate !== "off";
  const curAyah = pos < n ? W[pos].ayah : a1;

  // a word, coloured by tajweed when that is on
  const offsets = useMemo(() => {
    const o: number[] = [];
    let at = 0;
    let ay = -1;
    W.forEach((w, k) => {
      if (w.ayah !== ay) {
        ay = w.ayah;
        at = 0;
      }
      o[k] = at;
      at += w.text.length + 1;
    });
    return o;
  }, [W]);
  const TWord = ({ k }: { k: number }) => {
    if (!settings.tajweed) return <>{W[k].text}</>;
    const lab = ayahTajweed(W[k].ayah, Q().ayat[W[k].ayah]);
    return (
      <>
        {pieces(W[k].text, offsets[k], lab).map((p, j) =>
          p.r ? (
            <span key={j} style={{ color: RULES[p.r].color }}>
              {p.t}
            </span>
          ) : (
            p.t
          ),
        )}
      </>
    );
  };

  /** how a word of the printed page looks during the recitation */
  const look = (a: number, k0: number, k1: number): WordLook => {
    if (a < a0 || a > a1) return { className: "w-faint" };
    const ks: number[] = [];
    for (let i = k0; i <= k1; i++) {
      const k = wIdx.get(`${a}:${i}`);
      if (k !== undefined) ks.push(k);
    }
    if (!ks.length) return { className: "w-faint" };
    const first = ks[0];
    const last = ks[ks.length - 1];
    const marks = ks.map((k) => view[k]);
    if (marks.some((m) => !m)) {
      if (variant === "follow" && last >= pos) return { className: ks.includes(pos) ? "bg-gold-100" : "qpc-grey" };
      if (settings.peek === "letter" && last >= pos && W[first].keys.length) return { hidden: true, overlay: firstLetter(W[first].text) + "…", cursor: ks.includes(pos) };
      if (settings.firstWord && W[first].first && last >= pos) return { className: "qpc-grey", cursor: ks.includes(pos) };
      return { hidden: true, cursor: ks.includes(pos) };
    }
    const bad = ks.find((k) => view[k]!.st === "err" || view[k]!.st === "skip");
    const k = bad ?? last;
    const m = view[k]!;
    const cls = m.st === "err" ? "w-err" : m.st === "skip" ? "w-skip w-err" : marks.some((x) => x!.st === "hint") ? "w-hint" : "w-ok";
    return { className: `${cls} w-new`, onClick: () => (m.st === "err" || m.st === "skip" ? setLastErr(k) : toggleMistake(k)) };
  };

  // ---- render ----
  const blocks: { ayah: number; ws: number[] }[] = [];
  W.forEach((w, k) => {
    if (!blocks.length || blocks[blocks.length - 1].ayah !== w.ayah) blocks.push({ ayah: w.ayah, ws: [] });
    blocks[blocks.length - 1].ws.push(k);
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <div ref={top}>
      <TopBar
        title={page ? L(`تسميع الصفحة ${ar(page)}`, `Recite page ${page}`) : variant === "test" ? L("اختبرني", "Test me") : L(`تسميع سورة ${suraName(sura)}`, `Recite ${suraName(sura)}`)}
        sub={page ? `${pageLabel(page)} · ${mode === "voice" ? L("بالصوت", "voice") : L("ذاتي", "self")}` : variant === "test" && seriesActive() ? seriesActive() : `${L("الآيات", "Ayat")} ${ar(from)}–${ar(ayahNo(a1))} · ${mode === "voice" ? L("بالصوت", "voice") : L("ذاتي", "self")}`}
        onBack={() => (revealed && !done ? setConfirmExit(true) : back("#/"))}
        right={
          <div className="flex items-center gap-1.5">
          {mode === "voice" && variant !== "test" && (
            <button
              onClick={() => setVariant(variant === "follow" ? "hide" : "follow")}
              className={`grid size-9 place-items-center rounded-full ring-1 ${variant === "follow" ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-600 ring-stone-200"}`}
              aria-label={variant === "follow" ? L("إخفاء الآيات", "Hide the ayat") : L("إظهار الآيات", "Show the ayat")}
              title={variant === "follow" ? L("إخفاء الآيات", "Hide the ayat") : L("إظهار الآيات", "Show the ayat")}
              data-testid="toggle-show"
            >
              <Icon name="eye" className="size-5" />
            </button>
          )}
          <div className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-bold ring-1 ring-stone-200">
            <span className="text-brand-700">{ar(revealed)}</span>
            <span className="text-stone-400">/</span>
            <span className="text-stone-500">{ar(total)}</span>
            {errs > 0 && <span className="ms-1 rounded-full bg-rose-100 px-2 text-rose-600">{ar(errs)} ✗</span>}
          </div>
          </div>
        }
      />
      <div className="h-1.5 bg-stone-200">
        <div className="h-full bg-brand-600 transition-all" style={{ width: `${(revealed / Math.max(1, total)) * 100}%` }} />
      </div>
      </div>

      {qpc && (
        <div className="flex-1 space-y-3 px-2 pt-2" style={{ paddingBottom: (ctrl.current?.offsetHeight ?? 220) + 12 }}>
          <div key={shake} className={`space-y-3 ${shake ? "shake" : ""}`} data-testid="recite">
            {mPages.map((pg) => (
              <article key={pg} className="recite-plain page-plain qpc-ink rounded-2xl px-1 py-1 ring-1 ring-stone-200" style={{ height: pageH }} data-page={pg}>
                <MushafPage tajweed={settings.tajweed} page={pg} lines word={look} mark={(a) => ({ className: a < a0 || a > a1 ? "w-faint" : "" })} />
              </article>
            ))}
          </div>
        </div>
      )}
      <div className={`flex-1 px-3 pt-3 pb-64 ${qpc ? "hidden" : ""}`}>
        <article key={shake} className={`mushaf min-h-[40vh] px-4 py-3 ${shake ? "shake" : ""}`} data-testid={qpc ? undefined : "recite"}>
          <p className="quran text-stone-900">
            {blocks.map((b) => {
              const head = ayahNo(b.ayah) === 1 && (variant !== "test" || b.ayah === a0);
              const shown = b.ws.filter((k) => view[k]);
              const complete = shown.length === b.ws.length;
              return (
                <span key={b.ayah}>
                  {head && <SuraHead sura={suraOf(b.ayah)} />}
                  {b.ws.map((k) => {
                    const m = view[k];
                    if (!m) {
                      if (variant === "follow" && k >= pos)
                        return (
                          <span key={k} className={k === pos ? "rounded-md bg-gold-100 text-stone-500" : "text-stone-400"}>
                            <TWord k={k} />{" "}
                          </span>
                        );
                      if (settings.peek === "letter" && k >= pos && W[k].keys.length)
                        return (
                          <span key={k} className="text-stone-300" data-peek>
                            {firstLetter(W[k].text)}…{" "}
                          </span>
                        );
                      if (settings.firstWord && W[k].first && k >= pos)
                        return (
                          <span key={k} className="text-stone-300">
                            {W[k].text}{" "}
                          </span>
                        );
                      return null;
                    }
                    const cls = m.st === "err" ? "w-err" : m.st === "skip" ? "w-skip w-err" : m.st === "hint" ? "w-hint" : "w-ok";
                    return (
                      <span key={k} className={`${cls} w-new`} onClick={() => (m.st === "err" || m.st === "skip" ? setLastErr(k) : toggleMistake(k))} data-st={m.st}>
                        {m.st === "ok" || m.st === "auto" ? <TWord k={k} /> : W[k].text}{" "}
                      </span>
                    );
                  })}
                  {complete && (
                    <span className="ayah-mark">
                      {"\u06DD" + arQ(ayahNo(b.ayah))}{" "}
                    </span>
                  )}
                </span>
              );
            })}
            {pos < n && <span className="inline-block h-8 w-1 translate-y-2 animate-pulse rounded bg-gold-500 align-middle" />}
          </p>
          {revealed === given && (
            <p className="py-6 text-center text-sm text-stone-500">
              {mode === "voice"
                ? variant === "test"
                  ? L("أكمل القراءة من حيث تنتهي الكلمات الظاهرة. اضغط الميكروفون وابدأ.", "Go on from where the shown words end. Tap the microphone and start.")
                  : variant === "follow"
                    ? L("اقرأ من المصحف والتطبيق يتابعك كلمة كلمة وينبّهك عند الخطأ.", "Read from the mushaf; the app follows word by word and tells you of mistakes.")
                    : L(
                        "اضغط زر الميكروفون وابدأ القراءة غيباً من " + (page ? `أول الصفحة (سورة ${suraName(sura)} الآية ${ar(from)})` : "الآية " + ar(from)) + " — ستظهر الآيات كلما قرأت.",
                        "Tap the microphone and recite from memory from " + (page ? `the top of the page (${suraName(sura)}, ayah ${from})` : `ayah ${from}`) + " — the ayat appear as you recite.",
                      )
                : L("تذكّر الكلمة التالية ثم اضغط «الكلمة التالية» لتتحقق منها. اضغط على أي كلمة ظهرت لتعلّمها خطأً.", "Recall the next word, then tap «Next word» to check it. Tap any shown word to mark it as a mistake.")}
            </p>
          )}
          <div ref={endRef} />
        </article>
      </div>

      {/* bottom controls */}
      <div ref={ctrl} className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg rounded-t-3xl bg-white/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),14px)] shadow-[0_-8px_30px_-12px_rgba(0,0,0,.25)] backdrop-blur">
        {qpc && revealed === given && !lerr && (
          <p className="mb-2 text-center text-xs text-stone-500" data-testid="qpc-tip">
            {mode === "voice"
              ? variant === "follow"
                ? L("اقرأ من المصحف والتطبيق يتابعك كلمة كلمة.", "Read from the mushaf; the app follows word by word.")
                : variant === "test"
                  ? L("أكمل من حيث تنتهي الكلمات الظاهرة.", "Go on from where the shown words end.")
                  : L(`اضغط الميكروفون واقرأ غيباً من سورة ${suraName(sura)} الآية ${ar(from)} — تظهر الكلمات في مكانها كلما قرأت.`, `Tap the microphone and recite ${suraName(sura)} from ayah ${from} — the words appear in place as you recite.`)
              : L("تذكّر الكلمة التالية ثم اضغط «الكلمة التالية» لتظهر في مكانها.", "Recall the next word, then tap «Next word» to show it in place.")}
          </p>
        )}
        {lastErr !== null && view[lastErr] && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-rose-50 p-3 ring-1 ring-rose-200" data-testid="correction">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-rose-600">
                {view[lastErr]!.st === "skip" ? L("تركتَ كلمة", "Word left out") : L("خطأ", "Mistake")} — {L("الآية", "ayah")} {ar(ayahNo(W[lastErr].ayah))}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="quran !text-[24px] !leading-normal text-rose-700">{W[lastErr].text}</span>
                {view[lastErr]!.said && <span className="text-sm text-stone-500 line-through">{L("سمعتُ:", "Heard:")} {view[lastErr]!.said}</span>}
              </div>
            </div>
            <button onClick={() => listenTo(W[lastErr].ayah)} className="grid size-10 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-rose-200" aria-label={L("استمع للآية", "Listen to the ayah")}>
              <Icon name={listenAyah >= 0 ? "stop" : "play"} className="size-5" />
            </button>
            <button onClick={() => setLastErr(null)} className="grid size-8 place-items-center rounded-full text-stone-400" aria-label={L("إغلاق", "Close")}>
              <Icon name="close" className="size-4" />
            </button>
          </div>
        )}
        {mode === "voice" && lerr && (
          <div className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            {lerr === "denied" && L("لم يُسمح باستخدام الميكروفون. اسمح للتطبيق باستخدامه من إعدادات المتصفح ثم أعد المحاولة.", "The microphone was not allowed. Allow it in the browser settings, then try again.")}
            {lerr === "network" && L("التعرّف على الصوت يحتاج اتصالاً بالإنترنت. تحقّق من الاتصال ثم أعد المحاولة، أو استخدم التسميع الذاتي.", "Listening needs an internet connection. Check it and try again, or recite by yourself.")}
            {lerr === "unsupported" && L("هذا المتصفح لا يدعم التعرّف على الصوت. استخدم Safari على الآيفون أو Chrome على الأندرويد.", "This browser cannot listen. Use Safari on iPhone or Chrome on Android.")}
            {lerr === "other" && L("حدث خطأ في الاستماع. اضغط الميكروفون مرة أخرى.", "Listening failed. Tap the microphone again.")}
            {lerr === "model" && L("تعذّر تحميل محرّك الاستماع. تحقّق من الاتصال بالإنترنت (يُحمَّل مرة واحدة فقط).", "Could not load the listening engine. Check the internet (it loads only once).")}
          </div>
        )}
        {mode === "voice" && lost && !lerr && <div className="mb-3 rounded-2xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">{L("لم أستطع متابعة قراءتك هنا. أعد القراءة من بداية الآية، أو استعن بزر «كلمة».", "I lost your place here. Start the ayah again, or use «Word».")}</div>}
        {modelBusy && (
          <div className="mb-3 rounded-2xl bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-200" data-testid="model-loading">
            <div className="mb-1 font-bold">{modelDownloaded(engine as ModelId) ? L("تجهيز الاستماع… لحظات", "Preparing listening…") : L("تجهيز الاستماع لأول مرة…", "Preparing listening for the first time…")}</div>
            <div className="h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${ms.total ? Math.round((ms.loaded / ms.total) * 100) : 5}%` }} />
            </div>
            {ms.total > 0 && !modelDownloaded(engine as ModelId) && <div className="mt-1 text-xs text-brand-700">{L(`${ar(Math.round(ms.loaded / 1048576))} من ${ar(Math.round(ms.total / 1048576))} م.ب`, `${Math.round(ms.loaded / 1048576)} of ${Math.round(ms.total / 1048576)} MB`)}</div>}
          </div>
        )}
        {mode === "voice" && listening && heard && (
          <div className="mb-2 truncate text-center text-xs text-stone-400" data-testid="heard">
            {L("أسمع:", "Hearing:")} {heard}
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => reveal("word")} className="btn-soft h-14 flex-1 flex-col !gap-0 !px-2 text-xs" disabled={pos >= n} data-testid="hint-word">
            <Icon name={mode === "self" ? "eye" : "bulb"} className="size-5 text-gold-500" />
            {mode === "self" ? L("الكلمة التالية", "Next word") : L("كلمة", "Word")}
          </button>
          {mode === "voice" ? (
            <button
              onClick={() => (listening ? stopListening() : startListening())}
              className={`grid size-20 shrink-0 place-items-center rounded-full text-white shadow-lg transition ${listening ? "mic-on bg-brand-600" : "bg-brand-800"}`}
              aria-label={listening ? L("إيقاف الاستماع", "Stop listening") : L("ابدأ القراءة", "Start reciting")}
              data-testid="mic"
            >
              <Icon name={listening ? "stop" : "mic"} className="size-9" />
            </button>
          ) : (
            <button onClick={() => reveal("word")} className="grid size-20 shrink-0 place-items-center rounded-full bg-brand-800 text-white shadow-lg" aria-label={L("الكلمة التالية", "Next word")} data-testid="next-word">
              <Icon name="back" className="size-9 rotate-180" />
            </button>
          )}
          <button onClick={() => reveal("ayah")} className="btn-soft h-14 flex-1 flex-col !gap-0 !px-2 text-xs" disabled={pos >= n} data-testid="hint-ayah">
            <Icon name="book" className="size-5 text-brand-600" />
            {mode === "self" ? L("الآية كاملة", "Whole ayah") : L("أظهر الآية", "Show ayah")}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-center gap-4 text-xs text-stone-500">
          <span>
            {L("الآية الحالية:", "Current ayah:")} {ar(ayahNo(curAyah))}
          </span>

          {revealed > 0 && !done && (
            <button className="font-bold text-brand-700 underline" onClick={() => finish(view.map((m, k) => m ?? (W[k].keys.length ? null : { st: "auto" })))}>
              {L("إنهاء الآن", "Finish now")}
            </button>
          )}
        </div>
      </div>

      <Sheet open={paused !== null} onClose={() => setPaused(null)} title={L("انتبه — هنا خطأ", "Careful — a mistake here")}>
        {paused !== null && (
          <div className="space-y-4 text-center">
            <p className="text-sm text-stone-500">
              {view[paused]?.st === "skip" ? L("تركتَ هذه الكلمة", "You left out this word") : L("الصواب", "The right word")} {L("في الآية", "in ayah")} {ar(ayahNo(W[paused].ayah))}:
            </p>
            <p className="quran !text-center !text-[34px] text-rose-700">{W[paused].text}</p>
            {view[paused]?.said && <p className="text-sm text-stone-500">{L("سمعتُ:", "Heard:")} «{view[paused]!.said}»</p>}
            <div className="grid grid-cols-2 gap-3">
              <button className="btn-soft" onClick={() => listenTo(W[paused].ayah)}>
                <Icon name={listenAyah >= 0 ? "stop" : "play"} className="size-5 text-brand-700" />
                {L("استمع للآية", "Listen to the ayah")}
              </button>
              <button className="btn-primary" onClick={startListening} data-testid="continue">
                <Icon name="mic" className="size-5" />
                {L("تابع القراءة", "Continue")}
              </button>
            </div>
          </div>
        )}
      </Sheet>
      <Sheet open={confirmExit} onClose={() => setConfirmExit(false)} title={L("الخروج من التسميع؟", "Leave the recitation?")}>
        <p className="mb-4 text-center text-sm text-stone-500">{L("يمكنك إنهاء التسميع وحفظ النتيجة، أو الخروج دون حفظ.", "You can finish and save the result, or leave without saving.")}</p>
        <div className="grid grid-cols-2 gap-3">
          <button
            className="btn-primary"
            onClick={() => {
              setConfirmExit(false);
              finish(view.map((m, k) => m ?? (W[k].keys.length ? null : { st: "auto" })));
            }}
          >
            {L("إنهاء وحفظ", "Finish and save")}
          </button>
          <button className="btn-soft" onClick={() => back("#/")}>
            {L("خروج دون حفظ", "Leave without saving")}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

// ---------------- result ----------------
export function ResultPage({ id }: { id: string }) {
  const sess = useStore((s) => s.sessions.find((x) => x.id === id));
  const rec = useStore((s) => (sess ? s.hifz[sess.sura] : undefined));
  const allPages = useStore((s) => s.pages);
  if (!sess) return <Empty icon="list" text={L("لم يُعثر على هذه النتيجة.", "Result not found.")} />;
  const pct = sess.total ? Math.round((sess.ok / sess.total) * 100) : 0;
  const grade = pct >= 95 ? L("ممتاز، بارك الله فيك", "Excellent — may Allah bless you") : pct >= 85 ? L("جيد جداً", "Very good") : pct >= 70 ? L("جيد — راجع مواضع الخطأ", "Good — review the mistakes") : L("تحتاج إلى مراجعة", "Needs review");
  const byAyah = new Map<number, Mistake[]>();
  sess.mistakes.forEach((m) => byAyah.set(m.ayah, [...(byAyah.get(m.ayah) || []), m]));
  const errAyat = [...byAyah.keys()].filter((a) => byAyah.get(a)!.some((m) => m.st !== "hint"));
  const sura = sess.sura;
  const fromNo = ayahNo(sess.from);
  const toNo = ayahNo(sess.to);
  const days = rec ? Math.max(1, Math.round((rec.due - Date.now()) / 86400000)) : 1;
  const sessPages = Object.keys(sess.pages ?? {}).map(Number);
  const pageRec = sessPages.length === 1 ? allPages[sessPages[0]] : undefined;
  const nextDue = sess.variant !== "test" && sess.variant !== "follow" ? (reviewQueue().find((p) => !sessPages.includes(p)) ?? null) : null;
  const nextDays = pageRec ? Math.max(1, Math.round((pageRec.due - startOfDay()) / 86400000)) : days;
  return (
    <div className="pb-28">
      <TopBar title={L("نتيجة التسميع", "Result")} sub={`${suraTitle(sura)} · ${L("الآيات", "ayat")} ${ar(fromNo)}–${ar(toNo)}`} onBack={() => go("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg overflow-hidden rounded-3xl p-5 text-white shadow-lg">
          <div className="flex items-center gap-4">
            <span className="text-gold-300">
              <Ring pct={pct / 100} size={96} stroke={9}>
                <span className="text-2xl font-bold text-white" data-testid="pct">
                  {ar(pct)}{PCT}
                </span>
              </Ring>
            </span>
            <div>
              <div className="text-xl font-bold">{grade}</div>
              <div className="mt-1 text-sm text-white/75">
                {L("المدة", "Time")} {fmtMins(sess.secs)} · {sess.mode === "voice" ? L("تسميع بالصوت", "by voice") : L("تسميع ذاتي", "by yourself")}
              </div>
              {sess.variant !== "follow" && (
                <div className="mt-1 text-xs text-gold-100/90">
                  {L(
                    `مراجعة ${pageRec ? "الصفحة" : "السورة"} بعد ${ar(nextDays)} ${nextDays === 1 ? "يوم" : nextDays === 2 ? "يومين" : nextDays <= 10 ? "أيام" : "يوماً"}`,
                    `Review this ${pageRec ? "page" : "sura"} in ${nextDays} day${nextDays === 1 ? "" : "s"}`,
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {(
              [
                [L("صحيح", "Right"), sess.ok, "text-emerald-300"],
                [L("خطأ", "Wrong"), sess.err, "text-rose-300"],
                [L("متروك", "Left out"), sess.skip, "text-orange-300"],
                [L("تلميح", "Hints"), sess.hint, "text-sky-300"],
              ] as const
            ).map(([l, v, c]) => (
              <div key={l} className="rounded-2xl bg-white/10 py-2">
                <div className={`text-xl font-bold ${c}`}>{ar(v)}</div>
                <div className="text-[11px] text-white/70">{l}</div>
              </div>
            ))}
          </div>
        </div>

        <RecordingPlayer id={sess.id} />
        <SendToSheikh sess={sess} />
        {sess.mode === "voice" && (
          <p className="px-1 text-[11px] leading-5 text-stone-400">
            {L("النتيجة عن الكلمات وترتيبها؛ الحركات وأحكام التجويد يحكم عليها الشيخ.", "The score is about words and their order; vowels and tajweed are for a teacher to judge.")}
          </p>
        )}
        {byAyah.size > 0 ? (
          <div className="space-y-3">
            <h2 className="font-bold text-brand-900">{L("مواضع تحتاج انتباهك", "Places to work on")}</h2>
            {[...byAyah.entries()].map(([a, ms]) => (
              <div key={a} className="card p-4">
                <div className="mb-1 text-xs font-bold text-stone-500">{L("الآية", "Ayah")} {ar(ayahNo(a))}</div>
                <p className="quran !text-[21px] !text-start">
                  {ayahWords(a).map((w, i) => {
                    const m = ms.find((x) => x.i === i);
                    return (
                      <span key={i} className={m ? (m.st === "hint" ? "w-hint" : m.st === "skip" ? "w-skip" : "w-err") : ""}>
                        {w}{" "}
                      </span>
                    );
                  })}
                </p>
                {ms.some((m) => m.said) && (
                  <div className="mt-1 text-xs text-stone-500">
                    {ms
                      .filter((m) => m.said)
                      .map((m) => L(`قلتَ «${m.said}» بدل «${ayahWords(a)[m.i]}»`, `you said «${m.said}» for «${ayahWords(a)[m.i]}»`))
                      .join(" · ")}
                  </div>
                )}
              </div>
            ))}
            <div className="flex flex-wrap gap-3 text-xs text-stone-500">
              <span className="w-err">{L("خطأ", "mistake")}</span>
              <span className="w-skip">{L("كلمة متروكة", "left out")}</span>
              <span className="w-hint">{L("بتلميح", "with a hint")}</span>
            </div>
          </div>
        ) : (
          <div className="card p-5 text-center font-bold text-brand-700">{L("لا أخطاء — تسميع متقن ✨", "No mistakes — flawless ✨")}</div>
        )}

        <div className="grid gap-3">
          {nextDue !== null && (
            <button className="btn-gold" onClick={() => go(`#/rp/${nextDue}/${sess.mode}`)} data-testid="next-review">
              <Icon name="next" className="size-5 rotate-180" />
              {L("الصفحة التالية في مراجعة اليوم", "Next page of today's review")} ({ar(nextDue)})
            </button>
          )}
          {errAyat.length > 0 && (
            <button className="btn-gold" onClick={() => go(`#/recite/${sura}/${ayahNo(errAyat[0])}/${ayahNo(errAyat[errAyat.length - 1])}/${sess.mode}`)}>
              <Icon name="repeat" className="size-5" />
              {L("أعد تسميع مواضع الخطأ", "Recite the mistakes again")} ({L("الآيات", "ayat")} {ar(ayahNo(errAyat[0]))}–{ar(ayahNo(errAyat[errAyat.length - 1]))})
            </button>
          )}
          <button className="btn-primary" onClick={() => go(`#/recite/${sura}/${fromNo}/${toNo}/${sess.mode}`)}>
            <Icon name="mic" className="size-5" />
            {L("أعد التسميع كاملاً", "Recite it all again")}
          </button>
          <button className="btn-soft" onClick={() => go(`#/read/${pageOf(sess.from)}/${sess.from}`)}>
            <Icon name="book" className="size-5" />
            {L("راجع الآيات في المصحف", "See the ayat in the mushaf")}
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-soft" onClick={() => go("#/history")} data-testid="go-history">
              <Icon name="clock" className="size-5 text-brand-700" />
              {L("سجل التسميع", "All recitations")}
            </button>
            <button
              className="btn-soft !text-rose-600"
              data-testid="delete-session"
              onClick={() => {
                if (!confirm(L("حذف هذا التسميع وتسجيله من السجل؟", "Delete this recitation and its recording?"))) return;
                deleteSessions([sess.id]);
                deleteRecordings([sess.id]);
                toast(L("حُذف التسميع", "Recitation deleted"));
                go("#/history");
              }}
            >
              <Icon name="trash" className="size-5" />
              {L("حذف التسميع", "Delete")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecordingPlayer({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    getRecording(id).then((b) => {
      if (b) setUrl((u = URL.createObjectURL(b)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  if (!url) return null;
  return (
    <div className="card p-4" data-testid="recording">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-bold text-brand-900">{L("استمع إلى تسميعك", "Listen to your recitation")}</span>
        <a href={url} download={`tasmee-${id}.wav`} className="text-sm font-bold text-brand-700">
          {L("حفظ الملف", "Save the file")}
        </a>
      </div>
      <audio src={url} controls className="w-full" />
    </div>
  );
}

/** first letter of a word with its marks (a hint for hidden words) */
function firstLetter(w: string) {
  let i = 1;
  while (i < w.length && /\p{Mn}/u.test(w[i])) i++;
  return w.slice(0, i);
}

function SuraHead({ sura }: { sura: number }) {
  return (
    <span className="mb-1 block">
      <span className="sura-head block px-8 py-2 text-center text-white">
        <span className="quran block !text-[22px] !leading-snug !text-center">سورة {suraNameAr(sura)}</span>
      </span>
      {hasBasmalaHeader(sura) && <span className="quran mt-1 block !text-center !leading-normal text-brand-900/70">{Q().ayat[0]}</span>}
    </span>
  );
}

/** send the recording of this recitation to the sheikh (school account) */
function SendToSheikh({ sess }: { sess: Session }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [has, setHas] = useState(false);
  useEffect(() => {
    getRecording(sess.id).then((b) => setHas(!!b));
  }, [sess.id]);
  if (!has || (me && !me.student)) return null;
  return (
    <>
      <button className="btn-soft w-full" onClick={() => (getMe() ? setOpen(true) : go("#/school"))} data-testid="send-sheikh">
        <Icon name="share" className="size-5 text-brand-700" />
        {L("أرسل التسميع إلى شيخي", "Send to my teacher")}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={L("إرسال إلى الشيخ", "Send to the teacher")}>
        <p className="mb-3 text-sm text-stone-500">{L("يصل التسجيل مع الأخطاء التي اكتشفها التطبيق، فيسمعه شيخك ويعلّم على أخطاء الحفظ والتجويد.", "The recording goes with the mistakes the app found; your teacher listens and marks memorization and tajweed mistakes.")}</p>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={L("ملاحظة لشيخك (اختياري)", "A note to your teacher (optional)")} className="mb-3 w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
        <button
          className="btn-primary w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const b = await getRecording(sess.id);
              if (!b) throw new Error(L("لم يُعثر على التسجيل", "Recording not found"));
              await sendFromSession(sess, b, note);
              toast(L("أُرسل التسميع إلى شيخك", "Sent to your teacher"));
              setOpen(false);
            } catch (e) {
              toast((e as Error).message);
            }
            setBusy(false);
          }}
        >
          {busy ? L("جارٍ الإرسال…", "Sending…") : L("أرسل", "Send")}
        </button>
      </Sheet>
    </>
  );
}
