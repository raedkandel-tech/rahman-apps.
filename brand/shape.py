"""Shape Arabic text with HarfBuzz and print each glyph as an SVG path (font units, y up),
with its advance and bounding box, so a logo can be composed glyph by glyph."""
import json
import sys

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont


def shape(font_path, text, wght=None):
    data = open(font_path, "rb").read()
    face = hb.Face(data)
    font = hb.Font(face)
    tt = TTFont(font_path)
    loc = {}
    if wght and "fvar" in tt:
        font.set_variations({"wght": wght})
        loc = {"wght": wght}
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, {})
    gs = tt.getGlyphSet(location=loc) if loc else tt.getGlyphSet()
    order = tt.getGlyphOrder()
    out, x = [], 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = order[info.codepoint]
        pen = SVGPathPen(gs)
        gs[name].draw(pen)
        bp = BoundsPen(gs)
        gs[name].draw(bp)
        out.append({"name": name, "cluster": info.cluster, "x": x + pos.x_offset, "y": pos.y_offset,
                    "adv": pos.x_advance, "d": pen.getCommands(), "bounds": bp.bounds})
        x += pos.x_advance
    return {"glyphs": out, "width": x, "upm": tt["head"].unitsPerEm,
            "asc": tt["hhea"].ascent, "desc": tt["hhea"].descent}


if __name__ == "__main__":
    r = shape(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else None)
    json.dump(r, open(sys.argv[4] if len(sys.argv) > 4 else "/dev/stdout", "w"))
