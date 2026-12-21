"""Records every English text of the app with natural American and British voices (Kokoro TTS),
and builds the American IPA dictionary. Usage:
  python make_audio.py texts.json public/audio src/ipa.json  (needs kokoro-onnx, soundfile, ffmpeg)
Already-recorded files are kept, so it can be re-run after adding content."""
import json, os, re, subprocess, sys, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro

MODELS = os.environ.get("KOKORO_DIR", "models")
VOICES = {"us": ("af_heart", "en-us"), "uk": ("bf_emma", "en-gb")}

def key(text: str) -> str:
    h = 0x811C9DC5
    b = text.encode("utf-16-le")
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"

def main():
    texts = json.load(open(sys.argv[1]))
    out, ipa_path = sys.argv[2], sys.argv[3]
    k = Kokoro(f"{MODELS}/kokoro-v1.0.onnx", f"{MODELS}/voices-v1.0.bin")
    keys = {}
    for t in texts:
        kk = key(t)
        if kk in keys and keys[kk] != t:
            sys.exit(f"hash clash: {t!r} / {keys[kk]!r}")
        keys[kk] = t
    only = sys.argv[4] if len(sys.argv) > 4 else None
    for acc, (voice, lang) in VOICES.items():
        if only and acc != only:
            continue
        os.makedirs(f"{out}/{acc}", exist_ok=True)
        todo = [t for t in texts if not os.path.exists(f"{out}/{acc}/{key(t)}.mp3")]
        print(acc, len(todo), "to record", flush=True)
        for n, t in enumerate(todo):
            samples, sr = k.create(t, voice=voice, speed=0.92 if len(t) > 2 else 0.85, lang=lang)
            with tempfile.NamedTemporaryFile(suffix=".wav") as w:
                sf.write(w.name, samples, sr)
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", w.name, "-af", "silenceremove=start_periods=1:start_threshold=-50dB,apad=pad_dur=0.15",
                                "-ac", "1", "-ar", "24000", "-b:a", "32k", f"{out}/{acc}/{key(t)}.mp3"], check=True)
            if n % 50 == 0:
                print(acc, n, "/", len(todo), flush=True)
    # American IPA for every word
    words = set()
    for t in texts:
        for w in re.findall(r"[A-Za-z]+(?:['’][A-Za-z]+)*", t):
            words.add(w.lower().replace("’", "'"))
    ipa = {}
    for w in sorted(words):
        ipa[w] = tidy(k.tokenizer.phonemize(w, "en-us"))
    for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        ipa["#" + c] = tidy(k.tokenizer.phonemize(c, "en-us"))
    json.dump(ipa, open(ipa_path, "w"), ensure_ascii=False, separators=(",", ":"))
    print("ipa words", len(ipa))

ONSETS = {"pl","pɹ","bl","bɹ","tɹ","dɹ","kl","kɹ","ɡl","ɡɹ","fl","fɹ","θɹ","ʃɹ","sp","st","sk","sm","sn","sl","sw","tw","kw","dw","pj","bj","kj","fj","mj","nj","hj","vj","spɹ","stɹ","skɹ","spl","skw","stj","dʒ","tʃ"}
VOWELS = set("aeiouæɑɒɔəɚɛɜɪʊʌɐᵻoʊ")
def tidy(p: str) -> str:
    """espeak puts stress marks right before the vowel; dictionaries put them at the start of the syllable."""
    p = p.strip()
    out = list(p)
    i = 0
    while i < len(out):
        if out[i] in "ˈˌ":
            mark = out.pop(i)
            j = i
            while j > 0 and out[j - 1] not in VOWELS and out[j - 1] not in "ˈˌː ":
                j -= 1
            run = "".join(out[j:i])
            # keep only a valid onset in front of the vowel
            while len(run) > 1 and run not in ONSETS:
                run = run[1:]
                j += 1
            if len(run) == 1 or run in ONSETS or run == "":
                pass
            out.insert(j, mark)
            i += 1
        i += 1
    s = "".join(out)
    s = s.replace("ɹ", "r").replace("ᵻ", "ɪ").replace("ɐ", "ə").replace("ɾ", "t").replace("ʔ", "t").replace("ɫ", "l")
    return s

if __name__ == "__main__":
    main()
