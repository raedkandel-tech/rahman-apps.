import Link from "next/link";
import { can, currentUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { COUNTRIES, STUDENT_STATUS, today } from "@/lib/utils";
import { CurSelect, Field } from "@/components/ui";
import { TZ_LIST } from "@/lib/tz";
import { SubmitButton } from "@/components/client";

export type StudentValues = Partial<{
  name: string; gender: string; phone: string | null; guardian_name: string | null; country: string | null;
  birth_year: number | null; program_id: number | null; plan_id: number | null; teacher_id: number | null;
  monthly_fee: number; discount: number; status: string; join_date: string | null; progress: string | null; notes: string | null; circle_id: number | null; currency?: string | null; timezone?: string | null;
}>;

export default function StudentForm({
  action,
  values = {},
  cancelHref,
  currency,
}: {
  action: (fd: FormData) => Promise<void>;
  values?: StudentValues;
  cancelHref: string;
  currency: string;
}) {
  const money = can(currentUser(), "finance"); // fees are for the manager and the accountant
  const programs = all<{ id: number; name: string }>("SELECT id, name FROM programs WHERE active = 1 ORDER BY id");
  const plans = all<{ id: number; name: string; monthly_fee: number }>("SELECT id, name, monthly_fee FROM plans WHERE active = 1 ORDER BY sessions_per_week");
  const teachers = all<{ id: number; name: string; gender: string }>("SELECT id, name, gender FROM teachers WHERE status='active' ORDER BY name");
  const circles = all<{ id: number; name: string; program: string | null; level: string | null; teachers: string | null }>(
    `SELECT c.id, c.name, c.level, p.name AS program,
            (SELECT group_concat(t.name, '، ') FROM circle_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.circle_id = c.id) AS teachers
       FROM circles c LEFT JOIN programs p ON p.id = c.program_id WHERE c.status = 'active' OR c.id = ? ORDER BY p.name, c.level, c.name`, values.circle_id ?? -1);
  const v = values;
  return (
    <form action={action} className="space-y-6">
      <div className="card card-pad">
        <h2 className="mb-4 font-bold text-brand-900">البيانات الشخصية</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="الاسم الكامل *" className="lg:col-span-2"><input name="name" required defaultValue={v.name} className="input" /></Field>
          <Field label="الجنس">
            <select name="gender" defaultValue={v.gender ?? "male"} className="input"><option value="male">ذكر</option><option value="female">أنثى</option></select>
          </Field>
          <Field label="رقم واتساب (مع رمز الدولة)"><input name="phone" defaultValue={v.phone ?? ""} className="input" dir="ltr" placeholder="+963..." /></Field>
          <Field label="ولي الأمر"><input name="guardian_name" defaultValue={v.guardian_name ?? ""} className="input" /></Field>
          <Field label="الدولة">
            <select name="country" defaultValue={v.country ?? ""} className="input"><option value="">—</option>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="سنة الميلاد"><input name="birth_year" type="number" min={1940} max={2030} defaultValue={v.birth_year ?? ""} className="input" /></Field>
          <Field label="تاريخ الالتحاق"><input name="join_date" type="date" defaultValue={v.join_date ?? today()} className="input" /></Field>
          <Field label="الحالة">
            <select name="status" defaultValue={v.status ?? "active"} className="input">
              {Object.entries(STUDENT_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
            </select>
          </Field>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="mb-4 font-bold text-brand-900">البرنامج والاشتراك</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="البرنامج">
            <select name="program_id" defaultValue={v.program_id ?? ""} className="input"><option value="">—</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </Field>
          <Field label="الحلقة">
            <select name="circle_id" defaultValue={v.circle_id ?? ""} className="input"><option value="">— بدون حلقة —</option>{circles.map((c) => <option key={c.id} value={c.id}>{c.name}{c.program || c.level ? ` — ${[c.program, c.level].filter(Boolean).join(" · ")}` : ""}{c.teachers ? ` (${c.teachers})` : ""}</option>)}</select>
          </Field>
          <Field label="المعلم/ة">
            <select name="teacher_id" defaultValue={v.teacher_id ?? ""} className="input"><option value="">— غير محدد —</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.gender === "female" ? "المعلمة " : "الأستاذ "}{t.name}</option>)}</select>
          </Field>
          {money && (<>
          <Field label="الباقة (عدد الحصص)">
            <select name="plan_id" defaultValue={v.plan_id ?? ""} className="input"><option value="">— مخصصة —</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.monthly_fee}</option>)}</select>
          </Field>
          <Field label="عملة الرسوم">
            <CurSelect value={v.currency} />
          </Field>
          <Field label="الرسوم الشهرية">
            <input name="monthly_fee" type="number" step="0.01" min={0} defaultValue={v.monthly_fee ?? ""} className="input" placeholder="تُؤخذ من الباقة إن تُركت فارغة" />
          </Field>
          <Field label="خصم شهري"><input name="discount" type="number" step="0.01" min={0} defaultValue={v.discount ?? 0} className="input" /></Field>
          </>)}
          <Field label="المنطقة الزمنية (لمعرفة موعد الحلقة عنده)">
            <select name="timezone" defaultValue={v.timezone ?? ""} className="input"><option value="">حسب الدولة</option>{TZ_LIST.map(([l, z]) => <option key={z} value={z}>{l}</option>)}</select>
          </Field>
          <Field label="التقدم الحالي"><input name="progress" defaultValue={v.progress ?? ""} className="input" placeholder="مثال: الجزء 25 — سورة الملك" /></Field>
          <Field label="ملاحظات" className="sm:col-span-2 lg:col-span-3"><textarea name="notes" rows={3} defaultValue={v.notes ?? ""} className="input" /></Field>
        </div>
      </div>

      <div className="flex gap-2">
        <SubmitButton>حفظ</SubmitButton>
        <Link href={cancelHref} className="btn-ghost">إلغاء</Link>
      </div>
    </form>
  );
}
