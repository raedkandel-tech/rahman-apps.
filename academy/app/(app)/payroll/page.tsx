"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { payroll } from "@/lib/finance";
import { money, monthLabel, PAYMENT_METHODS, shiftMonth, thisMonth } from "@/lib/utils";
import { Badge, Empty, Flash, PageHeader, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, SubmitButton } from "@/components/client";
import { payTeacher } from "../expenses/actions";

export default function Payroll() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("finance");
  const sp = searchParams;
  const cur = getSettings().currency_symbol;
  const period = sp.period ?? thisMonth();
  const rows = payroll(period);
  const months = Array.from({ length: 13 }, (_, i) => shiftMonth(thisMonth(), -i));
  const tot = rows.reduce((a, r) => ({ due: a.due + r.due, paid: a.paid + r.paid, rem: a.rem + r.remaining }), { due: 0, paid: 0, rem: 0 });
  return (
    <div>
      <PageHeader title="رواتب المعلمين" subtitle="تُحسب تلقائياً من تقارير الحصص (الحضور + الغياب بدون عذر) أو من الراتب الثابت" />
      <Flash msg={sp.ok} />
      <form className="card mb-4 flex flex-wrap items-end gap-4 p-4">
        <div><label className="label">الشهر</label><AutoSubmitSelect name="period" defaultValue={period} className="input">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</AutoSubmitSelect></div>
        <div className="mr-auto flex flex-wrap gap-5 text-sm">
          <span>المستحق: <b className="tabular-nums">{money(tot.due, cur)}</b></span>
          <span>المصروف: <b className="tabular-nums text-brand-700">{money(tot.paid, cur)}</b></span>
          <span>المتبقي: <b className="tabular-nums text-red-600">{money(tot.rem, cur)}</b></span>
        </div>
      </form>
      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لا يوجد معلمون</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>المعلم</th><th>الطلاب</th><th>الحصص المحتسبة</th><th>نظام الأجر</th><th>المستحق</th><th>المصروف</th><th>المتبقي</th><th>صرف</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.teacher_id}>
                <td><Link href={`/teachers/view?id=${r.teacher_id}`} className="link">{r.name}</Link></td>
                <td className="tabular-nums">{r.students}</td>
                <td className="tabular-nums">{r.pay_type === "monthly" ? "—" : r.sessions}</td>
                <td className="text-xs">{r.pay_type === "monthly" ? `ثابت ${money(r.pay_rate, cur)}` : `${money(r.pay_rate, cur)} × حصة`}</td>
                <td className="tabular-nums font-semibold">{money(r.due, cur)}</td>
                <td className="tabular-nums text-brand-700">{money(r.paid, cur)}</td>
                <td>{r.remaining > 0 ? <b className="tabular-nums text-red-600">{money(r.remaining, cur)}</b> : r.due > 0 ? <Badge tone="green">مسدد</Badge> : "—"}</td>
                <td>
                  {r.remaining > 0 && (
                    <form action={payTeacher} className="flex items-center gap-1.5">
                      <input type="hidden" name="teacher_id" value={r.teacher_id} /><input type="hidden" name="period" value={period} />
                      <input name="amount" type="number" step="0.01" min={0.01} defaultValue={r.remaining} className="input w-24 py-1 text-xs" />
                      <select name="method" className="input w-28 py-1 text-xs">{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
                      <SubmitButton className="btn-primary btn-sm" pendingText="...">صرف</SubmitButton>
                    </form>
                  )}
                </td>
              </tr>))}</tbody>
          </table></TableWrap>
        )}
      </div>
      <p className="mt-3 text-xs text-stone-500">عند الصرف يُسجَّل المبلغ تلقائياً في المصروفات تحت بند «رواتب المعلمين».</p>
    </div>
  );
}
