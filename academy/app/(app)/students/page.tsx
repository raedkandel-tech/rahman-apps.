"use client";
import { useSP } from "@/lib/page";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { moneyC, STUDENT_STATUS, waLink } from "@/lib/utils";
import { Empty, Flash, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";
import { I } from "@/components/icons";

type Row = {
  id: number; name: string; phone: string | null; country: string | null; status: string; monthly_fee: number; discount: number;
  program: string | null; circle: string | null; circle_id: number | null; teacher: string | null; progress: string | null; balance: number; currency: string;
};

export default function Students() {
  const searchParams = useSP() as Record<string, string | undefined>;
  const user = requireUser("students");
  const sp = searchParams;
  void getSettings;
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (user.role === "teacher") { where.push("(s.teacher_id = ? OR s.circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))"); params.push(user.teacher_id ?? -1, user.teacher_id ?? -1); }
  if (sp.q) { where.push("(s.name LIKE ? OR s.phone LIKE ? OR s.guardian_name LIKE ?)"); params.push(`%${sp.q}%`, `%${sp.q}%`, `%${sp.q}%`); }
  if (sp.status) { where.push("s.status = ?"); params.push(sp.status); }
  if (sp.program) { where.push("s.program_id = ?"); params.push(Number(sp.program)); }
  if (sp.circle) { if (sp.circle === "none") where.push("s.circle_id IS NULL"); else { where.push("s.circle_id = ?"); params.push(Number(sp.circle)); } }
  if (sp.teacher) { where.push("s.teacher_id = ?"); params.push(Number(sp.teacher)); }
  const rows = all<Row>(
    `SELECT s.id, s.name, s.phone, s.country, s.status, s.monthly_fee, s.discount, s.progress, s.currency,
            p.name AS program, t.name AS teacher, c.name AS circle, s.circle_id,
            COALESCE((SELECT SUM((i.amount - i.discount) - COALESCE((SELECT SUM(x.amount) FROM payments x WHERE x.invoice_id = i.id),0))
                        FROM invoices i WHERE i.student_id = s.id AND i.status IN ('unpaid','partial')),0) AS balance
       FROM students s LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN teachers t ON t.id = s.teacher_id LEFT JOIN circles c ON c.id = s.circle_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY CASE s.status WHEN 'active' THEN 0 WHEN 'trial' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END, s.name`,
    ...params,
  );
  const programs = all<{ id: number; name: string }>("SELECT id, name FROM programs ORDER BY id");
  const teachers = all<{ id: number; name: string }>("SELECT id, name FROM teachers ORDER BY name");
  const circles = all<{ id: number; name: string }>("SELECT id, name FROM circles ORDER BY status, name");
  const showMoney = can(user, "finance");

  return (
    <div>
      <PageHeader
        title="الطلاب"
        subtitle={`${rows.length} طالب/ة`}
        actions={
          <>
            {can(user, "students_edit") && <ExcelBar ids={["students"]} />}
            {can(user, "students_edit") && <Link href="/students/new" className="btn-primary">{I.plus} طالب جديد</Link>}
          </>
        }
      />
      <Flash msg={sp.ok} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-48 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} className="input" placeholder="الاسم أو الهاتف أو ولي الأمر..." /></div>
        <div><label className="label">الحالة</label>
          <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} className="input"><option value="">الكل</option>{Object.entries(STUDENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</AutoSubmitSelect>
        </div>
        <div><label className="label">البرنامج</label>
          <AutoSubmitSelect name="program" defaultValue={sp.program ?? ""} className="input"><option value="">كل البرامج</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</AutoSubmitSelect>
        </div>
        {circles.length > 0 && (
          <div><label className="label">الحلقة</label>
            <AutoSubmitSelect name="circle" defaultValue={sp.circle ?? ""} className="input"><option value="">كل الحلقات</option><option value="none">بدون حلقة</option>{circles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</AutoSubmitSelect>
          </div>
        )}
        {user.role !== "teacher" && (
          <div><label className="label">المعلم</label>
            <AutoSubmitSelect name="teacher" defaultValue={sp.teacher ?? ""} className="input"><option value="">كل المعلمين</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</AutoSubmitSelect>
          </div>
        )}
        <button className="btn-primary">بحث</button>
        {(sp.q || sp.status || sp.program || sp.teacher || sp.circle) && <Link href="/students" className="btn-ghost">مسح</Link>}
      </form>

      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لا يوجد طلاب مطابقون</Empty> : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr><th>الطالب</th><th>البرنامج / الحلقة</th><th>المعلم</th><th>التقدم</th>{showMoney && <th>الرسوم</th>}{showMoney && <th>المستحق</th>}<th>الحالة</th><th></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const wa = waLink(r.phone);
                  return (
                    <tr key={r.id}>
                      <td><Link href={`/students/view?id=${r.id}`} className="link">{r.name}</Link><div className="text-xs text-stone-400">{r.country ?? ""}</div></td>
                      <td>{r.program ?? "—"}{r.circle && <div className="text-xs"><Link href={`/circles/view?id=${r.circle_id}`} className="text-brand-700">{r.circle}</Link></div>}</td>
                      <td>{r.teacher ?? <span className="text-amber-600">غير محدد</span>}</td>
                      <td className="max-w-44 truncate text-stone-600">{r.progress ?? "—"}</td>
                      {showMoney && <td className="tabular-nums">{moneyC(r.monthly_fee - r.discount, r.currency)}</td>}
                      {showMoney && <td className={`tabular-nums font-semibold ${r.balance > 0 ? "text-red-600" : "text-stone-400"}`}>{moneyC(r.balance, r.currency)}</td>}
                      <td><StatusBadge map={STUDENT_STATUS} value={r.status} /></td>
                      <td className="text-left">{wa && <a href={wa} target="_blank" className="btn-ghost btn-sm text-emerald-700" title="واتساب">{I.whatsapp}</a>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>
    </div>
  );
}
