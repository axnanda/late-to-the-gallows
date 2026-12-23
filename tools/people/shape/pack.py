# pack.py [points] : field.npz -> assets/models/people-shape.bin for the game (y up, -z ahead, metres) and the table of measures in src/people-shape.js.
# usage: WORK=<folder> [FIELD=...npz] python -I pack.py 1800 <game folder>       Layout of the file: u32 header length, JSON, arrays
import numpy as np, os, sys, json, struct, zlib, re
W = os.environ['WORK']; F = dict(np.load(os.environ.get('FIELD', W + '/hero/shape/field.npz'))); N = int(sys.argv[1]); GAME = sys.argv[2]; P, CW, J = F['p'], F['w'], F['j']
def cage(n):
    """few points, evenly spread, hands denser; the head only coarsely: heads have shapes of their own"""
    d = np.full(len(P), 9e9); i = int(P[:, 2].argmax()); r = []; k = 1 + 2.2 * (CW[:, [9, 13] + list(range(27, 57))].sum(1)) + .25 * CW[:, [5, 22]].sum(1)
    for _ in range(n): r.append(i); d = np.minimum(d, np.linalg.norm(P - P[i], axis=1) * k); i = int(d.argmax())
    return np.array(r)
CG = cage(N); g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1); names = [k[:-1] for k in F if k.endswith('+')]; pairs = [k for k in F if '*' in k and not k.endswith('j')]
Pg = g(P[CG]); Wt = CW[CG]; i4 = np.argsort(-Wt, 1)[:, :4]; w4 = np.take_along_axis(Wt, i4, 1); w4 = np.round(w4 / w4.sum(1, keepdims=True) * 255)
blob = b''; H = dict(points=N, shapes=names, pairs=pairs, arrays={}, bones=np.round(g(J), 5).ravel().tolist())
def add(n, a, scale=1):
    global blob; H['arrays'][n] = [len(blob), a.size, a.dtype.name, scale]; blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
add('p', np.round(Pg * 15000).astype(np.int16), 1 / 15000); add('si', i4.astype(np.uint8)); add('sw', w4.astype(np.uint8))
def small(d): m = np.abs(d).max() / 32000 or 1e-9; return np.round(d / m).astype(np.int16), float(m)
for n in [x + s for x in names for s in '+-'] + pairs: add(n, *small(g(F[n][CG]))); add(n + 'j', *small(g(F[n + 'j'])))
h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); out = GAME + '/assets/models/people-shape.bin'; b = struct.pack('<I', len(h)) + h + blob; open(out, 'wb').write(b); print('people-shape.bin', len(b), 'bytes, packed', len(zlib.compress(b, 9)))
# ---- the measures of a body: what everybody else needs to know, as one row per slider end
RB = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0']; B = {n: i for i, n in enumerate(RB)}; L = lambda j, a, b: np.linalg.norm(j[a] - j[b])
def ring(p, w0, z, bones, half=.035):
    m = (np.abs(P[:, 2] - z) < half) & (w0[:, bones].sum(1) > .7); q = p[m]; c = q[:, :2].mean(0); return np.linalg.norm(q[:, :2] - c, axis=1).mean()
def meas(p, j):
    T = [0, 1, 2, 3, 6, 10]; limb = lambda a, b, bn, t: (lambda m, u: np.linalg.norm((p[m] - j[a]) - np.outer((p[m] - j[a]) @ u, u), axis=1).mean())((np.abs(((P - J[a]) @ (J[b] - J[a])) / ((J[b] - J[a]) @ (J[b] - J[a])) - t) < .12) & (CW[:, bn].sum(1) > .8), (j[b] - j[a]) / np.linalg.norm(j[b] - j[a]))
    return dict(height=p[:, 2].max(), eye=j[23][2], shoulder=j[11][2], hip=j[18][2], knee=j[19][2], arm=L(j, 11, 12) + L(j, 12, 13), leg=L(j, 18, 19) + L(j, 19, 20), hand=L(j, 13, 48) * 2.02, foot=(lambda m: np.ptp(p[m][:, 1]))(CW[:, [20, 21]].sum(1) > .5), width=j[11][0] - j[7][0], chest=ring(p, CW, 1.30, T), waist=ring(p, CW, 1.08, T), hips=ring(p, CW, .92, T + [14, 18]), neck=ring(p, CW, 1.545, [3, 4, 5], .02), thigh=limb(18, 19, [18], .4), upperarm=limb(11, 12, [11], .5))
M0 = meas(P, J); keys = list(M0); rows = {k: [round(float(meas(P + F[k], J + F[k + 'j'])[m] - M0[m]) * 1e3, 1) for m in keys] for k in [x + s for x in names for s in '+-'] + pairs}
num = lambda x: re.sub(r'^(-?)0\.', r'\1.', f'{x:g}')
js = "const KEYS = '" + ' '.join(keys) + "'.split(' '), MID = [" + ', '.join(num(round(float(M0[k]), 4)) for k in keys) + '], END = { // millimetres\n' + ''.join(f"  '{k}': [{', '.join(num(x) for x in r)}],\n" for k, r in rows.items()) + '};'
f = GAME + '/src/people-shape.js'; s = open(f).read(); a = s.index('// <measures'); e = s.index('// measures>'); s = s[:s.index('\n', a) + 1] + js + '\n' + s[e:]; open(f, 'w').write(s); print(js)
