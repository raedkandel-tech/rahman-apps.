"""Builds public/quran.json from verified sources (run with python3 -I scripts/build_quran.py <datadir>).

Sources (see README):
  - quran-json 3.1.2 (npm): Uthmani Hafs text of the King Fahd Complex as published by QuranEnc  -> displayed text
  - fawazahmed0/quran-api: ara-quranuthmanihaf (King Fahd Complex v13)                         -> cross-check of every letter
  - fawazahmed0/quran-api: ara-quransimple (Tanzil simple, imla'i spelling)                     -> extra matching keys
  - fawazahmed0/quran-api info.json + @kmaslesa/holy-quran-word-by-word-min (quran.com pages)    -> pages / juz, cross-checked
The script stops if any check fails. The Quran text itself is never edited, except the whitespace
fix SLIP below and swapping three code points the font needs (open tanween), see DISPLAY_MAP.
"""
import json, sys, unicodedata, re, os

d = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'public', 'quran.json')
q = json.load(open(os.path.join(d, 'qj/package/dist/quran.json'), encoding='utf-8'))
A = {(s['id'], v['id']): v['text'] for s in q for v in s['verses']}
B = {(x['chapter'], x['verse']): x['text'] for x in json.load(open(os.path.join(d, 'ara-quranuthmanihaf.json'), encoding='utf-8'))['quran']}
S = {(x['chapter'], x['verse']): x['text'] for x in json.load(open(os.path.join(d, 'ara-quransimple.json'), encoding='utf-8'))['quran']}
info = json.load(open(os.path.join(d, 'info.json'), encoding='utf-8'))
km = json.load(open(os.path.join(d, 'km/package/data.json'), encoding='utf-8'))

assert len(q) == 114 and len(A) == 6236 and len(B) == 6236 and len(S) == 6236

def skeleton(t):
    t = unicodedata.normalize('NFKD', t)
    return ''.join(c for c in t if unicodedata.category(c) == 'Lo')

bad = [k for k in A if skeleton(A[k]) != skeleton(B[k])]
assert not bad, ('letters differ', bad[:5])

# whitespace-only fixes (letters unchanged, checked below)
# A space before a combining mark is a typing slip in the source (2:72): glue it to the previous word.
SLIP = re.compile(r' (?=[\u064B-\u065F\u0670\u06D6-\u06ED])')
DISPLAY_MAP = {0x657: 0x8F0, 0x65E: 0x8F1, 0x656: 0x8F2}  # KFGQPC font code points -> Unicode open tanween

keys_sorted = sorted(A)
pages_ref = {(c['chapter'], v['verse']): (v['page'], v['juz']) for c in info['chapters'] for v in c['verses']}
kp = {}
for pg in km:
    for line in pg['ayahs']:
        for w in line['words']:
            kp.setdefault(tuple(map(int, w['ayahKey'].split(':'))), pg['page'])
assert all(kp[k] == pages_ref[k][0] for k in A), 'page mismatch'

def norm(t, dag=True):
    """Matching key. Must stay in step with normWord() in src/match.ts (except the dagger-alef rule)."""
    t = unicodedata.normalize('NFC', t)
    if dag:
        t = re.sub('[ىي]\u0670', 'ي', t)
        t = t.replace('\u0670', 'ا')
    t = re.sub('[ٱأإآ]', 'ا', t)
    t = t.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')
    t = ''.join(c for c in t if unicodedata.category(c) == 'Lo' and c not in 'ـ')
    t = re.sub(r'(.)\1+', r'\1', t)
    return t

def lev(a, b):
    p = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        c = [i]
        for j, cb in enumerate(b, 1):
            c.append(min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (ca != cb)))
        p = c
    return p[-1]

def sim(a, b):
    return 1 - lev(a, b) / max(len(a), len(b), 1)

