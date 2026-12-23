"use client";
import { useSP } from "@/lib/page";
import { ExcelBar } from "@/components/ExcelTools";
import { all, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dateLabel, EXPENSE_CATEGORIES, moneyC, moneyMulti, sumByCur, monthLabel, PAYMENT_METHODS, shiftMonth, thisMonth, today } from "@/lib/utils";
import { CurSelect, Empty, Field, Flash, PageHeader, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { createExpense, deleteExpense } from "./actions";

export default function Expenses() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("finance");
  const sp = searchParams;
  void getSettings;
  const period = sp.period ?? thisMonth();
  const where: string[] = [];
  const params: string[] = [];
  if (period) { where.push("substr(e.date,1,7) = ?"); params.push(period); }
  if (sp.category) { where.push("e.category = ?"); params.push(sp.category); }
  const rows = all<{ id: number; category: string; description: string | null; amount: number; currency: string; method: string | null; date: string; teacher: string | null }>(
    `SELECT e.*, t.name AS teacher FROM expenses e LEFT JOIN teachers t ON t.id = e.teacher_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY e.date DESC, e.id DESC`, ...params);
  const total = sumByCur(rows, (r) => r.amount, (r) => r.currency);
  const byCat = [...new Set(rows.map((r) => r.category))].map((c) => [c, sumByCur(rows.filter((r) => r.category === c), (r) => r.amount, (r) => r.currency)] as const)
    .sort((a, b) => b[1].USD + b[1].SYP / 15000 - (a[1].USD + a[1].SYP / 15000));
  const months = Array.from({ length: 13 }, (_, i) => shiftMonth(thisMonth(), -i));
  const teachers = all<{ id: number; name: string }>("SELECT id, name FROM teachers ORDER BY name");

  return (
    <div>
      <PageHeader title="المصروفات" subtitle="رواتب، اشتراكات منصات، إعلانات وغيرها"
        actions={<ExcelBar ids={["expenses"]} />} />
      <Flash msg={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <form action={createExpense} className="card card-pad space-y-3 self-start">
          <h2 className="font-bold text-brand-900">تسجيل مصروف</h2>
          <Field label="البند"><select name="category" className="input">{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="الوصف"><input name="description" className="input" placeholder="مثال: اشتراك Zoom شهري" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="المبلغ *"><input name="amount" type="number" step="0.01" min={0.01} required className="input" /></Field>
            <Field label="العملة"><CurSelect /></Field>
            <Field label="التاريخ"><input name="date" type="date" defaultValue={today()} className="input" /></Field>
          </div>
          <Field label="طريقة الدفع"><select name="method" className="input"><option value="">—</option>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <details className="rounded-xl bg-paper p-3 text-sm">
            <summary className="cursor-pointer text-stone-600">ربط براتب معلم (اختياري)</summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label="المعلم"><select name="teacher_id" className="input"><option value="">—</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
              <Field label="عن شهر"><input name="period" type="month" defaultValue={thisMonth()} className="input" /></Field>
            </div>
          </details>
          <SubmitButton>حفظ المصروف</SubmitButton>
        </form>

        <div className="space-y-4 lg:col-span-2">
          <form className="card flex flex-wrap items-end gap-3 p-4">
            <div><label className="label">الشهر</label><AutoSubmitSelect name="period" defaultValue={period} className="input"><option value="">كل الأشهر</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</AutoSubmitSelect></div>
            <div><label className="label">البند</label><AutoSubmitSelect name="category" defaultValue={sp.category ?? ""} className="input"><option value="">الكل</option>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</AutoSubmitSelect></div>
            <p className="mr-auto text-sm">الإجمالي: <b className="text-lg text-red-600 tabular-nums">{moneyMulti(total)}</b></p>
          </form>
          {byCat.length > 0 && (
            <div className="card space-y-2.5 p-4">
              {byCat.map(([c, v]) => (
                <div key={c} className="flex items-center gap-3 text-sm">
                  <span className="w-48 shrink-0 truncate">{c}</span>
                  <div className="h-2 flex-1 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-gold-400" style={{ width: `${((v.USD + v.SYP / 15000) / Math.max(0.0001, total.USD + total.SYP / 15000)) * 100}%` }} /></div>
                  <span className="min-w-20 text-left font-semibold tabular-nums">{moneyMulti(v)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="card overflow-hidden">
            {rows.length === 0 ? <Empty>لا توجد مصروفات في هذه الفترة</Empty> : (
              <TableWrap><table className="table">
                <thead><tr><th>التاريخ</th><th>البند</th><th>الوصف</th><th>الطريقة</th><th>المبلغ</th><th></th></tr></thead>
                <tbody>{rows.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{dateLabel(e.date)}</td><td>{e.category}</td>
                    <td>{e.description ?? "—"}{e.teacher && <div className="text-xs text-stone-400">{e.teacher}</div>}</td>
                    <td>{e.method ?? "—"}</td><td className="font-semibold tabular-nums text-red-600">{moneyC(e.amount, e.currency)}</td>
                    <td className="text-left"><form action={deleteExpense.bind(null, e.id)}><ConfirmButton message="حذف هذا المصروف؟">حذف</ConfirmButton></form></td>
                  </tr>))}</tbody>
              </table></TableWrap>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
