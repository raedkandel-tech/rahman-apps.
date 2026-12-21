import { findUnit, PROGRAMS, type Phrase, type Unit } from "./content";
import { t } from "./i18n";
import { currentProgram } from "./theme";
import { openShare } from "./ui";

const where = (unitId: string) => {
  const p = currentProgram() ?? PROGRAMS[0];
  const f = findUnit(unitId, p.id);
  return { program: f?.program ?? p, level: f?.level };
};

/** Share card for a word, phrase, example sentence or letter. */
export function sharePhrase(unitId: string, ph: Phrase, extra?: string) {
  const w = where(unitId);
  openShare({
    title: t("صورة للنشر", "Share image"),
    file: `talaqa-${unitId}.png`,
    make: () => import("./share").then((m) => m.phraseImage(w.program, w.level, ph, extra)),
  });
}
/** Share card for a unit's role-play. */
export function shareDialogue(unit: Unit) {
  const w = where(unit.id);
  openShare({
    title: t("صورة المحادثة", "Conversation image"),
    file: `talaqa-${unit.id}-dialogue.png`,
    make: () => import("./share").then((m) => m.dialogueImage(w.program, w.level, unit.title, unit.dialogue!.partner, unit.dialogue!.lines)),
  });
}
