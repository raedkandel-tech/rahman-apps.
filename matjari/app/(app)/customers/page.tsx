"use client";
import { useSP } from "@/lib/page";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, SubmitButton } from "@/components/client";
import { dateLabel, fillTemplate, money, waLink } from "@/lib/utils";
import { I } from "@/components/icons";
import { addCustomer } from "./actions";

export default function CustomersPage() {
  const searchParams = useSP() as { q?: string; f?: string; ok?: string };
  const u = requireUser("customers");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  let rows = all<{ id: number; name: string; phone: string | null; balance: number; last_sale: string | null; total: number; last_pay: string | null }>(
    `SELECT c.id, c.name, c.phone,
            COALESCE((SELECT SUM(debit-credit) FROM customer_entries e WHERE e.customer_id = c.id),0) AS balance,
            (SELECT MAX(date) FROM sales WHERE customer_id = c.id) AS last_sale,
            (SELECT COALESCE(SUM(total),0) FROM sales WHERE customer_id = c.id) AS total,
            (SELECT MAX(date) FROM customer_entries WHERE customer_id = c.id AND kind = 'payment') AS last_pay
       FROM customers c WHERE c.store_id = ? ${sp.q ? "AND (c.name LIKE ? OR c.phone LIKE ?)" : ""} ORDER BY c.name`,
    u.store_id, ...(sp.q ? [`%${sp.q}%`, `%${sp.q}%`] : []));
  const debtors = rows.filter((r) => r.balance > 0.009);
  const totalDebt = debtors.reduce((a, r) => a + r.balance, 0);
  if (sp.f === "debt") rows = debtors.sort((a, b) => b.balance - a.balance);
  if (sp.f === "credit") rows = rows.filter((r) => r.balance < -0.009);
  return (
    <>
      <PageHeader title="الزبائن والديون" subtitle="دفتر الديون: كل زبون له كشف حساب بالمشتريات والدفعات" actions={<ExcelBar ids={["customers"]} />} />
      <Flash msg={sp.ok} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="إجمالي الديون على الزبائن" value={M(totalDebt)} tone="red" href="/customers?f=debt" />
        <Stat label="زبائن عليهم دين" value={debtors.length} tone="gold" />
        <Stat label="عدد الزبائن" value={rows.length} icon={I.users} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
            <div className="min-w-52 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} placeholder="الاسم أو الهاتف" className="input" /></div>
            <div><label className="label">عرض</label><AutoSubmitSelect name="f" defaultValue={sp.f ?? ""} className="input"><option value="">الكل</option><option value="debt">عليهم دين</option><option value="credit">لهم رصيد</option></AutoSubmitSelect></div>
            <button className="btn-primary">بحث</button>
          </form>
          <Section title={`الزبائن (${rows.length})`}>
            {rows.length === 0 ? <Empty>لا يوجد زبائن</Empty> : (
              <TableWrap><table className="table">
                <thead><tr><th>الاسم</th><th>الهاتف</th><th>الرصيد</th><th>مجموع مشترياته</th><th>آخر شراء</th><th>آخر دفعة</th><th></th></tr></thead>
                <tbody>{rows.map((r) => {
                  const wa = r.balance > 0 ? waLink(r.phone, fillTemplate(st.wa_debt_template ?? "", { "الاسم": r.name, "المحل": st.name, "المبلغ": M(r.balance) })) : null;
                  return (
                    <tr key={r.id}>
                      <td><Link className="link font-semibold" href={`/customers/view?id=${r.id}`}>{r.name}</Link></td>
                      <td dir="ltr" className="text-right text-stone-500">{r.phone ?? "—"}</td>
                      <td>{r.balance > 0.009 ? <Badge tone="red">عليه {M(r.balance)}</Badge> : r.balance < -0.009 ? <Badge tone="green">له {M(-r.balance)}</Badge> : <span className="text-stone-400">0</span>}</td>
                      <td className="tabular-nums">{M(r.total)}</td><td className="text-stone-500">{dateLabel(r.last_sale)}</td><td className="text-stone-500">{dateLabel(r.last_pay)}</td>
                      <td>{wa && <a href={wa} target="_blank" className="text-emerald-600" title="تذكير واتساب">{I.whatsapp}</a>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></TableWrap>
            )}
          </Section>
        </div>
        <Section title="زبون جديد" className="self-start">
          <form action={addCustomer} className="space-y-3 p-5">
            <input name="name" required placeholder="الاسم *" className="input" />
            <input name="phone" placeholder="الهاتف (09xxxxxxxx)" className="input" dir="ltr" />
            <input name="opening" inputMode="numeric" placeholder="دين سابق من الدفتر القديم (اختياري)" className="input" />
            <input name="notes" placeholder="ملاحظات" className="input" />
            <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
          </form>
        </Section>
      </div>
    </>
  );
}
