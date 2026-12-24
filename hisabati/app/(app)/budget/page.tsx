"use client";
import { useSP } from "@/lib/page";
import { all, currency } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets, billsFor, budgets, spendByCategory } from "@/lib/data";
import { Badge, Empty, Flash, PageHeader, Section, Stat } from "@/components/ui";
import { ExcelBar } from "@/components/ExcelTools";
import { ConfirmButton, SubmitButton } from "@/components/client";
import BudgetBar from "@/components/BudgetBar";
import { CURRENCIES, money, moneyC, monthEnd, monthLabel, thisMonth } from "@/lib/utils";
import { addBill, addCategory, deleteBill, payBill, saveBudgets, toggleCategory } from "./actions";

export default function BudgetPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  requireUser();
  const sp = searchParams;
  const { symbol, decimals } = currency();
  const M = (n: number) => money(n, symbol, decimals);
  const m = thisMonth();
  const cats = all<{ id: number; name: string; type: string; icon: string | null; budget: number | null; active: number }>("SELECT * FROM categories ORDER BY type DESC, active DESC, id");
  const spent = new Map(spendByCategory(`${m}-01`, monthEnd(m)).map((s) => [s.id, s.v])); // main currency only
  const bs = budgets(m);
  const totalBudget = bs.reduce((a, b) => a + b.budget, 0), totalSpent = bs.reduce((a, b) => a + b.spent, 0);
  const bills = billsFor(m);
  const wallets = activeWallets();
  const day = new Date().getDate();
  return (
    <>
      <PageHeader title="الميزانية والالتزامات" subtitle={`حدّد سقفاً شهرياً لكل بند — ${monthLabel(m)} — بالـ${CURRENCIES[currency().code].label}`} actions={<ExcelBar ids={["categories", "bills"]} />} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="الميزانية الشهرية" value={M(totalBudget)} />
        <Stat label="المصروف منها" value={M(totalSpent)} tone="red" hint={totalBudget ? `${Math.round((totalSpent / totalBudget) * 100)}٪` : undefined} />
        <Stat label="المتبقي" value={M(totalBudget - totalSpent)} tone="gold" />
        <Stat label="التزامات الشهر" value={M(bills.filter((b) => b.type === "expense").reduce((a, b) => a + b.amount, 0))} tone="blue" hint={`${bills.filter((b) => !b.paid_id).length} لم تُدفع`} />
      </div>
      {bs.length > 0 && (
        <Section title="متابعة الميزانية هذا الشهر" className="mb-5">
          <div className="grid gap-x-8 gap-y-4 p-5 md:grid-cols-2">{bs.map((b) => <BudgetBar key={b.id} {...b} M={M} />)}</div>
        </Section>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="بنود المصاريف وسقف كل بند">
          <form action={saveBudgets}>
            <table className="table">
              <thead><tr><th>البند</th><th>صُرف هذا الشهر</th><th>الميزانية الشهرية</th><th></th></tr></thead>
              <tbody>{cats.filter((c) => c.type === "expense").map((c) => (
                <tr key={c.id} className={c.active ? "" : "opacity-40"}>
                  <td>{c.icon} {c.name}</td><td className="tabular-nums">{M(spent.get(c.id) ?? 0)}</td>
                  <td><input name={`b_${c.id}`} defaultValue={c.budget ?? ""} inputMode="decimal" placeholder="بلا سقف" className="input w-32 py-1" /></td>
                  <td><button formAction={toggleCategory.bind(null, c.id)} className="text-xs text-stone-500 hover:underline">{c.active ? "إخفاء" : "إظهار"}</button></td>
                </tr>
              ))}</tbody>
            </table>
            <div className="border-t border-stone-100 p-4"><SubmitButton>حفظ الميزانية</SubmitButton></div>
          </form>
        </Section>
        <div className="space-y-5">
          <Section title="الالتزامات الشهرية الثابتة">
            {bills.length === 0 ? <Empty>أضف التزاماتك الثابتة (إيجار، إنترنت، قسط...) ليذكّرك البرنامج بها كل شهر</Empty> : (
              <ul className="divide-y divide-stone-100">{bills.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                  <div><b>{b.icon} {b.name}</b> <span className="text-stone-500">يوم {b.day} من كل شهر</span>
                    <span className="block font-semibold tabular-nums">{moneyC(b.amount, b.cur)}</span></div>
                  <div className="flex items-center gap-2">
                    {b.paid_id ? <Badge tone="green">✓ سُجّل هذا الشهر</Badge> : (
                      <form action={payBill.bind(null, b.id)} className="flex items-center gap-1.5">
                        {b.day < day ? <Badge tone="red">متأخر</Badge> : <Badge tone="amber">قادم</Badge>}
                        <select name="wallet_id" defaultValue={b.wallet_id ?? undefined} className="input w-32 py-1 text-xs">{wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                        <SubmitButton className="btn-primary btn-sm">{b.type === "income" ? "استلمت" : "دفعت"}</SubmitButton>
                      </form>
                    )}
                    <form action={deleteBill.bind(null, b.id)}><ConfirmButton className="text-xs text-red-500" message="إيقاف هذا الالتزام؟">✕</ConfirmButton></form>
                  </div>
                </li>
              ))}</ul>
            )}
            <form action={addBill} className="grid grid-cols-2 gap-2 border-t border-stone-100 p-4">
              <input name="name" required placeholder="الاسم (إيجار البيت)" className="input col-span-2" />
              <input name="amount" required inputMode="decimal" placeholder="المبلغ" className="input" />
              <input name="day" inputMode="numeric" placeholder="يوم الاستحقاق (1-28)" className="input" />
              <select name="type" className="input"><option value="expense">التزام (مصروف)</option><option value="income">دخل ثابت (راتب)</option></select>
              <select name="category_id" className="input"><option value="">البند</option>{cats.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select>
              <select name="wallet_id" className="input col-span-2"><option value="">المحفظة الافتراضية</option>{wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              <SubmitButton className="btn-ghost col-span-2">إضافة التزام</SubmitButton>
            </form>
          </Section>
          <Section title="بنود الدخل">
            <ul className="flex flex-wrap gap-2 p-5">{cats.filter((c) => c.type === "income").map((c) => <li key={c.id}><Badge tone="green">{c.icon} {c.name}</Badge></li>)}</ul>
          </Section>
          <Section title="بند جديد">
            <form action={addCategory} className="grid grid-cols-2 gap-2 p-4">
              <input name="name" required placeholder="اسم البند" className="input" />
              <select name="type" className="input"><option value="expense">مصروف</option><option value="income">دخل</option></select>
              <input name="icon" placeholder="رمز (إيموجي) اختياري" className="input" />
              <input name="budget" inputMode="decimal" placeholder="الميزانية الشهرية" className="input" />
              <SubmitButton className="btn-ghost col-span-2">إضافة</SubmitButton>
            </form>
          </Section>
        </div>
      </div>
    </>
  );
}
