"use client";
import { get, setting } from "@/lib/db";
import { addDays, today } from "@/lib/utils";
import { BackupButton } from "./FileButtons";
import Link from "next/link";
import { lastCloudBackup, linkedUid } from "@/lib/cloud";

/** Data lives only on this phone, so nudge for a backup every 7 days (once there is data). */
export default function BackupReminder({ table = "transactions" }: { table?: string }) {
  if (linkedUid() && (lastCloudBackup() ?? "") > addDays(today(), -7)) return null; // backed up by itself
  const last = setting("last_backup");
  if (last && last > addDays(today(), -7)) return null;
  if (!get(`SELECT 1 FROM ${table} LIMIT 1`)) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span>💾 {last ? `آخر نسخة احتياطية كانت في ${last}.` : "لم تحفظ أي نسخة احتياطية بعد."} بياناتك على هذا الجوال فقط — احفظ نسخة الآن.</span>
      <span className="flex gap-2"><Link href="/settings" className="btn-primary btn-sm">نسخ تلقائي بجيميل</Link><BackupButton className="btn-gold btn-sm" label="حفظ نسخة" /></span>
    </div>
  );
}
