import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { deleteSale, OpError } from "@/lib/ops";

export async function deleteSaleAction(id: number) {
  const u = await requireUser("delete_docs");
  try {
    deleteSale(u, id);
  } catch (e) {
    if (e instanceof OpError) redirect(`/sales/view?id=${id}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect("/sales?ok=" + encodeURIComponent("تم إلغاء الفاتورة وإرجاع الكميات للمخزون"));
}