ayat, keys, sura_of = [], [], []
aligned_ok = 0
for k in keys_sorted:
    t = A[k].replace('\u2009', ' ')
    if SLIP.search(t):
        print('whitespace fix in', k)
        t = SLIP.sub('', t)
    t = re.sub(r'\s+', ' ', t).strip()
    assert skeleton(t) == skeleton(A[k])
    words = t.split(' ')
    # a pause/hizb sign standing alone is glued to the previous word (never happens at index 0 except ۞)
    merged = []
    for w in words:
        if merged and not any(unicodedata.category(c) == 'Lo' for c in w):
            merged[-1] += w if w != '۞' else ''
            if w == '۞': merged.append(w)
        else:
            merged.append(w)
    words = [w for w in merged]
    # '۞' (rub el hizb) attached to the start of a word stays in the display but not in keys
    uk = [norm(w) for w in words]
    alt = [norm(w, False) for w in words]
    simple = [w for w in S[k].split() if norm(w)]
    # the imla'i source puts the basmala in front of verse 1 of each sura (except al-Fatiha, where it is verse 1)
    if k[1] == 1 and k[0] != 1 and [norm(w) for w in simple[:4]] == [norm(w) for w in S[(1, 1)].split()]:
        simple = simple[4:]
    # align simple (imla'i) words to uthmani words: 1 uthmani word = 1..3 simple words
    sk = [None] * len(words)
    j = 0
    ok = True
    for i, w in enumerate(words):
        if not uk[i]:
            continue
        best, bn = -1, 1
        for n in (1, 2, 3):
            if j + n > len(simple): break
            s = sim(uk[i], norm(''.join(simple[j:j + n])))
            if s > best + 0.05: best, bn = s, n
        if best < 0.5:
            ok = False; break
        sk[i] = norm(''.join(simple[j:j + bn])); j += bn
    if ok and j == len(simple):
        aligned_ok += 1
    else:
        sk = [None] * len(words)
    disp = t.translate(DISPLAY_MAP)
    ayat.append(disp)
    ks = []
    for i in range(len(words)):
        opts = []
        for x in (uk[i], alt[i], sk[i]):
            if x and x not in opts: opts.append(x)
        ks.append('|'.join(opts) or '-')
    assert len(disp.split(' ')) == len(ks)
    keys.append(' '.join(ks))

# Disjoint letters (muqatta'at) are recited by their names, e.g. «alif lam mim»: add that spelling as a key.
NAMES = {'ا': 'الف', 'ل': 'لام', 'م': 'ميم', 'ر': 'را', 'ك': 'كاف', 'ه': 'ها', 'ي': 'يا', 'ع': 'عين', 'ص': 'صاد',
         'ط': 'طا', 'س': 'سين', 'ح': 'حا', 'ق': 'قاف', 'ن': 'نون'}
MUQ = [(2,1),(3,1),(7,1),(10,1),(11,1),(12,1),(13,1),(14,1),(15,1),(19,1),(20,1),(26,1),(27,1),(28,1),(29,1),(30,1),
       (31,1),(32,1),(36,1),(38,1),(40,1),(41,1),(42,1),(42,2),(43,1),(44,1),(45,1),(46,1),(50,1),(68,1)]
for k in MUQ:
    i = keys_sorted.index(k)
    ws = keys[i].split(' ')
    first = ayat[i].split(' ')[0]
    letters = skeleton(first)
    assert letters and all(c in NAMES for c in letters), (k, first)
    spoken = norm(''.join(NAMES[c] for c in letters))
    sep = norm(' '.join(NAMES[c] for c in letters)).replace(' ', '')
    ws[0] = ws[0] + '|' + spoken
    keys[i] = ' '.join(ws)
    if ws[0].count('|') > 3: print(k, ws[0])
print('ayahs aligned with imlaei text:', aligned_ok, 'of 6236')
suras = []
idx = 0
for s in q:
    n = len(s['verses'])
    suras.append([s['name'], n, 'm' if s['type'] == 'meccan' else 'd', idx])
    idx += n
pages = [keys_sorted.index((r['start']['chapter'], r['start']['verse'])) for r in info['pages']['references']]
juz = [keys_sorted.index((r['start']['chapter'], r['start']['verse'])) for r in info['juzs']['references']]
assert len(pages) == 604 and len(juz) == 30
assert all(kp[keys_sorted[pages[p]]] == p + 1 for p in range(604))
sajda = [keys_sorted.index((r['chapter'], r['verse'])) for r in info['sajdas']['references']]
data = {'v': 1, 'suras': suras, 'ayat': ayat, 'keys': keys, 'pages': pages, 'juz': juz, 'sajda': sajda}
json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('written', out, os.path.getsize(out), 'bytes; words', sum(len(k.split(' ')) for k in keys))
