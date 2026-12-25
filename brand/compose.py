"""Al-Rahman Quran Academy logo: a mark (an eight-point star holding an open mushaf and recitation
waves) and a wordmark (الرحمن with the noon's dot turned into the same star). All text is turned
into paths, so the SVG files need no font."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from shape import shape  # noqa: E402

GREEN, GREEN2, GOLD, GOLD2, CREAM = "#0B4A37", "#137A5A", "#C9A24A", "#E6C77A", "#FFFDF6"
HERE = os.path.dirname(os.path.abspath(__file__))
F = lambda n: os.path.join(HERE, "fonts", n)


def star_pts(cx, cy, R, rot=0.0):
    """two squares at 45 degrees (the rub el hizb outline): 16 points"""
    r = R * math.cos(math.pi / 4) / math.cos(math.pi / 8)
    pts = []
    for i in range(16):
        a = rot + i * math.pi / 8 - math.pi / 2
        rad = R if i % 2 == 0 else r
        pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    return pts


def star(cx, cy, R, **attrs):
    p = " ".join(f"{x:.2f},{y:.2f}" for x, y in star_pts(cx, cy, R))
    a = " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in attrs.items())
    return f'<polygon points="{p}" {a}/>'


def mark(light=False):
    """the symbol in a 400x400 box"""
    bg = GREEN if not light else CREAM
    page = CREAM if not light else "#ffffff"
    s = []
    s.append('<defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1">'
             f'<stop offset="0" stop-color="{GOLD2}"/><stop offset="1" stop-color="{GOLD}"/></linearGradient>'
             '<linearGradient id="gr" x1="0" y1="0" x2="1" y2="1">'
             f'<stop offset="0" stop-color="{GREEN2}"/><stop offset="1" stop-color="{GREEN}"/></linearGradient></defs>')
    s.append(star(200, 200, 192, fill="url(#gd)"))
    s.append(star(200, 200, 176, fill="url(#gr)" if not light else bg))
    s.append(star(200, 200, 160, fill="none", stroke="url(#gd)", stroke_width=3, opacity=0.55))
    # the open mushaf
    left = "M200,292 C166,268 124,262 84,270 L84,186 C124,176 168,184 200,210 Z"
    s.append(f'<path d="{left}" fill="{page}"/>')
    s.append(f'<path d="{left}" fill="{page}" transform="translate(400,0) scale(-1,1)"/>')
    for k in range(3):  # lines of text on the pages
        y = 214 + k * 22
        s.append(f'<path d="M104,{y} C130,{y-6} 160,{y-2} 184,{y+12}" stroke="{GREEN}" stroke-opacity=".28" stroke-width="5" fill="none" stroke-linecap="round"/>')
        s.append(f'<path d="M296,{y} C270,{y-6} 240,{y-2} 216,{y+12}" stroke="{GREEN}" stroke-opacity=".28" stroke-width="5" fill="none" stroke-linecap="round"/>')
    s.append(f'<path d="M74,282 C122,270 166,276 200,304 C234,276 278,270 326,282" stroke="url(#gd)" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    # recitation rising from the book: the "online" voice
    for r, w in ((30, 10), (56, 10), (82, 10)):
        a0, a1 = math.radians(-125), math.radians(-55)
        x0, y0 = 200 + r * math.cos(a0), 186 + r * math.sin(a0)
        x1, y1 = 200 + r * math.cos(a1), 186 + r * math.sin(a1)
        s.append(f'<path d="M{x0:.1f},{y0:.1f} A{r},{r} 0 0 1 {x1:.1f},{y1:.1f}" stroke="url(#gd)" stroke-width="{w}" fill="none" stroke-linecap="round"/>')
    return "".join(s)


def word(text, font, wght, size, color, star_on_noon=False):
    """a shaped line as paths; returns (svg, width, top, bottom) in px, baseline at y=0"""
    r = shape(F(font), text, wght)
    k = size / r["upm"]
    parts, top, bot = [], 0, 0
    for g in r["glyphs"]:
        if g["bounds"]:
            top = min(top, -g["bounds"][3] * k)
            bot = max(bot, -g["bounds"][1] * k)
        parts.append(f'<path transform="translate({g["x"]*k:.2f},{-g["y"]*k:.2f}) scale({k:.5f},{-k:.5f})" d="{g["d"]}"/>')
    svg = f'<g fill="{color}">{"".join(parts)}</g>'
    if star_on_noon:  # the dotless final noon is the first glyph (rightmost is drawn last in LTR order)
        g = r["glyphs"][0]
        b = g["bounds"]
        cx = (g["x"] + (b[0] + b[2]) / 2 + 30) * k
        cy = -(b[3] + 150) * k
        svg += star(cx, cy, 100 * k, fill="url(#gd)")
        top = min(top, cy - 100 * k)
    return svg, r["width"] * k, top, bot


def doc(w, h, body, bg=None):
    rect = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    defs = ('<defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{GOLD2}"/><stop offset="1" stop-color="{GOLD}"/></linearGradient></defs>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">{defs}{rect}{body}</svg>'


def build(dark=False):
    ink = CREAM if dark else GREEN
    sub_ink = GOLD2 if dark else GOLD
    bg = GREEN if dark else None
    W, w_top, w_bot = None, None, None
    name, nw, nt, nb = word("الرحمں", "Cairo.ttf", 800, 230, ink, star_on_noon=True)
    sub, sw, st, sb = word("أكاديمية قرآنية أونلاين", "Cairo.ttf", 700, 64, ink)
    en, ew, et, eb = word("AL-RAHMAN QURAN ACADEMY", "Cairo.ttf", 600, 34, sub_ink)
    out = {}

    # 1) stacked: the mark above the name
    W = 900
    y_mark = 40
    y_name = y_mark + 400 + 40 - nt
    y_sub = y_name + nb + 30 - st
    y_rule = y_sub + sb + 26
    y_en = y_rule + 26 - et
    H = y_en + eb + 50
    body = (f'<g transform="translate({(W-400)/2},{y_mark})">{mark()}</g>'
            f'<g transform="translate({(W-nw)/2},{y_name})">{name}</g>'
            f'<g transform="translate({(W-sw)/2},{y_sub})">{sub}</g>'
            f'<path d="M{W/2-200},{y_rule} H{W/2-30} M{W/2+30},{y_rule} H{W/2+200}" stroke="{sub_ink}" stroke-width="3" stroke-linecap="round"/>'
            + star(W / 2, y_rule, 12, fill=sub_ink) +
            f'<g transform="translate({(W-ew)/2},{y_en})">{en}</g>')
    out["stacked"] = doc(W, H, body, bg)

    # 2) horizontal: the mark on the right (Arabic reads from the right), the words on its left
    gap = 50
    text_w = max(nw, sw)
    W = 60 + text_w + gap + 300 + 60
    H = 420
    m = f'<g transform="translate({W-60-300},{60}) scale(.75)">{mark()}</g>'
    y_name = 50 + 150 - (nt + nb) / 2 - nt * 0 + 0
    y_name = 60 - nt
    y_sub = y_name + nb + 22 - st
    H = y_sub + sb + 60
    off = (H - 420) / 2
    m = f'<g transform="translate({W-60-300},{60 + off}) scale(.75)">{mark()}</g>'
    body = (m + f'<g transform="translate({60 + text_w - nw},{y_name})">{name}</g>'
            f'<g transform="translate({60 + text_w - sw},{y_sub})">{sub}</g>')
    out["horizontal"] = doc(W, H, body, bg)

    # 3) the mark alone (profile picture, app icon)
    out["mark"] = doc(400, 400, mark())
    return out


if __name__ == "__main__":
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    for dark in (False, True):
        for k, svg in build(dark).items():
            if dark and k == "mark":
                continue
            open(os.path.join(HERE, "out", f"rahman-logo-{k}{'-dark' if dark else ''}.svg"), "w").write(svg)
    print("ok")
