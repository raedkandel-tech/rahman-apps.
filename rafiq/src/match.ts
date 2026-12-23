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

function lev(a: string, b: string) {
  const A = [...a];
  const B = [...b];
  let p = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const c = [i];
    for (let j = 1; j <= B.length; j++) c.push(Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1)));
    p = c;
  }
  return p[B.length];
}

export function sim(a: string, b: string) {
  if (a === b) return 1;
  const la = [...a].length;
  const lb = [...b].length;
  return 1 - lev(a, b) / Math.max(la, lb, 1);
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
export function sound(t: string) {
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

function score(tok: string, keys: string[], tol: Tolerance = 1) {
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
  const len = Math.max(...keys.map((k) => [...k].length));
  return score(tok, keys, tol) >= threshold(Math.min(len, [...tok].length || len), tol);
}

/** memorization only: a word that was heard a little differently, while the reciter is clearly on the right place,
 *  is counted as right (the listener mishears more often than a memorizer swaps a word that starts the same) */
function closeEnough(tok: string, keys: string[]) {
  const a = stem(tok);
  return keys.some((k) => {
    const b = stem(k);
    if (!a || !b) return false;
    return sound(a)[0] === sound(b)[0] || sim(sound(a), sound(b)) >= 0.5;
  });
}

// Words people say before reciting; ignored at the start of a session.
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
};

/**
 * Align spoken tokens to words[from..]. Deterministic, so it can be re-run on the whole
 * transcript every time a new partial result arrives.
 * final=false means the last tokens may still change: unconfirmed trailing errors are held back.
 */
export function align(words: Word[], from: number, tokens: string[], final: boolean, tol: Tolerance = 1, atStart = false): AlignResult {
  const marks: Mark[] = [];
  let p = from;
  let i = 0;
  let lost = false;
  const end = words.length;
  // last confirmed state (after a correct word)
  let safe = { marks: 0, p: from };
  let errRun = 0;

  const auto = () => {
    while (p < end && !words[p].keys.length) {
      marks.push({ st: "auto" });
      p++;
    }
  };

  /** how many tokens starting at ti make up word wi (0 = no match) */
  const take = (ti: number, wi: number): number => {
    if (wi >= end || ti >= tokens.length) return 0;
    const w = words[wi];
    if (!w.keys.length) return 0;
    const maxLen = Math.max(...w.keys.map((k) => k.length));
    const maxN = maxLen > 7 ? 5 : 3;
    let bestN = 0;
    let best = 0;
    let joined = "";
    for (let n = 1; n <= maxN && ti + n <= tokens.length; n++) {
      joined = (joined + tokens[ti + n - 1]).replace(/(.)\1+/gu, "$1");
      const s = score(joined, w.keys, tol);
      if (s > best + 0.04 && passes(joined, w.keys, tol)) {
        best = s;
        bestN = n;
      }
      if (s === 1) break;
    }
    return bestN;
  };
  /** one token that covers two Quran words (e.g. two words written apart, said as one) */
  const takeTwo = (ti: number, wi: number): boolean => {
    if (wi + 1 >= end || ti >= tokens.length) return false;
    const a = words[wi].keys;
    const b = words[wi + 1].keys;
    if (!a.length || !b.length) return false;
    const keys = a.flatMap((x) => b.map((y) => (x + y).replace(/(.)\1+/gu, "$1")));
    return passes(tokens[ti], keys, tol) && !passes(tokens[ti], a, tol);
  };

  // ignore the isti'adha / basmala said before starting
  if (atStart) {
    for (const pre of PREFIXES) {
      let k = 0;
      while (k < pre.length && i + k < tokens.length && sim(tokens[i + k], pre[k]) >= 0.75) k++;
      // the session itself may start with the basmala (al-Fatiha): only skip if the first word does not match
      if (k >= Math.min(pre.length, 3) && !(take(i, p) && take(i + 1, p + 1))) i += k;
    }
  }
  let leading = atStart ? 3 : 0; // a few unrecognized words before the first match are ignored

  outer: while (i < tokens.length && p < end) {
    auto();
    if (p >= end) break;
    const n = take(i, p);
    if (n) {
      marks.push({ st: "ok" });
      p++;
      i += n;
      errRun = 0;
      leading = 0;
      safe = { marks: marks.length, p };
      continue;
    }
    if (takeTwo(i, p)) {
      marks.push({ st: "ok" }, { st: "ok" });
      p += 2;
      i++;
      errRun = 0;
      safe = { marks: marks.length, p };
      continue;
    }
    // the reciter went back to repeat: find these tokens a little earlier and follow them
    for (let j = p - 1; j >= Math.max(0, p - 25); j--) {
      const a = take(i, j);
      if (a && take(i + a, j + 1)) {
        let jj = j;
        while (i < tokens.length && jj < p) {
          const m = take(i, jj);
          if (!m) break;
          i += m;
          jj++;
        }
        continue outer;
      }
    }
    // words left out
    for (let d = 1; d <= 3; d++) {
      const a = take(i, p + d);
      if (!a) continue;
      const confirmed = take(i + a, p + d + 1) > 0 || (p + d + 1 >= end && (final || i + a >= tokens.length));
      if (confirmed) {
        if (leading > 0) {
          // started reciting after the first word? count it as left out all the same
        }
        for (let k = 0; k < d; k++) marks.push(words[p + k].keys.length ? { st: "skip" } : { st: "auto" });
        p += d;
        continue outer;
      }
    }
    // a stray token before the right word (noise, a stutter, a repeated word)
    if (take(i + 1, p) || (p > from && take(i, p - 1))) {
      i++;
      continue;
    }
    if (leading > 0) {
      leading--;
      i++;
      continue;
    }
    // a wrong word in place of the right one
    const onTrack = take(i + 1, p + 1) > 0 || takeTwo(i + 1, p + 1);
    const confirmed = onTrack || final || i + 2 < tokens.length;
    if (!confirmed) break;
    if (tol === 2 && (onTrack || (final && i + 1 >= tokens.length)) && closeEnough(tokens[i], words[p].keys)) {
      marks.push({ st: "ok" });
      p++;
      i++;
      errRun = 0;
      leading = 0;
      safe = { marks: marks.length, p };
      continue;
    }
    if (errRun >= 2) {
      // too far off: look ahead for the point where the reciter is back on track
      for (let k = i + 1; k < tokens.length - 1; k++) {
        const a = take(k, p);
        if (a && take(k + a, p + 1)) {
          i = k;
          errRun = 0;
          continue outer;
        }
      }
      lost = true;
      break;
    }
    marks.push({ st: "err", said: tokens[i] });
    p++;
    i++;
    errRun++;
  }
  auto();
  if (!final && marks.length > safe.marks) {
    // the end of a partial result is not settled yet
    marks.length = safe.marks;
    p = safe.p;
  }
  const newError = marks.some((m) => m.st === "err" || m.st === "skip");
  return { marks, pos: p, lost, newError };
}
