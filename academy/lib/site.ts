// The academy's public website (site/): its settings and registration requests (supabase/013_site.sql).
import { cloud } from "./cloud";

export type Plan = { lessons: number; usd: number };
export type PriceKey = "syria" | "world" | "syriaAdv" | "worldAdv";
export const PRICE_LABELS: Record<PriceKey, string> = {
  world: "خارج سوريا: القراءة والإتقان والحفظ", syria: "داخل سوريا: القراءة والإتقان والحفظ",
  worldAdv: "خارج سوريا: الإجازة والقراءات العشر", syriaAdv: "داخل سوريا: الإجازة والقراءات العشر",
};
export type ProgramText = { show: boolean; ar: string; en: string; dAr: string; dEn: string };
export type SiteSettings = {
  whatsapp: string;
  /** by the student's place of residence; *Adv = the ijazah and the ten qira'at */
  prices: Record<PriceKey, Plan[]>;
  shamcash: { account: string; name: string };
  paypal: { email: string; me: string };
  programs: Record<string, ProgramText>;
  notice: { ar: string; en: string };
};

/** the programs as the website shows them before anything is changed here (site/public/index.html) */
export const PROGRAM_IDS = ["rashidi", "itqan", "hifz", "ijaza", "qiraat"] as const;
export const DEFAULT_SITE: SiteSettings = {
  whatsapp: "963930065181",
  prices: {
    syria: [{ lessons: 8, usd: 10 }, { lessons: 12, usd: 15 }, { lessons: 16, usd: 20 }],
    world: [{ lessons: 8, usd: 25 }, { lessons: 12, usd: 35 }, { lessons: 16, usd: 45 }],
    syriaAdv: [{ lessons: 8, usd: 15 }, { lessons: 12, usd: 22 }, { lessons: 16, usd: 30 }],
    worldAdv: [{ lessons: 8, usd: 35 }, { lessons: 12, usd: 50 }, { lessons: 16, usd: 65 }],
  },
  shamcash: { account: "1760259286050109", name: "" },
  paypal: { email: "abdulah.aldebbi@icloud.com", me: "" },
  programs: {
    rashidi: { show: true, ar: "القراءة العربية السليمة", en: "Correct Arabic Reading", dAr: "تأسيس القراءة من الحروف ومخارجها وحركاتها، حتى يقرأ الطالب المصحف وحده قراءة صحيحة.", dEn: "Building reading from the letters, their sounds and vowels, until the student reads the Mushaf correctly on their own." },
    itqan: { show: true, ar: "الضبط والإتقان", en: "Precision & Mastery", dAr: "تصحيح التلاوة وضبطها بأحكام التجويد تطبيقاً عملياً، حتى تقرأ كما أُنزل.", dEn: "Correcting and refining recitation with the rules of tajweed in practice, so you recite as it was revealed." },
    hifz: { show: true, ar: "الحفظ الغيبي", en: "Memorization", dAr: "خطة حفظ تناسب وقتك وقدرتك، مع مراجعة منتظمة تحفظ ما حفظت.", dEn: "A memorization plan that fits your time and ability, with steady revision that keeps what you learned." },
    ijaza: { show: true, ar: "الإجازة بالسند المتصل", en: "Ijazah with a Connected Chain", dAr: "قراءة الختمة كاملة على شيخ مجاز، ونيل الإجازة بسند متصل إلى النبي ﷺ.", dEn: "Reciting the whole Quran to a licensed sheikh, and receiving an ijazah with a chain back to the Prophet ﷺ." },
    qiraat: { show: true, ar: "القراءات العشر", en: "The Ten Qira'at", dAr: "دراسة القراءات المتواترة وأصولها وتطبيقها، للمجازين والمتقنين.", dEn: "Studying the mutawatir readings, their principles and their practice, for those already licensed and precise." },
  },
  notice: { ar: "", en: "" },
};

/** stored settings over the defaults, so a missing field never empties the website */
export function mergeSite(stored: Partial<SiteSettings> | null | undefined): SiteSettings {
  const s = stored ?? {};
  const programs = { ...DEFAULT_SITE.programs };
  for (const id of PROGRAM_IDS) programs[id] = { ...DEFAULT_SITE.programs[id], ...(s.programs?.[id] ?? {}) };
  return {
    whatsapp: s.whatsapp || DEFAULT_SITE.whatsapp,
    prices: Object.fromEntries((Object.keys(DEFAULT_SITE.prices) as PriceKey[]).map((k) => {
      const l = s.prices?.[k];
      return [k, Array.isArray(l) && l.length ? l : DEFAULT_SITE.prices[k]];
    })) as Record<PriceKey, Plan[]>,
    shamcash: { ...DEFAULT_SITE.shamcash, ...(s.shamcash ?? {}) },
    paypal: { ...DEFAULT_SITE.paypal, ...(s.paypal ?? {}) },
    programs,
    notice: { ...DEFAULT_SITE.notice, ...(s.notice ?? {}) },
  };
}

export type RequestStatus = "new" | "contacted" | "enrolled" | "cancelled";
export const STATUS_LABELS: Record<RequestStatus, string> = { new: "جديد", contacted: "تم التواصل", enrolled: "سُجّل", cancelled: "ملغى" };
export const PAY_LABELS: Record<string, string> = { shamcash: "شام كاش", paypal: "PayPal", later: "لاحقاً" };
/** from the WhatsApp number: +963 lives in Syria */
export const regionOf = (phone: string) => (phone.startsWith("963") ? "داخل سوريا" : "خارج سوريا");
export type SiteRequest = {
  id: number; created_at: string; name: string; age: number | null; gender: "m" | "f" | null; phone: string;
  country: string | null; program: string | null; plan: number | null; pref_time: string | null; pay_method: string | null;
  notes: string | null; lang: string | null; status: RequestStatus; staff_note: string | null;
};

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) {
    if (/Could not find the function|does not exist/i.test(error.message)) throw new Error("شغّل الملف supabase/013_site.sql في Supabase أولاً");
    throw new Error(error.message);
  }
  return data as T;
}
export const loadSite = async () => mergeSite(await call<Partial<SiteSettings>>("site_config"));
export const saveSite = (s: SiteSettings) => call<null>("admin_site_save", { p: s });
export const loadRequests = () => call<SiteRequest[]>("admin_site_requests");
export const setRequest = (id: number, status: RequestStatus, note: string) => call<null>("admin_site_request_set", { p_id: id, p_status: status, p_note: note });
export const deleteRequest = (id: number) => call<null>("admin_site_request_delete", { p_id: id });
