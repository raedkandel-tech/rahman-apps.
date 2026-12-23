"use client";
import { useEffect, useState } from "react";
import { readDown, type ParentCopy } from "@/lib/share";
import { MonthlyReport } from "@/components/MonthlyReport";
import { monthLabel } from "@/lib/utils";

/** The parents' link: /parent/#CODE — shows the monthly report of one student (read only). */
export default function ParentPage() {
  const [data, setData] = useState<ParentCopy | null>(null);
  const [err, setErr] = useState("");
  const [i, setI] = useState(0);
  const load = async () => {
    setErr("");
    const code = decodeURIComponent(location.hash.slice(1));
    if (!code) return setErr("الرابط ناقص. اطلب من الأكاديمية الرابط كاملاً.");
    try {
      const got = await readDown<ParentCopy & { revoked?: boolean }>(code);
      if (!got) return setErr("لم يُجهَّز التقرير بعد. حاول لاحقاً.");
      if (got.data.revoked) return setErr("أُوقف هذا الرابط. تواصل مع الأكاديمية.");
      setData(got.data);
    } catch (e) {
      setErr(String((e as Error)?.message ?? e));
    }
  };
  useEffect(() => { void load(); }, []);
  if (err) return <div className="flex min-h-screen items-center justify-center p-6"><p className="card card-pad max-w-sm text-center text-sm text-red-700" data-testid="parent-err">{err}</p></div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center text-sm text-stone-500">جارٍ تحميل التقرير…</div>;
  const r = data.months[i];
  return (
    <div className="min-h-screen bg-paper px-3 py-5">
      <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2" data-testid="parent-page">
        <div className="flex gap-1 rounded-xl bg-stone-100 p-1 text-sm">
          {data.months.map((m, k) => (
            <button key={m.month} onClick={() => setI(k)} className={`rounded-lg px-3 py-1.5 font-semibold ${k === i ? "bg-white text-brand-800 shadow-sm" : "text-stone-500"}`}>{monthLabel(m.month)}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost btn-sm" onClick={() => void load()}>تحديث</button>
          <button className="btn-ghost btn-sm" onClick={() => window.print()}>حفظ PDF</button>
        </div>
      </div>
      <MonthlyReport r={r} />
      <p className="no-print mx-auto mt-3 max-w-3xl text-center text-xs text-stone-400">آخر تحديث: {new Date(data.made).toLocaleString("ar-SY-u-nu-latn")} · هذا الرابط خاص بكم، لا تشاركوه.</p>
    </div>
  );
}
