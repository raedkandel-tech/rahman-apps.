/// <reference lib="webworker" />
// On-device Quran speech recognition (Tarteel's open "whisper-ar-quran" models, Apache-2.0).
// Receives 16 kHz mono audio, finds pauses, and sends back partial and final text.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

declare const self: DedicatedWorkerGlobalScope;

const base = new URL("../", self.location.href); // the app folder (worker sits in assets/)
env.allowRemoteModels = false;
env.allowLocalModels = true;
// a relative path: transformers.js treats full http URLs as "remote" and would skip them
env.localModelPath = "../models/";
env.useBrowserCache = false; // the service worker stores the files
// transformers.js first GETs each file just to see that it exists and never reads the body; a second
// download of the same big file then fails in Chrome's HTTP cache. Cancel the unread one and skip that cache.
const open = new Map<string, Response>();
env.fetch = async (u: RequestInfo | URL, init?: RequestInit) => {
  const k = String(u);
  const prev = open.get(k);
  if (prev && !prev.bodyUsed) prev.body?.cancel().catch(() => {});
  const onnx = /\.onnx$/.test(new URL(k, self.location.href).pathname);
  // already on the phone in parts? join them straight from the store
  if (onnx && (await stored(k + ".parts"))) {
    const m = await get(k + ".parts");
    if (m.ok) {
      const r = joined(k, (await m.json()) as { n: number; size: number });
      open.set(k, r);
      return r;
    }
  }
  let r = await get(k, init);
  // a big model file stored in parts (hosts that limit file size): join them as one response
  if (r.status === 404 && onnx) {
    const m = await get(k + ".parts");
    if (m.ok) r = joined(k, (await m.json()) as { n: number; size: number });
  }
  open.set(k, r);
  return r;
};
/** a model file: from the phone's store if it is there, else downloaded and stored (Safari may not pass a
 *  worker's requests through the service worker, so the worker keeps the files itself) */
async function get(k: string, init?: RequestInit) {
  const url = new URL(k, self.location.href).href;
  try {
    const c = await caches.open("rafiq-models-v1");
    const hit = await c.match(url);
    // a web page stored in place of a model file (an older version kept it): throw it away and fetch again
    if (hit && !isPage(hit)) return hit;
    if (hit) await c.delete(url);
    let r = await fetch(url, { ...init, cache: "no-store" });
    // a host that answers a missing file with the app's page: that is "not found"
    if (isPage(r) && /\/models\//.test(url)) r = new Response(null, { status: 404 });
    if (r.ok && /\/models\//.test(url)) {
      await c.put(url, r.clone());
      return (await c.match(url)) ?? r;
    }
    return r;
  } catch {
    return fetch(url, { ...init, cache: "no-store" });
  }
}
const isPage = (r: Response) => r.ok && (r.headers.get("content-type") || "").includes("text/html");
async function stored(k: string) {
  try {
    const c = await caches.open("rafiq-models-v1");
    return !!(await c.match(new URL(k, self.location.href).href));
  } catch {
    return false;
  }
}
function joined(k: string, { n, size }: { n: number; size: number }) {
  let i = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const body = new ReadableStream<Uint8Array>({
    async pull(ctl) {
      for (;;) {
        if (!reader) {
          if (i >= n) return ctl.close();
          const p = await get(`${k}.part${i++}`);
          if (!p.ok || !p.body) return ctl.error(new Error("part " + (i - 1)));
          reader = p.body.getReader();
        }
        const { done, value } = await reader.read();
        if (done) {
          reader = null;
          continue;
        }
        ctl.enqueue(value);
        return;
      }
    },
    cancel() {
      reader?.cancel().catch(() => {});
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(size) } });
}
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = new URL("ort/", base).href;
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  env.backends.onnx.wasm.proxy = false;
}

const SR = 16000;
let asr: AutomaticSpeechRecognitionPipeline | null = null;
let modelId = "";

// ---- audio state ----
let buf = new Float32Array(SR * 32);
let len = 0; // samples in the current segment
let decodedAt = 0; // segment length at the last partial decode
let speechSamples = 0;
let lastSpeechEnd = 0; // position (in segment) where speech was last heard
let noise = 0.004; // noise floor
let silRun = 0; // silent samples since the last speech
let pauseCut = -1; // a pause after speech already in the buffer (where the phrase ends), even if new speech has begun
let busy = false;
let running = false;
let segId = 0;
let skip = 0; // samples still to ignore (the start bell)
const FRAME = 480; // 30 ms

function post(m: unknown) {
  self.postMessage(m);
}

