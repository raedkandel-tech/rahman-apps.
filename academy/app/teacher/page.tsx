"use client";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { get } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { syncCode } from "@/lib/sync";
import { joinTeacher, prettyCode, teacherMode } from "@/lib/share";

/** A teacher opens the link (or types the code) the manager sent him: this phone then holds only his circles. */
export default function TeacherJoin() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [revoked, setRevoked] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [agree, setAgree] = useState(false);
  useEffect(() => {
    if (teacherMode()) { location.replace("/"); return; }
    setCode(prettyCode(decodeURIComponent(location.hash.slice(1))));
    setRevoked(new URLSearchParams(location.search).has("revoked"));
    setHasData((get<{ c: number }>("SELECT COUNT(*) AS c FROM users")?.c ?? 0) > 0);
  }, []);
  const synced = typeof window !== "undefined" && !!syncCode();
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (synced) return setErr("هذا جهاز إدارة متزامن مع الأكاديمية، فلا يمكن تحويله إلى جهاز معلم. افتح الرابط على جوال المعلم.");
    if (hasData && !agree) return setErr("ضع علامة الموافقة أولاً: ستُحذف البيانات الموجودة على هذا الجهاز.");
    setBusy(true);
    try {
      const uid = await joinTeacher(code);
      await createSession(uid);
      location.replace("/");
    } catch (x) {
      setErr(String((x as Error)?.message ?? x));
      setBusy(false);
    }
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center text-white">
          <Logo size={64} />
          <h1 className="mt-3 font-display text-2xl font-bold">جهاز المعلم</h1>
          <p className="mt-1 text-sm text-brand-200">تظهر هنا حلقاتك وطلابك فقط، وتكتب تقارير الحصص فتصل إلى الإدارة.</p>
        </div>
        <form onSubmit={go} className="card space-y-4 p-6" data-testid="teacher-join">
          {revoked && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">أوقفت الإدارة رمز هذا الجهاز، فحُذفت بياناته. اطلب رمزاً جديداً إن لزم.</p>}
          <label className="block">
            <span className="label">رمز المعلم (من المدير)</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} className="input text-center font-mono text-lg tracking-wider" dir="ltr" placeholder="XXXX-XXXX-XXXX-XXXX" required data-testid="teacher-code" />
          </label>
          {hasData && (
            <label className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
              <span>على هذا الجهاز بيانات أكاديمية. ستُحذف ويحل محلها ما يخص المعلم فقط.</span>
            </label>
          )}
          {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" data-testid="teacher-err">{err}</p>}
          <button className="btn-primary w-full" disabled={busy} data-testid="teacher-go">{busy ? "جارٍ التحميل…" : "ابدأ"}</button>
          <p className="text-xs text-stone-500">لا يرى المعلم أرقام هواتف الطلاب ولا الرسوم ولا أي بيانات مالية.</p>
        </form>
      </div>
    </div>
  );
}
