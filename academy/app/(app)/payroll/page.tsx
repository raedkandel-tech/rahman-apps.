"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { payroll } from "@/lib/finance";
import { moneyC, moneyMulti, sumByCur, monthLabel, PAYMENT_METHODS, shiftMonth, thisMonth } from "@/lib/utils";
import { Badge, Empty, Flash, PageHeader, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, SubmitButton } from "@/components/client";
import { payTeacher } from "../expenses/actions";

export default function Payroll() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("finance");
  const sp = searchParams;
  void getSettings;
  const period = sp.period ?? thisMonth();
  const rows = payroll(period);
  const months = Array.from({ length: 13 }, (_, i) => shiftMonth(thisMonth(), -i));
  const pc = (r: (typeof rows)[number]) => r.pay_currency;
  const tot = { due: sumByCur(rows, (r) => r.due, pc), paid: sumByCur(rows, (r) => r.paid, pc), rem: sumByCur(rows, (r) => r.remaining, pc) };
  return (
    <div>
      <PageHeader title="رواتب المعلمين" subtitle="تُحسب تلقائياً من تقارير الحصص (الحضور + الغياب بدون عذر) أو من الراتب الثابت" />
      <Flash msg={sp.ok} />
      <form className="card mb-4 flex flex-wrap items-end gap-4 p-4">
        <div><label className="label">الشهر</label><AutoSubmitSelect name="period" defaultValue={period} className="input">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</AutoSubmitSelect></div>
        <div className="mr-auto flex flex-wrap gap-5 text-sm">
          <span>المستحق: <b className="tabular-nums">{moneyMulti(tot.due)}</b></span>
          <span>المصروف: <b className="tabular-nums text-brand-700">{moneyMulti(tot.paid)}</b></span>
          <span>المتبقي: <b className="tabular-nums text-red-600">{moneyMulti(tot.rem)}</b></span>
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
                <td className="text-xs">{r.pay_type === "monthly" ? `ثابت ${moneyC(r.pay_rate, r.pay_currency)}` : `${moneyC(r.pay_rate, r.pay_currency)} × حصة`}</td>
                <td className="tabular-nums font-semibold">{moneyC(r.due, r.pay_currency)}</td>
                <td className="tabular-nums text-brand-700">{moneyC(r.paid, r.pay_currency)}</td>
                <td>{r.remaining > 0 ? <b className="tabular-nums text-red-600">{moneyC(r.remaining, r.pay_currency)}</b> : r.due > 0 ? <Badge tone="green">مسدد</Badge> : "—"}</td>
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
