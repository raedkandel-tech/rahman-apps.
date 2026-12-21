import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { t } from "./i18n";
import { bestMatch, canListen, ipaOf, listen, listenErrorText, sfx, speak, stopListening, words } from "./speech";
import { setState, useStore } from "./store";

export function go(hash: string) {
  location.hash = hash;
}

export function SpeakBtn({ text, size = "md", slow = true }: { text: string; size?: "sm" | "md" | "lg"; slow?: boolean }) {
  const [on, setOn] = useState(false);
  const cls = size === "lg" ? "h-16 w-16 text-3xl" : size === "sm" ? "h-9 w-9 text-base" : "h-12 w-12 text-xl";
  return (
    <span className="inline-flex gap-2">
      <button
        type="button"
        aria-label={t("استمع", "Listen")}
        data-speak={text}
        className={`${cls} grid place-items-center rounded-2xl bg-brand-600 text-white shadow-[0_3px_0_var(--color-brand-900)] active:translate-y-[2px] ${on ? "opacity-70" : ""}`}
        onClick={() => {
          setOn(true);
          speak(text, { onEnd: () => setOn(false) });
        }}
      >
        🔊
      </button>
      {slow && (
        <button
          type="button"
          aria-label={t("استمع ببطء", "Listen slowly")}
          className={`${size === "lg" ? "h-16 w-12 text-2xl" : size === "sm" ? "h-9 w-8 text-sm" : "h-12 w-10 text-lg"} grid place-items-center rounded-2xl bg-brand-100 active:translate-y-[2px]`}
          onClick={() => speak(text, { slow: true })}
        >
          🐢
        </button>
      )}
    </span>
  );
}

/** American / British switch. Changing it changes every recording in the app. */
export function AccentSwitch({ text }: { text?: string }) {
  const s = useStore();
  const a = s.settings.accent;
  const set = (accent: "us" | "uk") => {
    setState((x) => ({ ...x, settings: { ...x.settings, accent } }));
    if (text) speak(text, { accent });
  };
  return (
    <div className="inline-flex rounded-xl bg-stone-100 p-1 text-xs font-bold" dir="ltr">
      {(["us", "uk"] as const).map((k) => (
        <button key={k} type="button" onClick={() => set(k)} className={`rounded-lg px-2.5 py-1 ${a === k ? "bg-white text-brand-700 shadow" : "text-stone-500"}`}>
          {k === "us" ? "🇺🇸 US" : "🇬🇧 UK"}
        </button>
      ))}
    </div>
  );
}

/** American phonetic spelling (IPA) of a word or sentence. */
export function Ipa({ text, className = "" }: { text: string; className?: string }) {
  const s = useStore();
  if (!s.settings.ipa) return null;
  const ipa = ipaOf(text);
  if (!ipa || ipa === "//") return null;
  return (
    <div className={`ipa ${className}`} dir="ltr" title={t("الكتابة الصوتية بالنطق الأمريكي", "American IPA")}>
      <span className="me-1 rounded bg-sky-100 px-1 text-[10px] font-bold text-sky-700">IPA</span>
      {ipa}
    </div>
  );
}

