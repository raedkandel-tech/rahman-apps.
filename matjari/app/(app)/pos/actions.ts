import { requireUser } from "@/lib/auth";
import { createSale, OpError, startShift, type SaleInput } from "@/lib/ops";
import { get, run } from "@/lib/db";

export async function submitSale(input: SaleInput): Promise<{ ok?: number; error?: string }> {
  const u = await requireUser("pos");
  try {
    const id = createSale(u, input);
    return { ok: id };
  } catch (e) {
    return { error: e instanceof OpError ? e.message : "حدث خطأ غير متوقع: " + (e as Error).message };
  }
}

export async function quickCustomer(name: string, phone: string): Promise<{ id?: number; error?: string }> {
  const u = await requireUser("customers");
  if (!name.trim()) return { error: "اكتب اسم الزبون" };
  const ex = phone.trim() ? get<{ id: number }>("SELECT id FROM customers WHERE store_id = ? AND phone = ?", u.store_id, phone.trim()) : undefined;
  if (ex) return { id: ex.id };
  return { id: Number(run("INSERT INTO customers (store_id, name, phone) VALUES (?,?,?)", u.store_id, name.trim(), phone.trim() || null).lastInsertRowid) };
}

export async function openShiftAction(fd: FormData) {
  const u = await requireUser("pos");
  try {
    startShift(u, parseFloat(String(fd.get("opening") ?? "0").replace(/,/g, "")) || 0);
  } catch {}
}
