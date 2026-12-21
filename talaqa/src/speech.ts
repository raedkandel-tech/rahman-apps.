import { getState } from "./store";
import { t } from "./i18n";
import { audioKey, audioText } from "./audiokey";
import ipaDict from "./ipa.json";

// ---------- Text to speech (works offline with the phone's built-in voices) ----------
let voices: SpeechSynthesisVoice[] = [];
function refreshVoices() {
  try {
    voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  } catch {
    voices = [];
  }
}
if (typeof speechSynthesis !== "undefined") {
  refreshVoices();
  speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
}
export function englishVoices() {
  refreshVoices();
  return voices;
}
export const canSpeak = () => true;

// ---------- Recorded audio (American / British), works offline once cached ----------

let player: HTMLAudioElement | null = null;
let unlocked = false;
function getPlayer() {
  if (!player) {
    player = new Audio();
    player.preload = "auto";
    (player as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  }
  return player;
}
/** iPhone only lets a page play sound after the first tap; this "wakes up" the player on that tap. */
if (typeof window !== "undefined") {
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    const a = getPlayer();
    a.src = "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTRUoAWgBgkOAGbZHBgG1OF6zM82DWbZaUmMBptgQhGjsyYqc9ae9XFz280948NMBWInljyzsNRFLPWdnZGWrddDsjK1unuSrVN9jJsK8KuQtQCtMBjCEtImISdNKJOopIpBFpNSMbIHCSRpRR5iakjTiyzLhchUUBwCgyKiweBv/7UsQbg8isVNoMPMjAAAA0gAAABEVFGmgqK////9bP/6XCykxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
    a.play().then(() => a.pause()).catch(() => {});
  };
  addEventListener("pointerdown", unlock, { capture: true });
  addEventListener("touchend", unlock, { capture: true });
}

export const audioUrl = (text: string, accent: "us" | "uk") => `./audio/${accent}/${audioKey(text)}.mp3`;

let endTimer: ReturnType<typeof setTimeout> | undefined;
let playId = 0;
const blobs = new Map<string, string>(); // url -> object URL (small in-memory cache)

/** Fetch the recording (from the phone's storage when offline) and return a playable URL. */
async function loadClip(url: string): Promise<string | null> {
  const have = blobs.get(url);
  if (have) return have;
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const b = await r.blob();
    if (!b.size) return null;
    const u = URL.createObjectURL(new Blob([b], { type: "audio/mpeg" }));
    blobs.set(url, u);
    if (blobs.size > 120) {
      const [k, v] = blobs.entries().next().value as [string, string];
      URL.revokeObjectURL(v);
      blobs.delete(k);
    }
    return u;
  } catch {
    return null;
  }
}

export function speak(text: string, opts: { slow?: boolean; onEnd?: () => void; accent?: "us" | "uk" } = {}) {
  if (/^[a-z]$/.test(text)) text = text.toUpperCase(); // letter names are recorded as capitals
  const st = getState().settings;
  const accent = opts.accent || st.accent || "us";
  const a = getPlayer();
  const id = ++playId;
  clearTimeout(endTimer);
  try {
    a.pause();
    speechSynthesis?.cancel();
  } catch {}
  let finished = false;
  const done = () => {
    if (finished || id !== playId) return;
    finished = true;
    clearTimeout(endTimer);
    a.onended = a.onerror = null;
    opts.onEnd?.();
  };
  // safety net so lessons never get stuck waiting for "ended"
  endTimer = setTimeout(done, 4000 + audioText(text).split(" ").length * 900 * (opts.slow ? 1.6 : 1));
  const rate = (opts.slow ? 0.7 : 1) * (st.rate || 1);
  loadClip(audioUrl(text, accent)).then((src) => {
    if (id !== playId) return;
    if (!src) {
      // no recording for this text: fall back to the phone's own voice
      speakTTS(text, opts.slow, accent, done);
      return;
    }
    a.onended = done;
    a.onerror = () => speakTTS(text, opts.slow, accent, done);
    a.src = src;
    a.playbackRate = rate;
    a.defaultPlaybackRate = rate;
    const pp = a as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean };
    pp.preservesPitch = true;
    pp.webkitPreservesPitch = true;
    a.play().catch(() => speakTTS(text, opts.slow, accent, done));
  });
}