/** Says the target sentence back and shows which words were recognised. */
export function RepeatMic({ target, onScore, passAt = 0.7 }: { target: string; onScore?: (score: number) => void; passAt?: number }) {
  const [state, setState] = useState<"idle" | "on" | "done">("idle");
  const [res, setRes] = useState<{ score: number; hit: boolean[]; text: string } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setState("idle");
    setRes(null);
    setErr("");
    return () => stopListening();
  }, [target]);
  if (!canListen()) return null;
  const tokens = target.split(" ");
  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        className={`grid h-16 w-16 place-items-center rounded-full text-3xl text-white ${state === "on" ? "listening bg-rose-500" : "bg-rose-400"}`}
        onClick={async () => {
          if (state === "on") return stopListening();
          setErr("");
          setState("on");
          const r = await listen();
          if (r.error) {
            setErr(listenErrorText(r.error));
            setState("idle");
            return;
          }
          const m = bestMatch(target, r.texts);
          setRes(m);
          setState("done");
          sfx(m.score >= passAt ? "ok" : "bad");
          onScore?.(m.score);
        }}
        aria-label={t("سجّل صوتك", "Record your voice")}
      >
        🎤
      </button>
      <div className="text-sm text-stone-500">{state === "on" ? t("أستمع إليك… تكلّم الآن", "Listening… speak now") : t("اضغط وكرّر الجملة بصوتك", "Tap and repeat it aloud")}</div>
      {err && <div className="rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-800">{err}</div>}
      {res && (
        <div className="w-full rounded-2xl bg-stone-50 p-3 text-center rise">
          <div className="en text-center text-lg leading-8">
            {(() => {
              // colour each word of the target: green if heard
              let wi = 0;
              return tokens.map((t, i) => {
                const n = words(t).length;
                const ok = res.hit.slice(wi, wi + n).every(Boolean);
                wi += n;
                return (
                  <span key={i} className={ok ? "text-emerald-600" : "text-rose-500 underline decoration-dotted"}>
                    {t}{" "}
                  </span>
                );
              });
            })()}
          </div>
          <div className="mt-1 text-sm font-bold">
            {res.score >= 0.9 ? t("ممتاز! نطق رائع 🌟", "Excellent pronunciation! 🌟") : res.score >= passAt ? t("جيد جداً 👍", "Very good 👍") : t("حاول مرة أخرى 💪", "Try again 💪")} — {Math.round(res.score * 100)}%
          </div>
          <div className="en mt-1 text-center text-xs text-stone-400">{t("سمعتُ", "I heard")}: “{res.text}”</div>
        </div>
      )}
    </div>
  );
}

export function Bar({ value, color = "var(--color-brand-600)" }: { value: number; color?: string }) {
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-stone-200">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.round(Math.min(1, value) * 100)}%`, background: color }} />
    </div>
  );
}

export function Stars({ n, size = "text-xl" }: { n: number; size?: string }) {
  return (
    <span className={`${size} tracking-tighter`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? "" : "opacity-20 grayscale"}>
          ⭐
        </span>
      ))}
    </span>
  );
}

export function TopBar({ progress, onClose, right }: { progress: number; onClose: () => void; right?: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex items-center gap-3 bg-[var(--page-bg)]/95 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur">
      <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-2xl text-stone-400" onClick={onClose} aria-label={t("إغلاق", "Close")}>
        ✕
      </button>
      <Bar value={progress} />
      {right}
    </div>
  );
}

export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const W = (c.width = innerWidth * devicePixelRatio);
    const H = (c.height = innerHeight * devicePixelRatio);
    const colors = ["#14b8a6", "#f59e0b", "#ef4444", "#6366f1", "#22c55e", "#ec4899"];
    const parts = Array.from({ length: 140 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3,
      y: H * 0.35,
      vx: (Math.random() - 0.5) * 22 * devicePixelRatio,
      vy: (-Math.random() * 22 - 8) * devicePixelRatio,
      r: (4 + Math.random() * 6) * devicePixelRatio,
      c: colors[(Math.random() * colors.length) | 0],
      a: Math.random() * 6,
    }));
    let raf = 0,
      t = 0;
    const tick = () => {
      g.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += 0.6 * devicePixelRatio;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.a += 0.2;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.a);
        g.fillStyle = p.c;
        g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        g.restore();
      }
      if (++t < 180) raf = requestAnimationFrame(tick);
      else g.clearRect(0, 0, W, H);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
}

