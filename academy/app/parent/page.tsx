"use client";
import { useEffect, useState } from "react";
import { readDown, type ParentCopy } from "@/lib/share";
import { MonthlyReport } from "@/components/MonthlyReport";
import { moneyC, monthLabel } from "@/lib/utils";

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
      {!!data.exams?.length && (
        <div className="card mx-auto mt-4 max-w-3xl p-5" data-testid="parent-exams">
          <h3 className="mb-3 font-bold text-brand-900">الاختبارات</h3>
          <ul className="divide-y divide-stone-100 text-sm">{data.exams.map((x, k) => (
            <li key={k} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><b>{x.title}</b>{x.part ? ` — ${x.part}` : ""}</span>
              <span className="text-stone-500" dir="ltr">{x.date}{x.time ? ` ${x.time}` : ""}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${x.status === "passed" ? "bg-emerald-50 text-emerald-700" : x.status === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                {x.status === "passed" ? `ناجح${x.grade ? ` · ${x.grade}` : ""}${x.score != null ? ` · ${x.score}` : ""}` : x.status === "failed" ? "لم يجتز" : x.status === "postponed" ? "مؤجل" : "موعد قادم"}
              </span>
            </li>))}</ul>
        </div>
      )}
      {!!data.due?.length && (
        <div className="card mx-auto mt-4 max-w-3xl p-5" data-testid="parent-due">
          <h3 className="mb-3 font-bold text-brand-900">الرسوم المستحقة</h3>
          <ul className="divide-y divide-stone-100 text-sm">{data.due.map((d) => (
            <li key={d.number} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{d.description || (d.period ? `رسوم ${monthLabel(d.period)}` : `فاتورة ${d.number}`)}</span>
              <b className={d.overdue ? "text-red-700" : ""}>{moneyC(d.balance, d.currency)}</b>
              {d.due_date && <span className="text-xs text-stone-500">{d.overdue ? "متأخرة منذ " : "تستحق "}<span dir="ltr">{d.due_date}</span></span>}
            </li>))}</ul>
          <p className="mt-2 text-xs text-stone-500">للدفع أو الاستفسار تواصلوا مع إدارة الأكاديمية.</p>
        </div>
      )}
      <p className="no-print mx-auto mt-3 max-w-3xl text-center text-xs text-stone-400">آخر تحديث: {new Date(data.made).toLocaleString("ar-SY-u-nu-latn")} · هذا الرابط خاص بكم، لا تشاركوه.</p>
    </div>
  );
}
