"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { ConfirmButton, PrintButton, SubmitButton } from "@/components/client";
import { dateLabel, dateTimeLabel, fillTemplate, money, today, waLink } from "@/lib/utils";
import { I } from "@/components/icons";
import Logo from "@/components/Logo";
import { adjustAction, deleteCustomer, payAction, updateCustomer } from "../actions";

const KIND: Record<string, string> = { opening: "رصيد سابق", sale: "فاتورة بيع", payment: "دفعة", return: "مرتجع", adjust: "تسوية" };

export default function CustomerPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const params = usePageParams();
  const u = requireUser("customers");
  const { id } = params;
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const c = get<{ id: number; name: string; phone: string | null; notes: string | null; created_at: string }>("SELECT * FROM customers WHERE id = ? AND store_id = ?", Number(id), u.store_id);
  if (!c) notFound();
  const entries = all<{ id: number; date: string; kind: string; debit: number; credit: number; ref_id: number | null; note: string | null; user: string | null }>(
    "SELECT e.*, us.name AS user FROM customer_entries e LEFT JOIN users us ON us.id = e.user_id WHERE e.customer_id = ? ORDER BY e.date, e.id", c.id);
  let run_ = 0;
  const ledger = entries.map((e) => ({ ...e, bal: (run_ += e.debit - e.credit) }));
  const balance = run_;
  const sales = all<{ id: number; number: string; date: string; total: number; on_account: number }>("SELECT id, number, date, total, on_account FROM sales WHERE customer_id = ? ORDER BY id DESC LIMIT 20", c.id);
  const stats = get<{ n: number; t: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM sales WHERE customer_id = ?", c.id)!;
  const wa = waLink(c.phone, fillTemplate(st.wa_debt_template ?? "", { "الاسم": c.name, "المحل": st.name, "المبلغ": M(balance) }));

  return (
    <>
      <PageHeader title={c.name} subtitle={<span dir="ltr">{c.phone ?? ""}</span>}
        actions={<>
          <Link href={`/pos?customer=${c.id}`} className="btn-gold">{I.pos} بيع لهذا الزبون</Link>
          {wa && balance > 0 && <a href={wa} target="_blank" className="btn-ghost">{I.whatsapp} تذكير بالدين</a>}
          <PrintButton label="طباعة كشف الحساب" />
        </>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 no-print">{sp.err}</div>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 no-print">
        <Stat label={balance >= 0 ? "الرصيد المستحق عليه" : "رصيد له عندنا"} value={M(Math.abs(balance))} tone={balance > 0 ? "red" : "brand"} />
        <Stat label="عدد الفواتير" value={stats.n} />
        <Stat label="مجموع مشترياته" value={M(stats.t)} tone="gold" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="card print-area min-w-0 overflow-hidden">
          <div className="hidden items-center justify-between border-b p-5 print:flex">
            <div className="flex items-center gap-3"><Logo size={44} /><div><p className="text-lg font-bold">{st.name}</p><p className="text-xs">{st.phone}</p></div></div>
            <div className="text-left text-sm"><p className="font-bold">كشف حساب زبون</p><p>{c.name}</p><p>بتاريخ {dateLabel(today())}</p></div>
          </div>
          <div className="border-b border-stone-100 px-5 py-3.5 font-bold text-brand-900 print:hidden">كشف الحساب</div>
          <TableWrap>
            <table className="table">
              <thead><tr><th>التاريخ</th><th>البيان</th><th>عليه (مدين)</th><th>له (دائن)</th><th>الرصيد</th></tr></thead>
              <tbody>
                {ledger.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-stone-400">لا توجد حركات</td></tr>}
                {ledger.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-stone-500">{dateTimeLabel(e.date)}</td>
                    <td>{KIND[e.kind] ?? e.kind}{e.kind === "sale" && e.ref_id ? <> — <Link className="link" href={`/sales/view?id=${e.ref_id}`}>{e.note?.replace("فاتورة ", "")}</Link></> : e.note && <span className="text-stone-500"> — {e.note}</span>}</td>
                    <td className="tabular-nums text-red-600">{e.debit ? M(e.debit) : ""}</td>
                    <td className="tabular-nums text-emerald-700">{e.credit ? M(e.credit) : ""}</td>
                    <td className="font-semibold tabular-nums">{M(e.bal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="bg-stone-50 font-bold"><td colSpan={4} className="px-4 py-3">الرصيد النهائي</td><td className="px-4 py-3">{M(balance)}</td></tr></tfoot>
            </table>
          </TableWrap>
        </div>
        <div className="space-y-5 no-print">
          <Section title="تسجيل دفعة من الزبون">
            <form action={payAction.bind(null, c.id)} className="space-y-3 p-5">
              <input name="amount" inputMode="numeric" required placeholder={balance > 0 ? `المستحق ${balance}` : "المبلغ"} className="input text-lg font-bold" />
              <select name="method" className="input"><option value="cash">نقداً (يدخل الدرج)</option><option value="other">شام كاش / تحويل</option></select>
              <input name="note" placeholder="ملاحظة" className="input" />
              <SubmitButton className="btn-primary w-full">تسجيل الدفعة</SubmitButton>
            </form>
          </Section>
          {can(u, "see_cost") && (
            <Section title="تسوية يدوية">
              <form action={adjustAction.bind(null, c.id)} className="space-y-3 p-5">
                <div className="flex gap-2"><select name="dir" className="input"><option value="debit">إضافة دين (دفتر قديم)</option><option value="credit">خصم / مسامحة</option></select>
                  <input name="amount" inputMode="numeric" required placeholder="المبلغ" className="input w-28" /></div>
                <input name="note" placeholder="السبب" className="input" />
                <SubmitButton className="btn-ghost w-full">تسجيل</SubmitButton>
              </form>
            </Section>
          )}
          <Section title="آخر الفواتير">
            <ul className="divide-y divide-stone-100 text-sm">
              {sales.map((s) => <li key={s.id}><Link href={`/sales/view?id=${s.id}`} className="flex justify-between px-5 py-2 hover:bg-stone-50"><span>{s.number} <span className="text-xs text-stone-400">{dateLabel(s.date)}</span></span><span>{M(s.total)}</span></Link></li>)}
              {sales.length === 0 && <li className="px-5 py-4 text-stone-400">لا توجد</li>}
            </ul>
          </Section>
          <Section title="بيانات الزبون">
            <form action={updateCustomer.bind(null, c.id)} className="space-y-3 p-5">
              <input name="name" defaultValue={c.name} required className="input" />
              <input name="phone" defaultValue={c.phone ?? ""} className="input" dir="ltr" />
              <input name="notes" defaultValue={c.notes ?? ""} placeholder="ملاحظات" className="input" />
              <SubmitButton className="btn-ghost w-full">حفظ</SubmitButton>
            </form>
            {can(u, "delete_docs") && ledger.length === 0 && sales.length === 0 && <form action={deleteCustomer.bind(null, c.id)} className="px-5 pb-5"><ConfirmButton>حذف الزبون</ConfirmButton></form>}
          </Section>
        </div>
      </div>
    </>
  );
}
