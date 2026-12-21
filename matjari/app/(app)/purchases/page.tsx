"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ExcelBar } from "@/components/ExcelTools";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { dateLabel, money, thisMonth } from "@/lib/utils";
import { I } from "@/components/icons";

export default function PurchasesPage() {
  const searchParams = useSP() as { m?: string; ok?: string };
  const u = requireUser("purchases");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const m = sp.m || thisMonth();
  const rows = all<{ id: number; number: string; date: string; supplier: string | null; supplier_id: number | null; supplier_invoice: string | null; total: number; paid: number; items: number }>(
    `SELECT p.id, p.number, p.date, s.name AS supplier, p.supplier_id, p.supplier_invoice, p.total, p.paid, (SELECT SUM(qty) FROM purchase_items WHERE purchase_id = p.id) AS items
       FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.store_id = ? AND substr(p.date,1,7) = ? ORDER BY p.date DESC, p.id DESC`, u.store_id, m);
  const t = rows.reduce((a, r) => ({ total: a.total + r.total, paid: a.paid + r.paid, items: a.items + r.items }), { total: 0, paid: 0, items: 0 });
  return (
    <>
      <PageHeader title="المشتريات" subtitle="فواتير الشراء من الموردين" actions={<><ExcelBar ids={["purchases"]} /><Link href="/purchases/new" className="btn-primary">{I.plus} فاتورة شراء</Link></>} />
      <Flash msg={sp.ok} />
      <form className="mb-4 flex items-end gap-2"><div><label className="label">الشهر</label><input type="month" name="m" defaultValue={m} className="input" /></div><button className="btn-ghost">عرض</button></form>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="إجمالي المشتريات" value={M(t.total)} hint={`${t.items} قطعة`} tone="gold" />
        <Stat label="المدفوع" value={M(t.paid)} />
        <Stat label="المتبقي (دين للموردين)" value={M(t.total - t.paid)} tone="red" />
      </div>
      <Section title={`فواتير الشراء (${rows.length})`}>
        {rows.length === 0 ? <Empty>لا توجد مشتريات في هذا الشهر</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>الرقم</th><th>التاريخ</th><th>المورد</th><th>القطع</th><th>الإجمالي</th><th>المدفوع</th><th>الحالة</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}><td><Link className="link font-semibold" href={`/purchases/view?id=${r.id}`}>{r.number}</Link>{r.supplier_invoice && <span className="block text-xs text-stone-400">{r.supplier_invoice}</span>}</td>
                <td>{dateLabel(r.date)}</td><td>{r.supplier_id ? <Link className="link" href={`/suppliers/view?id=${r.supplier_id}`}>{r.supplier}</Link> : "—"}</td><td>{r.items}</td>
                <td className="font-semibold tabular-nums">{M(r.total)}</td><td className="tabular-nums">{M(r.paid)}</td>
                <td>{r.paid >= r.total ? <Badge tone="green">مدفوعة</Badge> : r.paid > 0 ? <Badge tone="amber">جزئي</Badge> : <Badge tone="red">آجل</Badge>}</td></tr>
            ))}</tbody>
          </table></TableWrap>
        )}
      </Section>
    </>
  );
}
