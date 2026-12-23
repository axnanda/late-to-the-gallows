#!/usr/bin/env python3
"""Development tool, run by hand once: turns the free fonts of ../assets/fonts (SIL OFL 1.1, licences beside them) into one signed-distance atlas.
   python3 tools/ui_font.py ASSETS/fonts data/ui      needs fonttools, brotli, pillow, numpy, scipy. Writes font.png (grey, 128 = the edge) and font.bin
   font.bin, little endian: '4s 5I' "LFF1", faces, glyphs, kerning pairs, atlas width, height, then 'f f' pixels per em, distance range in pixels (whole width, 0..255);
   per face '3f 2I': ascent, descent, x height (em), first glyph, count; per glyph 'I 4H 3f': code, x, y, w, h in the atlas, left, top (em, from the pen on the base line, y down), advance (em); per pair 'H H f': face<<14|index a, index b, em"""
import sys, io, struct, numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt
SRC, OUT = sys.argv[1], sys.argv[2]; EM, SS, R = 80, 8, 8          # pixels per em in the atlas, drawn this much finer first, distance kept to each side
ASCII = list(range(32, 127)); MORE = [0xa9, 0xb0, 0xb7, 0xd7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2026, 0x2022]; LATIN = [c for c in range(0xc0, 0x100) if c not in (0xd7, 0xf7)]
FACES = [('national-park-latin-500-normal', ASCII + MORE + LATIN), ('national-park-latin-700-normal', ASCII + MORE + LATIN), ('b612-latin-400-normal', ASCII + MORE), ('covered-by-your-grace-latin-400-normal', ASCII + MORE)]
def kerning(f, codes):
    """pair adjustments of the 'kern' feature, both formats, in font units"""
    if 'GPOS' not in f: return {}
    cmap = f.getBestCmap(); names = {cmap[c]: c for c in codes if c in cmap}; g = f['GPOS'].table; out = {}; look = {i for r in g.FeatureList.FeatureRecord if r.FeatureTag == 'kern' for i in r.Feature.LookupListIndex}
    for i in sorted(look):
        for s in g.LookupList.Lookup[i].SubTable:
            s = getattr(s, 'ExtSubTable', s)
            if s.LookupType != 2: continue
            cov = [n for n in s.Coverage.glyphs if n in names]
            if s.Format == 1:
                for n, ps in zip(s.Coverage.glyphs, s.PairSet):
                    if n not in names: continue
                    for p in ps.PairValueRecord:
                        if p.SecondGlyph in names and p.Value1: out.setdefault((names[n], names[p.SecondGlyph]), getattr(p.Value1, 'XAdvance', 0) or 0)
            else:
                c1, c2 = s.ClassDef1.classDefs, s.ClassDef2.classDefs
                for a in cov:
                    rec = s.Class1Record[c1.get(a, 0)].Class2Record
                    for b in names:
                        v = rec[c2.get(b, 0)].Value1
                        if v: out.setdefault((names[a], names[b]), getattr(v, 'XAdvance', 0) or 0)
    return {k: v for k, v in out.items() if v}
glyphs, faces, pairs, cells = [], [], [], []
for fi, (name, codes) in enumerate(FACES):
    f = TTFont(f'{SRC}/{name}.woff2'); cmap = f.getBestCmap(); codes = [c for c in codes if c in cmap]; upm = f['head'].unitsPerEm; b = io.BytesIO(); f.flavor = None; f.save(b); font = ImageFont.truetype(io.BytesIO(b.getvalue()), EM * SS, layout_engine=ImageFont.Layout.BASIC)
    first = len(glyphs); at = {c: i for i, c in enumerate(codes)}; hmtx = f['hmtx']; big = R * SS
    for c in codes:
        adv = hmtx[cmap[c]][0] / upm; x0, y0, x1, y1 = font.getbbox(chr(c), anchor='ls')
        if x1 <= x0 or y1 <= y0 or c == 32: glyphs.append((c, 0, 0, 0, 0, 0., 0., adv)); cells.append(None); continue
        x0 = (x0 - big) // SS * SS; y0 = (y0 - big) // SS * SS; w = -(-(x1 + big - x0) // SS); h = -(-(y1 + big - y0) // SS); im = Image.new('L', (w * SS, h * SS)); ImageDraw.Draw(im).text((-x0, -y0), chr(c), font=font, fill=255, anchor='ls'); a = np.asarray(im) >= 128
        d = np.where(a, edt(a) - .5, -(edt(~a) - .5)); d = d.reshape(h, SS, w, SS)[:, SS // 2 - 1:SS // 2 + 1, :, SS // 2 - 1:SS // 2 + 1].mean((1, 3)) / SS; cells.append(np.clip(np.round(127.5 + d / R * 127.5), 0, 255).astype(np.uint8)); glyphs.append((c, 0, 0, w, h, x0 / SS / EM, y0 / SS / EM, adv))
    o = f['OS/2']; faces.append((f['hhea'].ascent / upm, f['hhea'].descent / upm, getattr(o, 'sxHeight', 500) / upm, first, len(codes)))
    k = kerning(f, codes); pairs += [(fi << 14 | at[a], at[b], v / upm) for (a, b), v in sorted(k.items()) if abs(v / upm) > .004]; print(name, len(codes), 'glyphs', len(k), 'pairs')
W = 2048; order = sorted((i for i, c in enumerate(cells) if c is not None), key=lambda i: -cells[i].shape[0]); x = y = row = 0; place = {}
for i in order:
    h, w = cells[i].shape
    if x + w > W: x, y, row = 0, y + row, 0
    place[i] = (x, y); x += w; row = max(row, h)
H = (y + row + 63) & ~63; atlas = np.zeros((H, W), np.uint8)
for i, (x, y) in place.items(): h, w = cells[i].shape; atlas[y:y + h, x:x + w] = cells[i]; g = glyphs[i]; glyphs[i] = (g[0], x, y, w, h, *g[5:])
Image.fromarray(atlas).save(f'{OUT}/font.png', optimize=True); pairs.sort()
with open(f'{OUT}/font.bin', 'wb') as o:
    o.write(struct.pack('<4s5I2f', b'LFF1', len(faces), len(glyphs), len(pairs), W, H, EM, 2 * R)); [o.write(struct.pack('<3f2I', *f)) for f in faces]; [o.write(struct.pack('<I4H3f', *g)) for g in glyphs]; [o.write(struct.pack('<2Hf', *p)) for p in pairs]
print('atlas', W, H, len(glyphs), 'glyphs', len(pairs), 'pairs')
