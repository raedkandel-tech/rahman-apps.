"use client";
import { useState } from "react";
import { SURAS } from "@/lib/suras";

/** Sura + from/to ayah: counts the ayat so progress can be measured. */
export type Range = { sura: number; from: number; to: number };
export function RangePicker({ prefix, label, init, hint }: { prefix: "mem" | "rev"; label: string; init?: Range | null; hint?: string }) {
  const [sura, setSura] = useState(init?.sura ?? 0);
  const max = sura ? SURAS[sura - 1][1] : 0;
  const [from, setFrom] = useState(init ? String(init.from) : "");
  const [to, setTo] = useState(init ? String(init.to) : "");
  const n = sura && from ? Math.max(0, Math.min(Number(to || from), max) - Number(from) + 1) : 0;
  return (
    <fieldset className="rounded-xl border border-stone-200 p-3" data-testid={`range-${prefix}`}>
      <legend className="px-1 text-sm font-semibold text-stone-700">{label}</legend>
      <div className="grid grid-cols-[1fr_5rem_5rem] gap-2">
        <select name={`${prefix}_sura`} value={sura} onChange={(e) => { setSura(Number(e.target.value)); setFrom(""); setTo(""); }} className="input" data-testid={`${prefix}-sura`}>
          <option value={0}>— السورة —</option>
          {SURAS.map(([name, count], i) => <option key={i} value={i + 1}>{i + 1}. {name} ({count})</option>)}
        </select>
        <input name={`${prefix}_from`} type="number" min={1} max={max || undefined} value={from} onChange={(e) => setFrom(e.target.value)} disabled={!sura} placeholder="من آية" className="input" data-testid={`${prefix}-from`} />
        <input name={`${prefix}_to`} type="number" min={Number(from) || 1} max={max || undefined} value={to} onChange={(e) => setTo(e.target.value)} disabled={!sura} placeholder="إلى آية" className="input" data-testid={`${prefix}-to`} />
      </div>
      {n > 0 && <p className="mt-1.5 text-xs text-brand-700">{n} آية{hint ? <span className="text-stone-400"> · {hint}</span> : null}</p>}
    </fieldset>
  );
}
