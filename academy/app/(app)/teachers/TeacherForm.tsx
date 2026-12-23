import { COUNTRIES, today } from "@/lib/utils";
import { CurSelect, Field } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export type TeacherValues = Partial<{
  name: string; gender: string; phone: string | null; country: string | null; specialty: string | null; ijazah: string | null;
  pay_type: string; pay_rate: number; pay_currency?: string | null; status: string; join_date: string | null; notes: string | null;
}>;

export default function TeacherForm({ action, values = {} }: { action: (fd: FormData) => Promise<void>; values?: TeacherValues; currency?: string }) {
  const v = values;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="الاسم الكامل *" className="lg:col-span-2"><input name="name" required defaultValue={v.name} className="input" /></Field>
      <Field label="الجنس"><select name="gender" defaultValue={v.gender ?? "male"} className="input"><option value="male">ذكر (معلم)</option><option value="female">أنثى (معلمة)</option></select></Field>
      <Field label="رقم واتساب"><input name="phone" defaultValue={v.phone ?? ""} className="input" dir="ltr" placeholder="+963..." /></Field>
      <Field label="الدولة"><select name="country" defaultValue={v.country ?? ""} className="input"><option value="">—</option>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="التخصص"><input name="specialty" defaultValue={v.specialty ?? ""} className="input" placeholder="تحفيظ، تجويد، قراءات..." /></Field>
      <Field label="الإجازة / السند"><input name="ijazah" defaultValue={v.ijazah ?? ""} className="input" placeholder="مثال: مجاز برواية حفص" /></Field>
      <Field label="نظام الأجر"><select name="pay_type" defaultValue={v.pay_type ?? "per_session"} className="input"><option value="per_session">أجر عن كل حصة</option><option value="monthly">راتب شهري ثابت</option></select></Field>
      <Field label="قيمة الأجر"><input name="pay_rate" type="number" step="0.01" min={0} defaultValue={v.pay_rate ?? 0} className="input" /></Field>
      <Field label="عملة الأجر"><CurSelect name="pay_currency" value={v.pay_currency} /></Field>
      <Field label="تاريخ الانضمام"><input name="join_date" type="date" defaultValue={v.join_date ?? today()} className="input" /></Field>
      <Field label="الحالة"><select name="status" defaultValue={v.status ?? "active"} className="input"><option value="active">على رأس العمل</option><option value="inactive">متوقف</option></select></Field>
      <Field label="ملاحظات" className="sm:col-span-2 lg:col-span-3"><textarea name="notes" rows={2} defaultValue={v.notes ?? ""} className="input" /></Field>
      <div className="sm:col-span-2 lg:col-span-3"><SubmitButton>حفظ</SubmitButton></div>
    </form>
  );
}
