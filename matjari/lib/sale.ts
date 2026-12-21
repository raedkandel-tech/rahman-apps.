import { all, get } from "./db";

export type SaleRow = {
  id: number; number: string; date: string; customer_id: number | null; customer_name: string | null; customer_phone: string | null;
  user_name: string | null; subtotal: number; discount: number; total: number; cost_total: number; paid_cash: number; paid_other: number;
  on_account: number; exchange_credit: number; exchange_return_id: number | null; change_given: number; notes: string | null;
};
export type SaleItem = { id: number; variant_id: number | null; name: string; size: string | null; color: string | null; qty: number; price: number; cost: number; total: number; returned_qty: number; barcode: string | null };

export function loadSale(storeId: number, id: number) {
  const sale = get<SaleRow>(
    `SELECT s.*, c.name AS customer_name, c.phone AS customer_phone, u.name AS user_name
       FROM sales s LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.store_id = ?`, id, storeId);
  if (!sale) return null;
  const items = all<SaleItem>("SELECT si.*, v.barcode FROM sale_items si LEFT JOIN variants v ON v.id = si.variant_id WHERE sale_id = ? ORDER BY si.id", id);
  const returns = all<{ id: number; number: string; date: string; total: number; refund_method: string; used_in_sale_id: number | null }>(
    "SELECT id, number, date, total, refund_method, used_in_sale_id FROM returns WHERE sale_id = ? ORDER BY id", id);
  return { sale, items, returns };
}
