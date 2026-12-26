"use client";
import { useEffect } from "react";
import { AccessGate } from "./AccessGate";
import { watchErrors } from "@/lib/errwatch";
import { cloud, googleSignIn } from "@/lib/cloud";

/** حساباتي opens only with an account the owner made (see AccessGate). */
export default function Locked({ children }: { children: React.ReactNode }) {
  // from the first moment, also on the sign-in screen
  useEffect(() => watchErrors("hisabati", cloud), []);
  return (
    <AccessGate cfg={{ app: "hisabati", title: "حساباتي", color: "#173f3b", client: cloud, google: () => googleSignIn("/login/?via=google") }}>
      {children}
    </AccessGate>
  );
}
