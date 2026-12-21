"use client";
import { exportBytes, shareFile } from "@/lib/sqlite";
import { setSetting } from "@/lib/db";
import { exportExcel } from "@/lib/excel";
import { today } from "@/lib/utils";
import { I } from "./icons";

export function BackupButton({ className = "btn-primary", label = "حفظ نسخة احتياطية" }: { className?: string; label?: string }) {
  return (
    <button type="button" className={className} onClick={() => {
      const bytes = exportBytes();
      setSetting("last_backup", today());
      void shareFile(bytes, `hisabati-backup-${today()}.db`, "application/octet-stream");
    }}>{I.download} {label}</button>
  );
}
export function ExcelButton({ m, y, label = "Excel", className = "btn-ghost" }: { m?: string; y?: string; label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => void exportExcel({ m, y })}>{I.download} {label}</button>;
}
