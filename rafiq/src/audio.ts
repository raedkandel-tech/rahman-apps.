// Recitation audio, verse by verse, streamed from everyayah.com (needs internet).
import { Q, suraOf, ayahNo } from "./quran";
import { EN, L, LOCALE } from "./i18n";

export const RECITERS: { id: string; name: string }[] = [
  { id: "Husary_128kbps", name: L("محمود خليل الحصري", "Mahmoud Khalil Al-Husary") },
  { id: "Husary_Muallim_128kbps", name: L("الحصري (المصحف المعلّم)", "Al-Husary (teaching)") },
  { id: "Minshawy_Murattal_128kbps", name: L("محمد صديق المنشاوي", "Muhammad Siddiq Al-Minshawi") },
  { id: "Alafasy_128kbps", name: L("مشاري راشد العفاسي", "Mishary Rashid Alafasy") },
  { id: "Abdul_Basit_Murattal_192kbps", name: L("عبد الباسط عبد الصمد", "Abdul Basit Abdus Samad") },
  { id: "Abdul_Basit_Mujawwad_128kbps", name: L("عبد الباسط عبد الصمد (مجوّد)", "Abdul Basit (mujawwad)") },
  { id: "Minshawy_Mujawwad_192kbps", name: L("محمد صديق المنشاوي (مجوّد)", "Al-Minshawi (mujawwad)") },
  { id: "Mohammad_al_Tablaway_128kbps", name: L("محمد محمود الطبلاوي", "Muhammad al-Tablawi") },
  { id: "Abdurrahmaan_As-Sudais_192kbps", name: L("عبد الرحمن السديس", "Abdur-Rahman As-Sudais") },
  { id: "Saood_ash-Shuraym_128kbps", name: L("سعود الشريم", "Saud Ash-Shuraim") },
  { id: "Maher_AlMuaiqly_64kbps", name: L("ماهر المعيقلي", "Maher Al-Muaiqly") },
  { id: "Ghamadi_40kbps", name: L("سعد الغامدي", "Saad Al-Ghamdi") },
  { id: "Hudhaify_128kbps", name: L("علي الحذيفي", "Ali Al-Hudhaify") },
  { id: "Muhammad_Ayyoub_128kbps", name: L("محمد أيوب", "Muhammad Ayyub") },
  { id: "Muhammad_Jibreel_128kbps", name: L("محمد جبريل", "Muhammad Jibreel") },
  { id: "Abu_Bakr_Ash-Shaatree_128kbps", name: L("أبو بكر الشاطري", "Abu Bakr Ash-Shatri") },
  { id: "Yasser_Ad-Dussary_128kbps", name: L("ياسر الدوسري", "Yasser Ad-Dossari") },
  { id: "Nasser_Alqatami_128kbps", name: L("ناصر القطامي", "Nasser Al-Qatami") },
  { id: "Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net", name: L("أحمد بن علي العجمي", "Ahmed Al-Ajamy") },
  { id: "Abdullah_Basfar_192kbps", name: L("عبد الله بصفر", "Abdullah Basfar") },
  { id: "Hani_Rifai_192kbps", name: L("هاني الرفاعي", "Hani Ar-Rifai") },
  { id: "Fares_Abbad_64kbps", name: L("فارس عباد", "Fares Abbad") },
  { id: "Ali_Jaber_64kbps", name: L("علي جابر", "Ali Jaber") },
];
const pad = (n: number) => String(n).padStart(3, "0");
export const ayahUrl = (reciter: string, ayah: number) => `https://everyayah.com/data/${reciter}/${pad(suraOf(ayah) + 1)}${pad(ayahNo(ayah))}.mp3`;

