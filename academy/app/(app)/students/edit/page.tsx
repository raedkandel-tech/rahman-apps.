"use client";
import { useSP, usePageParams } from "@/lib/page";
import { notFound } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, getSettings } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import StudentForm, { type StudentValues } from "../StudentForm";
import { updateStudent } from "../actions";

export default function EditStudent() {
  const searchParams = useSP() as Record<string, string | undefined>;
  const params = usePageParams();
  requireUser("students_edit");
  const id = Number((params).id);
  const s = get<StudentValues>("SELECT * FROM students WHERE id = ?", id);
  if (!s) notFound();
  return (
    <div className="max-w-5xl">
      <PageHeader title={`تعديل: ${s.name}`} />
      <StudentForm action={updateStudent.bind(null, id)} values={s} cancelHref={`/students/view?id=${id}`} currency={getSettings().currency_symbol} />
    </div>
  );
}
