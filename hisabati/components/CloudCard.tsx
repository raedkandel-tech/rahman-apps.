"use client";
import { useEffect, useState } from "react";
import { backupNow, cloudCopies, googleSignOut, googleUser, lastCloudBackup, linkedUid, restoreFromCloud, type CloudCopy, type GoogleUser } from "@/lib/cloud";
import { GoogleLogin } from "./GoogleLogin";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ar-SY", { dateStyle: "medium", timeStyle: "short" }) : "—");
const SLOT = { latest: "آخر نسخة", daily: "نسخة اليوم السابق", old: "نسخة قبل ربط جوال آخر" } as const;

/** Settings: the Google account, the automatic backup, and bringing a copy back. */
export function CloudCard() {
  const [me, setMe] = useState<GoogleUser | null | undefined>(undefined);
  const [copies, setCopies] = useState<CloudCopy[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const u = await googleUser();
    setMe(u && linkedUid() === u.id ? u : null);
    if (u) cloudCopies().then(setCopies).catch((e) => setMsg({ ok: false, text: e.message }));
  };
  useEffect(() => { void load(); }, []);
  const act = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await f(); setMsg({ ok: true, text: ok }); await load(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  if (me === undefined) return null;
  return (
    <section className="card card-pad space-y-3" data-testid="cloud-card">
      <h2 className="font-bold text-brand-900">☁️ الدخول بجيميل والنسخ التلقائي</h2>
      {!me ? (
        <>
          <p className="text-sm text-stone-600">اربط حساب Google: تُحفظ نسخة من بياناتك على الخادم تلقائياً بعد كل تغيير، وتعود كلها إن ضاع الجوال أو غيّرته (ادخل بجيميلك فقط).</p>
          <GoogleLogin back="/settings/?via=google" label="ربط حساب Google" />
        </>
      ) : (
        <>
          <p className="text-sm">مربوط بـ <b dir="ltr">{me.email}</b> ✓ — النسخ تلقائي.</p>
          <p className="text-xs text-stone-500" data-testid="cloud-last">آخر نسخة من هذا الجوال: {when(lastCloudBackup())}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" disabled={busy} data-testid="cloud-now" onClick={() => act(() => backupNow(), "تم حفظ نسخة الآن ✓")}>نسخ الآن</button>
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => confirm("إلغاء الربط؟ تبقى بياناتك على الجوال، ويتوقف النسخ التلقائي.") && act(googleSignOut, "أُلغي الربط")}>إلغاء الربط</button>
          </div>
          {copies.length > 0 && (
            <details className="rounded-xl bg-stone-50 p-3 text-sm">
              <summary className="cursor-pointer">النسخ على الخادم ({copies.length})</summary>
              <ul className="mt-2 space-y-2">{copies.map((c) => (
                <li key={c.slot} className="flex items-center justify-between gap-2">
                  <span>{SLOT[c.slot]}<span className="block text-xs text-stone-500">{when(c.updated_at)}</span></span>
                  <button className="btn-danger btn-sm" disabled={busy} onClick={() => confirm("استبدال بيانات هذا الجوال بهذه النسخة؟") && act(() => restoreFromCloud(c.slot), "تمت الاستعادة ✓")}>استعادة</button>
                </li>
              ))}</ul>
            </details>
          )}
        </>
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`} data-testid="cloud-msg">{msg.text}</p>}
    </section>
  );
}
