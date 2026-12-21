import { CIRCLE_GENDER, LEVELS } from "@/lib/utils";
import { Field } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export type CircleValues = Partial<{
  name: string; program_id: number | null; level: string | null; gender: string; days: string | null; time: string | null;
  capacity: number | null; status: string; notes: string | null;
}>;

export default function CircleForm({
  action, values = {}, programs, teachers, selected = [],
}: {
  action: (fd: FormData) => Promise<void>;
  values?: CircleValues;
  programs: { id: number; name: string }[];
  teachers: { id: number; name: string; gender: string; status: string }[];
  selected?: number[];
}) {
  const v = values;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-circle-form>
      <Field label="اسم الحلقة *" className="lg:col-span-2"><input name="name" required defaultValue={v.name} className="input" placeholder="مثال: حلقة أبي بن كعب" /></Field>
      <Field label="البرنامج"><select name="program_id" defaultValue={v.program_id ?? ""} className="input"><option value="">—</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      <Field label="المستوى">
        <input name="level" list="levels" defaultValue={v.level ?? ""} className="input" placeholder="مبتدئ، متوسط، جزء عمّ..." />
        <datalist id="levels">{LEVELS.map((l) => <option key={l} value={l} />)}</datalist>
      </Field>
      <Field label="الفئة"><select name="gender" defaultValue={v.gender ?? "mixed"} className="input">{Object.entries(CIRCLE_GENDER).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <Field label="السعة (عدد الطلاب)"><input name="capacity" type="number" min={0} defaultValue={v.capacity ?? ""} className="input" /></Field>
      <Field label="الأيام"><input name="days" defaultValue={v.days ?? ""} className="input" placeholder="السبت، الاثنين، الأربعاء" /></Field>
      <Field label="الوقت"><input name="time" defaultValue={v.time ?? ""} className="input" placeholder="5:00 م" /></Field>
      <Field label="الحالة"><select name="status" defaultValue={v.status ?? "active"} className="input"><option value="active">فعّالة</option><option value="inactive">متوقفة</option></select></Field>
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <legend className="label">المعلمون في هذه الحلقة (يمكن اختيار أكثر من معلم)</legend>
        {teachers.length === 0 ? <p className="text-sm text-stone-500">أضف المعلمين أولاً من صفحة المعلمين.</p> : (
          <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {teachers.map((t) => (
              <label key={t.id} className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="checkbox" name="teacher_ids" value={t.id} defaultChecked={selected.includes(t.id)} className="size-4 accent-brand-700" />
                <span>{t.gender === "female" ? "المعلمة " : "الأستاذ "}{t.name}{t.status !== "active" && <span className="text-xs text-stone-400"> (متوقف)</span>}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <Field label="ملاحظات" className="sm:col-span-2 lg:col-span-3"><textarea name="notes" rows={2} defaultValue={v.notes ?? ""} className="input" /></Field>
      <div className="sm:col-span-2 lg:col-span-3"><SubmitButton>حفظ</SubmitButton></div>
    </form>
  );
}
