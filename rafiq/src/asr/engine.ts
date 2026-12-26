// The on-device Quran recognizer: microphone capture + the worker. Same interface as Listener in listen.ts.
import { getMic, releaseMic } from "../mic";
import { useSyncExternalStore } from "react";
import type { ListenError, ListenState } from "../listen";

export type ModelId = "rafiq-quran-asr-tiny" | "rafiq-quran-asr";
export const MODELS: { id: ModelId; name: string; size: string; note: string }[] = [
  { id: "rafiq-quran-asr-tiny", name: "سريع", size: "64 م.ب", note: "أسرع استجابة، ويناسب أغلب الهواتف" },
  { id: "rafiq-quran-asr", name: "دقيق", size: "106 م.ب", note: "أدقّ في السماع، ويحتاج هاتفاً حديثاً" },
];

/** the one listening engine of the app (chosen for the best accuracy that still answers quickly on a phone) */
export const ENGINE: ModelId = "rafiq-quran-asr-tiny";

type ModelState = { id: ModelId | null; status: "none" | "loading" | "ready" | "error"; loaded: number; total: number; error?: string; threads?: number };
let state: ModelState = { id: null, status: "none", loaded: 0, total: 0 };
const subs = new Set<() => void>();
const setMS = (p: Partial<ModelState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
export const useModelState = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
export const modelState = () => state;
const FLAG = "rafiq:model:";
export const modelDownloaded = (id: ModelId) => {
  try {
    return localStorage.getItem(FLAG + id) === "1";
  } catch {
    return false;
  }
};
export const canRunModel = () => typeof Worker !== "undefined" && typeof WebAssembly !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

let worker: Worker | null = null;
let retried = false;
const fileProgress = new Map<string, [number, number]>();
let textHandler: ((m: { seg: number; text: string; final: boolean }) => void) | null = null;
let stoppedHandler: (() => void) | null = null;

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === "progress") {
      fileProgress.set(m.file, [m.loaded || 0, m.total || 0]);
      let l = 0,
        t = 0;
      fileProgress.forEach(([a, b]) => {
        l += a;
        t += b;
      });
      setMS({ loaded: l, total: t });
    } else if (m.type === "ready") {
      setMS({ status: "ready", threads: m.threads });
      try {
        if (state.id) localStorage.setItem(FLAG + state.id, "1");
        navigator.storage?.persist?.().catch(() => {});
      } catch {
        /* ignore */
      }
    } else if (m.type === "error") {
      console.error("listening engine:", m.message);
      if (!retried && state.id) {
        // a damaged copy on the phone, or too little memory for several cores: clear the copy, start afresh on one core
        retried = true;
        const id = state.id;
        worker?.terminate();
        worker = null;
        fileProgress.clear();
        caches
          .delete("rafiq-models-v1")
          .catch(() => {})
          .then(() => getWorker().postMessage({ type: "load", model: id, oneCore: true }));
        return;
      }
      setMS({ status: "error", error: m.message });
    }
    else if (m.type === "text") textHandler?.(m);
    else if (m.type === "stopped") stoppedHandler?.();
  };
  return worker;
}

/** download (first time) and prepare a model; resolves when ready */
export function loadModel(id: ModelId): Promise<void> {
  if (state.id === id && state.status === "ready") return Promise.resolve();
  if (!(state.id === id && state.status === "loading")) {
    fileProgress.clear();
    setMS({ id, status: "loading", loaded: 0, total: 0, error: undefined });
    getWorker().postMessage({ type: "load", model: id });
  }
  return new Promise((res, rej) => {
    const f = () => {
      if (state.status === "ready") {
        subs.delete(f);
        res();
      } else if (state.status === "error") {
        subs.delete(f);
        rej(new Error(state.error));
      }
    };
    subs.add(f);
  });
}

/** on opening the app: download the engine the first time, and load it into memory, so the microphone answers at once */
export function prepareEngine() {
  if (!canRunModel()) return;
  loadModel(ENGINE).catch(() => {
    // no internet the first time: try again when it is back
    addEventListener("online", () => prepareEngine(), { once: true });
  });
  // an engine from an earlier version: free the space it takes
  for (const m of MODELS) if (m.id !== ENGINE && modelDownloaded(m.id)) deleteModel(m.id);
}

