"use client";
// Live sync UI: the settings panel, the small status badge, and refreshing the screen when data
// arrives from another device. Same file in all the apps.
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { createSync, joinSync, prettyCode, stopSync, subscribeSync, syncCode, syncNow, syncStatus } from "@/lib/sync";

const useSync = () => useSyncExternalStore(subscribeSync, syncStatus, syncStatus);

/** re-draws the page when another device's changes arrive (waits while you are typing) */
export function LiveRefresh({ children }: { children: React.ReactNode }) {
  const v = useSync().version;
  const [shown, setShown] = useState(v);
  useEffect(() => {
    if (v === shown) return;
    const free = () => {
      const a = document.activeElement as HTMLElement | null;
      return !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !document.querySelector("dialog[open]");
    };
    if (free()) {
      setShown(v);
      return;
    }
    const f = () => setTimeout(() => free() && setShown(v), 60);
    document.addEventListener("focusout", f);
    return () => document.removeEventListener("focusout", f);
  }, [v, shown]);
  return <Fragment key={shown}>{children}</Fragment>;
}

const ago = (t: number) => {
  if (!t) return "—";
  const s = Math.round((Date.now() - t) / 1000);
  return s < 10 ? "الآن" : s < 60 ? `قبل ${s} ثانية` : s < 3600 ? `قبل ${Math.round(s / 60)} دقيقة` : new Date(t).toLocaleString("ar");
};

export function SyncBadge() {
  const s = useSync();
  if (!s.on) return null;
  const look =
    s.state === "ok" ? ["bg-emerald-600", "متزامن"] :
    s.state === "syncing" ? ["bg-sky-600 animate-pulse", "جارٍ المزامنة…"] :
    s.state === "offline" ? ["bg-amber-500", s.pending ? `بلا إنترنت · ${s.pending} بانتظار الإرسال` : "بلا إنترنت"] :
    ["bg-red-600", "خطأ في المزامنة"];
  return (
    <a href="/settings/#sync" className="fixed bottom-20 left-3 z-40 lg:bottom-3 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-stone-700 shadow ring-1 ring-stone-200 print:hidden" title={s.error ?? ""} data-testid="sync-badge">
      <span className={`size-2.5 rounded-full ${look[0]}`} />
      {look[1]}
    </a>
  );
}

