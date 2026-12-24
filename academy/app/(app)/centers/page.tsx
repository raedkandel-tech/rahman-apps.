"use client";
import { useEffect, useState } from "react";
import { requireUser } from "@/lib/auth";
import { allStats, cloudSpace, pushStats, type CenterStats } from "@/lib/cloudStore";
import { moneyMulti, type Totals } from "@/lib/utils";
import { PageHeader } from "@/components/ui";

type Row = Awaited<ReturnType<typeof allStats>>[number];
const COUNTS: [keyof CenterStats, string][] = [["students", "الطلاب"], ["teachers", "المعلمون"], ["circles", "الحلقات"], ["reports", "تقارير الشهر"], ["absences", "غياب الشهر"], ["exams", "اختبارات قادمة"]];
const MONEY: [keyof CenterStats, string][] = [["billed", "فواتير الشهر"], ["income", "مقبوضات الشهر"], ["expenses", "مصروفات الشهر"], ["unpaid", "غير مدفوع"]];
const add = (a: Partial<Totals>, b: unknown) => {
  const o = { ...a } as Record<string, number>;
  for (const [k, v] of Object.entries((b as Record<string, number>) ?? {})) o[k] = (o[k] ?? 0) + Number(v);
  return o as Partial<Totals>;
};

/** the manager's view of every center at once (numbers only: each center's data stays in its own store) */
export default function CentersReport() {
  const user = requireUser("users");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const load = async () => {
    setErr("");
    try { await pushStats(true); setRows(await allStats()); } catch (e) { setErr((e as Error).message); }
  };
  useEffect(() => { void load(); }, []);
  if (!cloudSpace()) return <div><PageHeader title="التقرير المجمّع" /><p className="card card-pad text-sm">اربط هذا الجهاز بالخادم أولاً من «الإعدادات ← حفظ البيانات على الخادم».</p></div>;
  const total = (k: keyof CenterStats) => (rows ?? []).reduce((s, r) => s + Number(r.stats?.[k] ?? 0), 0);
  const totalM = (k: keyof CenterStats) => (rows ?? []).reduce((s, r) => add(s, r.stats?.[k]), {} as Partial<Totals>);
  return (
    <div className="space-y-4" data-testid="centers-report">
      <PageHeader title="التقرير المجمّع لكل المراكز" subtitle={`لـ ${user.name} — أرقام كل مركز كما أرسلها آخر جهاز عمل فيه`} />
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {!rows ? <p className="text-sm text-stone-500">جارٍ التحميل…</p> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>المركز</th>{COUNTS.map(([, l]) => <th key={l}>{l}</th>)}{MONEY.map(([, l]) => <th key={l}>{l}</th>)}<th>آخر تحديث</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.space_id} data-testid="center-row">
                  <td className="font-semibold">{r.name}</td>
                  {COUNTS.map(([k]) => <td key={k}>{r.at ? Number(r.stats?.[k] ?? 0) : "—"}</td>)}
                  {MONEY.map(([k]) => <td key={k} className="whitespace-nowrap">{r.at ? moneyMulti((r.stats?.[k] ?? {}) as Partial<Totals>) : "—"}</td>)}
                  <td className="text-xs text-stone-500">{r.at ? new Date(r.at).toLocaleString("ar-SY-u-nu-latn") : "لم يُفتح بعد"}</td>
                </tr>
              ))}
              <tr className="bg-paper font-bold" data-testid="center-total">
                <td>المجموع</td>
                {COUNTS.map(([k]) => <td key={k}>{total(k)}</td>)}
                {MONEY.map(([k]) => <td key={k} className="whitespace-nowrap">{moneyMulti(totalM(k))}</td>)}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost btn-sm" onClick={() => void load()}>تحديث</button>
      </div>
      <p className="text-xs text-stone-500">يُحدَّث رقم كل مركز تلقائياً كلما عمل فيه أحد (كل 10 دقائق على الأكثر). لتفاصيل مركز افتحه من قائمة «المركز» في الأعلى.</p>
    </div>
  );
}
