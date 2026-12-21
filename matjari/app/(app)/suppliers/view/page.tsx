"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { PrintButton, SubmitButton } from "@/components/client";
import { dateLabel, money, today, waLink } from "@/lib/utils";
import { I } from "@/components/icons";
import { adjustSupplier, paySupplier, updateSupplier } from "../actions";

const KIND: Record<string, string> = { opening: "رصيد سابق", purchase: "فاتورة شراء", payment: "دفعة", adjust: "تسوية" };

export default function SupplierPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const params = usePageParams();
  const u = requireUser("suppliers");
  const { id } = params;
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const s = get<{ id: number; name: string; phone: string | null; notes: string | null }>("SELECT * FROM suppliers WHERE id = ? AND store_id = ?", Number(id), u.store_id);
  if (!s) notFound();
  let bal = 0;
  const ledger = all<{ id: number; date: string; kind: string; debit: number; credit: number; ref_id: number | null; note: string | null }>(
    "SELECT * FROM supplier_entries WHERE supplier_id = ? ORDER BY date, id", s.id).map((e) => ({ ...e, bal: (bal += e.credit - e.debit) }));
  const wa = waLink(s.phone);
  return (
    <>
      <PageHeader title={s.name} subtitle={s.notes ?? undefined}
        actions={<><Link href="/purchases/new" className="btn-primary">{I.cart} فاتورة شراء</Link>{wa && <a href={wa} target="_blank" className="btn-ghost">{I.whatsapp} واتساب</a>}<PrintButton label="طباعة الكشف" /></>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 grid grid-cols-2 gap-3 no-print"><Stat label="المتبقي له علينا" value={M(bal)} tone={bal > 0 ? "red" : "brand"} /><Stat label="عدد الحركات" value={ledger.length} /></div>
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Section title={`كشف حساب ${s.name}`} className="print-area min-w-0">
          <TableWrap><table className="table">
            <thead><tr><th>التاريخ</th><th>البيان</th><th>له (مشتريات)</th><th>دفعنا</th><th>الرصيد</th></tr></thead>
            <tbody>{ledger.map((e) => (
              <tr key={e.id}><td>{dateLabel(e.date)}</td>
                <td>{KIND[e.kind] ?? e.kind}{e.note && <span className="text-stone-500"> — {e.kind === "purchase" && e.ref_id ? <Link className="link" href={`/purchases/view?id=${e.ref_id}`}>{e.note}</Link> : e.note}</span>}</td>
                <td className="text-red-600">{e.credit ? M(e.credit) : ""}</td><td className="text-emerald-700">{e.debit ? M(e.debit) : ""}</td><td className="font-semibold">{M(e.bal)}</td></tr>
            ))}</tbody>
          </table></TableWrap>
        </Section>
        <div className="space-y-5 no-print">
          <Section title="دفعة للمورد">
            <form action={paySupplier.bind(null, s.id)} className="space-y-3 p-5">
              <input name="amount" inputMode="numeric" required placeholder={`المتبقي ${bal}`} className="input text-lg font-bold" />
              <input type="date" name="date" defaultValue={today()} className="input" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="from_drawer" /> من درج الكاشير</label>
              <input name="note" placeholder="ملاحظة" className="input" />
              <SubmitButton className="btn-primary w-full">تسجيل الدفعة</SubmitButton>
            </form>
          </Section>
          <Section title="تسوية يدوية">
            <form action={adjustSupplier.bind(null, s.id)} className="space-y-3 p-5">
              <div className="flex gap-2"><select name="dir" className="input"><option value="credit">إضافة له (رصيد قديم)</option><option value="debit">خصم (بضاعة مرتجعة/حسم)</option></select>
                <input name="amount" inputMode="numeric" required placeholder="المبلغ" className="input w-28" /></div>
              <input name="note" placeholder="السبب" className="input" />
              <SubmitButton className="btn-ghost w-full">تسجيل</SubmitButton>
            </form>
          </Section>
          <Section title="بيانات المورد">
            <form action={updateSupplier.bind(null, s.id)} className="space-y-3 p-5">
              <input name="name" defaultValue={s.name} required className="input" />
              <input name="phone" defaultValue={s.phone ?? ""} className="input" dir="ltr" />
              <input name="notes" defaultValue={s.notes ?? ""} className="input" />
              <SubmitButton className="btn-ghost w-full">حفظ</SubmitButton>
            </form>
          </Section>
        </div>
      </div>
    </>
  );
}