export function SyncPanel({ app }: { app: string }) {
  const s = useSync();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mode, setMode] = useState<"" | "join">("");
  const [input, setInput] = useState("");
  const [show, setShow] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, []);
  const code = s.on ? syncCode() : null;
  const act = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: String((e as Error)?.message ?? e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section id="sync" className="card card-pad space-y-4" data-testid="sync-panel">
      <div>
        <h2 className="text-lg font-bold">المزامنة بين الأجهزة</h2>
        <p className="mt-1 text-sm text-stone-500">ما تُدخله على الهاتف يظهر على الكمبيوتر خلال ثوانٍ، والعكس. البيانات تُشفَّر برمز المزامنة قبل إرسالها، ولا يستطيع أحد قراءتها دون الرمز.</p>
      </div>
      {!s.on ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <button className="btn-primary" disabled={busy} data-testid="sync-create" onClick={() => act(async () => { const c = await createSync(app); setShow(true); return c; }, "فُعّلت المزامنة. اكتب الرمز الظاهر على جهازك الآخر.")}>
              تفعيل على هذا الجهاز (الجهاز الأول)
            </button>
            <button className="btn-ghost" disabled={busy} onClick={() => setMode(mode === "join" ? "" : "join")}>
              عندي رمز من جهاز آخر
            </button>
          </div>
          {mode === "join" && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
              <p className="text-sm text-amber-900">تنبيه: ستُستبدل بيانات هذا الجهاز ببيانات الجهاز الآخر. إن كان على هذا الجهاز بيانات تريدها فاحفظ نسخة احتياطية أولاً.</p>
              <div className="flex gap-2">
                <input value={input} onChange={(e) => setInput(e.target.value)} dir="ltr" placeholder="XXXX-XXXX-XXXX-XXXX" className="input flex-1 text-center font-mono tracking-widest" data-testid="sync-code-input" />
                <button className="btn-primary" disabled={busy || !input.trim()} data-testid="sync-join" onClick={() => act(() => joinSync(app, input), "تم الربط ✓ صارت بيانات الجهازين واحدة.")}>
                  ربط
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <div className="rounded-xl bg-stone-50 p-3"><div className="text-stone-500">الحالة</div><div className="font-bold" data-testid="sync-state">{s.state === "ok" ? "متزامن ✓" : s.state === "syncing" ? "جارٍ المزامنة…" : s.state === "offline" ? "بلا إنترنت" : "خطأ"}</div></div>
            <div className="rounded-xl bg-stone-50 p-3"><div className="text-stone-500">آخر مزامنة</div><div className="font-bold">{ago(s.last)}</div></div>
            <div className="rounded-xl bg-stone-50 p-3"><div className="text-stone-500">بانتظار الإرسال</div><div className="font-bold">{s.pending}</div></div>
          </div>
          {s.error && s.state !== "ok" && <p className="text-sm text-red-700">{s.error}</p>}
          <div className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
            <div className="text-sm text-emerald-900">رمز المزامنة — اكتبه على جهازك الآخر (من الإعدادات ← «عندي رمز من جهاز آخر»):</div>
            <div className="mt-2 flex items-center gap-2">
              <code dir="ltr" className="flex-1 rounded-lg bg-white px-3 py-2 text-center font-mono text-lg tracking-widest" data-testid="sync-code">{show && code ? prettyCode(code) : "••••-••••-••••-••••"}</code>
              <button className="btn-ghost btn-sm" onClick={() => setShow(!show)}>{show ? "إخفاء" : "إظهار"}</button>
              {show && code && <button className="btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(prettyCode(code))}>نسخ</button>}
            </div>
            <p className="mt-2 text-xs text-emerald-800">احتفظ بالرمز سرّاً: من يعرفه يستطيع رؤية بياناتك.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" disabled={busy} onClick={() => act(() => syncNow(), "تمت المزامنة")}>مزامنة الآن</button>
            <button className="btn-danger btn-sm" disabled={busy} onClick={() => confirm("إيقاف المزامنة على هذا الجهاز؟ تبقى بياناته كما هي، ولا تصله تغييرات الأجهزة الأخرى.") && act(async () => stopSync(), "أُوقفت المزامنة على هذا الجهاز")}>إيقاف على هذا الجهاز</button>
          </div>
        </div>
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`} data-testid="sync-msg">{msg.text}</p>}
    </section>
  );
}

/* ---------------- install as a program (computer or phone) ---------------- */
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIP;
  });
}
export function InstallCard() {
  const [can, setCan] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const t = setInterval(() => setCan(!!deferred), 1000);
    setCan(!!deferred);
    return () => clearInterval(t);
  }, []);
  if (installed) return null;
  return (
    <section className="card card-pad space-y-2" data-testid="install-card">
      <h2 className="text-lg font-bold">تثبيت البرنامج على هذا الجهاز</h2>
      <p className="text-sm text-stone-500">يعمل بعدها في نافذة مستقلة بأيقونة على سطح المكتب أو الشاشة الرئيسية، ويفتح دون إنترنت.</p>
      {can ? (
        <button className="btn-primary" onClick={async () => { await deferred?.prompt(); deferred = null; setCan(false); }}>تثبيت الآن</button>
      ) : (
        <p className="text-sm text-stone-600">على الكمبيوتر: في Chrome أو Edge اضغط أيقونة التثبيت في شريط العنوان (شاشة صغيرة عليها سهم)، أو من القائمة ⋮ ← «حفظ ومشاركة» ← «تثبيت الصفحة كتطبيق». على الآيفون: Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية».</p>
      )}
    </section>
  );
}
