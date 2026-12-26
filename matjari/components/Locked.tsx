"use client";
import { AccessGate } from "./AccessGate";
import { cloud, googleSignIn } from "@/lib/cloud";

/** متجري opens only with an account the owner made (see AccessGate). */
export default function Locked({ children }: { children: React.ReactNode }) {
  return (
    <AccessGate cfg={{ app: "matjari", title: "متجري", color: "#152341", client: cloud, google: () => googleSignIn("/login/?via=google") }}>
      {children}
    </AccessGate>
  );
}
