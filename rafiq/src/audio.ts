// Recitation audio, verse by verse, streamed from everyayah.com (needs internet).
import { suraOf, ayahNo } from "./quran";

export const RECITERS: { id: string; name: string }[] = [
  { id: "Husary_128kbps", name: "محمود خليل الحصري" },
  { id: "Husary_Muallim_128kbps", name: "الحصري (المصحف المعلّم)" },
  { id: "Minshawy_Murattal_128kbps", name: "محمد صديق المنشاوي" },
  { id: "Alafasy_128kbps", name: "مشاري راشد العفاسي" },
  { id: "Abdul_Basit_Murattal_192kbps", name: "عبد الباسط عبد الصمد" },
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
/** play ayat [from..to] one after another; onAyah tells which one is playing (-1 at the end) */
export function playAyat(reciter: string, from: number, to: number, onAyah: (a: number) => void, onError: () => void) {
  stopAudio();
  const my = ++token;
  if (!el) {
    el = new Audio();
    el.crossOrigin = "anonymous"; // needed under cross-origin isolation (everyayah allows any origin)
  }
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  const a = el;
  let cur = from;
  const next = () => {
    if (my !== token) return;
    if (cur > to) {
      onAyah(-1);
      return;
    }
    onAyah(cur);
    a.src = ayahUrl(reciter, cur);
    a.play().catch(() => {
      if (my === token) {
        onAyah(-1);
        onError();
      }
    });
  };
  a.onended = () => {
    cur++;
    next();
  };
  a.onerror = () => {
    if (my !== token) return;
    onAyah(-1);
    onError();
  };
  next();
}
