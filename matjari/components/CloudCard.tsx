"use client";
import { useEffect, useState } from "react";
import { backupNow, cloudCopyTime, currentLink, googleUser, lastCloudBackup, linkedUid, resolveConflict, type GoogleUser } from "@/lib/cloud";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ar-SY", { dateStyle: "medium", timeStyle: "short" }) : "—");

/** Settings: the shop's automatic copy on the server, under the account that opened the app. */
export function CloudCard() {
  const [me, setMe] = useState<GoogleUser | null | undefined>(undefined);
  const [copy, setCopy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, re] = useState(0);
  const load = async () => {
    setMe(await googleUser());
    cloudCopyTime().then(setCopy).catch(() => {});
  };
  useEffect(() => { void load(); }, []);
  const act = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await f(); setMsg({ ok: true, text: ok }); await load(); re((x) => x + 1); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  if (me === undefined) return null;
  const linked = !!me && linkedUid() === me.id;
  const conflict = !!me && !linkedUid() && currentLink() === "conflict";
  return (
    <section className="card card-pad space-y-3" data-testid="cloud-card">
      <h2 className="font-bold text-brand-900">☁️ حفظ البيانات في السحابة</h2>
      {!me && <p className="text-sm text-stone-600">افتح التطبيق وأنت متصل بالإنترنت ليبدأ الحفظ في السحابة.</p>}
      {linked && (
        <>
          <p className="text-sm">محفوظة تلقائياً في حساب <b dir="ltr">{me!.email}</b> ✓ بعد كل عملية بثوانٍ.</p>
          <p className="text-xs text-stone-500" data-testid="cloud-last">آخر حفظ من هذا الجوال: {when(lastCloudBackup())} · النسخة على الخادم: {when(copy)}</p>
          <p className="text-xs text-stone-500">إن ضاع الجوال أو غيّرته: افتح التطبيق على الجوال الجديد وادخل بنفس الحساب، فيعود المحل كاملاً.</p>
          <button className="btn-primary btn-sm" disabled={busy} data-testid="cloud-now" onClick={() => act(() => backupNow(), "تم الحفظ الآن ✓")}>احفظ الآن</button>
        </>
      )}
      {conflict && (
        <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm" data-testid="cloud-conflict">
          <p>في السحابة نسخة محل محفوظة لهذا الحساب ({when(copy)})، وعلى هذا الجوال محل آخر. أيّهما تعتمد؟</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" disabled={busy} onClick={() => confirm("ستُستبدل بيانات هذا الجوال بنسخة السحابة. متابعة؟") && act(() => resolveConflict("cloud"), "استُعيدت نسخة السحابة ✓")}>نسخة السحابة</button>
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => confirm("ستُستبدل نسخة السحابة ببيانات هذا الجوال. متابعة؟") && act(() => resolveConflict("phone"), "حُفظت بيانات هذا الجوال في السحابة ✓")}>بيانات هذا الجوال</button>
          </div>
        </div>
      )}
      {me && !linked && !conflict && <p className="text-sm text-red-700">هذا الجوال مربوط بحساب آخر، فالحفظ في السحابة متوقف عليه.</p>}
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`} data-testid="cloud-msg">{msg.text}</p>}
    </section>
  );
}
