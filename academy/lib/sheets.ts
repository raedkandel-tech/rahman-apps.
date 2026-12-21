// Excel import / export engine (shared by the three phone apps).
//
// Every section of the app ("entity") describes its columns once. From that description the
// app can: export the current data, give an empty template to fill, and read a filled file back.
// Each exported row carries its record number, so a file that is exported, edited and imported
// again updates the same records instead of duplicating them.
//
// Import runs in two steps: a dry run inside a transaction that is rolled back (to show what
// will happen and which rows have problems), then the real import. Every row is saved inside
// its own savepoint, so a row with a problem never leaves half its data behind.
import * as XLSX from "xlsx";
import { all, db, get, run, shareFile, tx } from "./sqlite";

export type Kind = "text" | "number" | "int" | "date" | "month" | "bool" | "enum";
export type Col = {
  key: string;
  label: string;
  kind?: Kind;
  required?: boolean;
  /** enum: stored value -> Arabic label (both are accepted when reading) */
  options?: Record<string, string>;
  /** shown in the "how to fill" sheet */
  hint?: string;
  /** exported for information only, ignored when importing (balances, totals...) */
  readOnly?: boolean;
  width?: number;
};
export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type SaveResult = "new" | "updated" | "skipped";
export type Entity = {
  id: string;
  /** sheet name in the workbook (max 31 characters) */
  sheet: string;
  /** what the user calls this section */
  title: string;
  /** permission needed to import (export uses the same unless exportPerm is given) */
  perm?: string;
  exportPerm?: string;
  /** exported only (sales history...) — no template, no import */
  exportOnly?: boolean;
  cols: Col[];
  /** one sentence for the "how to fill" sheet */
  note?: string;
  rows: () => Row[];
  /** save one imported row; throw RowError for a problem in that row */
  save?: (v: Row) => SaveResult;
  /** names the user can type in reference columns, for the "lists" sheet */
  lists?: () => Record<string, string[]>;
  /** after all rows of this sheet are saved (e.g. recompute statuses) */
  after?: () => void;
};

export class RowError extends Error {}
export const ID_COL: Col = { key: "id", label: "رقم السجل", kind: "int", hint: "لا تغيّره. اتركه فارغاً للسجلات الجديدة", width: 10 };

