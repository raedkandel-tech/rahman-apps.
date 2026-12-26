"use client";
import { useEffect } from "react";
import { AccessGate } from "./AccessGate";
import { watchErrors } from "@/lib/errwatch";
import { cloud, googleSignIn } from "@/lib/cloud";

/** متجري opens only with an account the owner made (see AccessGate). */
export default function Locked({ children }: { children: React.ReactNode }) {
  // from the first moment, also on the sign-in screen
  useEffect(() => watchErrors("matjari", cloud), []);
  return (
    <AccessGate cfg={{ app: "matjari", title: "متجري", color: "#152341", client: cloud, google: () => googleSignIn("/login/?via=google") }}>
      {children}
    </AccessGate>
  );
}
