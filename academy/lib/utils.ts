export const COUNTRIES = [
  "سوريا", "تركيا", "السعودية", "الإمارات", "قطر", "الكويت", "الأردن", "لبنان", "فلسطين", "العراق",
  "مصر", "المغرب", "تونس", "الجزائر", "ليبيا", "ألمانيا", "فرنسا", "هولندا", "السويد", "إنجلترا",
  "أمريكا", "كندا", "أستراليا", "أخرى",
];

export const PAYMENT_METHODS = ["شام كاش", "باي بال", "Mastercard / Visa", "حوالة بنكية", "ويسترن يونيون", "نقداً", "أخرى"];

export const EXPENSE_CATEGORIES = [
  "رواتب المعلمين",
  "اشتراكات المنصات (Zoom وغيرها)",
  "إعلانات وتسويق",
  "رسوم تحويل وعمولات",
  "تصميم ومواد تعليمية",
  "جوائز وهدايا الطلاب",
  "إدارية ومتفرقة",
];

export const CERT_TYPES = [
  "شهادة اجتياز السبر",
  "شهادة حفظ خمسة أجزاء",
  "شهادة حفظ عشرة أجزاء",
  "شهادة حفظ خمسة عشر جزءاً",
  "شهادة حفظ عشرين جزءاً",
  "شهادة ختم القرآن الكريم",
  "شهادة ضبط وإتقان",
  "شهادة إتمام القراءة العربية السليمة",
  "إجازة بالسند المتصل",
];

export const RATINGS = ["ممتاز", "جيد جداً", "جيد", "مقبول", "بحاجة لمراجعة"];

export const STUDENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "نشط", tone: "green" },
  trial: { label: "تجريبي", tone: "blue" },
  paused: { label: "متوقف مؤقتاً", tone: "amber" },
  left: { label: "منسحب", tone: "gray" },
};

export const INVOICE_STATUS: Record<string, { label: string; tone: Tone }> = {
  unpaid: { label: "غير مدفوعة", tone: "red" },
  partial: { label: "مدفوعة جزئياً", tone: "amber" },
  paid: { label: "مدفوعة", tone: "green" },
  cancelled: { label: "ملغاة", tone: "gray" },
};

export const ATTENDANCE: Record<string, { label: string; tone: Tone }> = {
  present: { label: "حضر", tone: "green" },
  absent: { label: "غاب", tone: "red" },
  excused: { label: "غياب بعذر", tone: "amber" },
  teacher_absent: { label: "اعتذار المعلم", tone: "gray" },
};

export const EXAM_STATUS: Record<string, { label: string; tone: Tone }> = {
  scheduled: { label: "مجدول", tone: "blue" },
  passed: { label: "ناجح", tone: "green" },
  failed: { label: "لم يجتز", tone: "red" },
  postponed: { label: "مؤجل", tone: "amber" },
};

export type Tone = "green" | "red" | "amber" | "blue" | "gray" | "gold";

export function money(n: number | null | undefined, symbol = "$"): string {
  const v = Number(n ?? 0);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  // LRI…PDI keeps "$-12.5" in the right order inside Arabic sentences
  return `\u2066${v < 0 ? "-" : ""}${symbol}${s}\u2069`;
}

/** The two currencies of the academy: every amount is stored with its own currency, never mixed in one sum. */
export const CURRENCIES = { USD: { symbol: "$", label: "دولار أمريكي" }, SYP: { symbol: "ل.س ", label: "ليرة سورية" } } as const;
export type Cur = keyof typeof CURRENCIES;
export const CUR_LIST: Cur[] = ["USD", "SYP"];
export const curOf = (c?: string | null): Cur => (c === "SYP" ? "SYP" : "USD");
export const sym = (c?: string | null) => CURRENCIES[curOf(c)].symbol.trim();
/** amount in its currency: $12.5 or ل.س 150,000 */
export function moneyC(n: number | null | undefined, c?: string | null): string {
  return money(curOf(c) === "SYP" ? Math.round(Number(n ?? 0)) : n, CURRENCIES[curOf(c)].symbol);
}
export type Totals = Record<Cur, number>;
export const zeroTotals = (): Totals => ({ USD: 0, SYP: 0 });
/** "$120 · ل.س 500,000" (a currency with nothing in it is left out) */
export function moneyMulti(t: Partial<Totals>): string {
  const parts = CUR_LIST.filter((c) => Math.abs(t[c] ?? 0) > 0.0001).map((c) => moneyC(t[c], c));
  return parts.length ? parts.join(" · ") : moneyC(0, "USD");
}
export function sumByCur<T>(rows: T[], amount: (r: T) => number, cur: (r: T) => string | null | undefined): Totals {
  const t = zeroTotals();
  for (const r of rows) t[curOf(cur(r))] += Number(amount(r) ?? 0);
  return t;
}

export function today(): string {
  const d = new Date();
  return toISODate(d);
}
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function thisMonth(): string {
  return today().slice(0, 7);
}
export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return toISODate(d);
}
export function shiftMonth(period: string, delta: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const AR_MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
export function monthLabel(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [y, m] = period.split("-").map(Number);
  return `${AR_MONTHS[m - 1]} ${y}`;
}
export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.slice(0, 10);
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

/** Normalise a phone number into a wa.me link. */
export function waLink(phone: string | null | undefined, text?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, "").replace(/^00/, "");
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text.replace(/[\u2066-\u2069]/g, ""))}` : ""}`;
}

export function fillTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{([^}]+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
}

// ---- FormData helpers ----
export function str(fd: FormData, k: string): string {
  return String(fd.get(k) ?? "").trim();
}
export function optStr(fd: FormData, k: string): string | null {
  const v = str(fd, k);
  return v === "" ? null : v;
}
export function num(fd: FormData, k: string, def = 0): number {
  const v = parseFloat(str(fd, k).replace(/,/g, ""));
  return Number.isFinite(v) ? v : def;
}
export function optInt(fd: FormData, k: string): number | null {
  const v = parseInt(str(fd, k), 10);
  return Number.isFinite(v) ? v : null;
}

// ---- circles (حلقات) ----
export const CIRCLE_GENDER: Record<string, string> = { male: "ذكور", female: "إناث", mixed: "مختلطة" };
export const CIRCLE_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "فعّالة", tone: "green" },
  inactive: { label: "متوقفة", tone: "gray" },
};
export const LEVELS = ["تمهيدي", "مبتدئ", "متوسط", "متقدم", "خاتم"];
