"use client";
import { exportBytes, shareFile } from "@/lib/sqlite";
import { exportExcel } from "@/lib/excel";
import { today } from "@/lib/utils";
import { setStoreSetting } from "@/lib/backupInfo";
import { I } from "./icons";

export function BackupButton({ className = "btn-primary", label = "حفظ نسخة احتياطية" }: { className?: string; label?: string }) {
  return (
    <button type="button" className={className} onClick={() => {
      const bytes = exportBytes();
      setStoreSetting("last_backup", today());
      void shareFile(bytes, `matjari-backup-${today()}.db`, "application/octet-stream");
    }}>{I.download} {label}</button>
  );
}
export function ExcelButton({ q, label = "Excel", className = "btn-ghost" }: { q: string; label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => void exportExcel(q)}>{I.download} {label}</button>;
}
