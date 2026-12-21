"use client";
// Excel buttons: a small menu on every section (export / empty template / import) and a card
// on the home screen that does the same for all sections at once. Imports always show a
// preview first; nothing is saved until the user confirms.
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { APP_NAME, ENTITIES, FILE_BASE, allowed } from "@/lib/sheetDefs";
import { downloadWorkbook, importWorkbook, readWorkbook, type Entity, type ImportReport } from "@/lib/sheets";
import { saveNow } from "@/lib/sqlite";
import type { WorkBook } from "xlsx";

const pick = (ids?: string[]) => ENTITIES.filter((e) => (!ids || ids.includes(e.id)));

function useImport(ents: Entity[]) {
  const [state, setState] = useState<{ wb: WorkBook; name: string; report: ImportReport } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const input = useRef<HTMLInputElement>(null);
  const importable = ents.filter((e) => !e.exportOnly && allowed(e, "import"));
  const choose = () => {
    setErr("");
    input.current?.click();
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const wb = readWorkbook(await f.arrayBuffer());
      const report = importWorkbook(wb, importable, false);
      report.sheets = report.sheets.filter((x) => x.added + x.updated + x.skipped + x.errors.length > 0);
      report.ignored = report.ignored.filter((n) => !ENTITIES.some((e) => e.sheet === n)); // export-only sheets (sales...)
      if (!report.sheets.length && !report.ignored.length) throw new Error("الملف لا يحتوي صفوفاً للاستيراد");
      if (!report.sheets.length) throw new Error(`لم أجد في الملف أوراقاً باسم: ${importable.map((e) => e.sheet).join("، ")}`);
      setState({ wb, name: f.name, report });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const commit = async () => {
    if (!state) return;
    setBusy(true);
    try {
      const r = importWorkbook(state.wb, importable, true);
      r.sheets = r.sheets.filter((x) => x.added + x.updated > 0);
      await saveNow();
      setState(null);
      const msg = `تم الاستيراد: ${r.sheets.map((s) => `${s.entity.title} (${s.added} جديد، ${s.updated} تحديث)`).join(" — ")}${r.errorCount ? ` — تم تجاوز ${r.errorCount} صف فيه أخطاء` : ""}`;
      router.replace(`${path}?ok=${encodeURIComponent(msg)}&_t=${Date.now().toString(36)}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const fileInput = (
    <input ref={input} type="file" className="hidden" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={(e) => void onFile(e.target.files?.[0])} />
  );
  const dialog = state && <Preview name={state.name} report={state.report} busy={busy} onCancel={() => setState(null)} onConfirm={() => void commit()} />;
  return { choose, fileInput, dialog, err, busy, canImport: importable.length > 0 };
}

/** Excel menu for one screen. */
export function ExcelBar({ ids, className = "btn-ghost" }: { ids: string[]; className?: string }) {
  const ents = pick(ids).filter((e) => allowed(e, "export"));
  const imp = useImport(ents);
  const ref = useRef<HTMLDetailsElement>(null);
  if (!ents.length) return null;
  const close = () => ref.current?.removeAttribute("open");
  const hasTemplate = ents.some((e) => !e.exportOnly && allowed(e, "import"));
  return (
    <>
      <details ref={ref} className="no-print relative">
        <summary className={`${className} cursor-pointer list-none`} data-excel-menu>
          <XlsIcon /> Excel
        </summary>
        <div className="absolute end-0 z-30 mt-1 w-60 overflow-hidden rounded-xl bg-white text-sm shadow-lg ring-1 ring-stone-200">
          <MenuItem onClick={() => (close(), void downloadWorkbook(ents, { appName: APP_NAME, fileBase: `${FILE_BASE}-${ents[0].id}` }))} icon="⬇️" title="تصدير البيانات" sub="ملف Excel بكل السجلات الحالية" />
          {hasTemplate && (
            <MenuItem onClick={() => (close(), void downloadWorkbook(ents, { appName: APP_NAME, fileBase: `${FILE_BASE}-${ents[0].id}`, empty: true }))} icon="📄" title="نموذج فارغ للتعبئة" sub="املأه ثم استورده" />
          )}
          {imp.canImport && <MenuItem onClick={() => (close(), imp.choose())} icon="⬆️" title="استيراد من Excel" sub="إضافة أو تحديث السجلات" />}
        </div>
      </details>
      {imp.fileInput}
      {imp.busy && <Busy />}
      {imp.err && <ErrBox msg={imp.err} />}
      {imp.dialog}
    </>
  );
}

/** Home-screen card: all sections in one workbook. */
export function ExcelHub() {
  const ents = pick().filter((e) => allowed(e, "export"));
  const imp = useImport(ents);
  if (!ents.length) return null;
  const importable = ents.filter((e) => !e.exportOnly && allowed(e, "import"));
  return (
    <div className="card card-pad mb-6" data-excel-hub>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-bold text-brand-900">
            <XlsIcon /> إدخال البيانات من Excel
          </h2>
          <p className="mt-1 text-sm leading-6 text-stone-500">
            أدخل البيانات يدوياً من كل قسم كالمعتاد، أو دفعة واحدة: نزّل النموذج، واملأه على الكمبيوتر أو الجوال، ثم استورده هنا. يوزّع البرنامج كل ورقة على قسمها
            {importable.length ? ` (${importable.map((e) => e.title).join("، ")})` : ""}.
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {imp.canImport && (
          <button type="button" className="btn-primary" onClick={imp.choose} data-hub-import>
            ⬆️ استيراد ملف Excel
          </button>
        )}
        {importable.length > 0 && (
          <button type="button" className="btn-ghost" onClick={() => void downloadWorkbook(ents, { appName: APP_NAME, fileBase: FILE_BASE, empty: true })}>
            📄 نموذج فارغ لكل الأقسام
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={() => void downloadWorkbook(ents, { appName: APP_NAME, fileBase: FILE_BASE })}>
          ⬇️ تصدير كل البيانات
        </button>
      </div>
      {imp.fileInput}
      {imp.busy && <Busy />}
      {imp.err && <ErrBox msg={imp.err} />}
      {imp.dialog}
    </div>
  );
}

function MenuItem({ onClick, icon, title, sub }: { onClick: () => void; icon: string; title: string; sub: string }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-stone-50">
      <span className="text-lg">{icon}</span>
      <span>
        <span className="block font-semibold text-stone-800">{title}</span>
        <span className="block text-xs text-stone-500">{sub}</span>
      </span>
    </button>
  );
}

function Preview({ name, report, busy, onCancel, onConfirm }: { name: string; report: ImportReport; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const errors = report.sheets.flatMap((s) => s.errors.map((e) => ({ ...e, sheet: s.entity.sheet })));
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" data-import-preview>
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl">
        <h2 className="text-lg font-bold text-brand-900">معاينة الاستيراد</h2>
        <p className="mt-1 break-all text-xs text-stone-500" dir="auto">
          {name}
        </p>
        <div className="mt-4 space-y-2">
          {report.sheets.map((s) => (
            <div key={s.entity.id} className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <span className="font-semibold">{s.entity.title}</span>
              <span className="flex flex-wrap justify-end gap-1.5 text-xs">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">{s.added} جديد</span>
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">{s.updated} تحديث</span>
                {s.skipped > 0 && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-stone-700">{s.skipped} بلا تغيير</span>}
                {s.errors.length > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-800">{s.errors.length} خطأ</span>}
              </span>
            </div>
          ))}
        </div>
        {report.ignored.length > 0 && <p className="mt-3 text-xs text-stone-500">أوراق لم تُقرأ (اسمها غير معروف): {report.ignored.join("، ")}</p>}
        {errors.length > 0 && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">
            <div className="mb-2 font-bold">صفوف فيها أخطاء — لن تُحفظ، والباقي يُحفظ:</div>
            <ul className="max-h-48 space-y-1 overflow-y-auto text-xs leading-5" data-import-errors>
              {errors.slice(0, 100).map((e, i) => (
                <li key={i}>
                  <b>
                    {e.sheet} — صف {e.row}:
                  </b>{" "}
                  {e.msg}
                </li>
              ))}
              {errors.length > 100 && <li>… و{errors.length - 100} غيرها</li>}
            </ul>
          </div>
        )}
        {report.total === 0 && errors.length === 0 && (
          <p className="mt-4 text-sm text-stone-600">
            {report.sheets.some((s) => s.skipped) ? "كل السجلات في الملف مطابقة لما في البرنامج — لا يوجد جديد أو تعديل." : "لا توجد صفوف للاستيراد في الملف."}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <button type="button" className="btn-primary flex-1" disabled={busy || report.total === 0} onClick={onConfirm} data-import-confirm>
            {busy ? "جارٍ الحفظ..." : `استيراد ${report.total} سجل`}
          </button>
          <button type="button" className="btn-ghost" onClick={onCancel}>
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}

function Busy() {
  return <div className="fixed inset-0 z-[70] grid place-items-center bg-white/60 text-sm font-semibold text-brand-900">جارٍ قراءة الملف...</div>;
}
function ErrBox({ msg }: { msg: string }) {
  return (
    <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
      ⚠️ {msg}
    </div>
  );
}
function XlsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M8 8l8 8M16 8l-8 8" />
    </svg>
  );
}
