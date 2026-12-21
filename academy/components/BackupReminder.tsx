"use client";
import { get } from "@/lib/db";
import { storeSetting as setting } from "@/lib/backupInfo";
import { addDays, today } from "@/lib/utils";
import { BackupButton } from "./FileButtons";

/** Data lives only on this phone, so nudge for a backup every 7 days (once there is data). */
export default function BackupReminder({ table = "students" }: { table?: string }) {
  const last = setting("last_backup");
  if (last && last > addDays(today(), -7)) return null;
  if (!get(`SELECT 1 FROM ${table} LIMIT 1`)) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span>💾 {last ? `آخر نسخة احتياطية كانت في ${last}.` : "لم تحفظ أي نسخة احتياطية بعد."} بياناتك على هذا الجوال فقط — احفظ نسخة الآن.</span>
      <BackupButton className="btn-gold btn-sm" label="حفظ نسخة" />
    </div>
  );
}
