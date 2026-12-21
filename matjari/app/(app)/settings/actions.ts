import { redirect } from "@/lib/nav";
import * as XLSX from "xlsx";
import { get, run, tx, logActivity, moveStock, newBarcode } from "@/lib/db";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { destroySession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { loadDemo, wipeStore } from "@/lib/demo";
import { nowLocal, num, optStr, str } from "@/lib/utils";

const back = (m: string, tab = "store", err = false): never => redirect(`/settings?tab=${tab}&${err ? "err" : "ok"}=${encodeURIComponent(m)}`);

export async function saveStore(fd: FormData) {
  const u = await requireUser("settings");
  run(`UPDATE stores SET name = ?, activity = ?, phone = ?, address = ?, currency_symbol = ?, decimals = ?, low_stock_default = ?, receipt_footer = ?,
       allow_negative_stock = ?, wa_debt_template = ? WHERE id = ?`,
    str(fd, "name") || "المحل", optStr(fd, "activity"), optStr(fd, "phone"), optStr(fd, "address"), str(fd, "currency_symbol") || "ل.س",
    Math.min(2, Math.max(0, num(fd, "decimals"))), Math.max(0, num(fd, "low_stock_default", 2)), optStr(fd, "receipt_footer"),
    fd.get("allow_negative_stock") ? 1 : 0, optStr(fd, "wa_debt_template"), u.store_id);
  logActivity(u.store_id, u.id, "تعديل الإعدادات");
  back("تم حفظ الإعدادات");
}

// ---------- account ----------
export async function changePassword(fd: FormData) {
  const u = requireUser("settings");
  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", u.id)!;
  if (!(await verifyPassword(str(fd, "old"), row.password_hash))) back("كلمة المرور الحالية غير صحيحة", "store", true);
  if (str(fd, "new").length < 6) back("كلمة المرور الجديدة 6 أحرف على الأقل", "store", true);
  run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(str(fd, "new")), u.id);
  back("تم تغيير كلمة المرور");
}

// ---------- backup ----------
export async function restoreBackup(fd: FormData) {
  requireUser("settings");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("اختر ملف النسخة الاحتياطية", "backup", true);
  try {
    await restoreBytes(new Uint8Array(await (file as File).arrayBuffer()),
      (p) => ["stores", "variants", "sales", "users"].every((t) => hasTable(p, t)));
  } catch (e) { back((e as Error).message, "backup", true); }
  await destroySession();
  redirect("/login?ok=" + encodeURIComponent("تمت استعادة النسخة. سجّل الدخول بحسابك في النسخة"));
}

export async function demoAction() {
  const u = await requireUser("settings");
  const msg = loadDemo(u);
  logActivity(u.store_id, u.id, "بيانات تجريبية");
  back(msg, "data");
}
export async function wipeAction(fd: FormData) {
  const u = await requireUser("settings");
  if (str(fd, "confirm") !== "احذف") back("اكتب كلمة «احذف» للتأكيد", "data", true);
  wipeStore(u.store_id);
  logActivity(u.store_id, u.id, "مسح جميع البيانات");
  back("تم مسح البيانات", "data");
}

// ---------- Excel import ----------
function readSheet(buf: ArrayBuffer) {
  const wb = XLSX.read(buf, { type: "array" });
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
}
const col = (r: Record<string, unknown>, ...names: string[]) => {
  for (const n of names) for (const k of Object.keys(r)) if (k.trim().toLowerCase() === n.toLowerCase()) return String(r[k] ?? "").trim();
  return "";
};
const n0 = (s: string) => parseFloat(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^\d.-]/g, "")) || 0;