/** Bottom feedback sheet after answering a question. */
export function Feedback({ ok, answer, sub, onNext }: { ok: boolean; answer?: string; sub?: string; onNext: () => void }) {
  return (
    <div className={`fixed inset-x-0 bottom-0 z-20 rise ${ok ? "bg-emerald-100" : "bg-rose-100"} px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4`}>
      <div className="mx-auto max-w-xl">
        <div className={`text-lg font-bold ${ok ? "text-emerald-800" : "text-rose-800"}`}>{ok ? pick(t("ar", "en") === "ar" ? PRAISE : PRAISE_EN) : t("الإجابة الصحيحة:", "Correct answer:")}</div>
        {!ok && answer && (
          <div className="mt-1 flex items-center gap-2">
            <div className="en flex-1 font-medium text-rose-900">{answer}</div>
            {/[a-z]/i.test(answer) && <SpeakBtn text={answer} size="sm" slow={false} />}
          </div>
        )}
        {sub && <div className="mt-1 text-sm text-stone-600">{sub}</div>}
        <button type="button" className={`btn mt-3 w-full text-white ${ok ? "bg-emerald-600 shadow-[0_4px_0_#065f46]" : "bg-rose-500 shadow-[0_4px_0_#9f1239]"}`} onClick={onNext} autoFocus>
          {t("متابعة", "Continue")}
        </button>
      </div>
    </div>
  );
}
const PRAISE_EN = ["Well done! 🎉", "Excellent! 🌟", "Great! 👏", "Correct! ✨", "Amazing! 💚", "Nice one! 👍"];
const PRAISE = ["أحسنت! 🎉", "ممتاز! 🌟", "رائع! 👏", "صحيح! ✨", "ما شاء الله! 💚", "إجابة موفّقة! 👍"];
export const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/* ------------------------------------------------------------------ */
/* Share an image (exercise card, result, certificate)                 */
/* ------------------------------------------------------------------ */
type ShareReq = { title: string; file: string; make: () => Promise<Blob> };
let shareReq: ShareReq | null = null;
const shareSubs = new Set<() => void>();
/** Opens the sheet that draws an image and lets the learner share or save it. */
export function openShare(r: ShareReq) {
  shareReq = r;
  shareSubs.forEach((f) => f());
}
const closeShare = () => openShare(null as unknown as ShareReq);

export function ShareHost() {
  const req = useSyncExternalStore(
    (cb) => {
      shareSubs.add(cb);
      return () => shareSubs.delete(cb);
    },
    () => shareReq,
  );
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    // leaving the screen closes the sheet
    addEventListener("hashchange", closeShare);
    return () => removeEventListener("hashchange", closeShare);
  }, []);
  useEffect(() => {
    setImg(null);
    setErr("");
    setMsg("");
    if (!req) return;
    let url = "";
    let off = false;
    req
      .make()
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (!off) setImg({ blob, url });
      })
      .catch(() => !off && setErr(t("تعذّر تجهيز الصورة.", "Couldn't create the image.")));
    return () => {
      off = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [req]);
  if (!req) return null;
  return (
    <div className="no-print fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center" onClick={closeShare}>
      <div className="rise max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))] sm:rounded-[28px]" onClick={(e) => e.stopPropagation()} data-share-sheet>
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-stone-200" />
        <div className="mb-3 flex items-center justify-between">
          <div className="font-bold">📤 {req.title}</div>
          <button type="button" className="grid h-9 w-9 place-items-center rounded-full bg-stone-100 text-stone-500" onClick={closeShare} aria-label={t("إغلاق", "Close")}>
            ✕
          </button>
        </div>
        <div className="grid min-h-48 place-items-center overflow-hidden rounded-2xl bg-stone-100">
          {img ? <img src={img.url} alt="" className="max-h-[52dvh] w-auto rounded-xl shadow" data-share-img /> : err ? <div className="p-6 text-rose-600">{err}</div> : <div className="animate-pulse p-10 text-stone-400">{t("جارٍ تجهيز الصورة…", "Creating the image…")}</div>}
        </div>
        <p className="mt-3 text-center text-xs text-stone-500">{t("انشرها على واتساب وفيسبوك وإنستغرام وتيليغرام، أو احفظها في الصور.", "Post it on WhatsApp, Facebook, Instagram or Telegram, or save it to your photos.")}</p>
        {msg && <div className="mt-2 rounded-xl bg-emerald-50 p-2 text-center text-sm font-bold text-emerald-700">{msg}</div>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!img}
            className="btn-primary"
            onClick={async () => {
              if (!img) return;
              const { shareBlob } = await import("./share");
              const r = await shareBlob(img.blob, req.file);
              if (r === "saved") setMsg(t("تم حفظ الصورة ✓", "Image saved ✓"));
            }}
          >
            📤 {t("مشاركة", "Share")}
          </button>
          <button
            type="button"
            disabled={!img}
            className="btn-soft"
            onClick={async () => {
              if (!img) return;
              const { saveBlob } = await import("./share");
              saveBlob(img.blob, req.file);
              setMsg(t("تم حفظ الصورة ✓", "Image saved ✓"));
            }}
          >
            ⬇️ {t("حفظ", "Save")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Small "make an image" button used on exercise cards. */
export function ShareBtn({ onClick, label }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} data-share className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 ring-1 ring-brand-100 active:scale-95">
      📸 {label ?? t("صورة للنشر", "Share image")}
    </button>
  );
}
