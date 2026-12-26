"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { requireUser } from "@/lib/auth";
import { cloud, cloudError, cloudMe } from "@/lib/cloud";
import { Badge, Empty, PageHeader } from "@/components/ui";

type Row = { id: number; app: string; who: string; page: string | null; message: string; stack: string | null; ua: string | null; count: number; first_at: string; last_at: string };
const APPS: Record<string, string> = { academy: "الأكاديمية", rafiq: "رفيق الحفظ", talaqa: "طلاقة", hisabati: "حساباتي", matjari: "متجري", site: "الموقع" };
const date = (s: string) => new Date(s).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
const phone = (ua: string | null) => {
  if (!ua) return "";
  const os = /iPhone|iPad/.test(ua) ? "آيفون" : /Android/.test(ua) ? "أندرويد" : /Windows/.test(ua) ? "ويندوز" : /Mac/.test(ua) ? "ماك" : "";
  const br = /SamsungBrowser/.test(ua) ? "متصفح سامسونج" : /Firefox|FxiOS/.test(ua) ? "فايرفوكس" : /Edg\//.test(ua) ? "إيدج" : /CriOS|Chrome/.test(ua) ? "كروم" : /Safari/.test(ua) ? "سفاري" : "";
  return [os, br].filter(Boolean).join(" · ");
};

/** Errors that happened on users' phones, in all the apps (supabase/015_app_errors.sql). */
export default function ErrorsPage() {
  requireUser("users");
  const [state, setState] = useState<"loading" | "connect" | "ready">("loading");
  const [rows, setRows] = useState<Row[]>([]);
  const [app, setApp] = useState("all");
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    setErr("");
    try {
      const m = await cloudMe();
      if (!m?.isManager) { setState("connect"); return; }
      const { data, error } = await cloud().rpc("admin_app_errors", { p_days: 30 });
      if (error) throw new Error(/Could not find the function|does not exist/i.test(error.message) ? "شغّل الملف supabase/015_app_errors.sql في Supabase أولاً" : error.message);
      setRows((data ?? []) as Row[]); setState("ready");
    } catch (e) { setErr(cloudError(e)); setState("ready"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (state === "loading") return <p className="p-6 text-stone-500">جارٍ التحميل…</p>;
  if (state === "connect") return (
    <div className="max-w-md">
      <PageHeader title="أخطاء التطبيقات" />
      <p className="card card-pad text-sm">هذه الصفحة تحتاج حساب المدير في المدرسة. افتح <Link href="/accounts" className="link">حسابات المدرسة</Link> واربط حسابك أولاً.</p>
    </div>
  );
  const shown = rows.filter((r) => app === "all" || r.app === app);
  return (
    <>
      <PageHeader title="أخطاء التطبيقات" />
      <p className="mb-4 text-sm text-stone-600">كل خطأ يحدث عند أي مستخدم في أي تطبيق يصل هنا وحده (آخر ٣٠ يوماً). أرسل لي نص الخطأ لأصلحه.</p>
      <div className="mb-4 flex flex-wrap items-center gap-1.5" data-testid="err-filter">
        {[["all", "الكل"], ...Object.entries(APPS)].map(([k, l]) => {
          const n = k === "all" ? rows.length : rows.filter((r) => r.app === k).length;
          if (k !== "all" && !n) return null;
          return <button key={k} onClick={() => setApp(k)} className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${app === k ? "bg-brand-800 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}>{l} ({n})</button>;
        })}
        <button onClick={load} className="btn-ghost btn-sm ms-auto">تحديث</button>
        {rows.length > 0 && <button onClick={async () => { if (!confirm("مسح كل الأخطاء من القائمة؟")) return; const { error } = await cloud().rpc("admin_clear_app_errors"); if (error) setErr(error.message); else void load(); }} className="btn-ghost btn-sm">مسح الكل</button>}
      </div>
      {err && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {!shown.length && !err ? <Empty>لا أخطاء ✓ كل التطبيقات تعمل بسلام.</Empty> : (
        <div className="space-y-3" data-testid="errors">
          {shown.map((r) => (
            <div key={r.id} className="card card-pad space-y-1.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{APPS[r.app] ?? r.app}</Badge>
                {r.count > 1 && <Badge tone="amber">تكرّر {r.count} مرة</Badge>}
                <span className="text-xs text-stone-500">{date(r.last_at)}</span>
              </div>
              <p className="font-semibold text-red-700" dir="ltr" style={{ textAlign: "left", wordBreak: "break-word" }}>{r.message}</p>
              <p className="text-xs text-stone-500">{[r.who && `المستخدم: ${r.who}`, phone(r.ua), r.page && `الصفحة: ${r.page}`].filter(Boolean).join(" · ")}</p>
              {r.stack && (
                <details className="text-xs"><summary className="cursor-pointer text-stone-500">التفاصيل التقنية</summary>
                  <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-stone-50 p-2" dir="ltr">{r.stack}</pre>
                </details>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
