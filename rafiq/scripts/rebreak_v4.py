"""Re-break the lines of public/layout.json for the QPC V4 page fonts (1441H print).

The words and their order come from the 1421H layout (checked letter for letter by build_layout.py); the
1441H print, which the V4 fonts are drawn for, moves a word or two between neighbouring lines on many
pages. In that print every full line has the same width, so the breaks are found again from the glyph
widths of each word in its page font: the words of each block of lines (between sura titles) are split
into the same number of lines, as equal as possible (dynamic programming); the last line before a sura
title or the end of the Quran may be short. An ayah mark never starts a line. Where a page of the 1421H
print ends with a sura title and its words fill 15 lines in the V4 font, the 1441H print has moved the title
to the top of the next page (that page then has one text line less). The words of every page stay the same.

widths.json: per page, per line, the width (em) of every word and mark in its V4 font, measured in a
browser (scripts/measure_v4.cjs). The script reports pages whose lines are still unequal (> 2 %).

usage: python3 -I scripts/rebreak_v4.py <widths.json>
"""
import json, os, sys, statistics

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = os.path.join(root, "public/layout.json")
L = json.load(open(path, encoding="utf-8"))
W = json.load(open(sys.argv[1], encoding="utf-8"))
changed, rough = [], []
istext = lambda l: not l or isinstance(l[0], list)


def split(ws, marks, n, T, short_last):
    """split widths ws into n lines; returns the start index of each line"""
    m = len(ws)
    pre = [0.0]
    for w in ws:
        pre.append(pre[-1] + w)
    INF = float("inf")
    # D[k][i]: best cost of putting the first i tokens into k lines
    D = [[INF] * (m + 1) for _ in range(n + 1)]
    B = [[0] * (m + 1) for _ in range(n + 1)]
    D[0][0] = 0
    for k in range(1, n + 1):
        last = k == n
        for i in range(1, m + 1):
            if i < m and marks[i]:
                continue  # a line cannot start with an ayah mark
            for j in range(k - 1, i):
                if D[k - 1][j] == INF:
                    continue
                w = pre[i] - pre[j]
                d = (w - T) / T
                c = (max(0.0, d) if last and short_last else d) ** 2
                if D[k - 1][j] + c < D[k][i]:
                    D[k][i], B[k][i] = D[k - 1][j] + c, j
    starts, i = [], m
    for k in range(n, 0, -1):
        starts.append(B[k][i])
        i = B[k][i]
    return starts[::-1]


moved = []
for p in range(3, 604):
    lines, wid = L["pages"][p - 1], W[p - 1]
    nxt = L["pages"][p]
    if lines[-1][0] == "h" and nxt[0][0] != "h":
        n = sum(istext(l) for l in lines)
        tot = sum(sum(w) for w in wid if isinstance(w, list))
        if tot / 16.1 > n + 0.5:
            # the sura title goes to the next page: one more text line here, one less there
            last = len(lines) - 2
            L["pages"][p - 1] = lines[:-1] + [[]]
            W[p - 1] = wid[:-1] + [[]]
            k = 1 if nxt[0][0] == "b" else 0
            # the next page: title, basmala, and its words in one line less
            L["pages"][p] = [lines[-1]] + nxt[:k] + nxt[k:]
            W[p] = ["h"] + W[p][:k] + W[p][k:]
            # merge its last two text lines (the re-break below spreads the words again)
            pg, wd = L["pages"][p], W[p]
            pg[-2] = pg[-2] + pg[-1]
            wd[-2] = wd[-2] + wd[-1]
            del pg[-1], wd[-1]
            moved.append(p)
print(len(moved), "sura titles moved to the next page:", moved)

for p in range(3, 605):  # pages 1 and 2 have their own short centred lines
    lines, wid = L["pages"][p - 1], W[p - 1]
    full = [sum(wid[j]) for j, l in enumerate(lines) if istext(l) and j + 1 < len(lines) and lines[j + 1][:1] != ["h"]]
    T = statistics.median(full) if full else 16.1
    T = min(max(T, 15.8), 16.4)
    new = list(lines)
    j = 0
    while j < len(lines):
        if not istext(lines[j]):
            j += 1
            continue
        k = j
        while k < len(lines) and istext(lines[k]):
            k += 1
        toks = [t for l in lines[j:k] for t in l]
        ws = [w for l in wid[j:k] for w in l]
        marks = [len(t) == 2 for t in toks]
        short_last = k == len(lines) and p == 604 or (k < len(lines) and lines[k][:1] == ["h"]) or k == len(lines) and p >= 600
        st = split(ws, marks, k - j, T, short_last)
        st.append(len(toks))
        for a in range(k - j):
            new[j + a] = toks[st[a] : st[a + 1]]
        j = k
    if new != lines:
        changed.append(p)
        L["pages"][p - 1] = new
    # check: the full lines are now equal
    nw = []
    for j, l in enumerate(new):
        if istext(l) and j + 1 < len(new) and new[j + 1][:1] != ["h"]:
            toks = iter(t for t in [t for ll in lines for t in (ll if istext(ll) else [])])
    pos = {}
    flat_w = [w for l, wl in zip(lines, wid) if istext(l) for w in wl]
    i = 0
    for j, l in enumerate(new):
        if not istext(l):
            continue
        s = sum(flat_w[i : i + len(l)])
        i += len(l)
        if j + 1 < len(new) and new[j + 1][:1] != ["h"] and not (p == 604 and j == len(new) - 1):
            nw.append(s)
    if nw and max(abs(s - T) / T for s in nw) > 0.02:
        rough.append((p, [round(s, 2) for s in nw]))

json.dump(L, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(changed), "pages re-broken")
print(len(rough), "pages still unequal:")
for r in rough:
    print(" ", r)