/** remove a downloaded model from the phone */
export async function deleteModel(id: ModelId) {
  try {
    localStorage.removeItem(FLAG + id);
    const c = await caches.open("rafiq-models-v1");
    for (const k of await c.keys()) if (k.url.includes(`/models/${id}/`)) await c.delete(k);
  } catch {
    /* ignore */
  }
  if (state.id === id) {
    worker?.terminate();
    worker = null;
    setMS({ id: null, status: "none", loaded: 0, total: 0 });
  }
}

// ---------- microphone ----------
const WORKLET = `
class Tap extends AudioWorkletProcessor {
  constructor(){ super(); this.buf = []; this.n = 0; }
  process(inputs){
    const ch = inputs[0] && inputs[0][0];
    if (ch) { this.buf.push(ch.slice(0)); this.n += ch.length;
      if (this.n >= sampleRate / 10) { const out = new Float32Array(this.n); let o = 0; for (const b of this.buf) { out.set(b, o); o += b.length; }
        this.port.postMessage(out, [out.buffer]); this.buf = []; this.n = 0; } }
    return true;
  }
}
registerProcessor('tap', Tap);`;

function resample(x: Float32Array, from: number): Float32Array {
  if (from === 16000) return x;
  const ratio = from / 16000;
  const n = Math.floor(x.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * ratio;
    const a = Math.floor(p);
    const f = p - a;
    out[i] = x[a] * (1 - f) + (x[a + 1] ?? x[a]) * f;
  }
  return out;
}

export class QuranListener {
  sid = 0;
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private finals: string[] = [];
  private partial = "";
  private on = false;
  private rec: Int16Array[] = [];
  constructor(
    private onText: (sid: number, finalText: string, interim: string) => void,
    private onState: (s: ListenState) => void,
    private onError: (e: ListenError | "model") => void,
  ) {}

  get listening() {
    return this.on;
  }

  /** skip: seconds of sound to ignore at the start (the bell) */
  async start(skip = 0) {
    if (this.on) return;
    if (state.status !== "ready") {
      this.onError("model");
      return;
    }
    this.on = true;
    this.onState("starting");
    try {
      this.stream = await getMic();
    } catch {
      this.on = false;
      this.onState("off");
      this.onError("denied");
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ sampleRate: 16000 });
    } catch {
      ctx = new AudioContext();
    }
    this.ctx = ctx;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const src = ctx.createMediaStreamSource(this.stream);
    const tap = new AudioWorkletNode(ctx, "tap");
    const sink = ctx.createGain();
    sink.gain.value = 0;
    src.connect(tap).connect(sink).connect(ctx.destination);
    const w = getWorker();
    const sid = ++this.sid;
    this.finals = [];
    this.partial = "";
    textHandler = (m) => {
      if (sid !== this.sid) return;
      if (m.final && (self as unknown as { __asrDebug?: boolean }).__asrDebug) console.log("[asr] final", m.seg, m.text);
      if (m.final) {
        if (m.text) this.finals.push(m.text);
        this.partial = "";
      } else this.partial = m.text;
      this.onText(sid, this.finals.join(" "), this.partial);
    };
    tap.port.onmessage = (e) => {
      if (!this.on) return;
      const s = resample(e.data as Float32Array, ctx.sampleRate);
      const i16 = new Int16Array(s.length);
      for (let i = 0; i < s.length; i++) i16[i] = Math.max(-32768, Math.min(32767, s[i] * 32767));
      this.rec.push(i16);
      w.postMessage({ type: "audio", samples: s }, [s.buffer]);
    };
    w.postMessage({ type: "start", skip: Math.round(skip * 16000) });
    await ctx.resume();
    this.onState("on");
  }

  stop() {
    if (!this.on) return;
    this.on = false;
    if (this.stream) releaseMic();
    this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
    stoppedHandler = () => {
      stoppedHandler = null;
      this.onState("off");
    };
    getWorker().postMessage({ type: "stop" });
  }

  /** everything heard so far as a WAV file */
  recording(): Blob | null {
    const n = this.rec.reduce((a, b) => a + b.length, 0);
    if (!n) return null;
    const head = new ArrayBuffer(44);
    const v = new DataView(head);
    const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF");
    v.setUint32(4, 36 + n * 2, true);
    w(8, "WAVE");
    w(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true);
    v.setUint32(28, 32000, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    w(36, "data");
    v.setUint32(40, n * 2, true);
    return new Blob([head, ...this.rec.map((x) => x.buffer as ArrayBuffer)], { type: "audio/wav" });
  }
}