/* ---------------- reading cell values ---------------- */
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/٫/g, ".").replace(/[٬،]/g, ",");
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const norm = (s: unknown) => String(s ?? "").replace(/[\u200f\u200e\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
const key = (s: unknown) => norm(s).replace(/\*/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase().trim();

function toDate(v: unknown): string | null {
  if (v instanceof Date && !isNaN(+v)) return iso(new Date(v.getTime() + 12 * 3600e3)); // avoid timezone day shifts
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const p = XLSX.SSF.parse_date_code(v);
    if (p) return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
  }
  const s = latin(norm(v));
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`; // day/month/year (as written in Syria)
  return null;
}
function toMonth(v: unknown): string | null {
  if (v instanceof Date || typeof v === "number") return toDate(v)?.slice(0, 7) ?? null;
  const s = latin(norm(v));
  let m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (m) return `${m[1]}-${pad(+m[2])}`;
  m = s.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[2]}-${pad(+m[1])}`;
  return toDate(v)?.slice(0, 7) ?? null;
}
const TRUE = ["نعم", "1", "true", "yes", "y", "صح", "✓", "فعال", "مفعل", "نشط"];
const FALSE = ["لا", "0", "false", "no", "n", "خطا", "خطأ", "موقوف", "غير فعال", "متوقف"];

function readCell(c: Col, raw: unknown): unknown {
  const kind = c.kind ?? "text";
  const empty = raw === undefined || raw === null || norm(raw) === "";
  if (empty) {
    if (c.required) throw new RowError(`«${c.label}» مطلوب`);
    return null;
  }
  switch (kind) {
    case "number":
    case "int": {
      const n = typeof raw === "number" ? raw : Number(latin(norm(raw)).replace(/[,\s]/g, "").replace(/[^\d.\-]/g, ""));
      if (!isFinite(n) || (typeof raw !== "number" && !/\d/.test(latin(norm(raw))))) throw new RowError(`«${c.label}» يجب أن يكون رقماً (المكتوب: ${norm(raw)})`);
      return kind === "int" ? Math.round(n) : Math.round(n * 100) / 100;
    }
    case "date": {
      const d = toDate(raw);
      if (!d) throw new RowError(`«${c.label}» تاريخ غير مفهوم (${norm(raw)}). اكتبه هكذا: 2026-01-31`);
      return d;
    }
    case "month": {
      const m = toMonth(raw);
      if (!m) throw new RowError(`«${c.label}» شهر غير مفهوم (${norm(raw)}). اكتبه هكذا: 2026-01`);
      return m;
    }
    case "bool": {
      const k = key(raw);
      if (TRUE.some((t) => key(t) === k)) return 1;
      if (FALSE.some((t) => key(t) === k)) return 0;
      throw new RowError(`«${c.label}» اكتب نعم أو لا`);
    }
    case "enum": {
      const k = key(raw);
      for (const [val, label] of Object.entries(c.options ?? {})) if (key(label) === k || key(val) === k) return val;
      throw new RowError(`«${c.label}»: القيمة «${norm(raw)}» غير معروفة. المسموح: ${Object.values(c.options ?? {}).join("، ")}`);
    }
    default:
      return typeof raw === "number" ? String(raw) : norm(raw);
  }
}
function writeCell(c: Col, v: unknown): unknown {
  if (v === null || v === undefined) return "";
  if (c.kind === "enum") return c.options?.[String(v)] ?? v;
  if (c.kind === "bool") return v ? "نعم" : "لا";
  return v;
}

/* ---------------- building workbooks ---------------- */
function sheetFor(e: Entity, data: Row[]) {
  const cols = e.exportOnly ? e.cols : [ID_COL, ...e.cols];
  const head = cols.map((c) => (c.required && !e.exportOnly ? c.label + " *" : c.label));
  const body = data.map((r) => cols.map((c) => writeCell(c, r[c.key])));
  const ws = XLSX.utils.aoa_to_sheet([head, ...body]);
  ws["!cols"] = cols.map((c) => ({ wch: c.width ?? Math.max(12, c.label.length + 4) }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(1, body.length), c: cols.length - 1 } }) };
  return ws;
}

function guideSheet(ents: Entity[], appName: string) {
  const aoa: unknown[][] = [
    [`طريقة تعبئة ملف ${appName}`],
    ["• كل ورقة في هذا الملف قسم من أقسام البرنامج. اكتب في كل ورقة صفاً لكل سجل، ولا تغيّر عناوين الأعمدة في الصف الأول."],
    ["• عمود «رقم السجل»: اتركه فارغاً عند إضافة سجل جديد. السجلات التي لها رقم تُحدَّث ولا تُكرَّر."],
    ["• الأعمدة التي عليها * مطلوبة. التاريخ يُكتب هكذا: 2026-01-31 ، والشهر هكذا: 2026-01"],
    ["• يمكنك حذف الأوراق التي لا تحتاجها. حذف صف من الملف لا يحذف السجل من البرنامج."],
    ["• بعد التعبئة: افتح البرنامج ← «استيراد من Excel» واختر الملف. ستظهر لك معاينة قبل الحفظ."],
    [],
    ["الورقة", "العمود", "مطلوب؟", "القيم المسموحة / ملاحظات"],
  ];
  for (const e of ents) {
    if (e.exportOnly) continue;
    aoa.push([e.sheet, "", "", e.note ?? ""]);
    for (const c of e.cols) {
      if (c.readOnly) {
        aoa.push(["", c.label, "", "للاطلاع فقط — لا يُقرأ عند الاستيراد"]);
        continue;
      }
      const allowed =
        c.kind === "enum" ? Object.values(c.options ?? {}).join(" / ") : c.kind === "bool" ? "نعم / لا" : c.kind === "date" ? "تاريخ: 2026-01-31" : c.kind === "month" ? "شهر: 2026-01" : c.kind === "number" || c.kind === "int" ? "رقم" : "";
      aoa.push(["", c.label, c.required ? "نعم" : "", [allowed, c.hint].filter(Boolean).join(" — ")]);
    }
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 18 }, { wch: 22 }, { wch: 8 }, { wch: 70 }];
  return ws;
}