/** Products: الاسم، القسم، الماركة، المقاس، اللون، الكمية، سعر الشراء، سعر البيع، الباركود — one row per size/colour. */
export async function importProducts(fd: FormData) {
  const u = await requireUser("settings");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("اختر ملف Excel", "data", true);
  const rows = readSheet(await (file as File).arrayBuffer());
  let added = 0, products = 0, skipped = 0;
  tx(() => {
    const pids = new Map<string, number>();
    for (const r of rows) {
      const name = col(r, "الاسم", "اسم الصنف", "الصنف", "المادة", "name");
      if (!name) { skipped++; continue; }
      const size = col(r, "المقاس", "القياس", "size"), color = col(r, "اللون", "color");
      let pid = pids.get(name) ?? get<{ id: number }>("SELECT id FROM products WHERE store_id = ? AND name = ?", u.store_id, name)?.id;
      if (!pid) {
        const cat = col(r, "القسم", "الصنف الرئيسي", "التصنيف", "category");
        let cid: number | null = null;
        if (cat) cid = get<{ id: number }>("SELECT id FROM categories WHERE store_id = ? AND name = ?", u.store_id, cat)?.id ?? Number(run("INSERT INTO categories (store_id, name) VALUES (?,?)", u.store_id, cat).lastInsertRowid);
        pid = Number(run("INSERT INTO products (store_id, name, category_id, brand) VALUES (?,?,?,?)", u.store_id, name, cid, col(r, "الماركة", "brand") || null).lastInsertRowid);
        products++;
      }
      pids.set(name, pid);
      if (get("SELECT 1 FROM variants WHERE product_id = ? AND IFNULL(size,'') = ? AND IFNULL(color,'') = ?", pid, size, color)) { skipped++; continue; }
      let bc = col(r, "الباركود", "barcode", "الكود");
      if (!bc || get("SELECT 1 FROM variants WHERE store_id = ? AND barcode = ?", u.store_id, bc)) bc = newBarcode(u.store_id);
      const vid = Number(run("INSERT INTO variants (product_id, store_id, size, color, barcode, price, cost, qty) VALUES (?,?,?,?,?,?,?,0)",
        pid, u.store_id, size || null, color || null, bc, n0(col(r, "سعر البيع", "السعر", "المبيع", "price")), n0(col(r, "سعر الشراء", "التكلفة", "الكلفة", "cost"))).lastInsertRowid);
      const q = n0(col(r, "الكمية", "العدد", "qty"));
      if (q) moveStock(u.store_id, vid, q, "opening", null, u.id, "استيراد Excel");
      added++;
    }
  });
  logActivity(u.store_id, u.id, `استيراد ${added} مقاس/لون من Excel`);
  back(`تم الاستيراد: ${products} صنف جديد، ${added} مقاس/لون${skipped ? ` (تم تجاوز ${skipped} صف فارغ أو مكرر)` : ""}`, "data");
}

/** Customers with old debts: الاسم، الهاتف، الدين */
export async function importCustomers(fd: FormData) {
  const u = await requireUser("settings");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("اختر ملف Excel", "data", true);
  const rows = readSheet(await (file as File).arrayBuffer());
  let added = 0;
  tx(() => {
    for (const r of rows) {
      const name = col(r, "الاسم", "اسم الزبون", "الزبون", "name");
      if (!name) continue;
      const phone = col(r, "الهاتف", "الموبايل", "رقم الهاتف", "phone") || null;
      const id = get<{ id: number }>("SELECT id FROM customers WHERE store_id = ? AND name = ?", u.store_id, name)?.id
        ?? Number(run("INSERT INTO customers (store_id, name, phone) VALUES (?,?,?)", u.store_id, name, phone).lastInsertRowid);
      const debt = n0(col(r, "الدين", "المبلغ", "الرصيد", "عليه", "debt"));
      if (debt > 0) run("INSERT INTO customer_entries (store_id, customer_id, date, kind, debit, note, user_id) VALUES (?,?,?,?,?,?,?)", u.store_id, id, nowLocal(), "opening", debt, "رصيد سابق (استيراد Excel)", u.id);
      added++;
    }
  });
  back(`تم استيراد ${added} زبون`, "data");
}