// Downloaded suras are kept in the same cache the service worker keeps across updates.
const CACHE = "rafiq-audio-v1";
const DL = "rafiq:dl";
const dlList = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DL) || "[]");
  } catch {
    return [];
  }
};
export const isDownloaded = (reciter: string, sura: number) => dlList().includes(`${reciter}/${sura}`);
export const downloadedCount = () => dlList().length;
/** keep every ayah of a sura on the phone, to listen with no internet */
export async function downloadSura(reciter: string, sura: number, onProgress: (f: number) => void) {
  const [, len, , st] = Q().suras[sura];
  const c = await caches.open(CACHE);
  let done = 0;
  let next = st;
  const work = async () => {
    while (next < st + len) {
      const u = ayahUrl(reciter, next++);
      if (!(await c.match(u))) {
        const r = await fetch(u, { mode: "cors" });
        if (!r.ok) throw new Error(String(r.status));
        await c.put(u, r);
      }
      onProgress(++done / len);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  const l = dlList().filter((x) => x !== `${reciter}/${sura}`);
  localStorage.setItem(DL, JSON.stringify([...l, `${reciter}/${sura}`]));
}
/** remove one downloaded sura */
export async function removeSura(reciter: string, sura: number) {
  const [, len, , st] = Q().suras[sura];
  const c = await caches.open(CACHE);
  for (let a = st; a < st + len; a++) await c.delete(ayahUrl(reciter, a));
  localStorage.setItem(DL, JSON.stringify(dlList().filter((x) => x !== `${reciter}/${sura}`)));
}
/** remove every downloaded recitation */
export async function clearDownloads() {
  const c = await caches.open(CACHE);
  for (const k of await c.keys()) if (k.url.includes("everyayah.com")) await c.delete(k);
  localStorage.removeItem(DL);
}
let blobUrl: string | null = null;
/** a downloaded ayah plays from the phone; any other from the internet */
async function srcFor(url: string) {
  try {
    const r = await (await caches.open(CACHE)).match(url);
    if (r) {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(await r.blob());
      return blobUrl;
    }
  } catch {
    /* no cache storage */
  }
  return url;
}
const SILENT = "data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";

let el: HTMLAudioElement | null = null;
let token = 0;
export function stopAudio() {
  token++;
  if (el) {
    el.pause();
    el.removeAttribute("src");
    el.load();
  }
}
export type PlayOpts = { each?: number; all?: number; rate?: number; gap?: number };
/** play ayat [from..to] one after another; onAyah tells which one is playing (-1 at the end).
 *  each: times to repeat every ayah; all: times to repeat the whole range (0 = without end); rate: speed;
 *  gap: a pause after each ayah to repeat it after the reciter, as a multiple of the ayah's length (0 = none) */
export function playAyat(reciter: string, from: number, to: number, onAyah: (a: number) => void, onError: () => void, opts: PlayOpts = {}) {
  stopAudio();
  const my = ++token;
  if (!el) {
    el = new Audio();
    el.crossOrigin = "anonymous"; // needed under cross-origin isolation (everyayah allows any origin)
  }
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  const a = el;
  // start playing inside the tap, so the phone allows the sound that follows (looked up from the cache first)
  a.src = SILENT;
  a.play().catch(() => {});
  const each = Math.max(1, opts.each ?? 1);
  const all = opts.all ?? 1;
  let cur = from;
  let rep = 1; // this ayah's play count
  let round = 1;
  const next = () => {
    if (my !== token) return;
    if (cur > to) {
      if (all === 0 || round < all) {
        round++;
        cur = from;
        rep = 1;
      } else {
        onAyah(-1);
        return;
      }
    }
    onAyah(cur);
    const playing = cur;
    srcFor(ayahUrl(reciter, playing)).then((src) => {
      if (my !== token) return;
      a.src = src;
      a.playbackRate = opts.rate ?? 1;
      (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      a.play().catch(() => {
        if (my === token) {
          onAyah(-1);
          onError();
        }
      });
    });
  };
  a.onended = () => {
    if (a.src.startsWith("data:")) return;
    if (rep < each) rep++;
    else {
      rep = 1;
      cur++;
    }
    const wait = (opts.gap ?? 0) > 0 && isFinite(a.duration) ? ((a.duration * (opts.gap ?? 0)) / (opts.rate ?? 1)) * 1000 : 0;
    if (wait) setTimeout(next, wait);
    else next();
  };
  a.onerror = () => {
    if (my !== token || a.src.startsWith("data:")) return;
    onAyah(-1);
    onError();
  };
  next();
}