function listsSheet(ents: Entity[]) {
  const lists: Record<string, string[]> = {};
  for (const e of ents) Object.assign(lists, e.lists?.() ?? {});
  const names = Object.keys(lists);
  if (!names.length) return null;
  const n = Math.max(...names.map((k) => lists[k].length));
  const aoa = [names, ...Array.from({ length: n }, (_, i) => names.map((k) => lists[k][i] ?? ""))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = names.map(() => ({ wch: 22 }));
  return ws;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Export data (or an empty template) for the given sections as one workbook. */
export function downloadWorkbook(ents: Entity[], opts: { appName: string; fileBase: string; empty?: boolean }) {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const list = opts.empty ? ents.filter((e) => !e.exportOnly) : ents;
  if (list.some((e) => !e.exportOnly)) XLSX.utils.book_append_sheet(wb, guideSheet(list, opts.appName), "طريقة التعبئة");
  for (const e of list) XLSX.utils.book_append_sheet(wb, sheetFor(e, opts.empty ? [] : e.rows()), e.sheet.slice(0, 31));
  const ls = listsSheet(list);
  if (ls) XLSX.utils.book_append_sheet(wb, ls, "القوائم");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const d = new Date();
  return shareFile(buf, `${opts.fileBase}${opts.empty ? "-نموذج" : ""}-${iso(d)}.xlsx`, XLSX_MIME);
}

/* ---------------- reading workbooks ---------------- */
export type SheetReport = { entity: Entity; added: number; updated: number; skipped: number; errors: { row: number; msg: string }[] };
export type ImportReport = { sheets: SheetReport[]; ignored: string[]; total: number; errorCount: number };

export function readWorkbook(buf: ArrayBuffer) {
  try {
    return XLSX.read(buf, { type: "array", cellDates: true });
  } catch {
    throw new Error("الملف ليس ملف Excel صحيحاً (xlsx أو xls أو csv)");
  }
}

function matchSheet(wb: XLSX.WorkBook, e: Entity, single: boolean): string | null {
  const found = wb.SheetNames.find((n) => key(n) === key(e.sheet));
  if (found) return found;
  if (!single) return null;
  // one section only: take the first sheet that is not the guide or the lists
  return wb.SheetNames.find((n) => !["طريقه التعبئه", "القوائم"].includes(key(n))) ?? null;
}

const SKIP = new Error("dry-run");

/** Dry run (commit=false) shows what would happen; commit=true saves. */
export function importWorkbook(wb: XLSX.WorkBook, ents: Entity[], commit: boolean): ImportReport {
  const targets = ents.filter((e) => e.save && !e.exportOnly);
  const single = targets.length === 1;
  const used = new Set<string>();
  const sheets: SheetReport[] = [];
  const work = () => {
    for (const e of targets) {
      const name = matchSheet(wb, e, single);
      if (!name) continue;
      used.add(name);
      const rep: SheetReport = { entity: e, added: 0, updated: 0, skipped: 0, errors: [] };
      sheets.push(rep);
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: "", raw: true, blankrows: false });
      if (!aoa.length) continue;
      const head = (aoa[0] as unknown[]).map(key);
      const cols = [ID_COL, ...e.cols].filter((c) => !c.readOnly);
      const idx = new Map<string, number>();
      for (const c of cols) {
        const i = head.indexOf(key(c.label));
        if (i >= 0) idx.set(c.key, i);
      }
      const missing = cols.filter((c) => c.required && !idx.has(c.key));
      if (missing.length) {
        rep.errors.push({ row: 1, msg: `الأعمدة غير موجودة في الصف الأول: ${missing.map((c) => c.label).join("، ")}` });
        continue;
      }
      for (let r = 1; r < aoa.length; r++) {
        const line = aoa[r] as unknown[];
        if (!line.some((x) => norm(x) !== "")) continue;
        db().exec("SAVEPOINT xrow");
        try {
          const v: Row = {};
          for (const c of cols) v[c.key] = idx.has(c.key) ? readCell(c, line[idx.get(c.key)!]) : undefined;
          const res = e.save!(v);
          if (res === "new") rep.added++;
          else if (res === "updated") rep.updated++;
          else rep.skipped++;
          db().exec("RELEASE xrow");
        } catch (err) {
          db().exec("ROLLBACK TO xrow");
          db().exec("RELEASE xrow");
          rep.errors.push({ row: r + 1, msg: err instanceof RowError ? err.message : `خطأ: ${(err as Error).message}` });
        }
      }
      e.after?.();
    }
    if (!commit) throw SKIP;
  };
  try {
    tx(work);
  } catch (e) {
    if (e !== SKIP) throw e;
  }
  const ignored = wb.SheetNames.filter((n) => !used.has(n) && !["طريقه التعبئه", "القوائم"].includes(key(n)));
  return {
    sheets,
    ignored,
    total: sheets.reduce((a, s) => a + s.added + s.updated, 0),
    errorCount: sheets.reduce((a, s) => a + s.errors.length, 0),
  };
}

