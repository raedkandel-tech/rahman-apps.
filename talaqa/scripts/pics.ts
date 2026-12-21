// Copies the Twemoji pictures the app uses into public/pics (run: see README).
// Usage: node pics.cjs <twemoji svg folder>
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { ALL_LEVELS, PROGRAMS } from "../src/content";
import { picName, UI_PICS } from "../src/picname";

const src = process.argv[2];
const set = new Set<string>(UI_PICS);
for (const p of PROGRAMS) [p.icon, ...p.pics].forEach((e) => set.add(e));
for (const l of ALL_LEVELS)
  for (const u of l.units) {
    set.add(u.emoji);
    u.phrases.forEach((p) => p.emoji && set.add(p.emoji));
    u.letters?.forEach((x) => set.add(x.emoji));
  }
mkdirSync("public/pics", { recursive: true });
const missing: string[] = [];
for (const e of set) {
  const n = picName(e);
  if (existsSync(`${src}/${n}.svg`)) copyFileSync(`${src}/${n}.svg`, `public/pics/${n}.svg`);
  else missing.push(e);
}
console.log("copied", set.size - missing.length, "missing", missing.join(" "));
