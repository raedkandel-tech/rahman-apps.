"use client";
import { useSearchParams } from "next/navigation";

/** Query-string values of the current address (replaces server-side searchParams). */
export function useSP(): Record<string, string | undefined> {
  const sp = useSearchParams();
  return Object.fromEntries(sp.entries());
}
/** The record id for detail pages: /x/view?id=5 (replaces /x/[id]). */
export function usePageParams(): { id: string } {
  const sp = useSearchParams();
  return { id: sp.get("id") ?? "" };
}
