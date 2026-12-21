import { useState } from "react";
import { picName } from "./picname";

/** An emoji drawn as a colourful picture (Twemoji), so it looks the same on every phone. */
export function Pic({ e, className = "h-8 w-8", alt = "" }: { e?: string; className?: string; alt?: string }) {
  const [bad, setBad] = useState(false);
  if (!e) return null;
  if (bad) return <span className={`inline-grid place-items-center leading-none ${className}`}>{e}</span>;
  return <img src={`./pics/${picName(e)}.svg`} alt={alt} draggable={false} className={`${/(^|\s)block(\s|$)/.test(className) ? "" : "inline-block "}select-none ${className}`} onError={() => setBad(true)} />;
}
export const picUrl = (e: string) => `./pics/${picName(e)}.svg`;
