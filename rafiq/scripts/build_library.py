"""Download the tafsirs and translations into library/tafsir/<id>/<sura>.json ({ayah: text}) and
library/tr/<id>/<sura>.json (copied into dist after the build) ({ayah: text}). Text is stored as published, without changes.

tafsirs: github.com/spa5k/tafsir_api (from QUL / Tarteel); translations: github.com/fawazahmed0/quran-api
usage: python3 -I scripts/build_library.py <download dir>
"""
import json, os, sys, subprocess, concurrent.futures as cf

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
dl = sys.argv[1]
TAFSIR = {  # id in the app: spa5k slug
    "muyassar": "ar-tafsir-muyassar", "mukhtasar": "ar-tafsir-al-mukhtasar", "saadi": "ar-tafsir-as-saadi",
    "ibnkathir": "ar-tafsir-ibn-kathir", "baghawi": "ar-tafsir-al-baghawi", "qurtubi": "ar-tafseer-al-qurtubi",
    "tabari": "ar-tafsir-al-tabari", "jalalayn": "ar-tafsir-al-jalalayn", "wasit": "ar-tafsir-al-wasit",
}
TR = {  # id in the app: fawazahmed0 edition
    "en-saheeh": "eng-ummmuhammad", "en-rowwad": "eng-rowwadtranslati", "fr": "fra-muhammadhamidul",
    "tr": "tur-diyanetisleri", "id": "ind-indonesianislam", "ur": "urd-muhammadjunagar", "de": "deu-frankbubenheima",
    "es": "spa-muhammadisagarc", "ru": "rus-elmirkuliev", "fa": "fas-islamhousecompe", "bn": "ben-abubakrzakaria",
    "ms": "msa-abdullahmuhamma",
}
Q = json.load(open(os.path.join(root, "public/quran.json"), encoding="utf-8"))
LEN = [s[1] for s in Q["suras"]]


def get(url, path):
    if not os.path.exists(path) or os.path.getsize(path) < 3:
        subprocess.run(["curl", "-sS", "-m", "120", "--retry", "5", "-o", path, url], check=True)
    return path


os.makedirs(dl, exist_ok=True)
jobs = []
with cf.ThreadPoolExecutor(16) as ex:
    for tid, slug in TAFSIR.items():
        for s in range(1, 115):
            jobs.append(ex.submit(get, f"https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/{slug}/{s}.json", f"{dl}/t-{tid}-{s}.json"))
    for tid, ed in TR.items():
        jobs.append(ex.submit(get, f"https://raw.githubusercontent.com/fawazahmed0/quran-api/1/editions/{ed}.json", f"{dl}/tr-{tid}.json"))
    for j in jobs:
        j.result()

for tid in TAFSIR:
    os.makedirs(f"{root}/library/tafsir/{tid}", exist_ok=True)
    have = 0
    for s in range(1, 115):
        items = json.load(open(f"{dl}/t-{tid}-{s}.json", encoding="utf-8"))
        out = {}
        first = {}  # a passage explained once covers several ayat: store it once, the others point to it ("=N")
        for it in sorted(items, key=lambda x: x["ayah"]):
            assert it["surah"] == s and 1 <= it["ayah"] <= LEN[s - 1], (tid, s, it.get("ayah"))
            t = it["text"].strip()
            if not t:
                continue
            if t in first:
                out[str(it["ayah"])] = "=" + str(first[t])
            else:
                first[t] = it["ayah"]
                out[str(it["ayah"])] = t
        have += len(out)
        json.dump(out, open(f"{root}/library/tafsir/{tid}/{s}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("tafsir", tid, have, "of 6236 ayat have their own entry")
for tid, ed in TR.items():
    d = json.load(open(f"{dl}/tr-{tid}.json", encoding="utf-8"))["quran"]
    assert len(d) == 6236, (tid, len(d))
    os.makedirs(f"{root}/library/tr/{tid}", exist_ok=True)
    by = {}
    for v in d:
        by.setdefault(v["chapter"], {})[str(v["verse"])] = v["text"].strip()
    for s in range(1, 115):
        assert len(by[s]) == LEN[s - 1], (tid, s)
        json.dump(by[s], open(f"{root}/library/tr/{tid}/{s}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("translation", tid, "ok")