async function load(id: string, oneCore?: boolean) {
  if (oneCore && env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;
  if (asr && modelId === id) {
    post({ type: "ready" });
    return;
  }
  modelId = id;
  asr = null;
  try {
    asr = (await pipeline("automatic-speech-recognition", id, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status === "progress") post({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
      },
    })) as AutomaticSpeechRecognitionPipeline;
    // warm up (first run compiles kernels)
    await asr(new Float32Array(SR), { language: "arabic", task: "transcribe" });
    post({ type: "ready", threads: env.backends.onnx.wasm?.numThreads });
  } catch (e) {
    post({ type: "error", message: String((e as Error)?.message || e) });
  }
}

function append(x: Float32Array) {
  if (len + x.length > buf.length) {
    const nb = new Float32Array(Math.max(buf.length * 2, len + x.length));
    nb.set(buf.subarray(0, len));
    buf = nb;
  }
  // voice activity: per 30 ms frame energy against an adaptive noise floor. The floor follows the quiet moments
  // but is not allowed to climb into the voice (in a noisy room it used to rise until the reciter counted as silence)
  for (let o = 0; o + FRAME <= x.length; o += FRAME) {
    let e = 0;
    for (let i = o; i < o + FRAME; i++) e += x[i] * x[i];
    const rms = Math.sqrt(e / FRAME);
    const thr = Math.max(0.006, noise * 3);
    if (rms > thr) {
      speechSamples += FRAME;
      lastSpeechEnd = len + o + FRAME;
      silRun = 0;
    } else {
      noise = noise * 0.95 + Math.min(rms, noise * 1.2) * 0.05;
      silRun += FRAME;
      // the end of a phrase, noted as it happens: the decoder may be busy, and the pause must not be missed
      if (pauseCut < 0 && speechSamples > SR * 0.2 && silRun >= SR * 0.42) pauseCut = lastSpeechEnd;
    }
  }
  buf.set(x, len);
  len += x.length;
}

async function decode(samples: Float32Array): Promise<string> {
  if (!asr) return "";
  const r = (await asr(samples, { language: "arabic", task: "transcribe" })) as { text: string };
  return (r.text || "").trim();
}

/** cut the segment at `cut` samples: send its final text, keep the rest */
async function finalize(cut: number) {
  const id = segId++;
  const hadSpeech = speechSamples > SR * 0.25;
  // keep a little after the cut: the soft end of the last word (ـر، ـن، a madd fading out) is quiet but needed
  const piece = buf.slice(0, Math.min(len, cut + SR * 0.3));
  const rest = buf.slice(cut, len);
  len = 0;
  decodedAt = 0;
  speechSamples = 0;
  lastSpeechEnd = 0;
  silRun = 0;
  pauseCut = -1;
  buf.fill(0, 0, Math.min(buf.length, piece.length + rest.length));
  if (rest.length) append(rest);
  const text = hadSpeech ? await decode(piece) : "";
  post({ type: "text", seg: id, text, final: true });
}

async function tick() {
  if (busy || !asr) return;
  busy = true;
  try {
    if (pauseCut >= 0) {
      // a pause after speech: the end of a phrase
      await finalize(pauseCut);
    } else if (len > SR * 8) {
      // long phrase without a pause: cut at the quietest moment (200 ms) of the last 4 s, between two words
      // (shorter pieces: the listener drops fewer words, above all in a phrase that repeats itself)
      const win = FRAME * 7;
      let best = len - SR, bestE = Infinity;
      for (let o = len - SR * 4; o + win <= len - SR * 0.5; o += FRAME) {
        let e = 0;
        for (let i = o; i < o + win; i++) e += buf[i] * buf[i];
        if (e < bestE) {
          bestE = e;
          best = o + win / 2;
        }
      }
      await finalize(best);
    } else if (speechSamples > SR * 0.2 && len - decodedAt > SR * 0.35) {
      decodedAt = len;
      const id = segId;
      const text = await decode(buf.slice(0, len));
      if (id === segId) post({ type: "text", seg: id, text, final: false });
    } else if (speechSamples === 0 && len > SR * 3) {
      // only silence: drop it
      len = 0;
      decodedAt = 0;
      silRun = 0;
    }
  } finally {
    busy = false;
  }
}

let timer: ReturnType<typeof setInterval> | null = null;
self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data;
  if (m.type === "load") await load(m.model, m.oneCore);
  else if (m.type === "start") {
    running = true;
    len = 0;
    decodedAt = 0;
    speechSamples = 0;
    lastSpeechEnd = 0;
    silRun = 0;
    pauseCut = -1;
    skip = m.skip || 0;
    if (!timer) timer = setInterval(() => running && tick(), 80);
  } else if (m.type === "audio") {
    if (!running) return;
    let x = m.samples as Float32Array;
    if (skip > 0) {
      const k = Math.min(skip, x.length);
      skip -= k;
      x = x.subarray(k);
    }
    if (x.length) append(x);
  } else if (m.type === "stop") {
    running = false;
    while (busy) await new Promise((r) => setTimeout(r, 30));
    if (len && speechSamples > SR * 0.2) await finalize(len);
    post({ type: "stopped" });
  }
};
