/** File name of an emoji's Twemoji picture (same rule as Twemoji: drop VS16 unless it is a ZWJ sequence). */
export function picName(e: string): string {
  const s = e.includes("\u200d") ? e : e.replace(/\uFE0F/g, "");
  return [...s].map((c) => c.codePointAt(0)!.toString(16)).join("-");
}
/** Pictures used by the interface itself (not by the lessons). */
export const UI_PICS = ["🏆", "📜", "⭐", "🔥", "🎓", "🌟", "🎉", "💪", "🏁", "👑", "🥇", "🎯", "🗣️", "📖", "🧩", "🎧", "✍️", "🔤", "🔡", "📐", "📰", "🎤", "💬", "😊", "🌱"];
