#!/usr/bin/env python3
"""Outlines of the weapons for the wheel (src/ui/arms.inc), taken from the models themselves:  ui_arms.py OUT.inc FOLDER   FOLDER holds <key>.lfm, one for each weapon.
Each is seen from the left, muzzle to the right, 1 bit at 384 x 128, as runs of dark and light: one letter for up to 88 cells, '~' = 88 more of the same."""
import os, sys, json, numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import lf
W, H = 384, 128; ABC = ''.join(chr(c) for c in range(35, 126) if chr(c) not in '\\"?~')[:89]
def shape(path):
    m = lf.read_model(path); d = np.frombuffer(m['IDX_'], '<u4'); raw = m['VTX_']; parts = np.frombuffer(m['PART'], '<u4').reshape(-1, 3); lods = np.frombuffer(m['LODS'], '<u4').reshape(-1, 3); n = int(d.max()) + 1
    step = len(raw) // n if len(raw) % n == 0 else next(s for s in (32, 28, 24, 36, 40, 48) if len(raw) % s == 0); p = np.ndarray((len(raw) // step, 3), '<f4', raw, 0, (step, 4)).copy()
    for q in json.loads(m['PIEC']) if 'PIEC' in m else []:
        r = q.get('rest') or q.get('pose') or q.get('at'); f = q.get('firstPart', q.get('first', 0)); c = q.get('partCount', q.get('parts', 0))
        if not r: continue
        t = np.array(r[:3]); v = np.array(r[3:7]) if len(r) >= 7 else np.array([0, 0, 0, 1.]); ids = np.unique(np.concatenate([d[a:a + k] for a, k, _ in parts[f:f + c]] or [np.zeros(0, int)])).astype(int); a = p[ids]; u = 2 * np.cross(v[:3], a); p[ids] = a + v[3] * u + np.cross(v[:3], u) + t
    a, k, _ = lods[0]; tri = np.concatenate([d[f:f + c] for f, c, _ in parts[a:a + k]]).reshape(-1, 3); x, y = -p[:, 2], p[:, 1]; used = np.unique(tri); lo = np.array([x[used].min(), y[used].min()]); hi = np.array([x[used].max(), y[used].max()]); s = min((W - 8) / (hi[0] - lo[0]), (H - 8) / (hi[1] - lo[1])); mid = (lo + hi) / 2
    X = (x - mid[0]) * s + W / 2; Y = H / 2 - (y - mid[1]) * s; im = Image.new('1', (W, H)); dr = ImageDraw.Draw(im)
    for t in tri: dr.polygon([(X[i], Y[i]) for i in t], fill=1)
    return np.asarray(im).astype(np.uint8)
def runs(a):
    o, now, n = [], 0, 0
    for b in list(a.ravel()) + [2]:
        if b == now: n += 1; continue
        while n >= 88: o.append('~'); n -= 88
        o.append(ABC[n]); now, n = b, 1
    return ''.join(o)
if __name__ == '__main__':
    out, folder = sys.argv[1:3]; names = sorted(f[:-4] for f in os.listdir(folder) if f.endswith('.lfm') and f != 'guard.lfm'); sheet = []
    with open(out, 'w') as f:
        f.write('// Made by tools/ui_arms.py from the models: outlines of the weapons, runs of light and dark\n')
        for n in names:
            a = shape(f'{folder}/{n}.lfm'); sheet.append(a); r = runs(a); f.write('{"%s",\n' % n + '\n'.join('"%s"' % r[i:i + 180] for i in range(0, len(r), 180)) + '},\n')
    if len(sys.argv) > 3: Image.fromarray(np.concatenate([np.concatenate((sheet + [sheet[0] * 0] * 4)[i:i + 4], 1) for i in range(0, len(sheet), 4)]) * 255).save(sys.argv[3])
