"use client";
import { Suspense, useEffect, useState } from "react";
import { openAppDb } from "@/lib/db";
import { startSync } from "@/lib/sync";
import { reportError } from "@/lib/errwatch";
import { autoLink, startAutoBackup } from "@/lib/cloud";
import { get } from "@/lib/db";
import { LiveRefresh, SyncBadge } from "./Sync";
import Logo from "./Logo";

function Splash({ text = "جارٍ التحميل..." }: { text?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-stone-500">
      <div className="animate-pulse"><Logo size={64} /></div>
      <p className="text-sm">{text}</p>
    </div>
  );
}

/** Opens the on-device database before showing any page, and turns on offline mode. */
export default function DbGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | string>("loading");
  useEffect(() => {
    openAppDb().then(async () => {
      startSync("matjari");
      startAutoBackup();
      // the shop's copy on the server: a new phone gets its shop back before anything is shown
      try { await autoLink(() => !!get("SELECT 1 FROM users LIMIT 1")); } catch { /* tried again next time */ }
      setState("ready");
    }).catch((e) => { reportError(e, "open"); setState(String(e?.message ?? e)); });
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  if (state === "loading") return <Splash />;
  if (state !== "ready")
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card card-pad max-w-sm text-center">
          <p className="mb-2 font-bold text-red-700">تعذر فتح البيانات على هذا الجهاز</p>
          <p className="text-sm text-stone-600">إن كنت تستخدم «التصفح الخاص» في Safari فأوقفه، ثم أعد فتح التطبيق.</p>
          <p className="mt-3 text-xs text-stone-400" dir="ltr">{state}</p>
        </div>
      </div>
    );
  return (
    <Suspense fallback={<Splash />}>
      <LiveRefresh>{children}</LiveRefresh>
      <SyncBadge />
    </Suspense>
  );
}
