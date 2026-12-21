"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Prints the page once it is shown, then (optionally) returns to another page. */
export default function AutoPrint({ back }: { back?: string | null }) {
  const router = useRouter();
  useEffect(() => {
    // on phones and tablets, show the receipt with its buttons instead of popping the print dialog after every sale
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const done = () => back && router.push(back);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 350);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [back, router]);
  return null;
}
