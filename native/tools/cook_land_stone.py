"""Boulders, ledges, walls, root plates, the beavers' works: shapes of the first version (assets/models/land.bin) in one block of numbers for the chip, and the eight skins of stone as two stacks."""
import os, sys, gzip, json, struct, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import lf, cooklib as ck
SHAPES = 'boulder0 boulder1 boulder2 boulder3 boulder4 boulder5 boulder6 boulder7 boulder8 boulder9 ledge0 ledge1 ledge2 ledge3 ledge4 split wall0 wall1 wall2 wall3 wall4 wallfall0 wallfall1 wallneat gate plate0 plate1 plate2 roots0 roots1 roots2 cobble0 cobble1 cobble2 cobble3 dam0 dam1 dam2 lodge snag0 snag1 snag2 snag3 tussock0 tussock1 tussock2'.split()
def jobs(assets): return ['shapes', 'skin', 'skin-n']
def one(name, out, assets, data):
    if name != 'shapes':
        a = Image.open(os.path.join(assets, 'tex', 'land-stone' + ('' if name == 'skin' else '-n') + '.webp')); a = np.asarray(a.convert('RGBA' if name == 'skin' else 'RGB')); ck.texture(out, 'land.' + name, [a[i * 1024:(i + 1) * 1024] for i in range(8)], 'color' if name == 'skin' else 'normal', quality=0); from cook_land_tex import move; return move(out, 'land.' + name)
    d = gzip.open(os.path.join(assets, 'models', 'land.bin')).read(); n = struct.unpack_from('<I', d, 0)[0]; J = json.loads(d[4:4 + n]); base = 4 + n; V, I, T = [], [], []; nv = ni = 0
    for s in SHAPES:
        q = J[s]; L = (q['lod'] * 3)[:3] if len(q['lod']) == 1 else (q['lod'] + q['lod'][-1:])[:3]; row = [*q['lo'], *q['hi']]
        for l in L:
            o = base + l['at']; v = l['v']; p = np.frombuffer(d, '<i2', v * 4, o).reshape(-1, 4)[:, :3]; o += v * 8; m = np.frombuffer(d, 'i1', v * 4, o).reshape(-1, 4)[:, :3] / 127.; o += v * 4; uv = np.frombuffer(d, '<i2', v * 2, o).reshape(-1, 2); o += v * 4; c = np.frombuffer(d, 'u1', v * 4, o).reshape(-1, 4); o += v * 4; idx = np.frombuffer(d, '<u2', l['i'], o).astype('<u4')
            r = np.zeros(v, np.dtype([('p', '<i2', 3), ('n', 'i1', 2), ('uv', '<i2', 2), ('c', 'u1', 4)])); assert r.itemsize == 16; r['p'] = p; r['n'] = np.round(lf.oct_encode(m + 1e-9) * 127); r['uv'] = uv; r['c'] = c; V.append(r.tobytes()); I.append(idx.tobytes()); row += [struct.unpack('<f', struct.pack('<I', x))[0] for x in (ni, l['i'], nv)] + [l['scale'], *l['off']]; nv += v; ni += l['i']
        T.append(struct.pack('<27f', *row))
    os.makedirs(os.path.join(out, 'data'), exist_ok=True); open(os.path.join(out, 'data', 'land.shapes'), 'wb').write(struct.pack('<4I', 1, len(SHAPES), nv, ni) + b''.join(T) + b''.join(V) + b''.join(I)); return f'{len(SHAPES)} shapes, {nv} points, {ni // 3} triangles'
def cook(out, assets, data): return [one(n, out, assets, data) for n in jobs(assets)]
if __name__ == '__main__': a = sys.argv; print(cook(a[1], a[2], a[3]))
