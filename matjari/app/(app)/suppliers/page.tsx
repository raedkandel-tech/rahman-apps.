"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ExcelBar } from "@/components/ExcelTools";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { dateLabel, money } from "@/lib/utils";
import { addSupplier } from "./actions";

export default function SuppliersPage() {
  const searchParams = useSP() as Record<string, string | undefined>;
  const u = requireUser("suppliers");
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const rows = all<{ id: number; name: string; phone: string | null; balance: number; purchases: number; last: string | null }>(
    `SELECT s.id, s.name, s.phone, COALESCE((SELECT SUM(credit-debit) FROM supplier_entries e WHERE e.supplier_id = s.id),0) AS balance,
            (SELECT COALESCE(SUM(total),0) FROM purchases WHERE supplier_id = s.id) AS purchases, (SELECT MAX(date) FROM purchases WHERE supplier_id = s.id) AS last
       FROM suppliers s WHERE s.store_id = ? ORDER BY balance DESC, s.name`, u.store_id);
  const owed = rows.reduce((a, r) => a + Math.max(0, r.balance), 0);
  return (
    <>
      <PageHeader title="الموردون" subtitle="حسابات تجار الجملة: المشتريات، الدفعات، والمتبقي لهم" actions={<><ExcelBar ids={["suppliers"]} /><Link href="/purchases/new" className="btn-primary">فاتورة شراء</Link></>} />
      <Flash msg={searchParams.ok} />
      <div className="mb-5 grid grid-cols-2 gap-3"><Stat label="المستحق للموردين" value={M(owed)} tone="red" /><Stat label="عدد الموردين" value={rows.length} /></div>
      <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
        <Section title="الموردون">
          {rows.length === 0 ? <Empty>لا يوجد موردون</Empty> : (
            <TableWrap><table className="table">
              <thead><tr><th>المورد</th><th>الهاتف</th><th>المتبقي له</th><th>مجموع المشتريات</th><th>آخر شراء</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}><td><Link className="link font-semibold" href={`/suppliers/view?id=${r.id}`}>{r.name}</Link></td><td dir="ltr" className="text-right text-stone-500">{r.phone ?? "—"}</td>
                  <td>{r.balance > 0.009 ? <Badge tone="red">{M(r.balance)}</Badge> : <Badge tone="green">مسدد</Badge>}</td><td>{M(r.purchases)}</td><td className="text-stone-500">{dateLabel(r.last)}</td></tr>
              ))}</tbody>
            </table></TableWrap>
          )}
        </Section>
        <Section title="مورد جديد" className="self-start">
          <form action={addSupplier} className="space-y-3 p-5">
            <input name="name" required placeholder="اسم المورد / التاجر *" className="input" />
            <input name="phone" placeholder="الهاتف" className="input" dir="ltr" />
            <input name="opening" inputMode="numeric" placeholder="رصيد سابق له علينا (اختياري)" className="input" />
            <input name="notes" placeholder="ملاحظات (العنوان، نوع البضاعة...)" className="input" />
            <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
          </form>
        </Section>
      </div>
    </>
  );
}
