"""Rafiq al-Hifz wordmark: «رفيق» in Kufam Black, one letter carrying the app's sign
(1 microphone in the faa's loop, 2 an open mushaf for the qaf's dots, 3 sound waves for the qaf's dots).
Every letter is a path, so the SVGs need no font."""
import math
import os
import re
import sys

sys.path.insert(0, "/tmp/claude-0/s/903063307364/scratchpad/logo")
from shape import shape  # noqa: E402

FONTS = "/tmp/claude-0/s/903063307364/scratchpad/logo/fonts/"
OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
os.makedirs(OUT, exist_ok=True)
GREEN, CREAM, GOLD, GOLD2 = "#184F38", "#F7F4EC", "#D4AB45", "#E8C76A"

W = shape(FONTS + "Kufam.ttf", "رفيق", 900)


def subpaths(d):
    return [s.strip() + "Z" for s in d.split("Z") if s.strip()]


def bbox(p):
    n = list(map(float, re.findall(r"-?\d+\.?\d*", p)))
    return min(n[0::2]), min(n[1::2]), max(n[0::2]), max(n[1::2])


def shift(p, dx):
    """move a path's x by dx (commands are absolute M L Q C with x,y pairs)"""
    out, k = [], 0
    for tok in re.findall(r"[A-Za-z]|-?\d+\.?\d*", p):
        if tok.isalpha():
            out.append(tok)
            k = 0
        else:
            v = float(tok)
            out.append(f"{v + dx:g}" if k % 2 == 0 else tok)
            k += 1
    return " ".join(out)


# the letters as subpaths in word coordinates (font units, y up), written with M L Q C Z only
from fontTools.pens.recordingPen import DecomposingRecordingPen  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402
_tt = TTFont(FONTS + "Kufam.ttf")
_gs = _tt.getGlyphSet(location={"wght": 900})


