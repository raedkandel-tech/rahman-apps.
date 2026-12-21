// Prints every English text the app speaks, as JSON (input for scripts/make_audio.py).
import { allSpokenTexts } from "../src/content";
import { audioText } from "../src/audiokey";
const texts = [...new Set(allSpokenTexts().map(audioText).filter(Boolean))];
console.log(JSON.stringify(texts));
