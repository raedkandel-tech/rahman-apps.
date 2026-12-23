// Recitation audio, verse by verse, streamed from everyayah.com (needs internet).
import { suraOf, ayahNo } from "./quran";
import { EN, L, LOCALE } from "./i18n";

export const RECITERS: { id: string; name: string }[] = [
  { id: "Husary_128kbps", name: L("محمود خليل الحصري", "Mahmoud Khalil Al-Husary") },
  { id: "Husary_Muallim_128kbps", name: L("الحصري (المصحف المعلّم)", "Al-Husary (teaching)") },
  { id: "Minshawy_Murattal_128kbps", name: L("محمد صديق المنشاوي", "Muhammad Siddiq Al-Minshawi") },
  { id: "Alafasy_128kbps", name: L("مشاري راشد العفاسي", "Mishary Rashid Alafasy") },
  { id: "Abdul_Basit_Murattal_192kbps", name: L("عبد الباسط عبد الصمد", "Abdul Basit Abdus Samad") },
];
const pad = (n: number) => String(n).padStart(3, "0");
export const ayahUrl = (reciter: string, ayah: number) => `https://everyayah.com/data/${reciter}/${pad(suraOf(ayah) + 1)}${pad(ayahNo(ayah))}.mp3`;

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
export type PlayOpts = { each?: number; all?: number; rate?: number };
/** play ayat [from..to] one after another; onAyah tells which one is playing (-1 at the end).
 *  each: times to repeat every ayah; all: times to repeat the whole range (0 = without end); rate: speed */
export function playAyat(reciter: string, from: number, to: number, onAyah: (a: number) => void, onError: () => void, opts: PlayOpts = {}) {
  stopAudio();
  const my = ++token;
  if (!el) {
    el = new Audio();
    el.crossOrigin = "anonymous"; // needed under cross-origin isolation (everyayah allows any origin)
  }
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  const a = el;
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
    a.src = ayahUrl(reciter, cur);
    a.playbackRate = opts.rate ?? 1;
    (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    a.play().catch(() => {
      if (my === token) {
        onAyah(-1);
        onError();
      }
    });
  };
  a.onended = () => {
    if (rep < each) rep++;
    else {
      rep = 1;
      cur++;
    }
    next();
  };
  a.onerror = () => {
    if (my !== token) return;
    onAyah(-1);
    onError();
  };
  next();
}
