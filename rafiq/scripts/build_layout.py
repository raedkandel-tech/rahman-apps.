"""Build public/layout.json (Madinah mushaf, 1405H print, 15 lines a page) and copy its fonts.

Source: github.com/zonetecde/mushaf-layout (branch v2, mushaf/QPC1 + fonts/QPC1, fonts/Surahs.ttf),
taken from Quran.com (QPC V1 glyphs, King Fahd Complex).

Every word of the layout is checked against our verified text (public/quran.json): same pages,
same ayat and, letter for letter (without diacritics), the same words in the same order.
The script stops on any difference.

usage: python3 -I scripts/build_layout.py <download dir with pages/NNN.json and fonts/>
"""
import json, os, re, shutil, sys, unicodedata

src = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Q = json.load(open(os.path.join(root, "public/quran.json"), encoding="utf-8"))
suras, ayat = Q["suras"], Q["ayat"]


def skel(t):
    t = unicodedata.normalize("NFKD", t)
    t = "".join(c for c in t if ("\u0621" <= c <= "\u064A" or c == "\u0671") and c != "\u0640")
    for a, b in (("\u0671", "ا"), ("ى", "ي"), ("ة", "ه"), ("أ", "ا"), ("إ", "ا"), ("آ", "ا")):
        t = t.replace(a, b)
    return t


has_letters = lambda tok: bool(skel(tok))
pages = []
for p in range(1, 605):
    d = json.load(open(f"{src}/pages/{p:03d}.json", encoding="utf-8"))
    assert d["page"] == p
    used = {}  # ayah -> next word index
    out = []
    for L in d["lines"]:
        t = L["type"]
        if t == "surah-header":
            out.append(["h", int(L["surah"]) - 1])
        elif t == "basmala":
            out.append(["b"])
        elif t == "text":
            line = []
            for w in L["words"]:
                s, a, _ = map(int, w["location"].split(":"))
                g = suras[s - 1][3] + a - 1
                toks = [x for x in w["word"].split(" ") if has_letters(x)]
                num = [x for x in w["word"].split(" ") if re.fullmatch(r"[0-9٠-٩]+", x)]
                glyphs = w["qpcV1"].split(" ")
                if num:
                    assert int(num[0].translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))) == a, (p, w)
                our = ayat[g].split(" ")
                if toks:
                    # walk the letters: a layout word may join two of our words or be part of one
                    pos = used.get(g, 0)  # letters consumed in this ayah
                    ends, acc = [], 0
                    for x in our:
                        acc += len(skel(x))
                        ends.append(acc)
                    whole = skel("".join(our))
                    piece = skel("".join(toks))
                    if whole[pos : pos + len(piece)] != piece:
                        sys.exit(f"word mismatch page {p} {s}:{a} {w['word']}")
                    k0 = next(i for i, e in enumerate(ends) if e > pos)
                    k1 = next(i for i, e in enumerate(ends) if e >= pos + len(piece))
                    used[g] = pos + len(piece)
                    body = glyphs[:-1] if num else glyphs
                    assert body, (p, w)
                    line.append([" ".join(body), g, k0, k1])
                    if num:
                        line.append([glyphs[-1], g])
                else:
                    assert num and len(glyphs) == 1, (p, w)
                    line.append([glyphs[0], g])
            out.append(line)
        else:
            sys.exit(f"unknown line type {t}")
    lo = Q["pages"][p - 1]
    hi = Q["pages"][p] if p < 604 else len(ayat)
    if sorted(used) != list(range(lo, hi)):
        sys.exit(f"page {p}: ayat differ from quran.json")
    for g, n in used.items():
        if n != len(skel(ayat[g].replace(" ", ""))):
            sys.exit(f"page {p}: ayah {g} is not complete in the layout")
    marks = sum(1 for L in out if isinstance(L[0], list) for x in L if len(x) == 2)
    assert marks == hi - lo, (p, marks, hi - lo)
    pages.append(out)

json.dump({"v": 1, "src": "QPC V1 (Madinah 1405H) via zonetecde/mushaf-layout", "pages": pages},
          open(os.path.join(root, "public/layout.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

dst = os.path.join(root, "public/qpc")
os.makedirs(dst, exist_ok=True)
for p in range(1, 605):
    f = f"{src}/fonts/p{p:03d}.woff2"
    assert open(f, "rb").read(4) == b"wOF2", f
    shutil.copyfile(f, f"{dst}/p{p}.woff2")
shutil.copyfile(f"{src}/fonts/QPC1BSML.ttf", f"{dst}/bsml.ttf")
shutil.copyfile(f"{src}/fonts/Surahs.ttf", f"{dst}/surahs.ttf")
print("ok: 604 pages,", len(ayat), "ayat checked letter by letter")
