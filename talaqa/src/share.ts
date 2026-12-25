// Draws shareable PNG images (exercise cards, results and certificates) with the program's colours,
// the institute's logo and the learner's name. Everything happens on the phone, offline.
import { levelTag, type Level, type Line, type Phrase, type Program } from "./content";
import { picUrl } from "./pics";
import { fullName, getState } from "./store";

const FONT = '"IBM Plex Sans Arabic", system-ui, sans-serif';
type G = CanvasRenderingContext2D;

async function fontsReady() {
  try {
    await Promise.all(["400", "500", "700"].map((w) => document.fonts.load(`${w} 40px ${FONT}`, "طلاقة Talaqa ABC")));
  } catch {}
}
function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}
const pic = (e?: string) => (e ? loadImg(picUrl(e)) : Promise.resolve(null));
const logoImg = () => loadImg(getState().logo || "./icon-512.png");

function round(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT}`;
const isAr = (s: string) => /[\u0600-\u06ff]/.test(s);

/** Splits text into lines that fit the width. */
function wrap(g: G, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (g.measureText(next).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** Largest font size (down to min) at which the text fits in maxLines. */
function fit(g: G, text: string, maxW: number, maxLines: number, size: number, min: number, weight: number) {
  for (let s = size; s >= min; s -= 2) {
    g.font = font(s, weight);
    const lines = wrap(g, text, maxW);
    if (lines.length <= maxLines) return { lines, size: s };
  }
  g.font = font(min, weight);
  return { lines: wrap(g, text, maxW), size: min };
}
function drawLines(g: G, lines: string[], x: number, y: number, size: number, lh = 1.35) {
  lines.forEach((l, i) => {
    g.direction = isAr(l) ? "rtl" : "ltr";
    g.fillText(l, x, y + i * size * lh);
  });
  return lines.length * size * lh;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.textBaseline = "top";
  return { c, g };
}
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));

/** Gradient background with soft circles and the header (logo, institute, program and level). */
async function backdrop(g: G, W: number, H: number, p: Program, level?: Level) {
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, p.theme.from);
  gr.addColorStop(1, p.theme.to);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,.08)";
  for (const [x, y, r] of [
    [W * 0.92, H * 0.06, 220],
    [W * 0.05, H * 0.55, 160],
    [W * 0.85, H * 0.95, 260],
  ]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // a few of the program's pictures, faint, in the corners
  const deco = await Promise.all(p.pics.slice(0, 3).map((e) => pic(e)));
  g.globalAlpha = 0.22;
  deco.forEach((im, i) => im && g.drawImage(im, [W - 190, 40, W - 150][i], [H - 200, H - 230, 120][i], 130, 130));
  g.globalAlpha = 1;
  // logo + names
  const s = getState();
  const logo = await logoImg();
  g.fillStyle = "#fff";
  round(g, W / 2 - 62, 48, 124, 124, 36);
  g.fill();
  if (logo) {
    const k = Math.min(100 / logo.width, 100 / logo.height);
    g.drawImage(logo, W / 2 - (logo.width * k) / 2, 110 - (logo.height * k) / 2, logo.width * k, logo.height * k);
  }
  g.textAlign = "center";
  g.fillStyle = "#fff";
  g.font = font(38, 700);
  g.direction = "rtl";
  g.fillText(s.org || "طلاقة — Talaqa", W / 2, 192);
  g.font = font(28, 500);
  g.fillStyle = "rgba(255,255,255,.85)";
  g.fillText(`${p.title}${level ? ` • ${levelTag(level)}` : ""}`, W / 2, 244);
}

function footer(g: G, W: number, H: number, text: string) {
  g.textAlign = "center";
  g.fillStyle = "rgba(255,255,255,.92)";
  g.font = font(28, 500);
  g.direction = "rtl";
  g.fillText(text, W / 2, H - 78);
}

/** A word, phrase or letter card. */
export async function phraseImage(p: Program, level: Level | undefined, ph: Phrase, extra?: string): Promise<Blob> {
  await fontsReady();
  const W = 1080,
    H = 1350;
  const { c, g } = canvas(W, H);
  await backdrop(g, W, H, p, level);
  const cx = 70,
    cy = 310,
    cw = W - 140,
    ch = 880;
  g.shadowColor = "rgba(0,0,0,.18)";
  g.shadowBlur = 40;
  g.fillStyle = "#fff";
  round(g, cx, cy, cw, ch, 56);
  g.fill();
  g.shadowBlur = 0;
  const im = await pic(ph.emoji);
  // measure
  const en = fit(g, ph.en, cw - 120, 5, im ? 92 : 80, 40, 700);
  g.font = font(46, 400);
  const ar = fit(g, ph.ar, cw - 120, 3, 48, 30, 400);
  const picH = im ? 250 : 0;
  const total = picH + (im ? 40 : 0) + en.lines.length * en.size * 1.3 + 36 + ar.lines.length * ar.size * 1.4 + (extra ? 70 : 0);
  let y = cy + (ch - total) / 2;
  if (im) {
    g.drawImage(im, W / 2 - 125, y, 250, 250);
    y += 290;
  }
  g.textAlign = "center";
  g.fillStyle = "#1c1917";
  g.font = font(en.size, 700);
  y += drawLines(g, en.lines, W / 2, y, en.size, 1.3) + 36;
  g.fillStyle = p.theme.c700;
  g.font = font(ar.size, 500);
  y += drawLines(g, ar.lines, W / 2, y, ar.size, 1.4);
  if (extra) {
    g.fillStyle = "#78716c";
    g.font = font(30, 400);
    g.direction = "rtl";
    g.fillText(extra, W / 2, y + 30);
  }
  footer(g, W, H, "تعلّم الإنجليزية مع طلاقة • Learn English with Talaqa");
  return toBlob(c);
}

/** A short conversation as chat bubbles. */
export async function dialogueImage(p: Program, level: Level | undefined, title: string, partner: string, lines: Line[]): Promise<Blob> {
  await fontsReady();
  const W = 1080,
    H = 1350;
  const { c, g } = canvas(W, H);
  await backdrop(g, W, H, p, level);
  g.textAlign = "center";
  g.fillStyle = "#fff";
  g.font = font(40, 700);
  g.direction = isAr(title) ? "rtl" : "ltr";
  g.fillText(title, W / 2, 300);
  const show = lines.slice(0, 6);
  // find a size at which all bubbles fit
  let size = 36;
  let layout: { en: string[]; h: number }[] = [];
  for (; size >= 24; size -= 2) {
    g.font = font(size, 500);
    layout = show.map((l) => {
      const en = wrap(g, l.en, 680);
      return { en, h: en.length * size * 1.35 + 48 };
    });
    if (layout.reduce((a, b) => a + b.h + 22, 0) < H - 380 - 150) break;
  }
  let y = 380;
  show.forEach((l, i) => {
    const { en, h } = layout[i];
    g.font = font(size, 500);
    const w = Math.min(760, Math.max(...en.map((x) => g.measureText(x).width)) + 60);
    const x = l.you ? W - 70 - w : 70;
    g.fillStyle = l.you ? "#fff" : "rgba(255,255,255,.18)";
    round(g, x, y, w, h, 34);
    g.fill();
    g.fillStyle = l.you ? p.theme.c900 : "#fff";
    g.textAlign = "left";
    g.direction = "ltr";
    en.forEach((t, k) => g.fillText(t, x + 30, y + 24 + k * size * 1.35));
    y += h + 22;
  });
  g.font = font(24, 500);
  g.fillStyle = "rgba(255,255,255,.8)";
  g.textAlign = "center";
  g.direction = "ltr";
  g.fillText(`${partner} ↔ ${getState().first || "Me"}`, W / 2, H - 120);
  footer(g, W, H, "تعلّم المحادثة الإنجليزية مع طلاقة");
  return toBlob(c);
}

/** "I finished…" card for a lesson or a test. */
export async function resultImage(p: Program, level: Level | undefined, title: string, score: number, stars: number, passedTest: boolean): Promise<Blob> {
  await fontsReady();
  const W = 1080,
    H = 1350;
  const { c, g } = canvas(W, H);
  await backdrop(g, W, H, p, level);
  g.fillStyle = "#fff";
  round(g, 70, 310, W - 140, 880, 56);
  g.fill();
  const tro = await pic(passedTest ? "🏆" : stars === 3 ? "🌟" : "🎉");
  if (tro) g.drawImage(tro, W / 2 - 120, 360, 240, 240);
  g.textAlign = "center";
  g.direction = "rtl";
  g.fillStyle = "#1c1917";
  const name = fullName(getState()) || getState().first;
  g.font = font(54, 700);
  g.fillText(name ? `${name}` : "إنجاز جديد!", W / 2, 640);
  g.font = font(38, 500);
  g.fillStyle = "#57534e";
  g.fillText(passedTest ? "اجتاز/ت اختبار المستوى بنجاح" : "أتمّ/ت درساً جديداً", W / 2, 720);
  const t = fit(g, title, W - 260, 2, 46, 30, 700);
  g.fillStyle = p.theme.c700;
  drawLines(g, t.lines, W / 2, 785, t.size);
  // score + stars
  const starIm = await pic("⭐");
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = i < stars ? 1 : 0.18;
    if (starIm) g.drawImage(starIm, W / 2 - 180 + i * 125, 920, 110, 110);
  }
  g.globalAlpha = 1;
  g.font = font(64, 700);
  g.fillStyle = "#1c1917";
  g.direction = "ltr";
  g.fillText(`${Math.round(score * 100)}%`, W / 2, 1060);
  footer(g, W, H, "تعلّم الإنجليزية مع طلاقة • Learn English with Talaqa");
  return toBlob(c);
}

/** An eight-pointed star (a common motif in Islamic art), used on the certificate corners. */
function star8(g: G, x: number, y: number, r: number, color: string) {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  for (const rot of [0, Math.PI / 4]) {
    g.save();
    g.rotate(rot);
    g.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    g.restore();
  }
  g.fillStyle = "#fffdf7";
  g.beginPath();
  g.arc(0, 0, r * 0.45, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export type CertInfo = { program: Program; level: Level; score: number; stars: number; at: string };

/** The level certificate (A4 landscape), bilingual, with the learner's three-part name. */
export async function certificateImage(ci: CertInfo): Promise<Blob> {
  await fontsReady();
  const s = getState();
  const { program: p, level: lv } = ci;
  const W = 2000,
    H = 1414;
  const { c, g } = canvas(W, H);
  const gold = "#b8891c";
  g.fillStyle = "#fffdf7";
  g.fillRect(0, 0, W, H);
  // frame: program gradient band, then a thin gold line
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, p.theme.from);
  gr.addColorStop(1, p.theme.to);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, 44);
  g.fillRect(0, H - 44, W, 44);
  g.fillRect(0, 0, 44, H);
  g.fillRect(W - 44, 0, 44, H);
  g.strokeStyle = gold;
  g.lineWidth = 4;
  g.strokeRect(78, 78, W - 156, H - 156);
  g.lineWidth = 1.5;
  g.strokeRect(92, 92, W - 184, H - 184);
  for (const [x, y] of [
    [92, 92],
    [W - 92, 92],
    [92, H - 92],
    [W - 92, H - 92],
  ])
    star8(g, x, y, 30, gold);
  // faint program picture as a watermark
  const wm = await pic(p.icon);
  if (wm) {
    g.globalAlpha = 0.05;
    g.drawImage(wm, W / 2 - 330, H / 2 - 260, 660, 660);
    g.globalAlpha = 1;
  }
  // logo
  const logo = await logoImg();
  if (logo) {
    const k = Math.min(170 / logo.width, 170 / logo.height);
    g.drawImage(logo, W / 2 - (logo.width * k) / 2, 150, logo.width * k, logo.height * k);
  }
  g.textAlign = "center";
  g.direction = "rtl";
  g.fillStyle = "#44403c";
  g.font = font(40, 700);
  g.fillText(s.org || "منصة طلاقة لتعليم اللغة الإنجليزية", W / 2, 340);
  g.fillStyle = gold;
  g.font = font(92, 700);
  g.fillText("شهادة إتمام مستوى", W / 2, 400);
  g.direction = "ltr";
  g.font = font(30, 500);
  g.fillStyle = "#a8a29e";
  g.letterSpacing = "10px";
  g.fillText("CERTIFICATE OF ACHIEVEMENT", W / 2, 530);
  g.letterSpacing = "0px";

  const f = s.gender === "f";
  g.direction = "rtl";
  g.fillStyle = "#57534e";
  g.font = font(40, 400);
  g.fillText(`${s.org ? `تشهد ${s.org}` : "تشهد منصة طلاقة"} بأنّ ${f ? "الطالبة" : "الطالب"}`, W / 2, 610);
  const name = fullName(s) || (f ? "المتعلّمة" : "المتعلّم");
  const nm = fit(g, name, W - 500, 1, 104, 60, 700);
  g.fillStyle = p.theme.c700;
  g.font = font(nm.size, 700);
  g.fillText(name, W / 2, 680);
  g.strokeStyle = gold;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(W / 2 - 420, 680 + nm.size * 1.3);
  g.lineTo(W / 2 + 420, 680 + nm.size * 1.3);
  g.stroke();
  g.fillStyle = "#292524";
  g.font = font(44, 500);
  const tag = levelTag(lv);
  const week = lv.id.startsWith("FW");
  const lvlAr = week ? lv.nameAr : /^[ABC]\d$|^A0$/.test(tag) ? `المستوى ${tag} — ${lv.nameAr}` : `المرحلة ${tag} — ${lv.nameAr}`;
  g.fillText(`قد ${f ? "أتمّت" : "أتمّ"} بنجاح ${lvlAr}`, W / 2, 850);
  g.fillText(`في برنامج ${p.title}`, W / 2, 920);
  g.direction = "ltr";
  g.font = font(32, 400);
  g.fillStyle = "#78716c";
  const en = `has successfully completed ${week ? `“${lv.name}”` : `${/^[ABC]\d$|^A0$/.test(tag) ? `level ${tag}` : `stage ${tag}`} “${lv.name}”`} of the ${p.titleEn} program`;
  const enl = fit(g, en, W - 520, 2, 32, 24, 400);
  drawLines(g, enl.lines, W / 2, 1000, enl.size);

  // date, score and stars
  const date = new Date(ci.at);
  const dAr = date.toLocaleDateString("ar-SY", { year: "numeric", month: "long", day: "numeric" });
  const dEn = date.toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" });
  g.font = font(30, 500);
  g.fillStyle = "#57534e";
  g.direction = "rtl";
  const sc = ci.score ? Math.round(ci.score * 100) : 0;
  g.fillText(`بتاريخ ${dAr}${sc ? ` — بنتيجة ${sc}٪` : ""}`, W / 2, 1080);
  g.direction = "ltr";
  g.font = font(24, 400);
  g.fillStyle = "#a8a29e";
  g.fillText(`${dEn}${sc ? ` • Score ${sc}%` : ""}`, W / 2, 1126);
  const starIm = await pic("⭐");
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = i < ci.stars ? 1 : 0.15;
    if (starIm) g.drawImage(starIm, W / 2 - 93 + i * 66, 1166, 54, 54);
  }
  g.globalAlpha = 1;

  // signatures and seal
  g.strokeStyle = "#a8a29e";
  g.lineWidth = 2;
  for (const x of [380, W - 380]) {
    g.beginPath();
    g.moveTo(x - 200, 1210);
    g.lineTo(x + 200, 1210);
    g.stroke();
  }
  g.fillStyle = "#78716c";
  g.font = font(28, 500);
  g.direction = "rtl";
  g.fillText("المدرّب • Instructor", W - 380, 1225);
  g.fillText("الإدارة • Director", 380, 1225);
  // seal (top right)
  const sx = W - 300,
    sy = 260;
  g.fillStyle = gold;
  g.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 ? 108 : 120;
    g[i ? "lineTo" : "moveTo"](sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.fillStyle = gr;
  g.beginPath();
  g.arc(sx, sy, 92, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff";
  g.direction = "ltr";
  g.font = font(tag.length > 2 ? 52 : 66, 700);
  g.textBaseline = "middle";
  g.fillText(tag, sx, sy - 8);
  g.font = font(20, 700);
  g.fillText("TALAQA", sx, sy + 46);
  g.textBaseline = "top";
  // verse + number
  g.fillStyle = "#a8a29e";
  g.font = font(28, 400);
  g.direction = "rtl";
  g.fillText("﴿ وَقُل رَّبِّ زِدْنِي عِلْمًا ﴾", W / 2, 1270);
  g.direction = "ltr";
  g.font = font(20, 400);
  g.textAlign = "left";
  g.fillText(`No. TLQ-${lv.id}-${date.getTime().toString(36).toUpperCase()}`, 130, H - 135);
  return toBlob(c);
}

/** Opens the phone's share sheet with the image (or saves it where sharing files isn't possible). */
export async function shareBlob(blob: Blob, filename: string): Promise<"shared" | "saved" | "cancel"> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancel";
    }
  }
  saveBlob(blob, filename);
  return "saved";
}
export function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

/** Shrinks a picked logo to at most 400px (keeping transparency) and returns it as a data URL. */
export async function logoFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImg(url);
    if (!im) throw new Error("image");
    const k = Math.min(1, 400 / Math.max(im.width, im.height));
    const { c, g } = canvas(Math.round(im.width * k), Math.round(im.height * k));
    g.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
