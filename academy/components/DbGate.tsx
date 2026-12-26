"use client";
import { Fragment, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { openAppDb } from "@/lib/db";
import { onDbEvent } from "@/lib/sqlite";
import { startSync, subscribeSync, syncStatus } from "@/lib/sync";
import { attachCloud, cancelPending, finishPending, pushStats } from "@/lib/cloudStore";
import { pending } from "@/lib/space";
import { startShareBridge, startTeacher, subscribeTeacher, teacherChanged, teacherMode, teacherReopened, teacherStatus } from "@/lib/share";
import { LiveRefresh, SyncBadge } from "./Sync";
import Logo from "./Logo";
import { reportError, watchErrors } from "@/lib/errwatch";
import { cloud } from "@/lib/cloud";

function Splash({ text = "جارٍ التحميل..." }: { text?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-stone-500">
      <div className="animate-pulse"><Logo size={64} /></div>
      <p className="text-sm">{text}</p>
    </div>
  );
}

/** Opens the on-device database before showing any page, and turns on offline mode. */
/** teacher's phone: redraw when a newer copy of his circles arrives */
function TeacherRefresh({ children }: { children: React.ReactNode }) {
  const v = useSyncExternalStore(subscribeTeacher, () => teacherStatus.version, () => 0);
  return <Fragment key={v}>{children}</Fragment>;
}
function TeacherBadge() {
  const st = useSyncExternalStore(subscribeTeacher, () => teacherStatus.state + "|" + teacherStatus.pending, () => "");
  const [state, pending] = st.split("|");
  const look = state === "ok" ? ["bg-emerald-600", Number(pending) ? `${pending} بانتظار الإرسال` : "جهاز المعلم · متصل"]
    : state === "syncing" ? ["bg-sky-600 animate-pulse", "جارٍ التحديث…"] : state === "offline" ? ["bg-amber-500", "بلا إنترنت — يُرسل لاحقاً"] : ["bg-red-600", "تعذّر الاتصال"];
  return (
    <span className="fixed bottom-3 left-3 z-40 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-stone-700 shadow ring-1 ring-stone-200 print:hidden" data-testid="teacher-badge">
      <span className={`size-2.5 rounded-full ${look[0]}`} />{look[1]}
    </span>
  );
}

export default function DbGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "nodb" | string>("loading");
  const [teacher, setTeacher] = useState(false);
  useEffect(() => {
    watchErrors("academy", cloud);
    // the parents' page needs no data on this device
    if (location.pathname.startsWith("/parent")) { setState("nodb"); return; }
    const waiting = pending();
    if (waiting) setState(waiting.op === "join" ? `loading:جارٍ تنزيل بيانات «${waiting.space.name}»…` : `loading:جارٍ تجهيز «${waiting.space.name}» على الخادم…`);
    openAppDb().then(async () => {
      if (teacherMode()) {
        setTeacher(true);
        startTeacher();
        onDbEvent((ev) => (ev === "changed" ? teacherChanged() : teacherReopened()));
      } else {
        attachCloud(); // a device linked to the server talks to it (before the sync starts)
        startSync("academy");
        if (waiting) {
          const err = await finishPending();
          if (err) { setState("pending:" + err); return; }
        }
        startShareBridge();
        // each center's numbers for the manager's combined report (at most every 10 minutes)
        subscribeSync(() => { if (syncStatus().state === "ok") void pushStats(); });
      }
      setState("ready");
    }).catch((e) => { reportError(e, "open"); setState(String(e?.message ?? e)); });
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  if (state === "loading") return <Splash />;
  if (state.startsWith("loading:")) return <Splash text={state.slice(8)} />;
  if (state.startsWith("pending:"))
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card card-pad max-w-sm space-y-3 text-center">
          <p className="font-bold text-red-700">تعذّر فتح بيانات المركز</p>
          <p className="text-sm text-stone-600">{state.slice(8)}</p>
          <div className="flex justify-center gap-2">
            <button className="btn-primary" onClick={() => location.reload()}>أعد المحاولة</button>
            <button className="btn-ghost" onClick={() => cancelPending()}>رجوع</button>
          </div>
        </div>
      </div>
    );
  if (state === "nodb") return <>{children}</>;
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
      {teacher ? <><TeacherRefresh>{children}</TeacherRefresh><TeacherBadge /></> : <><LiveRefresh>{children}</LiveRefresh><SyncBadge /></>}
    </Suspense>
  );
}
