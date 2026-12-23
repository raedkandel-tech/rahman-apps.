"use client";
import Link from "next/link";
import { useSP } from "@/lib/page";
import { all } from "@/lib/db";
import { requireUser, ROLE_LABELS, PERMISSIONS, type Role } from "@/lib/auth";
import { dateLabel } from "@/lib/utils";
import { Badge, Field, Flash, PageHeader, Section, TableWrap } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { createUser, deleteUser, resetPassword, toggleUser } from "./actions";

const PERM_LABELS: Record<string, string> = {
  students: "عرض الطلاب", students_edit: "إضافة/تعديل الطلاب", teachers: "المعلمون", finance: "المالية بالكامل",
  reports: "تقارير الحصص", exams: "الاختبارات", certificates: "الشهادات", messages: "رسائل واتساب", users: "المستخدمون", settings: "الإعدادات والنسخ الاحتياطي",
};

export default function Users() {
  const searchParams = useSP() as { ok?: string };
  const me = requireUser("users");
  const sp = searchParams;
  const users = all<{ id: number; name: string; username: string; role: Role; active: number; last_login: string | null; teacher: string | null }>(
    "SELECT u.*, t.name AS teacher FROM users u LEFT JOIN teachers t ON t.id = u.teacher_id ORDER BY u.id");
  const teachers = all<{ id: number; name: string }>("SELECT id, name FROM teachers WHERE status='active' ORDER BY name");
  const log = all<{ action: string; created_at: string; name: string | null }>(
    "SELECT a.action, a.created_at, u.name FROM activity_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 25");
  return (
    <div>
      <PageHeader title="المستخدمون والصلاحيات" subtitle="كل شخص يدخل بحسابه، ويرى فقط ما تسمح به صلاحيته" />
      <Flash msg={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <form action={createUser} className="card card-pad space-y-3 self-start">
          <h2 className="font-bold text-brand-900">مستخدم جديد</h2>
          <Field label="الاسم *"><input name="name" required className="input" /></Field>
          <Field label="اسم المستخدم *"><input name="username" required dir="ltr" className="input" /></Field>
          <Field label="كلمة المرور *"><input name="password" type="password" required minLength={6} dir="ltr" className="input" /></Field>
          <Field label="الصلاحية"><select name="role" className="input">{Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="ملف المعلم (لصلاحية معلم فقط)"><select name="teacher_id" className="input"><option value="">—</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          <SubmitButton>إضافة</SubmitButton>
        </form>
        <div className="space-y-6 lg:col-span-2">
          <Section title="الحسابات">
            <TableWrap><table className="table">
              <thead><tr><th>الاسم</th><th>الصلاحية</th><th>آخر دخول</th><th>الحالة</th><th>كلمة مرور جديدة</th><th></th></tr></thead>
              <tbody>{users.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.name}</b><div className="text-xs text-stone-400" dir="ltr" style={{ textAlign: "right" }}>@{u.username}</div></td>
                  <td>{ROLE_LABELS[u.role]}{u.teacher && <div className="text-xs text-stone-400">{u.teacher}</div>}</td>
                  <td className="text-xs whitespace-nowrap">{u.last_login ? dateLabel(u.last_login) : "—"}</td>
                  <td>{u.active ? <Badge tone="green">فعّال</Badge> : <Badge tone="red">موقوف</Badge>}</td>
                  <td><form action={resetPassword.bind(null, u.id)} className="flex gap-1"><input name="password" type="password" minLength={6} required placeholder="••••••" className="input w-24 py-1 text-xs" dir="ltr" /><button className="btn-ghost btn-sm">تغيير</button></form></td>
                  <td className="text-left whitespace-nowrap">{u.id !== me.id && <>
                    <form action={toggleUser.bind(null, u.id)} className="inline"><button className="btn-ghost btn-sm">{u.active ? "إيقاف" : "تفعيل"}</button></form>{" "}
                    <form action={deleteUser.bind(null, u.id)} className="inline"><ConfirmButton message="حذف المستخدم؟">حذف</ConfirmButton></form></>}</td>
                </tr>))}</tbody>
            </table></TableWrap>
          </Section>
          <Section title="جدول الصلاحيات">
            <TableWrap><table className="table text-xs">
              <thead><tr><th>الصلاحية</th>{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <th key={r} className="text-center">{ROLE_LABELS[r]}</th>)}</tr></thead>
              <tbody>{Object.entries(PERM_LABELS).map(([p, l]) => (
                <tr key={p}><td>{l}</td>{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <td key={r} className="text-center">{PERMISSIONS[p]?.includes(r) ? <span className="text-brand-600">✓</span> : <span className="text-stone-300">—</span>}</td>)}</tr>
              ))}</tbody>
            </table></TableWrap>
            <p className="px-5 pb-4 text-xs text-stone-500">المعلم يرى طلابه فقط، ويكتب تقارير حصصهم، ولا يرى أي أرقام مالية.</p>
          </Section>
          <Section title="سجل النشاط (آخر 25)" actions={<Link href="/log" className="link text-xs" data-testid="open-log">السجل الكامل مع التفاصيل</Link>}>
            <ul className="divide-y divide-stone-100 text-sm">{log.map((l, i) => (
              <li key={i} className="flex justify-between gap-3 px-5 py-2"><span>{l.action}</span><span className="text-xs whitespace-nowrap text-stone-400">{l.name ?? ""} · {l.created_at.slice(0, 16).replace("T", " ")}</span></li>
            ))}</ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
