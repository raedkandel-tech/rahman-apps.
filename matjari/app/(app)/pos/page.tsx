"use client";
import { useSP } from "@/lib/page";
import { all, get, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { openShift } from "@/lib/ops";
import { money } from "@/lib/utils";
import { SubmitButton } from "@/components/client";
import POS, { type PosVariant } from "./POS";
import { openShiftAction } from "./actions";

export default function PosPage() {
  const searchParams = useSP() as { exchange?: string; customer?: string };
  const u = requireUser("pos");
  const sp = searchParams;
  const store = getStore(u.store_id);
  const shift = openShift(u.store_id);
  if (!shift) {
    return (
      <div className="mx-auto mt-10 max-w-md">
        <form action={openShiftAction} className="card p-7 text-center">
          <p className="text-4xl">🧾</p>
          <h1 className="mt-3 text-xl font-bold text-brand-900">افتح الوردية لبدء البيع</h1>
          <p className="mt-2 text-sm text-stone-500">عُدّ النقود الموجودة في الدرج الآن وأدخلها، ليقارن البرنامج في نهاية اليوم بين المتوقع والموجود فعلاً.</p>
          <label className="label mt-5 text-right">النقد الموجود في الدرج ({store.currency_symbol})</label>
          <input name="opening" inputMode="numeric" defaultValue="0" className="input text-center text-xl font-bold" autoFocus />
          <SubmitButton className="btn-primary mt-4 w-full py-3">فتح الوردية</SubmitButton>
        </form>
      </div>
    );
  }
  const variants = all<PosVariant>(
    `SELECT v.id, v.barcode, v.size, v.color, v.price, v.qty, p.name, COALESCE(c.name,'') AS category
       FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE v.store_id = ? AND v.active = 1 AND p.active = 1 ORDER BY p.name, v.size, v.color`, u.store_id);
  const customers = all<{ id: number; name: string; phone: string | null; balance: number }>(
    `SELECT c.id, c.name, c.phone, COALESCE((SELECT SUM(debit-credit) FROM customer_entries e WHERE e.customer_id = c.id),0) AS balance
       FROM customers c WHERE c.store_id = ? ORDER BY c.name`, u.store_id);
  const exchange = sp.exchange
    ? get<{ id: number; number: string; total: number; customer_id: number | null }>(
        `SELECT r.id, r.number, r.total, s.customer_id FROM returns r JOIN sales s ON s.id = r.sale_id
          WHERE r.id = ? AND r.store_id = ? AND r.refund_method = 'exchange' AND r.used_in_sale_id IS NULL`, Number(sp.exchange), u.store_id) ?? null
    : null;
  const today = get<{ n: number; t: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM sales WHERE store_id = ? AND shift_id = ?", u.store_id, shift.id)!;
  return (
    <POS
      variants={variants}
      customers={customers}
      currency={store.currency_symbol}
      canEditPrice={can(u, "see_cost")}
      allowNegative={!!store.allow_negative_stock}
      exchange={exchange}
      initialCustomer={sp.customer ? Number(sp.customer) : exchange?.customer_id ?? null}
      shiftInfo={`الوردية مفتوحة منذ ${shift.opened_at.slice(11, 16)} · ${today.n} فاتورة · ${money(today.t, store.currency_symbol)}`}
    />
  );
}
