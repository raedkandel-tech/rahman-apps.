// Follows what the reciter says (speech-to-text words) along the Quran words of the session.
// Pure functions only, so the logic can be tested without a browser.

export type Word = {
  /** global ayah index (0..6235) */
  ayah: number;
  /** word index inside the ayah */
  i: number;
  /** matching keys (normalized spellings). Empty = not recited (e.g. a standalone sign) */
  keys: string[];
};

export type Mark = { st: "ok" | "err" | "skip" | "hint" | "auto"; said?: string };

/** Same normalization as norm() in scripts/build_quran.py (for text without the dagger alef). */
export function normWord(t: string): string {
  t = t.normalize("NFC");
  t = t.replace(/[ٱأإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "");
  let s = "";
  for (const c of t) if (/\p{Lo}/u.test(c)) s += c;
  return s.replace(/(.)\1+/gu, "$1");
}

export function tokenize(text: string): string[] {
  return text
    .split(/[\s\u060C\u061B\u061F.,!?؛،]+/)
    .map(normWord)
    .filter(Boolean);
}

let rowA = new Int32Array(64);
let rowB = new Int32Array(64);
function lev(a: string, b: string) {
  const la = a.length;
  const lb = b.length;
  if (!la) return lb;
  if (!lb) return la;
  if (rowA.length <= lb) {
    rowA = new Int32Array(lb * 2 + 1);
    rowB = new Int32Array(lb * 2 + 1);
  }
  let p = rowA;
  let c = rowB;
  for (let j = 0; j <= lb; j++) p[j] = j;
  for (let i = 1; i <= la; i++) {
    c[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const x = p[j] + 1;
      const y = c[j - 1] + 1;
      const z = p[j - 1] + (ca === b.charCodeAt(j - 1) ? 0 : 1);
      c[j] = x < y ? (x < z ? x : z) : y < z ? y : z;
    }
    const t = p;
    p = c;
    c = t;
  }
  return p[lb];
}

const simCache = new Map<string, number>();
export function sim(a: string, b: string) {
  if (a === b) return 1;
  const key = a + "\u0001" + b;
  let v = simCache.get(key);
  if (v === undefined) {
    v = 1 - lev(a, b) / Math.max(a.length, b.length, 1);
    if (simCache.size > 200000) simCache.clear();
    simCache.set(key, v);
  }
  return v;
}

export type Tolerance = 0 | 1 | 2; // 0 strict, 1 normal, 2 lenient

function threshold(len: number, tol: Tolerance) {
  if (len <= 2) return tol === 2 ? 0.5 : 0.99;
  if (len <= 4) return [0.8, 0.74, 0.6][tol];
  return [0.8, 0.7, 0.6][tol];
}

/** how a word sounds, roughly: letters that are easily confused (by the listener or in pronunciation) become one,
 *  and the long vowels (written differently in the mushaf: الصلوة / الصلاة) are dropped. For "memorization only". */
/** the word without the joined و / ف and the article */
const stem = (t: string) => t.replace(/^[وف](?=ال)/, "").replace(/^ال/, "");
/** also without a joined و / ف before any word (وعلي → علي) */
const core = (t: string) => stem(t.length > 3 ? t.replace(/^[وف]/, "") : t);
const soundCache = new Map<string, string>();
export function sound(t: string) {
  let v = soundCache.get(t);
  if (v === undefined) {
    v = sound0(t);
    if (soundCache.size > 50000) soundCache.clear();
    soundCache.set(t, v);
  }
  return v;
}
function sound0(t: string) {
  const r = t
    .replace(/[ثص]/g, "س")
    .replace(/[ذظض]/g, "ز")
    .replace(/ط/g, "ت")
    .replace(/ح/g, "ه")
    .replace(/ق/g, "ك")
    .replace(/[عء]/g, "ا")
    .replace(/غ/g, "خ");
  const body = r.slice(1).replace(/[اوي]/g, "");
  return (r[0] ?? "") + body;
}

// a live recitation re-runs the alignment on almost the same words many times: remember the scores
const scoreCache = new Map<string, number>();
function score(tok: string, keys: string[], tol: Tolerance = 1) {
  const ck = tol + tok + "\u0002" + keys.join("\u0003");
  const hit = scoreCache.get(ck);
  if (hit !== undefined) return hit;
  const v = score0(tok, keys, tol);
  if (scoreCache.size > 200000) scoreCache.clear();
  scoreCache.set(ck, v);
  return v;
}
function score0(tok: string, keys: string[], tol: Tolerance) {
  let best = 0;
  const st = stem(tok);
  for (const k of keys) {
    // the article shared by both words says nothing: compare what follows it
    const both = st !== tok && stem(k) !== k;
    const a = both ? st : tok;
    const b = both ? stem(k) : k;
    best = Math.max(best, sim(a, b));
    if (tol === 2 && best < 1) best = Math.max(best, sim(sound(a), sound(b)) - 0.02);
  }
  return best;
}

function passes(tok: string, keys: string[], tol: Tolerance) {
  if (!keys.length) return false;
  let len = 0;
  for (const k of keys) if (k.length > len) len = k.length;
  return score(tok, keys, tol) >= threshold(Math.min(len, tok.length || len), tol);
}

/** memorization only: a word that was heard a little differently, while the reciter is clearly on the right place,
 *  is counted as right (the listener mishears more often than a memorizer swaps a word that starts the same) */
function closeEnough(tok: string, keys: string[]) {
  const a = core(tok);
  return keys.some((k) => {
    const b = core(k);
    if (!a || !b) return false;
    return sim(sound(a), sound(b)) >= 0.5;
  });
}

// Words people say before reciting; ignored at the start of a session.
// Words people say when they finish; never taken for a last word said wrong.
const CLOSING = [tokenize("صدق الله العظيم")];
const PREFIXES = [tokenize("اعوذ بالله من الشيطان الرجيم"), tokenize("بسم الله الرحمن الرحيم")];

export type AlignResult = {
  /** marks for word positions starting at `from` */
  marks: Mark[];
  /** next expected word position */
  pos: number;
  /** words were heard but could not be followed (reciter far off) */
  lost: boolean;
  /** an error that is final (used for "stop on error") */
  newError: boolean;
  /** tokAt[k]: number of tokens used up to and including the k-th mark */
  tokAt: number[];
};

// costs of the alignment (lower = more likely)
const C_SKIP = 1.0; // a word left out
const C_SKIP_MORE = 0.1; // each further word of the same gap (leaving out an ayah is one mistake, not twenty)
const C_INS = 0.7; // a heard word that is not in the text (noise, a word the listener made up)
const C_REP = 0.12; // a word said again (the reciter went back to repeat)
const C_SUB = 1.15; // a wrong word in place of the right one
const C_NEAR = 0.45; // heard a little differently (memorization: counted as right when the neighbours are right)
const REP_BACK = 30; // how far back a repeat may go (words)

/**
 * Align spoken tokens to words[from..] with the least total cost (dynamic programming over the whole
 * transcript), so one badly heard phrase does not throw the rest off. Deterministic, re-run on every partial result.
 * final=false means the last tokens may still change: unconfirmed trailing errors are held back.
 */
export function align(words: Word[], from: number, tokens: string[], final: boolean, tol: Tolerance = 1, atStart = false): AlignResult {
  // the isti'adha / basmala said before starting (unless the session itself starts with the basmala)
  let t0 = 0;
  if (atStart) {
    for (const pre of PREFIXES) {
      let k = 0;
      while (k < pre.length && t0 + k < tokens.length && sim(tokens[t0 + k], pre[k]) >= 0.75) k++;
      const own = from < words.length && words[from].keys.length && passes(tokens[t0] ?? "", words[from].keys, tol) && from + 1 < words.length && passes(tokens[t0 + 1] ?? "", words[from + 1].keys, tol);
      if (k >= Math.min(pre.length, 3) && !own) t0 += k;
    }
  }
  const T = tokens.slice(t0);
  const N = T.length;
  const end = Math.min(words.length, from + Math.ceil(N * 1.7) + 40);
  const M = end - from;
  const W = (j: number) => words[from + j];

  // single token scores, computed only for the cells the search visits
  const S1 = new Float32Array(N * M).fill(-1);
  const P1 = new Int8Array(N * M).fill(-1);
  const look = (i: number, j: number) => {
    const q = i * M + j;
    if (S1[q] < 0) {
      const k = W(j).keys;
      S1[q] = k.length ? score(T[i], k, tol) : 0;
      P1[q] = k.length && passes(T[i], k, tol) ? 1 : 0;
    }
    return q;
  };
  const p1 = (i: number, j: number) => P1[look(i, j)] === 1;
  const s1 = (i: number, j: number) => S1[look(i, j)];
  // was token i said for one of the words just before j (a repeat)? Looked up by spelling, which is quick
  const byKey = new Map<string, number[]>(); // spelling -> word positions (relative to from; negative = before)
  for (let k = Math.max(0, from - REP_BACK); k < end; k++)
    for (const key of words[k].keys) {
      const st = stem(key);
      for (const x of st === key ? [key] : [key, st]) {
        const l = byKey.get(x);
        if (l) l.push(k - from);
        else byKey.set(x, [k - from]);
      }
    }
  const tokPos = T.map((t) => [...(byKey.get(t) ?? []), ...(byKey.get(stem(t)) ?? [])]);
  const repeat = (i: number, j: number) => tokPos[i].some((k) => k < j && k >= j - REP_BACK);
  const maxN = (j: number) => (Math.max(...W(j).keys.map((k) => k.length)) > 7 ? 4 : 3);
  const joinScore = (i: number, n: number, j: number) => {
    let s = "";
    for (let q = 0; q < n; q++) s += T[i + q];
    s = s.replace(/(.)\1+/gu, "$1");
    return passes(s, W(j).keys, tol) ? score(s, W(j).keys, tol) : 0;
  };
  const pairKeys: (string[] | undefined)[] = [];
  const twoScore = (i: number, j: number) => {
    if (j + 1 >= M) return 0;
    const a = W(j).keys;
    const b = W(j + 1).keys;
    if (!a.length || !b.length || p1(i, j)) return 0;
    const keys = (pairKeys[j] ??= a.flatMap((x) => b.map((y) => (x + y).replace(/(.)\1+/gu, "$1"))));
    return passes(T[i], keys, tol) ? score(T[i], keys, tol) : 0;
  };

  // D[i][j]: least cost after i tokens and j words; back pointers: move kind and size
  const INF = 1e9;
  const BEAM = 7; // paths this much worse than the best one at the same point are dropped (speed)
  const D = Array.from({ length: N + 1 }, () => new Float64Array(M + 1).fill(INF));
  const B = Array.from({ length: N + 1 }, () => new Int16Array(M + 1));
  // move codes: 1 auto, 2 skip, 3 insert, 4 repeat, 10+n match n tokens, 20 near, 21 sub, 30 one token for two words
  D[0][0] = 0;
  const relax = (i: number, j: number, c: number, code: number) => {
    if (c < D[i][j] - 1e-9) {
      D[i][j] = c;
      B[i][j] = code;
    }
  };
  for (let i = 0; i <= N; i++) {
    let rowMin = INF;
    for (let j = 0; j <= M; j++) if (D[i][j] < rowMin) rowMin = D[i][j];
    for (let j = 0; j <= M; j++) {
      const d = D[i][j];
      if (d >= INF) continue;
      if (d < rowMin) rowMin = d;
      if (d > rowMin + BEAM) {
        // too unlikely to try anything here, but a gap may still go on to where the reciter is
        if (j < M) relax(i, j + 1, d + (B[i][j] === 2 ? C_SKIP_MORE : C_SKIP), W(j).keys.length ? 2 : 1);
        continue;
      }
      if (j < M) {
        const w = W(j);
        if (!w.keys.length) {
          relax(i, j + 1, d, 1);
          continue; // a sign that is not read: nothing else to do with it
        }
        relax(i, j + 1, d + (B[i][j] === 2 ? C_SKIP_MORE : C_SKIP), 2);
      }
      if (i < N) {
        // a heard word that is not the next word
        const lead = atStart && j === 0 && i < 3;
        const rep = !lead && repeat(i, j);
        relax(i + 1, j, d + (lead ? 0.35 : rep ? C_REP : C_INS), rep ? 4 : 3);
        if (j < M) {
          const w = W(j);
          if (p1(i, j)) relax(i + 1, j + 1, d + (1 - s1(i, j)) * 0.3, 11);
          else {
            const near = tol === 2 && s1(i, j) >= 0.2 && closeEnough(T[i], w.keys);
            relax(i + 1, j + 1, d + (near ? C_NEAR : C_SUB - 0.3 * s1(i, j)), near ? 20 : 21);
          }
          // a word heard in pieces: only worth trying when the first piece looks like the start of the word
          if (s1(i, j) >= 0.25 || T[i].length <= 3)
            for (let n = 2; n <= maxN(j) && i + n <= N; n++) {
              const s = joinScore(i, n, j);
              if (s > 0) relax(i + n, j + 1, d + (1 - s) * 0.3 + 0.05 * (n - 1), 10 + n);
            }
          const s2 = twoScore(i, j);
          if (s2 > 0) relax(i + 1, j + 2, d + (1 - s2) * 0.3 + 0.05, 30);
        }
      }
    }
  }
  // all tokens used; the words after the last one heard are simply not reached yet
  let bj = 0;
  for (let j = 0; j <= M; j++) if (D[N][j] < D[N][bj] - 1e-9 || (Math.abs(D[N][j] - D[N][bj]) < 1e-9 && j < bj)) bj = j;
  // the words not reached at the end are not "skipped": walk back
  type Step = { j: number; i: number; code: number; tok: number };
  const steps: Step[] = [];
  {
    let i = N,
      j = bj;
    while (i > 0 || j > 0) {
      const code = B[i][j];
      let pi = i,
        pj = j;
      if (code === 1 || code === 2) pj = j - 1;
      else if (code === 3 || code === 4) pi = i - 1;
      else if (code >= 11 && code <= 19) {
        pi = i - (code - 10);
        pj = j - 1;
      } else if (code === 20 || code === 21) {
        pi = i - 1;
        pj = j - 1;
      } else if (code === 30) {
        pi = i - 1;
        pj = j - 2;
      } else break;
      steps.push({ j: pj, i: pi, code, tok: i });
      i = pi;
      j = pj;
    }
    steps.reverse();
  }
  const marks: Mark[] = [];
  const tokAt: number[] = [];
  for (const s of steps) {
    if (s.code === 3 || s.code === 4) {
      if (tokAt.length) tokAt[tokAt.length - 1] = s.tok + t0;
      continue;
    }
    if (s.code === 1) marks.push({ st: "auto" });
    else if (s.code === 2) marks.push({ st: "skip" });
    else if (s.code === 20) marks.push({ st: "ok", said: "~" + T[s.i] });
    else if (s.code === 21) marks.push({ st: "err", said: T[s.i] });
    else if (s.code === 30) {
      // one heard word for two words of the text: both right
      marks.push({ st: "ok" }, { st: "ok" });
      tokAt.push(s.tok + t0);
    } else marks.push({ st: "ok" });
    tokAt.push(s.tok + t0);
  }
  // the recitation ended on a word that is not the next one but looks like it: the last word was said wrong
  // (not "not reached yet"); something unlike it (صدق الله العظيم, noise) is left alone
  const closing = N >= 2 && CLOSING.some((c) => sim(T[N - 1], c[c.length - 1]) >= 0.75 || sim(T[N - 2], c[0]) >= 0.75 || sim(T[N - 1], c[0]) >= 0.75);
  if (final && !closing && steps.length && steps[steps.length - 1].code === 3 && (steps.length < 2 || steps[steps.length - 2].code !== 3)) {
    const j = marks.length;
    if (j < M && W(j).keys.length && s1(N - 1, j) >= 0.4) {
      marks.push({ st: "err", said: T[N - 1] });
      tokAt.push(N + t0);
    }
  }
  // heard a little differently: right only when a neighbour was heard right (else it is a wrong word)
  for (let k = 0; k < marks.length; k++) {
    const m = marks[k];
    if (m.st !== "ok" || !m.said?.startsWith("~")) continue;
    const okNb = (q: number) => q >= 0 && q < marks.length && marks[q].st === "ok" && !marks[q].said?.startsWith("~");
    if (okNb(k - 1) || okNb(k + 1) || (final && k === marks.length - 1 && k > 0)) marks[k] = { st: "ok" };
    else marks[k] = { st: "err", said: m.said.slice(1) };
  }
  // memorization: a small word (أو، ثم، في…) not heard between two words heard right was most likely said
  // softly or swallowed by the listener, not left out
  if (tol === 2)
    for (let k = 1; k < marks.length - 1; k++) {
      const w = words[from + k];
      if (marks[k].st === "skip" && Math.max(...w.keys.map((x) => [...x].length)) <= 2 && marks[k - 1].st === "ok" && marks[k + 1].st === "ok") marks[k] = { st: "ok" };
    }
  // far off (reciting another place, or only noise): after the last sure point (three words right in a row),
  // mostly wrong words: say so instead of marking a run of errors
  let lost = false;
  {
    let anchor = -1;
    for (let k = marks.length - 1; k >= 2; k--)
      if (marks[k].st === "ok" && marks[k - 1].st === "ok" && marks[k - 2].st === "ok") {
        anchor = k;
        break;
      }
    let okN = 0,
      badN = 0;
    for (let k = anchor + 1; k < marks.length; k++) {
      if (marks[k].st === "ok") okN++;
      else if (marks[k].st === "err" || marks[k].st === "skip") badN++;
    }
    // heard words after the sure point that fit nowhere
    const tokAfter = N + t0 - (anchor >= 0 ? tokAt[anchor] : t0);
    const unexplained = tokAfter - okN;
    if ((badN >= 3 && okN < badN) || (unexplained >= 4 && okN < tokAfter * 0.4 && (badN > 0 || okN === 0) && !(final && badN === 0))) {
      lost = true;
      marks.length = anchor + 1;
      tokAt.length = anchor + 1;
    }
  }
  // words after the last word heard right are not settled while the reciter is still speaking
  // (a mistake is shown only once two words heard right after it confirm the place)
  if (!final) {
    let last = -1;
    for (let k = marks.length - 1; k >= 0; k--)
      if (marks[k].st === "ok") {
        last = k;
        break;
      }
    let k = last;
    while (k >= 0) {
      // the run of words heard right that ends at k
      let a = k;
      while (a - 1 >= 0 && marks[a - 1].st === "ok") a--;
      const run = k - a + 1;
      const before = a > 0 && marks[a - 1].st !== "auto";
      if (run >= 2 || !before) break;
      // a lone right word after a mistake: not settled yet
      k = a - 1;
      while (k >= 0 && marks[k].st !== "ok") k--;
    }
    last = k;
    marks.length = last + 1;
    tokAt.length = last + 1;
  }
  // signs that are not read, right after the last word
  if (marks.length)
    while (from + marks.length < words.length && !words[from + marks.length].keys.length) {
      marks.push({ st: "auto" });
      tokAt.push(tokAt[tokAt.length - 1]);
    }
  const pos = from + marks.length;
  const newError = marks.some((m) => m.st === "err" || m.st === "skip");
  return { marks, pos, lost, newError, tokAt };
}
