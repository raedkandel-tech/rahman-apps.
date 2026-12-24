export type Tone = "green" | "red" | "amber" | "blue" | "gray" | "gold";

export const WALLET_KINDS: Record<string, { label: string; icon: string }> = {
  cash: { label: "نقد", icon: "💵" }, bank: { label: "حساب بنكي", icon: "🏦" }, ewallet: { label: "محفظة إلكترونية (شام كاش...)", icon: "📱" },
  saving: { label: "ادخار / حصّالة", icon: "🐷" }, other: { label: "أخرى", icon: "👛" },
};
export const TX_TYPES: Record<string, { label: string; tone: Tone }> = {
  income: { label: "دخل", tone: "green" }, expense: { label: "مصروف", tone: "red" }, transfer: { label: "تحويل", tone: "blue" },
  debt_out: { label: "دين (خروج)", tone: "amber" }, debt_in: { label: "دين (دخول)", tone: "amber" },
};
export const DEFAULT_CATEGORIES: { name: string; type: "income" | "expense"; icon: string }[] = [
  { name: "الراتب", type: "income", icon: "💼" }, { name: "عمل إضافي", type: "income", icon: "🛠️" }, { name: "حوالة من الخارج", type: "income", icon: "✈️" },
  { name: "أرباح تجارة", type: "income", icon: "📈" }, { name: "هدايا", type: "income", icon: "🎁" }, { name: "دخل آخر", type: "income", icon: "➕" },
  { name: "طعام وخضار", type: "expense", icon: "🛒" }, { name: "إيجار البيت", type: "expense", icon: "🏠" }, { name: "كهرباء وأمبيرات", type: "expense", icon: "💡" },
  { name: "ماء وغاز ومازوت", type: "expense", icon: "🔥" }, { name: "مواصلات وبنزين", type: "expense", icon: "🚕" }, { name: "اتصالات وإنترنت", type: "expense", icon: "📶" },
  { name: "مدارس وتعليم", type: "expense", icon: "🎒" }, { name: "صحة وأدوية", type: "expense", icon: "💊" }, { name: "ملابس", type: "expense", icon: "👕" },
  { name: "مطاعم وطلعات", type: "expense", icon: "🍽️" }, { name: "صدقات وزكاة", type: "expense", icon: "🤲" }, { name: "مناسبات وهدايا", type: "expense", icon: "🎉" },
  { name: "صيانة البيت", type: "expense", icon: "🔧" }, { name: "مصاريف أخرى", type: "expense", icon: "📦" },
];

export function fmt(n: number | null | undefined, decimals = 0): string {
  const v = Number(n ?? 0);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  return `\u2066${v < 0 ? "-" : ""}${s}\u2069`;
}
/** The currencies a wallet can hold. Each wallet has one; totals are never mixed between them. */
export const CURRENCIES: Record<string, { label: string; symbol: string; dec: number }> = {
  SYP: { label: "ليرة سورية", symbol: "ل.س", dec: 0 },
  USD: { label: "دولار", symbol: "$", dec: 2 },
  GOLD: { label: "ذهب (غرام)", symbol: "غ", dec: 2 },
};
export const curOk = (c: string | null | undefined) => (c && CURRENCIES[c] ? c : "SYP");
/** Amount in a given currency (SYP, USD, or grams of gold). */
export function moneyC(n: number | null | undefined, cur: string | null | undefined) {
  const c = CURRENCIES[curOk(cur)];
  return money(n, c.symbol, Math.abs(Number(n ?? 0)) % 1 ? c.dec : 0);
}

export function money(n: number | null | undefined, symbol = "ل.س", decimals = 0) {
  return `${fmt(n, decimals)} ${symbol}`;
}
export function plain(t: string) {
  return t.replace(/[\u2066-\u2069]/g, "");
}
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const today = () => toISODate(new Date());
export const thisMonth = () => today().slice(0, 7);
export function addDays(iso: string, n: number) {
  const d = new Date(iso.slice(0, 10) + "T00:00:00");
  d.setDate(d.getDate() + n);
  return toISODate(d);
}
export function shiftMonth(p: string, delta: number) {
  const [y, m] = p.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function monthEnd(p: string) {
  return addDays(`${shiftMonth(p, 1)}-01`, -1);
}
const AR_MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
export const monthLabel = (p: string) => `${AR_MONTHS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
export const monthShort = (p: string) => AR_MONTHS[Number(p.slice(5, 7)) - 1];
const AR_DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const dayName = (iso: string) => AR_DAYS[new Date(iso.slice(0, 10) + "T00:00:00").getDay()];
export function dateLabel(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
export function waLink(phone: string | null | undefined, text?: string) {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, "").replace(/^00/, "");
  if (digits.startsWith("09") && digits.length === 10) digits = "963" + digits.slice(1);
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(plain(text))}` : ""}`;
}
export function str(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}
export function optStr(fd: FormData, k: string) {
  const v = str(fd, k);
  return v === "" ? null : v;
}
export function num(fd: FormData, k: string, def = 0) {
  const v = parseFloat(str(fd, k).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,،\s]/g, ""));
  return Number.isFinite(v) ? v : def;
}
export function optInt(fd: FormData, k: string) {
  const v = parseInt(str(fd, k), 10);
  return Number.isFinite(v) ? v : null;
}
