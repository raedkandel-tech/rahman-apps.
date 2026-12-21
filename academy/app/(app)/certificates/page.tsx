"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { CERT_TYPES, dateLabel, RATINGS, today } from "@/lib/utils";
import { Empty, Field, Flash, PageHeader, Section, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { createCertificate } from "./actions";

export default function Certificates() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("certificates");
  const sp = searchParams;
  const s = getSettings();
  const rows = all<{ id: number; number: string; type: string; grade: string | null; issue_date: string; student: string; student_id: number }>(
    "SELECT c.*, s.name AS student FROM certificates c JOIN students s ON s.id = c.student_id ORDER BY c.issue_date DESC, c.id DESC");
  const students = all<{ id: number; name: string }>("SELECT id, name FROM students ORDER BY name");
  const signers = [s.director, ...all<{ name: string }>("SELECT name FROM teachers WHERE status='active'").map((t) => t.name)];
  return (
    <div>
      <PageHeader title="الشهادات" subtitle="إصدار شهادات قابلة للطباعة بتصميم الأكاديمية" />
      <Flash msg={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <form action={createCertificate} className="card card-pad space-y-3 self-start">
          <h2 className="font-bold text-brand-900">إصدار شهادة</h2>
          <Field label="الطالب *"><select name="student_id" required defaultValue={sp.student ?? ""} className="input"><option value="">— اختر —</option>{students.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="نوع الشهادة"><select name="type" className="input">{CERT_TYPES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="التقدير"><select name="grade" defaultValue={sp.grade ?? ""} className="input"><option value="">—</option>{RATINGS.slice(0, 4).map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="الموقِّع"><input name="signer" list="signers" defaultValue={s.director} className="input" /><datalist id="signers">{signers.map((n) => <option key={n} value={n} />)}</datalist></Field>
          <Field label="تاريخ الإصدار"><input name="issue_date" type="date" defaultValue={today()} className="input" /></Field>
          <Field label="نص إضافي (اختياري)"><input name="notes" className="input" placeholder="برواية حفص عن عاصم" /></Field>
          <SubmitButton>إصدار ومعاينة</SubmitButton>
        </form>
        <Section title={`الشهادات الصادرة (${rows.length})`} className="lg:col-span-2">
          {rows.length === 0 ? <Empty>لم تُصدر شهادات بعد</Empty> : (
            <TableWrap><table className="table">
              <thead><tr><th>الرقم</th><th>الطالب</th><th>الشهادة</th><th>التقدير</th><th>التاريخ</th><th></th></tr></thead>
              <tbody>{rows.map((c) => (
                <tr key={c.id}>
                  <td dir="ltr" className="text-right font-mono text-xs">{c.number}</td>
                  <td><Link href={`/students/view?id=${c.student_id}`} className="link">{c.student}</Link></td>
                  <td>{c.type}</td><td>{c.grade ?? "—"}</td><td className="whitespace-nowrap">{dateLabel(c.issue_date)}</td>
                  <td className="text-left"><Link href={`/certificates/view?id=${c.id}`} className="btn-ghost btn-sm">عرض وطباعة</Link></td>
                </tr>))}</tbody>
            </table></TableWrap>
          )}
        </Section>
      </div>
    </div>
  );
}
