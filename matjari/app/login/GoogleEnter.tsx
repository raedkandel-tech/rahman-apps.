"use client";
import { useEffect, useState } from "react";
import { googleUser, linkedUid, type GoogleUser } from "@/lib/cloud";
import { get } from "@/lib/db";
import { createSession } from "@/lib/auth";

/** The owner's Google account (the one that opened the app) enters the shop with no password.
 *  Coming back from Google it enters by itself; after «خروج» it waits for a touch, so another user can sign in. */
export default function GoogleEnter() {
  const [me, setMe] = useState<GoogleUser | null>(null);
  const enter = async () => {
    const o = get<{ id: number }>("SELECT id FROM users WHERE role = 'owner' AND active = 1 ORDER BY id LIMIT 1");
    if (!o) return;
    await createSession(o.id);
    location.replace("/");
  };
  useEffect(() => {
    googleUser().then((u) => {
      const tied = linkedUid();
      if (!u || (tied && tied !== u.id)) return;
      if (!get("SELECT 1 FROM users WHERE role = 'owner' AND active = 1 LIMIT 1")) return;
      setMe(u);
      if (new URLSearchParams(location.search).get("via") === "google") void enter();
    });
  }, []);
  if (!me) return null;
  return (
    <div className="mb-5 space-y-2">
      <button type="button" onClick={enter} data-testid="google-enter"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-800 py-3 text-sm font-bold text-white hover:bg-brand-900">
        الدخول بحساب Google
      </button>
      <p className="text-center text-xs text-stone-500" dir="ltr">{me.email}</p>
      <div className="flex items-center gap-3 text-xs text-stone-400"><span className="h-px flex-1 bg-stone-200" />أو باسم المستخدم<span className="h-px flex-1 bg-stone-200" /></div>
    </div>
  );
}