function speakTTS(text: string, slow: boolean | undefined, accent: "us" | "uk", onEnd: () => void) {
  if (typeof speechSynthesis === "undefined") return onEnd();
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(audioText(text));
    const want = accent === "uk" ? "en-GB" : "en-US";
    refreshVoices();
    const v = voices.find((x) => x.lang.replace("_", "-") === want) || voices[0];
    if (v) u.voice = v;
    u.lang = want;
    u.rate = slow ? 0.6 : 0.9;
    u.onend = u.onerror = () => onEnd();
    speechSynthesis.speak(u);
  } catch {
    onEnd();
  }
}

export function stopSpeaking() {
  playId++;
  clearTimeout(endTimer);
  try {
    if (player) {
      player.onended = player.onerror = null;
      player.pause();
    }
  } catch {}
  try {
    speechSynthesis.cancel();
  } catch {}
}

/** Download recordings ahead of time so they also play with no internet. */
export async function prefetchAudio(texts: string[], accent: "us" | "uk", onProgress?: (done: number, total: number) => void) {
  const urls = [...new Set(texts.map((t) => audioUrl(t, accent)))];
  let done = 0;
  let failed = 0;
  const work = async () => {
    while (urls.length) {
      const u = urls.pop()!;
      try {
        const r = await fetch(u);
        if (!r.ok) failed++;
      } catch {
        failed++;
      }
      onProgress?.(++done, done + urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return { failed };
}

// ---------- American IPA ----------
const IPA = ipaDict as Record<string, string>;
export function ipaWord(w: string): string | undefined {
  return IPA[w.toLowerCase().replace(/[’]/g, "'").replace(/^'+|'+$/g, "")];
}
export function ipaLetter(c: string): string | undefined {
  return IPA["#" + c.toUpperCase()];
}
/** IPA for a whole sentence, word by word: /ˈhɛloʊ haʊ ɑr ju/ */
export function ipaOf(text: string): string {
  const parts = audioText(text)
    .match(/[A-Za-z]+(?:['’][A-Za-z]+)*|\d+/g);
  if (!parts) return "";
  const ipa = parts.map((p) => ipaWord(p));
  // only show a transcription when (almost) every word has one
  if (ipa.filter(Boolean).length < parts.length * 0.9) return "";
  return "/" + ipa.map((x, i) => x || parts[i]).join(" ") + "/";
}

// ---------- Speech recognition (Safari on iPhone and Chrome on Android; needs internet) ----------
type Rec = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const RecCtor = (): (new () => Rec) | null => {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => Rec) | null;
};
export const canListen = () => !!RecCtor();

let current: Rec | null = null;
export function listen(
  opts: { long?: boolean; onPartial?: (t: string) => void } = {},
): Promise<{ texts: string[]; error?: string }> {
  return new Promise((resolve) => {
    const C = RecCtor();
    if (!C) return resolve({ texts: [], error: "unsupported" });
    stopSpeaking();
    try {
      current?.abort();
    } catch {}
    const r = new C();
    current = r;
    r.lang = getState().settings.accent === "uk" ? "en-GB" : "en-US";
    r.interimResults = !!opts.onPartial;
    r.maxAlternatives = 4;
    r.continuous = !!opts.long;
    const finals: string[] = [];
    let alts: string[] = [];
    let error: string | undefined;
    r.onresult = (e) => {
      const res = Array.from(e.results);
      const parts: string[] = [];
      for (const item of res) {
        const a = Array.from(item as ArrayLike<{ transcript: string }>).map((x) => x.transcript);
        parts.push(a[0] || "");
        if ((item as { isFinal?: boolean }).isFinal && !opts.long) alts = a;
      }
      const joined = parts.join(" ").trim();
      opts.onPartial?.(joined);
      if (opts.long) finals[0] = joined;
    };
    r.onerror = (e) => {
      error = e.error;
    };
    r.onend = () => {
      current = null;
      const texts = opts.long ? finals.filter(Boolean) : alts.length ? alts : finals;
      resolve({ texts, error: texts.length ? undefined : error || "no-speech" });
    };
    try {
      r.start();
    } catch {
      resolve({ texts: [], error: "start-failed" });
    }
  });
}
export function stopListening() {
  try {
    current?.stop();
  } catch {}
}

export function listenErrorText(err?: string) {
  switch (err) {
    case "not-allowed":
    case "service-not-allowed":
      return t("لم يُسمح باستخدام الميكروفون. فعّله من الإعدادات ← Safari ← الميكروفون، ثم حاول مجدداً.", "Microphone access was blocked. Allow it in Settings → Safari → Microphone, then try again.");
    case "network":
      return t("التعرّف على الصوت يحتاج اتصالاً بالإنترنت.", "Speech recognition needs an internet connection.");
    case "unsupported":
      return t("هذا المتصفح لا يدعم التعرّف على الصوت. يمكنك الكتابة بدلاً من ذلك.", "This browser can't recognise speech. You can type instead.");
    case "no-speech":
      return t("لم أسمع شيئاً. اقترب من الميكروفون وتكلّم بوضوح.", "I didn't hear anything. Move closer and speak clearly.");
    default:
      return t("تعذّر التعرّف على الصوت. حاول مرة أخرى.", "Couldn't recognise that. Please try again.");
  }
}

// ---------- Comparing what was said with the target sentence ----------
const NUM: Record<string, string> = {
  "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten",
  "12": "twelve", "20": "twenty", "25": "twenty five", "30": "thirty", "100": "hundred",
};
export function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/-/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .flatMap((w) => (NUM[w] ? NUM[w].split(" ") : [w]))
    .map((w) =>
      w
        .replace(/'m$/, " am").replace(/'re$/, " are").replace(/'s$/, " is").replace(/'ve$/, " have")
        .replace(/'ll$/, " will").replace(/'d$/, " would").replace(/n't$/, " not"),
    )
    .flatMap((w) => w.split(" "))
    .map((w) => (w === "ca" ? "can" : w === "wo" ? "will" : w))
    .filter(Boolean);
}

/** Share of target words that were said, in order (0..1), plus which target words matched. */
export function similarity(target: string, said: string): { score: number; hit: boolean[] } {
  const a = words(target);
  const b = words(said);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  const hit = new Array(a.length).fill(false);
  let i = a.length,
    j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      hit[i - 1] = true;
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return { score: a.length ? dp[a.length][b.length] / a.length : 0, hit };
}

export function bestMatch(target: string, texts: string[]) {
  let best = { score: 0, hit: [] as boolean[], text: "" };
  for (const t of texts) {
    const r = similarity(target, t);
    if (r.score >= best.score) best = { ...r, text: t };
  }
  return best;
}

// ---------- Little sound effects ----------
let ctx: AudioContext | null = null;
export function sfx(kind: "ok" | "bad" | "win") {
  if (!getState().settings.sounds) return;
  try {
    ctx = ctx || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const notes = kind === "ok" ? [660, 880] : kind === "bad" ? [300, 220] : [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = kind === "bad" ? "sawtooth" : "sine";
      o.frequency.value = f;
      const t0 = ctx!.currentTime + i * 0.11;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(kind === "bad" ? 0.05 : 0.12, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.connect(g).connect(ctx!.destination);
      o.start(t0);
      o.stop(t0 + 0.2);
    });
  } catch {}
}
