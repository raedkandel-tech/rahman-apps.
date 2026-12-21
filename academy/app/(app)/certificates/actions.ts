import { redirect } from "@/lib/nav";
import { run, nextNumber, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { optStr, str, today } from "@/lib/utils";

export async function createCertificate(fd: FormData) {
  const u = await requireUser("certificates");
  const sid = Number(str(fd, "student_id"));
  if (!sid) throw new Error("اختر الطالب");
  const r = run("INSERT INTO certificates (number, student_id, type, grade, signer, issue_date, notes) VALUES (?,?,?,?,?,?,?)",
    nextNumber("certificates", "certificate_prefix"), sid, str(fd, "type"), optStr(fd, "grade"), optStr(fd, "signer"), str(fd, "issue_date") || today(), optStr(fd, "notes"));
  logActivity(u.id, `إصدار شهادة للطالب #${sid}`);
  redirect(`/certificates/view?id=${r.lastInsertRowid}`);
}

export async function deleteCertificate(id: number) {
  await requireUser("certificates");
  run("DELETE FROM certificates WHERE id = ?", id);
  redirect(`/certificates?ok=${encodeURIComponent("تم حذف الشهادة")}`);
}
