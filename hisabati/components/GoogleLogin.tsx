"use client";
import { useEffect, useState } from "react";
import { googleSignIn } from "@/lib/cloud";
import { googleFinish } from "@/app/login/actions";

const G = (
  <svg viewBox="0 0 48 48" className="size-5" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

/** «الدخول بحساب Google»: the data is backed up by itself, and comes back on a new phone. */
export function GoogleLogin({ back = "/login/?via=google", label = "الدخول بحساب Google" }: { back?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    // back from Google
    const p = new URLSearchParams(location.search);
    if (p.get("via") !== "google") return;
    const e = p.get("error_description") ?? new URLSearchParams(location.hash.slice(1)).get("error_description");
    if (e) { setErr(decodeURIComponent(e)); return; }
    setBusy(true);
    googleFinish().then((r) => { if (r?.error) { setErr(r.error); setBusy(false); } }).catch((x) => {
      // redirect() outside a form: follow it by hand ("NEXT_REDIRECT;replace;<url>;307;")
      const d = String(x?.digest ?? "");
      if (d.startsWith("NEXT_REDIRECT")) { location.replace(d.split(";")[2] || "/"); return; }
      setErr(String(x?.message ?? x)); setBusy(false);
    });
  }, []);
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} data-testid="google-login"
        onClick={async () => { setBusy(true); setErr(""); try { await googleSignIn(back); } catch (x) { setErr(String((x as Error).message)); setBusy(false); } }}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60">
        {G}{busy ? "جارٍ الدخول…" : label}
      </button>
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" data-testid="google-err">{err}</p>}
    </div>
  );
}
