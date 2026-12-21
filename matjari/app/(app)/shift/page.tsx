"use client";
import { useSP } from "@/lib/page";
import { all, get, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { expectedCash, openShift } from "@/lib/ops";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { CASH_KIND, dateTimeLabel, money } from "@/lib/utils";
import { closeAction, moveAction, openAction } from "./actions";

export default function ShiftPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const u = requireUser("pos");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const sh = openShift(u.store_id);
  const all_ = can(u, "shifts_all");

  let body: React.ReactNode;
  if (!sh) {
    body = (
      <form action={openAction} className="card mx-auto max-w-md p-6 text-center">
        <p className="text-4xl">🔓</p>
        <h2 className="mt-2 text-lg font-bold">لا توجد وردية مفتوحة</h2>
        <label className="label mt-4 text-right">النقد الموجود في الدرج الآن</label>
        <input name="opening" inputMode="numeric" defaultValue="0" className="input text-center text-lg font-bold" />
        <SubmitButton className="btn-primary mt-4 w-full">فتح الوردية</SubmitButton>
      </form>
    );
  } else {
    const moves = all<{ id: number; date: string; kind: string; amount: number; note: string | null; user: string }>(
      "SELECT m.id, m.date, m.kind, m.amount, m.note, u.name AS user FROM cash_moves m LEFT JOIN users u ON u.id = m.user_id WHERE m.shift_id = ? ORDER BY m.id DESC", sh.id);
    const sums = all<{ kind: string; v: number }>("SELECT kind, SUM(amount) AS v FROM cash_moves WHERE shift_id = ? GROUP BY kind", sh.id);
    const sales = get<{ n: number; t: number; other: number; debt: number }>(
      "SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t, COALESCE(SUM(paid_other),0) AS other, COALESCE(SUM(on_account),0) AS debt FROM sales WHERE shift_id = ?", sh.id)!;
    const exp = expectedCash(sh.id);
    body = (
      <>
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="النقد المتوقع في الدرج" value={M(exp)} tone="gold" hint={`افتتاحي ${M(sh.opening_cash)}`} />
          <Stat label="مبيعات الوردية" value={M(sales.t)} hint={`${sales.n} فاتورة`} />
          <Stat label="شام كاش / بطاقة" value={M(sales.other)} tone="blue" hint="لا تدخل الدرج" />
          <Stat label="مبيعات بالدين" value={M(sales.debt)} tone="red" />
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <Section title="ملخص حركة الدرج" className="lg:col-span-1">
            <div className="divide-y divide-stone-100 text-sm">
              <div className="flex justify-between px-5 py-2.5"><span>الرصيد الافتتاحي</span><b>{M(sh.opening_cash)}</b></div>
              {sums.map((s) => <div key={s.kind} className="flex justify-between px-5 py-2.5"><span>{CASH_KIND[s.kind] ?? s.kind}</span><b className={s.v < 0 ? "text-red-600" : "text-emerald-700"}>{M(s.v)}</b></div>)}
              <div className="flex justify-between bg-brand-50 px-5 py-3 font-bold"><span>المتوقع</span><span>{M(exp)}</span></div>
            </div>
          </Section>
          <Section title="إيداع / سحب من الدرج">
            <form action={moveAction} className="space-y-3 p-5">
              <div className="flex gap-2">
                <label className="flex flex-1 items-center gap-2 rounded-lg border p-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50"><input type="radio" name="kind" value="withdrawal" defaultChecked /> سحب</label>
                <label className="flex flex-1 items-center gap-2 rounded-lg border p-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50"><input type="radio" name="kind" value="deposit" /> إيداع (فراطة)</label>
              </div>
              <input name="amount" inputMode="numeric" required placeholder="المبلغ" className="input" />
              <input name="note" placeholder="السبب (مثال: سحب صاحب المحل)" className="input" />
              <SubmitButton className="btn-ghost w-full">تسجيل</SubmitButton>
              <p className="text-xs text-stone-500">لتسجيل مصروف (كهرباء، أكياس...) استخدم صفحة المصاريف واختر «من الدرج».</p>
            </form>
          </Section>
          <Section title="إغلاق الوردية (جرد الدرج)">
            <form action={closeAction} className="space-y-3 p-5">
              <p className="text-sm text-stone-600">عُدّ النقود في الدرج وأدخل المبلغ الفعلي. سيحسب البرنامج الفرق (عجز أو زيادة).</p>
              <input name="counted" inputMode="numeric" required placeholder={`المتوقع ${exp}`} className="input text-lg font-bold" />
              <input name="notes" placeholder="ملاحظات" className="input" />
              <SubmitButton className="btn-danger w-full">إغلاق الوردية</SubmitButton>
            </form>
          </Section>
        </div>
        <Section title={`حركات الدرج في هذه الوردية (منذ ${dateTimeLabel(sh.opened_at)} — ${sh.user_name})`} className="mt-5">
          {moves.length === 0 ? <Empty>لا حركات بعد</Empty> : (
            <TableWrap><table className="table">
              <thead><tr><th>الوقت</th><th>النوع</th><th>المبلغ</th><th>البيان</th><th>الموظف</th></tr></thead>
              <tbody>{moves.map((m) => (
                <tr key={m.id}><td className="text-stone-500">{m.date.slice(11, 16)}</td><td>{CASH_KIND[m.kind] ?? m.kind}</td>
                  <td className={`font-semibold tabular-nums ${m.amount < 0 ? "text-red-600" : "text-emerald-700"}`}>{M(m.amount)}</td><td>{m.note}</td><td className="text-stone-500">{m.user}</td></tr>
              ))}</tbody>
            </table></TableWrap>
          )}
        </Section>
      </>
    );
  }

  const history = all_ ? all<{ id: number; opened_at: string; closed_at: string; opening_cash: number; expected_cash: number; counted_cash: number; notes: string | null; user: string; sales: number }>(
    `SELECT s.*, u.name AS user, (SELECT COALESCE(SUM(total),0) FROM sales WHERE shift_id = s.id) AS sales
       FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.store_id = ? AND s.closed_at IS NOT NULL ORDER BY s.id DESC LIMIT 60`, u.store_id) : [];

  return (
    <>
      <PageHeader title="الصندوق والوردية" subtitle="تتبّع النقد في الدرج: الافتتاح، المبيعات، المرتجعات، السحب والإيداع، ثم الجرد عند الإغلاق" />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      {body}
      {all_ && (
        <Section title="الورديات السابقة" className="mt-6">
          {history.length === 0 ? <Empty>لا توجد ورديات مغلقة</Empty> : (
            <TableWrap><table className="table">
              <thead><tr><th>الفتح</th><th>الإغلاق</th><th>الموظف</th><th>المبيعات</th><th>المتوقع</th><th>الفعلي</th><th>الفرق</th><th>ملاحظات</th></tr></thead>
              <tbody>{history.map((h) => {
                const d = h.counted_cash - h.expected_cash;
                return (
                  <tr key={h.id}><td className="whitespace-nowrap">{dateTimeLabel(h.opened_at)}</td><td className="whitespace-nowrap">{dateTimeLabel(h.closed_at)}</td><td>{h.user}</td>
                    <td className="tabular-nums">{M(h.sales)}</td><td className="tabular-nums">{M(h.expected_cash)}</td><td className="tabular-nums">{M(h.counted_cash)}</td>
                    <td>{Math.abs(d) < 0.01 ? <Badge tone="green">مطابق</Badge> : <Badge tone={d < 0 ? "red" : "amber"}>{d < 0 ? "عجز" : "زيادة"} {M(Math.abs(d))}</Badge>}</td><td className="text-xs">{h.notes}</td></tr>
                );
              })}</tbody>
            </table></TableWrap>
          )}
        </Section>
      )}
    </>
  );
}
