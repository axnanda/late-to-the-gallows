# Quick pictures of a vehicle straight from the kit, without the game or a GPU (ras.c). Only for judging shape while building.
import os, struct, subprocess, sys, numpy as np
from PIL import Image
from kit import MATS, HERE, ROOT, join
TMP = os.environ.get('VEH_TMP', '/tmp') ; NAMES = {m['i']: n for n, m in MATS.items()}
SPECIAL = {'lens_head': ((.9, .92, .92), .06, 0, 2), 'lens_red': ((.30, .008, .006), .12, 0, 0), 'lens_amber': ((.55, .16, .01), .12, 0, 0), 'lens_white': ((.6, .6, .57), .12, 0, 0), 'reflector': ((.85, .85, .85), .08, 1, 0), 'bulb': ((.9, .9, .85), .2, 0, 0), 'mirror': ((.85, .87, .88), .02, 1, 0), 'screen': ((.02, .05, .06), .1, 0, 0), 'led': ((.9, .88, .8), .3, 0, 0), 'lens_drl': ((.85, .88, .9), .1, 0, 0)}
def dump(car, paint, hide=(), turn=None):
    out = []
    for name, nd in car.nodes.items():
        if name in hide or any(h.endswith('*') and name.startswith(h[:-1]) for h in hide): continue
        for k, L in nd['m'].items():
            for m in L:
                P, N = m.P, m.N
                if turn and name in turn: R, at = turn[name]; P = (P - at) @ R.T + at; N = N @ R.T
                i = m.F.ravel(); q = np.zeros((len(i), 15), 'f4'); q[:, :3] = P[i]; q[:, 3:6] = N[i]; q[:, 9] = m.C[i, 0]; q[:, 13:] = m.UV[i]
                if k in ('decal', 'gauge'): q[:, 10] = .5; q[:, 12] = 1
                elif k.startswith('glass'): q[:, 6:9] = .05 if 'dark' in k else .9; q[:, 10] = .02; q[:, 12] = 2
                elif k in SPECIAL or k.startswith('warn'): c, r, me, kd = SPECIAL.get(k, ((.1, .1, .1), .4, 0, 0)); q[:, 6:9] = c; q[:, 10] = r; q[:, 11] = me; q[:, 12] = kd
                else:
                    mi = np.repeat(m.M[m.F[:, 0]].astype(int), 3)
                    for u in np.unique(mi): d = MATS[NAMES[u]]; s = mi == u; q[s, 6:9] = paint[('paint', 'paint2', 'inpaint').index(NAMES[u])] if NAMES[u] in ('paint', 'paint2', 'inpaint') else d['col']; q[s, 10] = d['rough'] * (.55 if d['coat'] else 1); q[s, 11] = d['metal']
                out.append(q)
    q = np.concatenate(out); open(TMP + '/ras.bin', 'wb').write(struct.pack('<i', len(q) // 3) + q.tobytes()); im = Image.open(ROOT + '/assets/models/vehicles/decals.webp').convert('RGBA'); open(TMP + '/ras.tex', 'wb').write(im.tobytes()); dump.tex = im.size
    if not os.path.exists(TMP + '/ras') or os.path.getmtime(TMP + '/ras') < os.path.getmtime(HERE + '/ras.c'): subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', HERE + '/ras.c', '-o', TMP + '/ras', '-lm'])
def shot(path, eye, to, fov=40, w=1100, h=680, sun=(-.62, .62, -.48), ex=1.0):
    subprocess.check_call([str(x) for x in [TMP + '/ras', TMP + '/ras.bin', TMP + '/ras.tex', *dump.tex, w, h, *eye, *to, fov, TMP + '/o.ppm', *sun, ex]]); Image.open(TMP + '/o.ppm').save(path, quality=88)
def sheet(path, shots, names, cols=2, **k):
    ims = []
    for n in names: shot(TMP + '/s.jpg', *shots[n], **k); ims.append(Image.open(TMP + '/s.jpg').copy())
    w, h = ims[0].size; S = Image.new('RGB', (w * cols, h * ((len(ims) + cols - 1) // cols))); [S.paste(im, (i % cols * w, i // cols * h)) for i, im in enumerate(ims)]; S.save(path, quality=86)
