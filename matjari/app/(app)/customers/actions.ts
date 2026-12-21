import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { customerPayment, OpError } from "@/lib/ops";
import { nowLocal, num, optStr, str } from "@/lib/utils";

export async function addCustomer(fd: FormData) {
  const u = await requireUser("customers");
  const name = str(fd, "name");
  if (!name) redirect("/customers");
  const id = Number(run("INSERT INTO customers (store_id, name, phone, notes) VALUES (?,?,?,?)", u.store_id, name, optStr(fd, "phone"), optStr(fd, "notes")).lastInsertRowid);
  const opening = num(fd, "opening");
  if (opening > 0) run("INSERT INTO customer_entries (store_id, customer_id, date, kind, debit, note, user_id) VALUES (?,?,?,?,?,?,?)", u.store_id, id, nowLocal(), "opening", opening, "رصيد سابق (دفتر قديم)", u.id);
  redirect(`/customers/view?id=${id}&ok=${encodeURIComponent("تمت إضافة الزبون")}`);
}
export async function updateCustomer(id: number, fd: FormData) {
  const u = await requireUser("customers");
  run("UPDATE customers SET name = ?, phone = ?, notes = ? WHERE id = ? AND store_id = ?", str(fd, "name"), optStr(fd, "phone"), optStr(fd, "notes"), id, u.store_id);
  redirect(`/customers/view?id=${id}&ok=${encodeURIComponent("تم الحفظ")}`);
}
export async function payAction(id: number, fd: FormData) {
  const u = await requireUser("customers");
  try {
    customerPayment(u, id, num(fd, "amount"), str(fd, "method") === "other" ? "other" : "cash", optStr(fd, "note"));
  } catch (e) {
    if (e instanceof OpError) redirect(`/customers/view?id=${id}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/customers/view?id=${id}&ok=${encodeURIComponent("تم تسجيل الدفعة")}`);
}
/** Manual adjustment: add old debt (debit) or forgive (credit). Owner/accountant only. */
export async function adjustAction(id: number, fd: FormData) {
  const u = await requireUser("see_cost");
  const amount = num(fd, "amount");
  if (amount > 0 && get("SELECT 1 FROM customers WHERE id = ? AND store_id = ?", id, u.store_id)) {
    const debit = str(fd, "dir") === "debit";
    run("INSERT INTO customer_entries (store_id, customer_id, date, kind, debit, credit, note, user_id) VALUES (?,?,?,?,?,?,?,?)",
      u.store_id, id, nowLocal(), "adjust", debit ? amount : 0, debit ? 0 : amount, optStr(fd, "note") ?? (debit ? "إضافة دين" : "خصم/مسامحة"), u.id);
  }
  redirect(`/customers/view?id=${id}&ok=${encodeURIComponent("تم تسجيل القيد")}`);
}
export async function deleteCustomer(id: number) {
  const u = await requireUser("delete_docs");
  if (get("SELECT 1 FROM customer_entries WHERE customer_id = ?", id) || get("SELECT 1 FROM sales WHERE customer_id = ?", id))
    redirect(`/customers/view?id=${id}&err=${encodeURIComponent("لا يمكن حذف زبون له حركات")}`);
  run("DELETE FROM customers WHERE id = ? AND store_id = ?", id, u.store_id);
  redirect("/customers");
}
