"""Draw the 114 sura names of public/qpc/surahs.ttf ("Surah Name V4", Ahmed Alaa Elgharib) as SVG paths,
so every browser shows them the same (Safari does not apply the font's "001" -> name ligature in Arabic text).
writes public/qpc/sura-names.json: [[viewBox, path], ...] for suras 1..114
"""
import json, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
f = TTFont(os.path.join(root, "public/qpc/surahs.ttf"))
cmap = f.getBestCmap()
gs = f.getGlyphSet()
ligs = {}
for lookup in f["GSUB"].table.LookupList.Lookup:
    for st in lookup.SubTable:
        if lookup.LookupType == 7:
            st = st.ExtSubTable
        for first, seqs in getattr(st, "ligatures", {}).items():
            for L in seqs:
                ligs[(first, *L.Component)] = L.LigGlyph
out = []
for s in range(1, 115):
    key = tuple(cmap[ord(c)] for c in f"{s:03d}")
    g = ligs[key]
    bp = BoundsPen(gs)
    gs[g].draw(bp)
    x0, y0, x1, y1 = bp.bounds
    pen = SVGPathPen(gs, ntos=lambda v: str(round(v)))
    gs[g].draw(pen)
    # font units are y-up: flip with the viewBox below (transform in the component)
    out.append([f"{round(x0)} {round(-y1)} {round(x1 - x0)} {round(y1 - y0)}", pen.getCommands()])
json.dump(out, open(os.path.join(root, "public/qpc/sura-names.json"), "w"), separators=(",", ":"))
print("ok", len(out))
