import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { OpError, supplierPayment } from "@/lib/ops";
import { num, optStr, str, today } from "@/lib/utils";

export async function addSupplier(fd: FormData) {
  const u = await requireUser("suppliers");
  const name = str(fd, "name");
  if (!name) redirect("/suppliers");
  const id = Number(run("INSERT INTO suppliers (store_id, name, phone, notes) VALUES (?,?,?,?)", u.store_id, name, optStr(fd, "phone"), optStr(fd, "notes")).lastInsertRowid);
  const opening = num(fd, "opening");
  if (opening > 0) run("INSERT INTO supplier_entries (store_id, supplier_id, date, kind, credit, note, user_id) VALUES (?,?,?,?,?,?,?)", u.store_id, id, today(), "opening", opening, "رصيد سابق", u.id);
  redirect(`/suppliers/view?id=${id}&ok=${encodeURIComponent("تمت إضافة المورد")}`);
}
export async function updateSupplier(id: number, fd: FormData) {
  const u = await requireUser("suppliers");
  run("UPDATE suppliers SET name = ?, phone = ?, notes = ? WHERE id = ? AND store_id = ?", str(fd, "name"), optStr(fd, "phone"), optStr(fd, "notes"), id, u.store_id);
  redirect(`/suppliers/view?id=${id}&ok=${encodeURIComponent("تم الحفظ")}`);
}
export async function paySupplier(id: number, fd: FormData) {
  const u = await requireUser("suppliers");
  try {
    supplierPayment(u, id, num(fd, "amount"), !!fd.get("from_drawer"), optStr(fd, "note"), str(fd, "date") || today());
  } catch (e) {
    if (e instanceof OpError) redirect(`/suppliers/view?id=${id}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/suppliers/view?id=${id}&ok=${encodeURIComponent("تم تسجيل الدفعة")}`);
}
export async function adjustSupplier(id: number, fd: FormData) {
  const u = await requireUser("suppliers");
  const amount = num(fd, "amount");
  if (amount > 0 && get("SELECT 1 FROM suppliers WHERE id = ? AND store_id = ?", id, u.store_id)) {
    const credit = str(fd, "dir") === "credit";
    run("INSERT INTO supplier_entries (store_id, supplier_id, date, kind, debit, credit, note, user_id) VALUES (?,?,?,?,?,?,?,?)",
      u.store_id, id, today(), "adjust", credit ? 0 : amount, credit ? amount : 0, optStr(fd, "note") ?? (credit ? "إضافة رصيد للمورد" : "خصم من المورد"), u.id);
  }
  redirect(`/suppliers/view?id=${id}&ok=${encodeURIComponent("تم تسجيل القيد")}`);
}
