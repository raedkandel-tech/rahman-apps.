"""Al-Rahman Quran Academy: the rich emblem (dome arch, crescent finial, online badge, the name in
naskh with gold marks, recitation bars, open mushaf, academy name). Vector, text as paths."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shape import shape  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
F = lambda n: os.path.join(HERE, "fonts", n)

DEFS = """<defs>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#F6E3A1"/><stop offset=".35" stop-color="#D9B15A"/>
 <stop offset=".55" stop-color="#F3D88A"/><stop offset="1" stop-color="#A47A26"/></linearGradient>
<linearGradient id="goldH" x1="0" y1="0" x2="1" y2="0">
 <stop offset="0" stop-color="#A47A26"/><stop offset=".5" stop-color="#F6E3A1"/><stop offset="1" stop-color="#A47A26"/></linearGradient>
<linearGradient id="green" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#1E9A6E"/><stop offset=".55" stop-color="#0F6A4B"/><stop offset="1" stop-color="#08402F"/></linearGradient>
<linearGradient id="ink" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#0F5C43"/><stop offset="1" stop-color="#062E22"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".55" r=".6">
 <stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F4EEDD"/></radialGradient>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#06281d" flood-opacity=".28"/></filter>
<filter id="sh2" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#06281d" flood-opacity=".35"/></filter>
<pattern id="girih" width="80" height="80" patternUnits="userSpaceOnUse">{star}</pattern>
</defs>"""


def star_pts(cx, cy, R, rot=0.0):
    r = R * math.cos(math.pi / 4) / math.cos(math.pi / 8)
    return [(cx + (R if i % 2 == 0 else r) * math.cos(rot + i * math.pi / 8 - math.pi / 2),
             cy + (R if i % 2 == 0 else r) * math.sin(rot + i * math.pi / 8 - math.pi / 2)) for i in range(16)]


def star(cx, cy, R, attrs):
    return f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in star_pts(cx, cy, R))}" {attrs}/>'


def text(t, font, size, fill, wght=None, mark_fill=None):
    r = shape(F(font), t, wght)
    k = size / r["upm"]
    # sit each mark just above its letter (the shaper leaves Amiri's marks floating high)
    bases = [g for g in r["glyphs"] if g["adv"] and g["bounds"]]
    stack = {}
    for g in r["glyphs"]:
        if g["adv"] or not g["bounds"]:
            continue
        mx = g["x"] + (g["bounds"][0] + g["bounds"][2]) / 2
        base = min(bases, key=lambda b: 0 if b["x"] + b["bounds"][0] <= mx <= b["x"] + b["bounds"][2] else min(abs(mx - b["x"] - b["bounds"][0]), abs(mx - b["x"] - b["bounds"][2])) + 1)
        floor = stack.get(id(base), base["bounds"][3] + base["y"] + 70)
        g["y"] = floor - g["bounds"][1]
        stack[id(base)] = floor + (g["bounds"][3] - g["bounds"][1]) + 40
    top, bot, parts = 0, 0, []
    for g in r["glyphs"]:
        if g["bounds"]:
            top, bot = min(top, -g["bounds"][3] * k), max(bot, -g["bounds"][1] * k)
        f = mark_fill if (mark_fill and g["adv"] == 0) else fill
        parts.append(f'<path fill="{f}" transform="translate({g["x"]*k:.2f},{-g["y"]*k:.2f}) scale({k:.5f},{-k:.5f})" d="{g["d"]}"/>')
    return "".join(parts), r["width"] * k, top, bot


def centered(svg, w, cx, baseline, extra=""):
    return f'<g transform="translate({cx - w/2:.1f},{baseline:.1f})" {extra}>{svg}</g>'


def emblem(with_title=True, dark=False):
    W = 1000
    H = 1090 if with_title else 900
    s = [DEFS.replace("{star}", star(40, 40, 30, 'fill="none" stroke="#0F6A4B" stroke-width="1.5"'))]
    if dark:
        s.append(f'<rect width="{W}" height="{H}" fill="#08402F"/>')
    arch = "M190,790 L190,470 C190,330 330,240 500,196 C670,240 810,330 810,470 L810,790"
    # the dome: soft cream inside, a faint geometric pattern, a gold-edged green band
    s.append(f'<path d="{arch} Z" fill="url(#glow)"/>')
    s.append(f'<path d="{arch} Z" fill="url(#girih)" opacity=".10"/>')
    s.append(f'<path d="{arch}" fill="none" stroke="url(#gold)" stroke-width="62" stroke-linecap="round" filter="url(#sh)"/>')
    s.append(f'<path d="{arch}" fill="none" stroke="url(#green)" stroke-width="46" stroke-linecap="round"/>')
    s.append(f'<path d="{arch}" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="10" stroke-linecap="round" transform="translate(-6,-4)"/>')
    # the finial and the crescent
    s.append('<g filter="url(#sh2)">'
             '<path d="M462,196 Q500,150 538,196 Z" fill="url(#green)" stroke="url(#gold)" stroke-width="4"/>'
             '<circle cx="500" cy="142" r="20" fill="url(#green)" stroke="url(#gold)" stroke-width="4"/>'
             '<rect x="488" y="114" width="24" height="8" rx="3" fill="url(#gold)"/>'
             '<circle cx="500" cy="98" r="15" fill="url(#green)" stroke="url(#gold)" stroke-width="4"/>'
             '<path d="M548,30 A52,52 0 1 0 548,84 A40,40 0 1 1 548,30 Z" transform="translate(-14,-8) rotate(-25 500 55)" fill="url(#green)" stroke="url(#gold)" stroke-width="4"/>'
             '</g>')
    # the "online" badge
    s.append(f'<g filter="url(#sh2)">{star(500, 300, 70, "fill=\"url(#gold)\"")}{star(500, 300, 59, "fill=\"none\" stroke=\"#8a641c\" stroke-width=\"2\" opacity=\".6\"")}</g>')
    t, w, _, _ = text("أونلاين", "Cairo.ttf", 40, "#FFFDF6", 800)
    s.append(centered(t, w, 500, 313, 'filter="url(#sh2)"'))
    # recitation bars on both sides (sound, and the earpieces of a headset)
    for side in (-1, 1):
        for i, (h, wdt) in enumerate(((250, 52), (190, 44), (130, 36))):
            x = 500 + side * (262 - i * 0 + i * 62) - wdt / 2
            y = 600 - h / 2
            s.append(f'<rect x="{x:.0f}" y="{y:.0f}" width="{wdt}" height="{h}" rx="{wdt/2}" fill="url(#gold)" filter="url(#sh2)"/>')
            s.append(f'<rect x="{x+5:.0f}" y="{y+5:.0f}" width="{wdt-10}" height="{h-10}" rx="{(wdt-10)/2}" fill="url(#green)"/>')
            s.append(f'<rect x="{x+11:.0f}" y="{y+16:.0f}" width="6" height="{h*0.45:.0f}" rx="3" fill="#fff" opacity=".22"/>')
    # the name, naskh, with its marks in gold
    t, w, top, bot = text("الرحمن", "Amiri-Bold.ttf", 210, "url(#ink)")
    s.append(centered(t, w, 500, 625, 'filter="url(#sh2)"'))
    # the open mushaf
    book = []
    for sx in (1, -1):
        tr = f'transform="translate(1000,0) scale(-1,1)"' if sx == -1 else ""
        book.append(f'<path {tr} d="M500,846 C420,790 280,768 118,782 L96,826 C262,812 420,836 500,884 Z" fill="url(#green)"/>')
        book.append(f'<path {tr} d="M500,836 C424,770 300,736 140,742 L126,782 C284,772 424,796 500,846 Z" fill="url(#gold)"/>')
        for k in range(3):
            o = 12 + k * 11
            book.append(f'<path {tr} d="M500,{846-o*0.2:.0f} C430,{790-o*0.6:.0f} 300,{768-o*0.6:.0f} {150+k*6},{780-o*0.55:.0f}" fill="none" stroke="#8a641c" stroke-opacity=".35" stroke-width="2"/>')
    book.append('<path d="M500,826 L512,852 L500,884 L488,852 Z" fill="url(#gold)" stroke="#8a641c" stroke-width="2"/>')
    s.append(f'<g filter="url(#sh)">{"".join(book)}</g>')
    if with_title:
        t, w, _, _ = text("أكاديمية الرحمن القرآنية", "Amiri-Bold.ttf", 96, "#FFFDF6" if dark else "url(#ink)")
        s.append(centered(t, w, 500, 1000))
        y = 1048
        s.append(f'<path d="M170,{y} H440 M560,{y} H830" stroke="url(#goldH)" stroke-width="4" stroke-linecap="round"/>')
        s.append(star(500, y, 16, 'fill="url(#gold)"'))
        s.append(f'<circle cx="455" cy="{y}" r="5" fill="#C9A24A"/><circle cx="545" cy="{y}" r="5" fill="#C9A24A"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{"".join(s)}</svg>'


if __name__ == "__main__":
    out = os.path.join(HERE, "out2")
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "rahman-emblem.svg"), "w").write(emblem(True))
    open(os.path.join(out, "rahman-emblem-dark.svg"), "w").write(emblem(True, True))
    open(os.path.join(out, "rahman-emblem-icon.svg"), "w").write(emblem(False))
    print("ok")
