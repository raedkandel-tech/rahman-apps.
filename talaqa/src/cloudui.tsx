import { useEffect, useState } from "react";
import { backupNow, finishGoogle, googleSignIn, googleUser, lastCloud, linkedUid, restoreNow, startAutoBackup, unlink, type GUser } from "./cloud";
import { isEn, t } from "./i18n";

const G = (
  <svg viewBox="0 0 48 48" className="size-5" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

export function GoogleButton({ label }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div>
      <button type="button" disabled={busy} data-testid="google-login"
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-stone-300 bg-white py-3 font-semibold text-stone-700 disabled:opacity-60"
        onClick={async () => { setBusy(true); setErr(""); try { await googleSignIn(); } catch (e) { setErr((e as Error).message); setBusy(false); } }}>
        {G}{busy ? t("جارٍ الدخول…", "Signing in…") : label ?? t("الدخول بحساب Google", "Continue with Google")}
      </button>
      {err && <p className="mt-2 rounded-xl bg-red-50 p-2 text-sm text-red-700">{err}</p>}
    </div>
  );
}

/** Runs once when the app opens: finishes a Google sign-in and starts the automatic backup. */
export function useCloudBoot() {
  const [msg, setMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  useEffect(() => {
    startAutoBackup();
    const q = new URLSearchParams(location.search);
    if (q.get("via") !== "google" && !q.get("code")) return;
    const e = q.get("error_description");
    const clean = () => history.replaceState(null, "", location.pathname + "#/settings");
    if (e) { setMsg({ ok: false, msg: e }); clean(); return; }
    finishGoogle().then((r) => { setMsg(r); clean(); });
  }, []);
  return [msg, () => setMsg(null)] as const;
}

export function CloudCard() {
  const [me, setMe] = useState<GUser | null | undefined>(undefined);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => { const u = await googleUser(); setMe(u && linkedUid() === u.id ? u : null); };
  useEffect(() => { void load(); }, []);
  if (me === undefined) return null;
  const when = lastCloud();
  const act = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg("");
    try { await f(); setMsg(ok); await load(); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="card mt-4 p-4" data-testid="cloud-card">
      <div className="mb-2 font-bold">☁️ {t("الحفظ التلقائي بجيميل", "Automatic backup with Google")}</div>
      {!me ? (
        <>
          <p className="mb-3 text-sm leading-6 text-stone-600">{t("اربط حساب Google فيُحفظ تقدّمك تلقائياً، ويعود كاملاً إن غيّرت جوالك.", "Link Google and your progress is saved by itself, and comes back if you change phones.")}</p>
          <GoogleButton label={t("ربط حساب Google", "Link Google account")} />
        </>
      ) : (
        <>
          <p className="text-sm">{t("مربوط بـ", "Linked to")} <b dir="ltr">{me.email}</b> ✓</p>
          <p className="mt-1 text-xs text-stone-500" data-testid="cloud-last">{t("آخر حفظ:", "Last saved:")} {when ? new Date(when).toLocaleString(isEn() ? "en-GB" : "ar-SY") : "—"}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-soft py-2 text-sm" disabled={busy} onClick={() => act(backupNow, t("حُفظ الآن ✓", "Saved ✓"))}>{t("احفظ الآن", "Save now")}</button>
            <button type="button" className="btn-soft py-2 text-sm" disabled={busy} onClick={() => confirm(t("استبدال تقدّم هذا الجوال بالنسخة المحفوظة؟", "Replace this phone's progress with the saved copy?")) && act(restoreNow, t("تمت الاستعادة ✓", "Restored ✓"))}>{t("استعادة", "Restore")}</button>
            <button type="button" className="btn-soft py-2 text-sm" disabled={busy} onClick={() => act(unlink, t("أُلغي الربط", "Unlinked"))}>{t("إلغاء الربط", "Unlink")}</button>
          </div>
        </>
      )}
      {msg && <p className="mt-2 text-sm text-brand-700" data-testid="cloud-msg">{msg}</p>}
    </div>
  );
}
