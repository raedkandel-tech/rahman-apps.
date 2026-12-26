"use client";
// The apps are private: each one opens only with an account the owner created (Supabase), and only
// if that account is allowed to open this app (supabase/012_app_access.sql → my_access).
// Once allowed, the device opens without internet for 30 days; each time it opens online it asks again,
// so a stopped account, or an app taken off an account, closes at the next opening.
// The same file is in every app (talaqa, rafiq, hisabati, matjari).
import { useEffect, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export type GateCfg = {
  app: "academy" | "hisabati" | "talaqa" | "rafiq" | "matjari";
  title: string;
  color: string;
  client: () => SupabaseClient;
  google?: () => Promise<void>;
  /** the app's own password sign-in (returns an error message); a plain Supabase sign-in otherwise */
  password?: (login: string, password: string) => Promise<string | null>;
  /** runs once the account is allowed (link the backup, load the roles…) */
  after?: () => unknown;
  /** pages that stay open (for example a parent's report link) */
  exempt?: () => boolean;
};

const KEEP = 30 * 864e5;
const key = (app: string) => `rahman:access:${app}`;
const ls = () => { try { return localStorage; } catch { return null; } };
function pass(app: string): { uid: string; until: number } | null {
  try {
    const p = JSON.parse(ls()?.getItem(key(app)) || "null");
    return p && p.until > Date.now() ? p : null;
  } catch { return null; }
}
const offline = (m: string) => /fetch|network|load failed|timeout/i.test(m) || (typeof navigator !== "undefined" && !navigator.onLine);
export const toEmail = (l: string) => (l.includes("@") ? l.trim().toLowerCase() : `${l.trim().toLowerCase()}@rahman.app`);

type Check = "ok" | "denied" | "none" | "offline";
async function check(cfg: GateCfg): Promise<Check> {
  const c = cfg.client();
  let uid: string | undefined;
  try { uid = (await c.auth.getSession()).data.session?.user.id; } catch { return "offline"; }
  if (!uid) return "none";
  const { data, error } = await c.rpc("my_access", { p_app: cfg.app });
  if (error) {
    if (offline(error.message)) return "offline";
    if (/JWT|session|refresh|token/i.test(error.message)) return "none";
    // the server has no 012 yet: nothing is closed until it is installed
    if (/my_access|schema cache|does not exist/i.test(error.message)) return "ok";
    return "denied";
  }
  if (!(data as { ok?: boolean })?.ok) {
    try { await c.auth.signOut({ scope: "local" }); } catch { /* offline */ }
    return "denied";
  }
  ls()?.setItem(key(cfg.app), JSON.stringify({ uid, until: Date.now() + KEEP }));
  return "ok";
}

export function AccessGate({ cfg, children }: { cfg: GateCfg; children: ReactNode }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState("");
  const [pw, setPw] = useState("");

  const run = async () => {
    const r = await check(cfg);
    if (r === "ok") {
      try { await cfg.after?.(); } catch { /* the app shows its own errors */ }
      setOpen(true);
      return;
    }
    if (r === "offline" && pass(cfg.app)) return setOpen(true);
    ls()?.removeItem(key(cfg.app));
    setOpen(false);
    setBusy(false);
    setMsg(r === "denied" ? "هذا الحساب غير مصرّح له بفتح هذا التطبيق. راجع المدير." : r === "offline" ? "تحتاج اتصالاً بالإنترنت لأول دخول على هذا الجهاز." : "");
  };

  useEffect(() => {
    if (cfg.exempt?.()) return setOpen(true);
    // a device that was allowed opens at once; the server is asked in the background
    if (pass(cfg.app)) setOpen(true);
    void run();
    const { data } = cfg.client().auth.onAuthStateChange((e) => { if (e === "SIGNED_IN") setTimeout(() => void run(), 0); });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (open) return <>{children}</>;
  if (open === null) return <div style={{ minHeight: "100vh" }} />;

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!login.trim() || !pw) return setMsg("أدخل اسم المستخدم وكلمة المرور");
    setBusy(true); setMsg("");
    let err: string | null;
    if (cfg.password) err = await cfg.password(login, pw);
    else {
      const { error } = await cfg.client().auth.signInWithPassword({ email: toEmail(login), password: pw });
      err = !error ? null : /banned/i.test(error.message) ? "هذا الحساب موقوف، راجع المدير" : offline(error.message) ? "لا يوجد اتصال بالإنترنت" : "اسم المستخدم أو كلمة المرور غير صحيحة";
    }
    if (err) { setMsg(err); setBusy(false); return; }
    await run();
  };
  const box: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 12, border: "1px solid #d6d3d1", fontSize: 16, background: "#fff", color: "#1c1917" };
  return (
    <div dir="rtl" data-testid="access-gate" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: `linear-gradient(160deg, ${cfg.color}, #0c0a09)`, fontFamily: "inherit" }}>
      <form onSubmit={signIn} style={{ width: "100%", maxWidth: 380, background: "#fff", borderRadius: 24, padding: 24, boxShadow: "0 20px 50px rgba(0,0,0,.3)", display: "grid", gap: 12 }}>
        <div style={{ textAlign: "center", fontSize: 40 }}>🔒</div>
        <h1 style={{ margin: 0, textAlign: "center", fontSize: 22, color: "#1c1917" }}>{cfg.title}</h1>
        <p style={{ margin: 0, textAlign: "center", fontSize: 14, lineHeight: 1.7, color: "#57534e" }}>تطبيق خاص. ادخل بالحساب الذي أعطاك إياه المدير.</p>
        {cfg.google && (
          <>
            <button type="button" disabled={busy} data-testid="gate-google"
              onClick={async () => { setBusy(true); setMsg(""); try { await cfg.google!(); } catch (x) { setMsg((x as Error).message); setBusy(false); } }}
              style={{ ...box, cursor: "pointer", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              الدخول بحساب Google
            </button>
            <div style={{ textAlign: "center", fontSize: 12, color: "#a8a29e" }}>أو</div>
          </>
        )}
        <input style={box} dir="ltr" placeholder="اسم المستخدم" autoComplete="username" data-testid="gate-login" value={login} onChange={(e) => setLogin(e.target.value)} />
        <input style={box} dir="ltr" type="password" placeholder="كلمة المرور" autoComplete="current-password" data-testid="gate-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        {msg && <p data-testid="gate-msg" style={{ margin: 0, padding: 10, borderRadius: 12, background: "#fef2f2", color: "#b91c1c", fontSize: 14 }}>{msg}</p>}
        <button type="submit" disabled={busy} data-testid="gate-submit" style={{ ...box, border: "none", background: cfg.color, color: "#fff", fontWeight: 700, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
          {busy ? "جارٍ الدخول…" : "دخول"}
        </button>
      </form>
    </div>
  );
}
