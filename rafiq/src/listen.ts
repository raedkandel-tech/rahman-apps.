// Speech recognition (the phone's / browser's service, Arabic). Needs an internet connection on most phones.
type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};
type W = Window & { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
const Ctor = () => (window as W).SpeechRecognition || (window as W).webkitSpeechRecognition;
export const canListen = () => typeof window !== "undefined" && !!Ctor();

export type ListenState = "off" | "starting" | "on";
export type ListenError = "denied" | "network" | "unsupported" | "other";

export class Listener {
  private rec: Rec | null = null;
  private want = false;
  /** a new number each time the recognizer (re)starts: the transcript restarts from empty */
  sid = 0;
  constructor(
    private onText: (sid: number, finalText: string, interim: string) => void,
    private onState: (s: ListenState) => void,
    private onError: (e: ListenError) => void,
  ) {}

  start() {
    const C = Ctor();
    if (!C) {
      this.onError("unsupported");
      return;
    }
    this.want = true;
    this.spawn(C);
  }
  private spawn(C: new () => Rec) {
    const rec = new C();
    this.rec = rec;
    const sid = ++this.sid;
    rec.lang = "ar-SA";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onstart = () => this.rec === rec && this.onState("on");
    rec.onresult = (e) => {
      if (this.rec !== rec) return;
      let fin = "";
      let mid = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += " " + r[0].transcript;
        else mid += " " + r[0].transcript;
      }
      this.onText(sid, fin.trim(), mid.trim());
    };
    rec.onerror = (e) => {
      if (this.rec !== rec) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.want = false;
        this.onError("denied");
      } else if (e.error === "network") {
        this.want = false;
        this.onError("network");
      } else if (e.error !== "no-speech" && e.error !== "aborted") this.onError("other");
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      if (this.want) {
        // phones stop listening after a pause: carry on
        setTimeout(() => this.want && this.rec === rec && this.spawn(C), 200);
      } else {
        this.rec = null;
        this.onState("off");
      }
    };
    this.onState("starting");
    try {
      rec.start();
    } catch {
      this.onError("other");
    }
  }
  stop() {
    this.want = false;
    const r = this.rec;
    this.rec = null;
    try {
      r?.stop();
    } catch {
      /* already stopped */
    }
    this.onState("off");
  }
  get listening() {
    return this.want;
  }
}

// ---------- feedback ----------
let ctx: AudioContext | null = null;
export function beep(kind: "err" | "done" = "err") {
  try {
    ctx = ctx || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    const t = ctx.currentTime;
    if (kind === "err") {
      o.frequency.setValueAtTime(440, t);
      o.frequency.linearRampToValueAtTime(300, t + 0.25);
    } else {
      o.frequency.setValueAtTime(660, t);
      o.frequency.setValueAtTime(880, t + 0.15);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.4);
  } catch {
    /* no audio */
  }
}
/** a clear bell (struck metal: a few inharmonic partials that ring out) — the signal to start reading.
 *  Made once as a sound file and played by an audio element: on iPhone it is heard even with the phone on silent
 *  (sounds made with Web Audio are muted then). */
let bellUrl = "";
let bellEl: HTMLAudioElement | null = null;
function bellWav() {
  if (bellUrl) return bellUrl;
  const sr = 22050;
  const n = Math.round(sr * 1.3);
  const pcm = new Int16Array(n);
  const f0 = 1046.5; // C6
  const parts: [number, number, number][] = [
    [1, 0.42, 1.1],
    [2.0, 0.2, 0.8],
    [2.76, 0.16, 0.6],
    [5.4, 0.09, 0.35],
    [0.5, 0.26, 1.25],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v = 0;
    for (const [r, a, d] of parts) v += a * Math.exp((-t * 6.9) / d) * Math.sin(2 * Math.PI * f0 * r * t);
    v *= Math.min(1, t / 0.004); // no click at the start
    pcm[i] = Math.max(-32767, Math.min(32767, v * 32767 * 0.95));
  }
  const head = new DataView(new ArrayBuffer(44));
  const w = (o: number, x: string) => [...x].forEach((c, k) => head.setUint8(o + k, c.charCodeAt(0)));
  w(0, "RIFF");
  head.setUint32(4, 36 + n * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, sr, true);
  head.setUint32(28, sr * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  w(36, "data");
  head.setUint32(40, n * 2, true);
  bellUrl = URL.createObjectURL(new Blob([head.buffer, pcm.buffer], { type: "audio/wav" }));
  return bellUrl;
}
/** ring the bell; resolves when it has rung (about half a second), so the microphone opens after it */
export function bell(): Promise<void> {
  buzz(60);
  try {
    bellEl = bellEl || new Audio(bellWav());
    bellEl.volume = 1;
    bellEl.currentTime = 0;
    const p = bellEl.play();
    p?.catch(() => {});
  } catch {
    /* no audio */
  }
  return new Promise((r) => setTimeout(r, 600));
}
export function buzz(ms = 120) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported (iPhone) */
  }
}
