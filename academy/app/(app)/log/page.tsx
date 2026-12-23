"use client";
import Link from "next/link";
import { useSP } from "@/lib/page";
import { all } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Empty, PageHeader, TableWrap } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";

const ENTITY: Record<string, string> = {
  students: "الطلاب", teachers: "المعلمون", invoices: "الفواتير", payments: "المقبوضات", expenses: "المصروفات", session_reports: "تقارير الحصص", circles: "الحلقات", shares: "روابط المعلمين والأهل",
};
const LINK: Record<string, (id: number) => string> = {
  students: (id) => `/students/view?id=${id}`, teachers: (id) => `/teachers/view?id=${id}`, invoices: (id) => `/invoices/view?id=${id}`, payments: (id) => `/payments/view?id=${id}`,
};

/** Who did what, and what exactly changed (before ← after). */
export default function ActivityLog() {
  const sp = useSP() as { user?: string; entity?: string; q?: string; from?: string; to?: string };
  requireUser("users");
  const where: string[] = [];
  const p: (string | number)[] = [];
  if (sp.user) { where.push("a.user_id = ?"); p.push(Number(sp.user)); }
  if (sp.entity) { where.push("a.entity = ?"); p.push(sp.entity); }
  if (sp.q) { where.push("(a.action LIKE ? OR a.details LIKE ?)"); p.push(`%${sp.q}%`, `%${sp.q}%`); }
  if (sp.from) { where.push("a.created_at >= ?"); p.push(sp.from); }
  if (sp.to) { where.push("a.created_at < date(?, '+1 day')"); p.push(sp.to); }
  const rows = all<{ id: number; action: string; details: string | null; entity: string | null; entity_id: number | null; created_at: string; name: string | null }>(
    `SELECT a.*, u.name FROM activity_log a LEFT JOIN users u ON u.id = a.user_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY a.id DESC LIMIT 300`, ...p);
  const users = all<{ id: number; name: string }>("SELECT id, name FROM users ORDER BY name");
  return (
    <div>
      <PageHeader title="سجل العمليات" subtitle="من أضاف أو عدّل أو حذف، ومتى، وما الذي تغيّر بالضبط" />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-40 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} className="input" placeholder="اسم طالب، رقم فاتورة، مبلغ..." /></div>
        <div><label className="label">المستخدم</label><AutoSubmitSelect name="user" defaultValue={sp.user ?? ""} className="input"><option value="">الكل</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</AutoSubmitSelect></div>
        <div><label className="label">القسم</label><AutoSubmitSelect name="entity" defaultValue={sp.entity ?? ""} className="input"><option value="">الكل</option>{Object.entries(ENTITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSubmitSelect></div>
        <div><label className="label">من</label><input name="from" type="date" defaultValue={sp.from} className="input" /></div>
        <div><label className="label">إلى</label><input name="to" type="date" defaultValue={sp.to} className="input" /></div>
        <button className="btn-primary">عرض</button>
      </form>
      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لا توجد عمليات</Empty> : (
          <TableWrap><table className="table" data-testid="log-table">
            <thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th></tr></thead>
            <tbody>{rows.map((r) => {
              const isDel = /^حذف|^إلغاء/.test(r.action);
              const href = r.entity && r.entity_id && !isDel ? LINK[r.entity]?.(r.entity_id) : undefined;
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-xs text-stone-500" dir="ltr" style={{ textAlign: "right" }}>{r.created_at.slice(0, 16).replace("T", " ")}</td>
                  <td className="whitespace-nowrap">{r.name ?? "—"}</td>
                  <td className={isDel ? "font-semibold text-red-700" : ""}>{href ? <Link href={href} className="link">{r.action}</Link> : r.action}</td>
                  <td className="text-xs text-stone-600">{r.details ?? ""}</td>
                </tr>);
            })}</tbody>
          </table></TableWrap>
        )}
      </div>
    </div>
  );
}
