import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AccessGate } from "./access";
import { cloud, googleSignIn, linkIfNeeded } from "./cloud";
import "./index.css";
import { watchErrors } from "./errwatch";

watchErrors("talaqa", cloud);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AccessGate cfg={{ app: "talaqa", title: "طلاقة", color: "#2563eb", client: cloud, google: googleSignIn, after: linkIfNeeded }}>
      <App />
    </AccessGate>
  </StrictMode>,
);

// Keep the app on the phone so it opens with no internet (only on https or localhost).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
