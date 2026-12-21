import { getState } from "./store";

/** The interface language: Arabic (default) or English. */
export const isEn = () => getState().settings.lang === "en";
/** Pick the Arabic or English version of a piece of interface text. */
export const t = (ar: string, en: string) => (isEn() ? en : ar);
