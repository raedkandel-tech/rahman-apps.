import { useEffect, useLayoutEffect, useState } from "react";
import { findUnit, type StepKind } from "./content";
import { CertificatePage, CertificatesList, Launcher, LessonPage, Onboarding, Profile, ProgramHome, Settings, TestPage } from "./pages";
import { t } from "./i18n";
import { rollDay, useStore } from "./store";
import { applyTheme } from "./theme";
import { ShareHost } from "./ui";
import { ReviewPage } from "./fluencyui";
import { useCloudBoot } from "./cloudui";

function useHash() {
  const [h, setH] = useState(location.hash || "#/");
  useEffect(() => {
    const f = () => {
      setH(location.hash || "#/");
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

/** Routes:
 *  #/                         the five programs
 *  #/p/<program>[/<level>]    a program's home
 *  #/lesson/<program>/<unit>/<step>
 *  #/test/<program>/<level>
 *  #/cert/<program>/<level>   a certificate
 *  #/certs  #/profile  #/settings
 */
export default function App() {
  const s = useStore();
  const hash = useHash();
  const [cloudMsg, clearCloud] = useCloudBoot();
  useEffect(() => {
    rollDay();
    const f = () => document.visibilityState === "visible" && rollDay();
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  useEffect(() => {
    document.documentElement.lang = s.settings.lang;
    document.documentElement.dir = s.settings.lang === "en" ? "ltr" : "rtl";
    document.documentElement.classList.toggle("hide-ar", !!s.settings.hideAr);
    document.title = s.settings.lang === "en" ? "Talaqa — Learn English" : "طلاقة — تعلّم الإنجليزية";
  }, [s.settings.lang, s.settings.hideAr]);
  useEffect(() => {
    // hidden translations show when tapped
    const f = (e: Event) => (e.target as HTMLElement).closest?.(".tr")?.classList.toggle("show");
    document.addEventListener("click", f);
    return () => document.removeEventListener("click", f);
  }, []);

  let parts = hash.replace(/^#\/?/, "").split("/");
  // links from version 2 (no program in the address)
  if (parts[0] === "lesson" && parts.length === 3) parts = ["lesson", findUnit(parts[1])?.program.id ?? "talk", parts[1], parts[2]];
  if (parts[0] === "dawah") parts = ["p", "dawah"];
  const prog = ["p", "lesson", "test", "cert"].includes(parts[0]) ? parts[1] : null;
  useLayoutEffect(() => applyTheme(s.started ? prog : null), [prog, s.started]);
  if (!s.started) return <Onboarding />;

  let page: React.ReactNode;
  let nav = true;
  if (parts[0] === "lesson") {
    page = <LessonPage key={hash} progId={parts[1]} unitId={parts[2]} kind={parts[3] as StepKind} />;
    nav = false;
  } else if (parts[0] === "test") {
    page = <TestPage key={hash} progId={parts[1]} levelId={parts[2]} />;
    nav = false;
  } else if (parts[0] === "review") {
    page = <ReviewPage key={hash} />;
    nav = false;
  } else if (parts[0] === "p") page = <ProgramHome key={parts[1]} progId={parts[1]} levelId={parts[2]} />;
  else if (parts[0] === "cert") page = <CertificatePage key={hash} progId={parts[1]} levelId={parts[2]} />;
  else if (parts[0] === "certs") page = <CertificatesList />;
  else if (parts[0] === "profile") page = <Profile />;
  else if (parts[0] === "settings") page = <Settings />;
  else page = <Launcher />;

  const tab = parts[0] === "certs" || parts[0] === "cert" ? "certs" : ["profile", "settings"].includes(parts[0]) ? parts[0] : "home";
  return (
    <>
      {page}
      <ShareHost />
      {cloudMsg && (
        <div className={`fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-2xl p-4 text-center font-bold shadow-lg ${cloudMsg.ok ? "bg-emerald-600 text-white" : "bg-red-600 text-white"}`} data-testid="cloud-toast" onClick={clearCloud}>
          {cloudMsg.msg}
        </div>
      )}
      {nav && (
        <nav className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className="mx-auto grid max-w-xl grid-cols-4">
            {[
              ["#/", "home", "🏠", t("البرامج", "Programs")],
              ["#/certs", "certs", "📜", t("شهاداتي", "Certificates")],
              ["#/profile", "profile", "🏆", t("إنجازاتي", "Progress")],
              ["#/settings", "settings", "⚙️", t("الإعدادات", "Settings")],
            ].map(([href, id, icon, label]) => (
              <a key={id} href={href} data-tab={id} className={`flex flex-col items-center py-2 text-xs ${tab === id ? "font-bold text-brand-700" : "text-stone-500"}`}>
                <span className={`text-2xl ${tab === id ? "" : "opacity-60 grayscale"}`}>{icon}</span>
                {label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
