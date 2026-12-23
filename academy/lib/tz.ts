// Time zones: circle times are written in the academy's time (Damascus by default);
// each student sees the same time at his own place.

/** The usual time zone of each country in the list (a student can pick another one). */
export const COUNTRY_TZ: Record<string, string> = {
  "سوريا": "Asia/Damascus", "تركيا": "Europe/Istanbul", "السعودية": "Asia/Riyadh", "الإمارات": "Asia/Dubai", "قطر": "Asia/Qatar",
  "الكويت": "Asia/Kuwait", "الأردن": "Asia/Amman", "لبنان": "Asia/Beirut", "فلسطين": "Asia/Gaza", "العراق": "Asia/Baghdad",
  "مصر": "Africa/Cairo", "المغرب": "Africa/Casablanca", "تونس": "Africa/Tunis", "الجزائر": "Africa/Algiers", "ليبيا": "Africa/Tripoli",
  "ألمانيا": "Europe/Berlin", "فرنسا": "Europe/Paris", "هولندا": "Europe/Amsterdam", "السويد": "Europe/Stockholm", "إنجلترا": "Europe/London",
  "أمريكا": "America/New_York", "كندا": "America/Toronto", "أستراليا": "Australia/Sydney",
};

/** Zones offered in the student form (Arabic label, IANA name). */
export const TZ_LIST: [string, string][] = [
  ["دمشق", "Asia/Damascus"], ["إسطنبول", "Europe/Istanbul"], ["الرياض / مكة", "Asia/Riyadh"], ["دبي", "Asia/Dubai"], ["الدوحة", "Asia/Qatar"],
  ["عمّان", "Asia/Amman"], ["بيروت", "Asia/Beirut"], ["بغداد", "Asia/Baghdad"], ["القاهرة", "Africa/Cairo"], ["الدار البيضاء", "Africa/Casablanca"],
  ["تونس", "Africa/Tunis"], ["الجزائر", "Africa/Algiers"], ["لندن", "Europe/London"], ["برلين / باريس / أمستردام", "Europe/Berlin"],
  ["ستوكهولم", "Europe/Stockholm"], ["نيويورك / تورنتو", "America/New_York"], ["شيكاغو", "America/Chicago"], ["لوس أنجلوس", "America/Los_Angeles"],
  ["سيدني", "Australia/Sydney"], ["كوالالمبور", "Asia/Kuala_Lumpur"], ["جاكرتا", "Asia/Jakarta"], ["كراتشي", "Asia/Karachi"],
];
export const tzLabel = (tz: string) => TZ_LIST.find((x) => x[1] === tz)?.[0] ?? tz.split("/").pop()!.replace(/_/g, " ");

/** The student's zone: chosen one, else from the country, else none. */
export const studentTz = (s: { timezone?: string | null; country?: string | null }) => s.timezone || (s.country ? COUNTRY_TZ[s.country] : undefined) || null;

/** "5:00 م", "17:30", "5 pm" → minutes after midnight (null if it is not a clock time). */
export function parseClock(t: string | null | undefined): number | null {
  if (!t) return null;
  const s = t.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  const m = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(ص|م|صباحا|صباحاً|مساء|مساءً|am|pm|AM|PM)?/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3] ?? "";
  if (h > 23 || min > 59) return null;
  if (/^(م|مساء|مساءً|pm|PM)$/.test(ap) && h < 12) h += 12;
  if (/^(ص|صباحا|صباحاً|am|AM)$/.test(ap) && h === 12) h = 0;
  return h * 60 + min;
}

/** minutes the zone is ahead of UTC right now */
function offset(tz: string, at = new Date()): number {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(at).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
    return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
  } catch {
    return 0;
  }
}

export function clockLabel(mins: number): string {
  const m = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60), mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${h < 12 ? "ص" : "م"}`;
}

/** The circle time at the student's place, e.g. "4:00 م بتوقيت برلين (الفرق −1 ساعة)"; null when the same or unknown. */
export function timeAt(time: string | null | undefined, fromTz: string, toTz: string | null): string | null {
  const t = parseClock(time);
  if (t == null || !toTz || toTz === fromTz) return null;
  const diff = offset(toTz) - offset(fromTz);
  if (diff === 0) return null;
  const day = t + diff < 0 ? " (اليوم السابق)" : t + diff >= 1440 ? " (اليوم التالي)" : "";
  const hrs = diff / 60;
  return `${clockLabel(t + diff)}${day} بتوقيت ${tzLabel(toTz)} (الفرق ${hrs > 0 ? "+" : "−"}${Math.abs(hrs)} ساعة)`;
}
