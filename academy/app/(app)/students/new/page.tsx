"use client";
import { useSP } from "@/lib/page";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import StudentForm from "../StudentForm";
import { createStudent } from "../actions";

export default function NewStudent() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("students_edit");
  return (
    <div className="max-w-5xl">
      <PageHeader title="إضافة طالب جديد" subtitle="أدخل بيانات الطالب وبرنامجه واشتراكه الشهري" />
      <StudentForm action={createStudent} cancelHref="/students" currency={getSettings().currency_symbol} values={{ currency: getSettings().currency === "SYP" ? "SYP" : "USD" }} />
    </div>
  );
}
