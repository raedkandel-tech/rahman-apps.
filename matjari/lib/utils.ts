import type { Tone } from "@/components/ui";

export const EXPENSE_CATEGORIES = ["إيجار", "كهرباء وماء", "رواتب", "إنترنت واتصالات", "نقل وشحن", "تغليف وأكياس", "صيانة", "إعلانات", "ضيافة", "متفرقة"];
export const OTHER_PAY_LABEL = "شام كاش / بطاقة / تحويل";

export const SIZES_PRESETS: Record<string, string> = {
  "رجالي": "S, M, L, XL, XXL",
  "ولادي (عمر)": "2, 4, 6, 8, 10, 12, 14",
  "أرقام بنطلون": "28, 30, 32, 34, 36, 38",
  "أحذية": "38, 39, 40, 41, 42, 43, 44",
  "مقاس واحد": "",
};
export const COLORS = ["أسود", "أبيض", "كحلي", "أزرق", "رمادي", "بيج", "بني", "زيتي", "أخضر", "أحمر", "خمري", "زهري", "أصفر", "برتقالي", "بنفسجي", "ذهبي", "فضي"];

export const CASH_KIND: Record<string, string> = {
  sale: "مبيعات نقدية", refund: "مرتجع نقدي", collection: "تحصيل دين", expense: "مصروف من الدرج",
  supplier_payment: "دفعة لمورد", deposit: "إيداع في الدرج", withdrawal: "سحب من الدرج", purchase: "مشتريات نقدية",
};
export const MOVE_REASON: Record<string, { label: string; tone: Tone }> = {
  opening: { label: "رصيد افتتاحي", tone: "blue" }, sale: { label: "بيع", tone: "red" }, return: { label: "مرتجع", tone: "green" },
  purchase: { label: "شراء", tone: "green" }, adjust: { label: "جرد/تسوية", tone: "amber" }, purchase_delete: { label: "إلغاء شراء", tone: "gray" },
  sale_delete: { label: "إلغاء بيع", tone: "gray" },
};

/** Number with grouping, wrapped in LTR isolate so minus signs stay put in Arabic text. */
export function fmt(n: number | null | undefined, decimals = 0): string {
  const v = Number(n ?? 0);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  return `\u2066${v < 0 ? "-" : ""}${s}\u2069`;
}
export function money(n: number | null | undefined, symbol = "ل.س", decimals = 0): string {
  return `${fmt(n, decimals)} ${symbol}`;
}
export function plain(text: string) {
  return text.replace(/[\u2066-\u2069]/g, "");
}

export function toISODate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function today() {
  return toISODate(new Date());
}
export function nowLocal() {
  const d = new Date();
  return `${toISODate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}
export function addDays(iso: string, n: number) {
  const d = new Date(iso.slice(0, 10) + "T00:00:00");
  d.setDate(d.getDate() + n);
  return toISODate(d);
}
export function thisMonth() {
  return today().slice(0, 7);
}
export function shiftMonth(p: string, delta: number) {
  const [y, m] = p.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
const AR_MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
export function monthLabel(p: string) {
  const [y, m] = p.split("-").map(Number);
  return `${AR_MONTHS[m - 1]} ${y}`;
}
const AR_DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export function dayName(iso: string) {
  return AR_DAYS[new Date(iso.slice(0, 10) + "T00:00:00").getDay()];
}
export function dateLabel(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
export function dateTimeLabel(iso: string | null | undefined) {
  if (!iso) return "—";
  return `${dateLabel(iso)} ${iso.slice(11, 16)}`;
}
export function variantLabel(size?: string | null, color?: string | null) {
  return [size, color].filter(Boolean).join(" / ");
}

export function waLink(phone: string | null | undefined, text?: string) {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, "").replace(/^00/, "");
  if (digits.startsWith("09") && digits.length === 10) digits = "963" + digits.slice(1); // Syrian local mobile
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(plain(text))}` : ""}`;
}
export function fillTemplate(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{([^}]+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
}

export function str(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}
export function optStr(fd: FormData, k: string) {
  const v = str(fd, k);
  return v === "" ? null : v;
}
export function num(fd: FormData, k: string, def = 0) {
  const v = parseFloat(str(fd, k).replace(/[,،\s]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  return Number.isFinite(v) ? v : def;
}
export function optInt(fd: FormData, k: string) {
  const v = parseInt(str(fd, k), 10);
  return Number.isFinite(v) ? v : null;
}
