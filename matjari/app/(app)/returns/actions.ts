import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { createReturn, OpError, refundExchange } from "@/lib/ops";
import { all } from "@/lib/db";
import { str } from "@/lib/utils";

export async function returnAction(saleId: number, saleNo: string, fd: FormData) {
  const u = await requireUser("returns");
  const method = str(fd, "method") as "cash" | "account" | "exchange";
  const items = all<{ id: number }>("SELECT id FROM sale_items WHERE sale_id = ?", saleId)
    .map((i) => ({ sale_item_id: i.id, qty: Number(fd.get(`q_${i.id}`) || 0) }));
  let rid: number;
  try {
    rid = createReturn(u, { sale_id: saleId, items, method, notes: str(fd, "notes") || null });
  } catch (e) {
    if (e instanceof OpError) redirect(`/returns?sale=${encodeURIComponent(saleNo)}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  if (method === "exchange") redirect(`/pos?exchange=${rid}`);
  redirect(`/returns?ok=${encodeURIComponent(method === "cash" ? "تم المرتجع — أعِد المبلغ للزبون من الدرج" : "تم المرتجع وخُصمت القيمة من حساب الزبون")}`);
}

export async function refundExchangeAction(id: number) {
  const u = await requireUser("returns");
  try {
    refundExchange(u, id);
  } catch (e) {
    if (e instanceof OpError) redirect(`/returns?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/returns?ok=${encodeURIComponent("تم إرجاع رصيد الاستبدال نقداً")}`);
}
