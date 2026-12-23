import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { prepareEngine } from "./asr/engine";
import "./index.css";
import { applyLang } from "./i18n";
import { keepData } from "./extras";

applyLang();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Keep the app on the phone so it opens with no internet (only on https or localhost).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

// the listening engine: ready in the background as soon as the app is open (after the first screen is drawn)
setTimeout(prepareEngine, 1200);
keepData();
