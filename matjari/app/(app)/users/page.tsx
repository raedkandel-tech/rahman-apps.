"use client";
import { useSP } from "@/lib/page";
import { all } from "@/lib/db";
import { PERMISSIONS, ROLE_LABELS, requireUser, type Role } from "@/lib/auth";
import { Badge, Flash, PageHeader, Section, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { dateTimeLabel } from "@/lib/utils";
import { addUser, toggleUser, updateUser } from "./actions";

const PERM_LABELS: Record<string, string> = {
  pos: "البيع من الكاشير", returns: "المرتجعات", customers: "الزبائن وتحصيل الديون", products_edit: "إضافة وتعديل الأصناف والأسعار", stock_adjust: "جرد وتعديل الكميات",
  see_cost: "رؤية سعر الشراء والأرباح وتعديل سعر البيع في الكاشير", purchases: "المشتريات", suppliers: "الموردون", expenses: "المصاريف", reports: "التقارير", shifts_all: "سجل الورديات",
  users: "إدارة المستخدمين", settings: "الإعدادات والنسخ الاحتياطي", delete_docs: "إلغاء الفواتير وحذف الأصناف",
};

export default function UsersPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const me = requireUser("users");
  const sp = searchParams;
  const users = all<{ id: number; name: string; username: string; role: Role; active: number; last_login: string | null }>("SELECT * FROM users WHERE store_id = ? ORDER BY id", me.store_id);
  return (
    <>
      <PageHeader title="المستخدمون والصلاحيات" subtitle="صاحب المحل، المحاسب، والكاشير — لكل منهم ما يحتاجه فقط" />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Section title="المستخدمون">
          <TableWrap><table className="table">
            <thead><tr><th>الاسم</th><th>اسم الدخول</th><th>الصلاحية</th><th>كلمة مرور جديدة</th><th>آخر دخول</th><th></th></tr></thead>
            <tbody>{users.map((x) => (
              <tr key={x.id} className={x.active ? "" : "opacity-50"}>
                <td colSpan={4} className="p-0">
                  <form action={updateUser.bind(null, x.id)} className="grid grid-cols-[1fr_auto_auto_auto_auto] items-center gap-2 px-4 py-2">
                    <input name="name" defaultValue={x.name} className="input py-1" />
                    <span className="font-mono text-xs text-stone-500" dir="ltr">{x.username}</span>
                    <select name="role" defaultValue={x.role} className="input w-32 py-1">{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
                    <input name="password" type="password" placeholder="اتركها فارغة" className="input w-32 py-1" />
                    <SubmitButton className="btn-ghost btn-sm">حفظ</SubmitButton>
                  </form>
                </td>
                <td className="text-xs text-stone-500">{dateTimeLabel(x.last_login)}</td>
                <td>{x.id !== me.id && <form action={toggleUser.bind(null, x.id)}><button className="text-xs text-stone-600 hover:underline">{x.active ? "إيقاف" : "تفعيل"}</button></form>}{!x.active && <Badge tone="red">موقوف</Badge>}</td>
              </tr>
            ))}</tbody>
          </table></TableWrap>
        </Section>
        <Section title="مستخدم جديد" className="self-start">
          <form action={addUser} className="space-y-3 p-5">
            <input name="name" required placeholder="الاسم الكامل" className="input" />
            <input name="username" required placeholder="اسم الدخول (إنجليزي)" className="input" dir="ltr" />
            <input name="password" type="password" required placeholder="كلمة المرور" className="input" />
            <select name="role" defaultValue="cashier" className="input">{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
            <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
          </form>
        </Section>
      </div>
      <Section title="جدول الصلاحيات" className="mt-5">
        <TableWrap><table className="table">
          <thead><tr><th>الصلاحية</th>{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <th key={r} className="text-center">{ROLE_LABELS[r]}</th>)}</tr></thead>
          <tbody>{Object.entries(PERM_LABELS).map(([k, l]) => (
            <tr key={k}><td>{l}</td>{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <td key={r} className="text-center">{PERMISSIONS[k]?.includes(r) ? "✅" : "—"}</td>)}</tr>
          ))}</tbody>
        </table></TableWrap>
      </Section>
    </>
  );
}
