import { getProgram, type Program, type Theme } from "./content";

/** The app's own colours, used on the home screen, profile and settings. */
export const BASE: Theme = { c50: "#f0fdfa", c100: "#ccfbf1", c500: "#14b8a6", c600: "#0d9488", c700: "#0f766e", c900: "#134e4a", from: "#0f172a", to: "#0f766e", bg: "#f6f7f4" };

let current: Program | null = null;
/** The program whose screens are open now (null on the shared screens). */
export const currentProgram = () => current;

/** Repaints the whole interface in a program's colours (Tailwind reads them from CSS variables). */
export function applyTheme(progId: string | null) {
  current = progId ? getProgram(progId) : null;
  const th = current?.theme ?? BASE;
  const r = document.documentElement.style;
  r.setProperty("--color-brand-50", th.c50);
  r.setProperty("--color-brand-100", th.c100);
  r.setProperty("--color-brand-500", th.c500);
  r.setProperty("--color-brand-600", th.c600);
  r.setProperty("--color-brand-700", th.c700);
  r.setProperty("--color-brand-900", th.c900);
  r.setProperty("--page-bg", th.bg);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", current ? th.from : "#0f766e");
  document.body.classList.toggle("kids", !!current?.kids);
}