/* ---------------- helpers for entity definitions ---------------- */
/** Find a record id by a name column; optionally create it. */
export function refId(sql: string, name: unknown, label: string, create?: (name: string) => number): number | null {
  const n = norm(name);
  if (!n) return null;
  const hits = all<{ id: number }>(sql, n);
  if (hits.length > 1) throw new RowError(`«${label}»: يوجد أكثر من سجل باسم «${n}». غيّر أحد الاسمين في البرنامج ليتميز`);
  if (hits[0]) return hits[0].id;
  if (create) return create(n);
  throw new RowError(`«${label}»: «${n}» غير موجود في البرنامج. أضفه أولاً أو صحّح الاسم`);
}
export const opt = (v: unknown, def: unknown = null) => (v === undefined || v === null ? def : v);

/** null (empty cell) -> default; undefined (column not in the file) stays undefined = keep what is saved. */
export const nz = <T,>(v: T | null | undefined, def: T): T | undefined => (v === undefined ? undefined : v === null ? def : v);

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null) || (a != null && b != null && String(a) === String(b));

/**
 * Insert or update one record. The row's "رقم السجل" wins; otherwise `find` can locate an existing
 * record by its natural key (a name...). Fields that are undefined are left as they are.
 */
export function upsert(table: string, v: Row, data: Row, find?: () => number | undefined | null): { res: SaveResult; id: number } {
  const fields = Object.fromEntries(Object.entries(data).filter(([, x]) => x !== undefined));
  let id: number | undefined;
  if (v.id) id = get<{ id: number }>(`SELECT id FROM ${table} WHERE id = ?`, v.id)?.id;
  if (!id && find) id = find() ?? undefined;
  if (id) {
    const cur = get<Row>(`SELECT * FROM ${table} WHERE id = ?`, id)!;
    const changed = Object.keys(fields).filter((k) => !same(cur[k], fields[k]));
    if (!changed.length) return { res: "skipped", id };
    run(`UPDATE ${table} SET ${changed.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...changed.map((k) => fields[k]), id);
    return { res: "updated", id };
  }
  const keys = Object.keys(fields);
  const r = run(`INSERT INTO ${table} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`, ...keys.map((k) => fields[k]));
  return { res: "new", id: r.lastInsertRowid };
}

/** Split "a، b, c" into names. */
export const names = (v: unknown) => norm(v).split(/[،,;\n]+/).map((x) => x.trim()).filter(Boolean);
