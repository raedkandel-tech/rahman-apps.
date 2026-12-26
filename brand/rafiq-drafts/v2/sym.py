"""Rafiq al-Hifz: symbol-first logos. Each symbol is drawn in a 1000x1000 box (y down);
the lockup puts the symbol beside the name set in El Messiri."""
import math
import os
import sys

sys.path.insert(0, "/tmp/claude-0/s/903063307364/scratchpad/logo")
from shape import shape  # noqa: E402

FONTS = "/tmp/claude-0/s/903063307364/scratchpad/logo/fonts/"
OUT = "/tmp/claude-0/s/903063307364/scratchpad/rl/sym"
os.makedirs(OUT, exist_ok=True)
GREEN, GREEN2, CREAM, GOLD, GOLD2 = "#184F38", "#226B4C", "#F7F4EC", "#D4AB45", "#E8C76A"


def arc(cx, cy, r, a0, a1):
    p0 = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
    p1 = (cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1)))
    large = 1 if abs(a1 - a0) > 180 else 0
    return f"M{p0[0]:.1f},{p0[1]:.1f} A{r},{r} 0 {large} 1 {p1[0]:.1f},{p1[1]:.1f}"


def bubble_book(bg, page, accent):
    """1: a speech bubble holding an open mushaf: reciting to a companion who listens"""
    s = [f'<path d="M180,140 H820 a110,110 0 0 1 110,110 V640 a110,110 0 0 1 -110,110 H560 L400,880 L420,750 H180 a110,110 0 0 1 -110,-110 V250 a110,110 0 0 1 110,-110 Z" fill="{bg}"/>']
    L = "M500,650 C410,595 300,580 175,598 L175,300 C300,280 410,300 500,362 Z"
    s.append(f'<path d="{L}" fill="{page}"/><path d="{L}" fill="{page}" transform="translate(1000,0) scale(-1,1)"/>')
    s.append(f'<path d="M150,632 C290,608 420,620 500,690 C580,620 710,608 850,632" stroke="{accent}" stroke-width="34" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    return "".join(s)


def heart_book(bg, page, accent):
    """2: an open mushaf whose two pages make a heart: memorized by heart"""
    s = [f'<rect x="40" y="40" width="920" height="920" rx="210" fill="{bg}"/>']
    L = "M490,800 C370,700 170,590 170,410 C170,290 260,215 355,215 C420,215 470,250 490,300 Z"
    s.append(f'<path d="{L}" fill="{page}"/><path d="{L}" fill="{page}" transform="translate(1000,0) scale(-1,1)"/>')
    for k in range(3):  # the lines of the page
        y = 400 + k * 85
        s.append(f'<path d="M{265 + k * 30},{y} C{330 + k * 20},{y - 20} {400},{y - 10} {450 - k * 10},{y + 20}" stroke="{bg}" stroke-opacity=".28" stroke-width="22" fill="none" stroke-linecap="round"/>')
        s.append(f'<path d="M{735 - k * 30},{y} C{670 - k * 20},{y - 20} {600},{y - 10} {550 + k * 10},{y + 20}" stroke="{bg}" stroke-opacity=".28" stroke-width="22" fill="none" stroke-linecap="round"/>')
    s.append(f'<circle cx="500" cy="200" r="46" fill="{accent}"/>')
    return "".join(s)


def rahl(bg, page, accent):
    """3: the rahl, the folding Quran stand, holding an open mushaf"""
    s = [f'<rect x="40" y="40" width="920" height="920" rx="210" fill="{bg}"/>']
    s.append(f'<path d="M300,520 L690,860 M700,520 L310,860" stroke="{accent}" stroke-width="78" stroke-linecap="round"/>')
    L = "M500,560 C420,505 310,490 190,505 L190,250 C310,232 420,250 500,310 Z"
    s.append(f'<path d="{L}" fill="{page}"/><path d="{L}" fill="{page}" transform="translate(1000,0) scale(-1,1)"/>')
    s.append(f'<path d="M160,535 C290,512 420,525 500,590 C580,525 710,512 840,535" stroke="{accent}" stroke-width="36" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    return "".join(s)


def text(txt, font, size, wght=None):
    r = shape(FONTS + font, txt, wght)
    s = size / r["upm"]
    return "".join(f'<path transform="translate({g["x"] * s:.2f},0) scale({s},{-s})" d="{g["d"]}"/>' for g in r["glyphs"]), r["width"] * s


def lockup(sym, bg, ink, sub):
    """symbol on the right (Arabic reads from the right), the name on its left"""
    W, H = 1800, 700
    a, aw = text("رفيق الحفظ", "ElMessiri.ttf", 210, 700)
    e, ew = text("RAFIQ AL-HIFZ", "ElMessiri.ttf", 64, 600)
    tx = 1110 - aw
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="{bg}"/>'
            f'<g transform="translate(1180,110) scale(.48)">{sym}</g>'
            f'<g fill="{ink}" transform="translate({tx:.1f},370)">{a}</g>'
            f'<g fill="{sub}" transform="translate({1110 - ew:.1f},470)">{e}</g></svg>')


def icon(sym):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">{sym}</svg>'


IDEAS = {
    "bubble": (lambda d: bubble_book(GREEN if not d else CREAM, CREAM if not d else GREEN, GOLD)),
    "heart": (lambda d: heart_book(GREEN if not d else CREAM, CREAM if not d else GREEN, GOLD2 if not d else GOLD)),
    "rahl": (lambda d: rahl(GREEN if not d else CREAM, CREAM if not d else GREEN, GOLD2 if not d else GOLD)),
}
for n, f in IDEAS.items():
    open(f"{OUT}/{n}-light.svg", "w").write(lockup(f(False), CREAM, GREEN, "#5d7d6e"))
    open(f"{OUT}/{n}-dark.svg", "w").write(lockup(f(True), GREEN, CREAM, "#b9cfc4"))
    open(f"{OUT}/{n}-icon.svg", "w").write(icon(f(False)))
print("ok")
