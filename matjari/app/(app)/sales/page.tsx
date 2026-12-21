"use client";
import { useSP } from "@/lib/page";
import { ExcelButton } from "@/components/FileButtons";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, get, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";
import { addDays, dateTimeLabel, money, today } from "@/lib/utils";
import { I } from "@/components/icons";

export default function SalesPage() {
  const searchParams = useSP() as { from?: string; to?: string; q?: string; pay?: string; ok?: string };
  const u = requireUser("sales");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const from = sp.from || (u.role === "cashier" ? today() : addDays(today(), -6));
  const to = sp.to || today();
  const where = ["s.store_id = ?", "date(s.date) BETWEEN ? AND ?"];
  const p: (string | number)[] = [u.store_id, from, to];
  if (sp.q) { where.push("(s.number LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)"); p.push(`%${sp.q}%`, `%${sp.q}%`, `%${sp.q}%`); }
  if (sp.pay === "debt") where.push("s.on_account > 0");
  if (sp.pay === "other") where.push("s.paid_other > 0");
  if (sp.pay === "discount") where.push("s.discount > 0");
  const rows = all<{ id: number; number: string; date: string; customer: string | null; user: string; total: number; discount: number; paid_cash: number; paid_other: number; on_account: number; exchange_credit: number; items: number; returned: number }>(
    `SELECT s.id, s.number, s.date, c.name AS customer, us.name AS user, s.total, s.discount, s.paid_cash, s.paid_other, s.on_account, s.exchange_credit,
            (SELECT SUM(qty) FROM sale_items WHERE sale_id = s.id) AS items, (SELECT SUM(returned_qty) FROM sale_items WHERE sale_id = s.id) AS returned
       FROM sales s LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN users us ON us.id = s.user_id
      WHERE ${where.join(" AND ")} ORDER BY s.id DESC LIMIT 500`, ...p);
  const tot = rows.reduce((a, r) => ({ t: a.t + r.total, n: a.n + 1, d: a.d + r.discount, debt: a.debt + r.on_account, items: a.items + r.items }), { t: 0, n: 0, d: 0, debt: 0, items: 0 });
  const ret = get<{ v: number }>("SELECT COALESCE(SUM(total),0) AS v FROM returns WHERE store_id = ? AND date(date) BETWEEN ? AND ?", u.store_id, from, to)!.v;

  return (
    <>
      <PageHeader title="فواتير البيع" subtitle="كل عمليات البيع مع طريقة الدفع والمرتجعات"
        actions={<>
          {can(u, "reports") && <ExcelButton q={`type=sales&from=${from}&to=${to}`} className="btn-ghost" label="تقرير الفترة" />}
          <ExcelBar ids={["sales"]} />
          <Link href="/pos" className="btn-gold">{I.pos} بيع جديد</Link>
        </>} />
      <Flash msg={sp.ok} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="عدد الفواتير" value={tot.n} hint={`${tot.items} قطعة`} />
        <Stat label="إجمالي المبيعات" value={M(tot.t)} tone="gold" />
        <Stat label="المرتجعات" value={M(ret)} tone="red" hint={`الصافي ${M(tot.t - ret)}`} />
        <Stat label="مبيعات بالدين" value={M(tot.debt)} tone="blue" hint={tot.d > 0 ? `خصومات ${M(tot.d)}` : undefined} />
      </div>
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4 no-print">
        <div><label className="label">من</label><input type="date" name="from" defaultValue={from} className="input" /></div>
        <div><label className="label">إلى</label><input type="date" name="to" defaultValue={to} className="input" /></div>
        <div className="min-w-48 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} placeholder="رقم الفاتورة أو اسم/هاتف الزبون" className="input" /></div>
        <div><label className="label">النوع</label>
          <AutoSubmitSelect name="pay" defaultValue={sp.pay ?? ""} className="input">
            <option value="">الكل</option><option value="debt">فيها دين</option><option value="other">شام كاش/بطاقة</option><option value="discount">فيها خصم</option>
          </AutoSubmitSelect></div>
        <button className="btn-primary">عرض</button>
      </form>
      <Section title={`الفواتير (${rows.length})`}>
        {rows.length === 0 ? <Empty>لا توجد فواتير في هذه الفترة</Empty> : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>الرقم</th><th>التاريخ</th><th>الزبون</th><th>القطع</th><th>الإجمالي</th><th>الدفع</th><th>الكاشير</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="link font-semibold" href={`/sales/view?id=${r.id}`}>{r.number}</Link></td>
                    <td className="whitespace-nowrap text-stone-500">{dateTimeLabel(r.date)}</td>
                    <td>{r.customer ?? <span className="text-stone-400">نقدي</span>}</td>
                    <td className="tabular-nums">{r.items}{r.returned > 0 && <span className="text-red-600"> (−{r.returned})</span>}</td>
                    <td className="font-semibold tabular-nums">{M(r.total)}{r.discount > 0 && <span className="block text-xs font-normal text-stone-400">خصم {M(r.discount)}</span>}</td>
                    <td className="space-x-1 space-x-reverse">
                      {r.paid_cash > 0 && <Badge tone="green">نقدي</Badge>}
                      {r.paid_other > 0 && <Badge tone="blue">شام كاش</Badge>}
                      {r.on_account > 0 && <Badge tone="amber">دين {M(r.on_account)}</Badge>}
                      {r.exchange_credit > 0 && <Badge tone="gray">استبدال</Badge>}
                    </td>
                    <td className="text-stone-500">{r.user}</td>
                    <td><Link className="link text-xs" href={`/receipt/view?id=${r.id}`}>إيصال</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Section>
    </>
  );
}
