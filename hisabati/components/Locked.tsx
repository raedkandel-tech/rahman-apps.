"use client";
import { AccessGate } from "./AccessGate";
import { cloud, googleSignIn } from "@/lib/cloud";

/** حساباتي opens only with an account the owner made (see AccessGate). */
export default function Locked({ children }: { children: React.ReactNode }) {
  return (
    <AccessGate cfg={{ app: "hisabati", title: "حساباتي", color: "#173f3b", client: cloud, google: () => googleSignIn("/login/?via=google") }}>
      {children}
    </AccessGate>
  );
}
