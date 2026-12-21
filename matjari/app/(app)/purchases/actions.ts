import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { createPurchase, deletePurchase, OpError, type PurchaseInput } from "@/lib/ops";
import { run } from "@/lib/db";

export async function submitPurchase(input: PurchaseInput & { new_supplier?: string }): Promise<{ id?: number; error?: string }> {
  const u = await requireUser("purchases");
  try {
    let supplierId = input.supplier_id;
    if (!supplierId && input.new_supplier?.trim())
      supplierId = Number(run("INSERT INTO suppliers (store_id, name) VALUES (?, ?)", u.store_id, input.new_supplier.trim()).lastInsertRowid);
    const id = createPurchase(u, { ...input, supplier_id: supplierId });
    return { id };
  } catch (e) {
    return { error: e instanceof OpError ? e.message : (e as Error).message };
  }
}

export async function deletePurchaseAction(id: number) {
  const u = await requireUser("delete_docs");
  try { deletePurchase(u, id); } catch (e) {
    if (e instanceof OpError) redirect(`/purchases/view?id=${id}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect("/purchases?ok=" + encodeURIComponent("تم إلغاء فاتورة الشراء وخصم الكميات"));
}
