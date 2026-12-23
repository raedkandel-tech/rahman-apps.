"""Build public/layout.json (Madinah mushaf, 1421H print as used by Quran.com/Tarteel, 15 lines a page)
and copy its fonts (QPC V4: the colours of the tajweed and a plain black or white text are palettes of the same font).

Source: github.com/zonetecde/mushaf-layout (branch v2, mushaf/QPC2 + fonts/QPC2, fonts/Surahs.ttf),
taken from Quran.com (QPC V2 glyphs, King Fahd Complex). The tajweed fonts (QPC V4, 1441H, same glyph
codes, colours inside the font) come from QUL (qul.tarteel.ai) and are copied unchanged from <v4 dir>.

Every word of the layout is checked against our verified text (public/quran.json): letter for letter
(without diacritics), the same words in the same order, every ayah complete on one page. The page
starts of this print are written to quran.json ("pages"). The script stops on any difference.

usage: python3 -I scripts/build_layout.py <download dir with pages/NNN.json and fonts/> <v4 dir with pN.woff2>
"""
import json, os, re, shutil, sys, unicodedata

src = sys.argv[1]
v4 = sys.argv[2]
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
starts = []
hi_prev = 0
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
            out.append(["b", L["qpcV2"]])
        elif t == "text":
            line = []
            for w in L["words"]:
                s, a, _ = map(int, w["location"].split(":"))
                g = suras[s - 1][3] + a - 1
                toks = [x for x in w["word"].split(" ") if has_letters(x)]
                num = [x for x in w["word"].split(" ") if re.fullmatch(r"[0-9٠-٩]+", x)]
                glyphs = [x for x in w["qpcV2"].split(" ") if x]  # the word's glyphs, then the ayah number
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
                    line.append(["".join(body), g, k0, k1])
                    if num:
                        line.append([glyphs[-1], g])
                else:
                    assert num and len(glyphs) == 1, (p, w)
                    line.append([glyphs[0], g])
            out.append(line)
        else:
            sys.exit(f"unknown line type {t}")
    lo = min(used)
    hi = max(used) + 1
    if sorted(used) != list(range(lo, hi)) or lo != hi_prev:
        sys.exit(f"page {p}: ayat not contiguous")
    starts.append(lo)
    hi_prev = hi
    for g, n in used.items():
        if n != len(skel(ayat[g].replace(" ", ""))):
            sys.exit(f"page {p}: ayah {g} is not complete in the layout")
    marks = sum(1 for L in out if isinstance(L[0], list) for x in L if len(x) == 2)
    assert marks == hi - lo, (p, marks, hi - lo)
    pages.append(out)

assert hi_prev == len(ayat)
changed = [p + 1 for p in range(604) if starts[p] != Q["pages"][p]]
print("pages whose first ayah differs from the previous page data:", len(changed))
Q["pages"] = starts
json.dump(Q, open(os.path.join(root, "public/quran.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump({"v": 2, "src": "QPC V2 (Madinah 1421H) via zonetecde/mushaf-layout", "pages": pages},
          open(os.path.join(root, "public/layout.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

dst = os.path.join(root, "public/qpc")
os.makedirs(dst, exist_ok=True)
for p in range(1, 605):
    # one font a page: QPC V4 (same glyph codes as V2) with its own palettes: tajweed, dark, black, white
    f = f"{v4}/p{p}.woff2"
    assert open(f, "rb").read(4) == b"wOF2", f
    shutil.copyfile(f, f"{dst}/p{p}.woff2")
shutil.copyfile(f"{src}/fonts/QPC2BSML.ttf", f"{dst}/bsml.ttf")
shutil.copyfile(f"{src}/fonts/Surahs.ttf", f"{dst}/surahs.ttf")
print("ok: 604 pages,", len(ayat), "ayat checked letter by letter")
