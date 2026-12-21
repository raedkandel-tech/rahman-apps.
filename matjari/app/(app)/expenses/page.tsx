"use client";
import { useSP } from "@/lib/page";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ExcelBar } from "@/components/ExcelTools";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { EXPENSE_CATEGORIES, dateLabel, money, monthLabel, thisMonth, today } from "@/lib/utils";
import { addExpenseAction, deleteExpenseAction } from "./actions";

export default function ExpensesPage() {
  const searchParams = useSP() as { m?: string; ok?: string; err?: string };
  const u = requireUser("expenses");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const m = sp.m || thisMonth();
  const rows = all<{ id: number; category: string; description: string | null; amount: number; date: string; from_drawer: number; user: string }>(
    "SELECT e.*, us.name AS user FROM expenses e LEFT JOIN users us ON us.id = e.user_id WHERE e.store_id = ? AND substr(e.date,1,7) = ? ORDER BY e.date DESC, e.id DESC", u.store_id, m);
  const byCat = all<{ category: string; v: number }>("SELECT category, SUM(amount) AS v FROM expenses WHERE store_id = ? AND substr(date,1,7) = ? GROUP BY category ORDER BY v DESC", u.store_id, m);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  return (
    <>
      <PageHeader title="المصاريف" subtitle={`مصاريف ${monthLabel(m)}: إيجار، كهرباء، رواتب...`} actions={<ExcelBar ids={["expenses"]} />} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <form className="flex items-end gap-2"><div><label className="label">الشهر</label><input type="month" name="m" defaultValue={m} className="input" /></div><button className="btn-ghost">عرض</button></form>
            <div className="flex-1" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="إجمالي المصاريف" value={M(total)} tone="red" />
            {byCat.slice(0, 3).map((c) => <Stat key={c.category} label={c.category} value={M(c.v)} />)}
          </div>
          <Section title={`المصاريف (${rows.length})`}>
            {rows.length === 0 ? <Empty>لا توجد مصاريف في هذا الشهر</Empty> : (
              <TableWrap><table className="table">
                <thead><tr><th>التاريخ</th><th>البند</th><th>البيان</th><th>المبلغ</th><th>الدفع</th><th>بواسطة</th><th></th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.id}><td>{dateLabel(r.date)}</td><td><Badge>{r.category}</Badge></td><td>{r.description}</td><td className="font-semibold">{M(r.amount)}</td>
                    <td>{r.from_drawer ? <Badge tone="amber">من الدرج</Badge> : <span className="text-xs text-stone-400">من خارج الدرج</span>}</td><td className="text-stone-500">{r.user}</td>
                    <td><form action={deleteExpenseAction.bind(null, r.id)}><ConfirmButton className="text-xs text-red-500 hover:underline" message="حذف المصروف؟">حذف</ConfirmButton></form></td></tr>
                ))}</tbody>
              </table></TableWrap>
            )}
          </Section>
        </div>
        <Section title="مصروف جديد" className="self-start">
          <form action={addExpenseAction} className="space-y-3 p-5">
            <select name="category" className="input">{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            <input name="amount" inputMode="numeric" required placeholder="المبلغ *" className="input text-lg font-bold" />
            <input name="description" placeholder="البيان (مثال: إيجار شهر 12)" className="input" />
            <input type="date" name="date" defaultValue={today()} className="input" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="from_drawer" /> دُفع من درج الكاشير (الوردية المفتوحة)</label>
            <SubmitButton className="btn-primary w-full">تسجيل</SubmitButton>
          </form>
        </Section>
      </div>
    </>
  );
}
