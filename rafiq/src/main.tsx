import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AccessGate } from "./access";
import { cloud, ensureMe, googleSignIn, signIn } from "./cloud";
import { ENGINE, modelDownloaded, prepareEngine } from "./asr/engine";
import { getState } from "./store";
import "./index.css";
import { watchErrors } from "./errwatch";

watchErrors("rafiq", cloud);
import { applyLang } from "./i18n";
import { keepData } from "./extras";

applyLang();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AccessGate cfg={{ app: "rafiq", title: "رفيق الحفظ", color: "#0f766e", client: cloud, google: googleSignIn, password: signIn, after: ensureMe }}>
      <App />
    </AccessGate>
  </StrictMode>,
);

// Keep the app on the phone so it opens with no internet (only on https or localhost).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

// the listening engine: ready in the background as soon as the app is open (after the first screen is drawn)
// (with Google's fast engine chosen, the phone's engine is only downloaded once, for use with no internet)
setTimeout(() => {
  if (getState().settings.listen === "phone" || !modelDownloaded(ENGINE)) prepareEngine();
}, 1200);
keepData();
