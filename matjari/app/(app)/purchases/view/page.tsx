"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Flash, PageHeader, TableWrap } from "@/components/ui";
import { ConfirmButton, PrintButton } from "@/components/client";
import { dateLabel, money } from "@/lib/utils";
import { I } from "@/components/icons";
import { deletePurchaseAction } from "../actions";

export default function PurchasePage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const params = usePageParams();
  const u = requireUser("purchases");
  const { id } = params;
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const p = get<{ id: number; number: string; date: string; supplier: string | null; supplier_id: number | null; supplier_invoice: string | null; total: number; paid: number; paid_from_drawer: number; notes: string | null; user: string }>(
    `SELECT p.*, s.name AS supplier, u.name AS user FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ? AND p.store_id = ?`, Number(id), u.store_id);
  if (!p) notFound();
  const items = all<{ id: number; name: string; qty: number; cost: number; total: number }>("SELECT * FROM purchase_items WHERE purchase_id = ?", p.id);
  return (
    <>
      <PageHeader title={`فاتورة شراء ${p.number}`} subtitle={`${dateLabel(p.date)} · ${p.user}`}
        actions={<><Link href={`/products/labels?purchase=${p.id}`} className="btn-ghost">{I.barcode} ملصقات لهذه البضاعة</Link><PrintButton /></>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="card print-area p-6">
        <div className="mb-4 grid gap-2 text-sm sm:grid-cols-3">
          <p><span className="text-stone-500">المورد: </span>{p.supplier_id ? <Link className="link" href={`/suppliers/view?id=${p.supplier_id}`}>{p.supplier}</Link> : "—"}</p>
          <p><span className="text-stone-500">فاتورة المورد: </span>{p.supplier_invoice ?? "—"}</p>
          <p><span className="text-stone-500">ملاحظات: </span>{p.notes ?? "—"}</p>
        </div>
        <TableWrap><table className="table">
          <thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>سعر الشراء</th><th>المجموع</th></tr></thead>
          <tbody>{items.map((i, k) => <tr key={i.id}><td>{k + 1}</td><td>{i.name}</td><td>{i.qty}</td><td>{M(i.cost)}</td><td className="font-semibold">{M(i.total)}</td></tr>)}</tbody>
        </table></TableWrap>
        <div className="mt-4 mr-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between font-bold"><span>الإجمالي</span><span>{M(p.total)}</span></div>
          <div className="flex justify-between"><span>المدفوع {p.paid_from_drawer ? "(من الدرج)" : ""}</span><span>{M(p.paid)}</span></div>
          <div className="flex justify-between text-red-600"><span>المتبقي</span><span>{M(p.total - p.paid)}</span></div>
        </div>
      </div>
      {can(u, "delete_docs") && (
        <form action={deletePurchaseAction.bind(null, p.id)} className="mt-6 no-print"><ConfirmButton message="إلغاء فاتورة الشراء؟ ستُخصم كمياتها من المخزون ويُلغى قيدها عند المورد.">إلغاء الفاتورة</ConfirmButton></form>
      )}
    </>
  );
}