def contours(name, dx):
    pen = DecomposingRecordingPen(_gs)
    _gs[name].draw(pen)
    out, cur = [], []
    f = lambda pt: f"{pt[0] + dx:g} {pt[1]:g}"
    for op, args in pen.value:
        if op == "moveTo":
            cur = [f"M{f(args[0])}"]
            start = args[0]
        elif op == "lineTo":
            cur.append(f"L{f(args[0])}")
        elif op == "qCurveTo":
            pts = list(args)
            if pts[-1] is None:  # a contour of off-curve points only: it closes on its start
                pts[-1] = start
            # implied on-curve points between off-curve ones
            for k in range(len(pts) - 1):
                p0 = pts[k]
                if k < len(pts) - 2:
                    nx = ((pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2)
                    cur.append(f"Q{f(p0)} {f(nx)}")
                else:
                    cur.append(f"Q{f(p0)} {f(pts[-1])}")
        elif op == "curveTo":
            cur.append("C" + " ".join(f(p) for p in args))
        elif op in ("closePath", "endPath"):
            out.append(" ".join(cur) + " Z")
    return out


G = {g["name"]: contours(g["name"], g["x"]) for g in W["glyphs"]}
QAF, YA, FAA, RA = G["uniFED6"], G["uniFEF4"], G["uniFED3"], G["uni0631"]
qaf_body, qaf_dots = QAF[0], QAF[1:]
faa_body, faa_hole, faa_dot = FAA
QD = [bbox(p) for p in qaf_dots]
qx = (min(b[0] for b in QD) + max(b[2] for b in QD)) / 2  # centre of the qaf's dots
qy = (min(b[1] for b in QD) + max(b[3] for b in QD)) / 2
hx0, hy0, hx1, hy1 = bbox(faa_hole)
hx1 = hx0 + 125  # the open part of the loop (the font's counter also holds a sliver under the stroke)
hcx = (hx0 + hx1) / 2


def word(idea, ink, accent, holefill):
    """the word as SVG elements in font units (y up)"""
    keep = [qaf_body, *YA, faa_body, faa_hole, faa_dot, *RA]
    if idea == 1:
        keep += qaf_dots
    els = []
    if idea == 1:
        # the faa's loop: a microphone head. Gold and the grille sit behind the letter and show through its loop
        els.append(f'<rect x="{hx0}" y="{hy0 + 40}" width="{hx1 - hx0}" height="{hy1 - hy0 - 40}" fill="{accent}"/>')
        for k in range(3):
            y = 205 + 62 * k
            els.append(f'<rect x="{hx0}" y="{y - 13}" width="{hx1 - hx0}" height="26" fill="{holefill}"/>')
    els.append(f'<path d="{" ".join(keep)}" fill="{ink}" fill-rule="nonzero"/>')
    if idea == 1:
        sw = 52
        els.append(f'<path d="M{hx0 - 70},-60 C{hx0 - 70},-230 {hx1 + 70},-230 {hx1 + 70},-60" stroke="{accent}" stroke-width="{sw}" fill="none" stroke-linecap="round"/>')
        els.append(f'<path d="M{hcx},-190 L{hcx},-300 M{hcx - 95},-300 L{hcx + 95},-300" stroke="{accent}" stroke-width="{sw}" fill="none" stroke-linecap="round"/>')
    elif idea == 2:
        # the qaf's dots: an open mushaf
        cx, by = qx, qy - 95
        w, h = 215, 150
        left = f"M{cx},{by} C{cx - 60},{by + 30} {cx - 140},{by + 30} {cx - w},{by + 10} L{cx - w},{by + h} C{cx - 140},{by + h + 22} {cx - 60},{by + h + 15} {cx},{by + h - 10} Z"
        els.append(f'<path d="{left}" fill="{accent}"/>')
        els.append(f'<path d="{left}" fill="{accent}" transform="translate({2 * cx},0) scale(-1,1)"/>')
        els.append(f'<path d="M{cx - w - 25},{by - 30} C{cx - 140},{by - 5} {cx - 60},{by - 10} {cx},{by - 45} C{cx + 60},{by - 10} {cx + 140},{by - 5} {cx + w + 25},{by - 30}" stroke="{accent}" stroke-width="34" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    else:
        # the qaf's dots: the voice, a point and two waves
        cx, cy = qx, qy - 110
        els.append(f'<circle cx="{cx}" cy="{cy + 30}" r="52" fill="{accent}"/>')
        for r in (150, 250):
            a = math.radians(48)
            x0, y0 = cx - r * math.sin(a), cy + r * math.cos(a)
            x1, y1 = cx + r * math.sin(a), cy + r * math.cos(a)
            els.append(f'<path d="M{x0:.1f},{y0:.1f} A{r},{r} 0 0 0 {x1:.1f},{y1:.1f}" stroke="{accent}" stroke-width="54" fill="none" stroke-linecap="round"/>')
    return "".join(els)


def text_paths(txt, font, size, wght=None):
    r = shape(FONTS + font, txt, wght)
    s = size / r["upm"]
    return "".join(f'<path transform="translate({g["x"] * s:.2f},0) scale({s},{-s})" d="{g["d"]}"/>' for g in r["glyphs"]), r["width"] * s


X0, X1, Y0, Y1 = -110, 2330, -330, 900  # the word's box (font units, with the symbols)


def logo(idea, bg, ink, accent, holefill, sub=True):
    """a full logo: word, line and names; 1600 x 1000"""
    Wd, Ht = 1600, 1000 if sub else 760
    s = 1180 / (X1 - X0)
    wx = (Wd - (X1 - X0) * s) / 2 - X0 * s
    wy = 120 + Y1 * s
    parts = [f'<rect width="{Wd}" height="{Ht}" fill="{bg}"/>',
             f'<g transform="translate({wx:.1f},{wy:.1f}) scale({s:.4f},{-s:.4f})">{word(idea, ink, accent, holefill)}</g>']
    if sub:
        a, aw = text_paths("لحفظ القرآن الكريم وتسميعه", "Cairo.ttf", 74, 700)
        e, ew = text_paths("RAFIQ AL-HIFZ", "Kufam.ttf", 50, 600)
        y = wy + (-Y0) * s + 120
        parts.append(f'<g fill="{ink}" transform="translate({(Wd - aw) / 2:.1f},{y:.1f})">{a}</g>')
        parts.append(f'<rect x="{Wd / 2 - 160}" y="{y + 42}" width="320" height="8" rx="4" fill="{accent}"/>')
        parts.append(f'<g fill="{ink}" fill-opacity=".75" transform="translate({(Wd - ew) / 2:.1f},{y + 120:.1f})">{e}</g>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wd} {Ht}" width="{Wd}" height="{Ht}">{"".join(parts)}</svg>'


def icon(idea, bg, ink, accent, holefill):
    S = 1024
    s = 860 / (X1 - X0)
    wx = (S - (X1 - X0) * s) / 2 - X0 * s
    wy = S / 2 + ((Y1 + Y0) / 2) * s
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
            f'<rect width="{S}" height="{S}" rx="230" fill="{bg}"/>'
            f'<g transform="translate({wx:.1f},{wy:.1f}) scale({s:.4f},{-s:.4f})">{word(idea, ink, accent, holefill)}</g></svg>')


NAMES = {1: "mic", 2: "mushaf", 3: "wave"}
for idea in (1, 2, 3):
    n = NAMES[idea]
    open(f"{OUT}/rafiq-{n}-light.svg", "w").write(logo(idea, CREAM, GREEN, GOLD, GREEN))
    open(f"{OUT}/rafiq-{n}-dark.svg", "w").write(logo(idea, GREEN, CREAM, GOLD2, GREEN))
    open(f"{OUT}/rafiq-{n}-icon.svg", "w").write(icon(idea, GREEN, CREAM, GOLD2, GREEN))
print("ok")
