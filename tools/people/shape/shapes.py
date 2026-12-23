# shapes.py : MakeHuman body targets (CC0) -> one displacement field in OUR bind pose (Blender axes: X his right, Y ahead, Z up, metres; 57 bones as in tools/people/outfit/lib.py)
# usage: WORK=<folder with hero/, people/, dl2/> [MPFB=.../src/mpfb/data] [FIELD=out.npz] python -I shapes.py    (cage points, faces, weights, per shape: deltas of points and of bone heads)
import numpy as np, json, gzip, os, struct
from scipy.spatial import cKDTree
import scipy.sparse as sp
W = os.environ['WORK']; HERE = os.path.dirname(os.path.abspath(__file__)); T = os.environ.get('MPFB', W + '/dl2/people/mpfb/repo/src/mpfb/data'); OUTF = os.environ.get('FIELD', W + '/hero/shape/field.npz')
RB = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0', 'MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop'] + [f'{s}_Finger{f}{k or ""}' for s in 'LR' for f in range(5) for k in range(3)]
BI = {n: i for i, n in enumerate(RB)}
PAR = {'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck', 'MJaw': 'Head', 'LEye': 'Head', 'REye': 'Head', 'LEyeBlinkTop': 'Head', 'REyeBlinkTop': 'Head'}
for s in 'LR':
    PAR |= {f'{s}_Clavicle': 'Spine2', f'{s}_UpperArm': f'{s}_Clavicle', f'{s}_Forearm': f'{s}_UpperArm', f'{s}_Hand': f'{s}_Forearm', f'{s}_Thigh': 'Pelvis', f'{s}_Calf': f'{s}_Thigh', f'{s}_Foot': f'{s}_Calf', f'{s}_Toe0': f'{s}_Foot'}
    for f in range(5):
        for k in range(3): PAR[f'{s}_Finger{f}{k or ""}'] = f'{s}_Hand' if k == 0 else f'{s}_Finger{f}{k - 1 or ""}'
c = lambda a: np.stack([-a[..., 0], a[..., 2], a[..., 1]], -1) * .1      # MakeHuman dm, y up, looks to +z -> ours
def base_obj():
    V = []; F = []; g = ''
    for l in open(T + '/3dobjs/base.obj'):
        t = l.split()
        if not t: continue
        if t[0] == 'v': V.append([float(x) for x in t[1:4]])
        elif t[0] == 'g': g = t[1]
        elif t[0] == 'f' and g == 'body': F.append([int(x.split('/')[0]) - 1 for x in t[1:]])
    return np.array(V), F
V0, FQ = base_obj(); NV = len(V0)
_c = {}
def tg(n):
    if n not in _c:
        a = np.zeros((NV, 3))
        for l in gzip.open(f'{T}/targets/{n}.target.gz', 'rt'):
            t = l.split()
            if len(t) == 4 and t[0][0] != '#': a[int(t[0])] += [float(x) for x in t[1:]]
        _c[n] = a
    return _c[n]
def human(sex='male', age='young', mus='average', wei='average', hei=None, extra=()):
    v = V0 + tg(f'macrodetails/caucasian-{sex}-{age}') + tg(f'macrodetails/universal-{sex}-{age}-{mus}muscle-{wei}weight')
    if hei: v = v + tg(f'macrodetails/height/{sex}-{age}-{mus}muscle-{wei}weight-{hei}height')
    for n, k in extra: v = v + k * tg(n)
    return v
both = lambda d, n, k=1: [(f'{d}/{s}-{n}', k) for s in 'lr']
# name: (mesh at +1, mesh at -1 or None = mirror of the first)
SHAPES = {
    'height': (dict(hei='max'), dict(hei='min')), 'weight': (dict(wei='max'), dict(wei='min')), 'muscle': (dict(mus='max', extra=both('arms', 'upperarm-muscle-incr', .7) + both('arms', 'lowerarm-muscle-incr', .4) + both('legs', 'upperleg-muscle-incr', .4) + [('torso/torso-muscle-dorsi-incr', .8), ('torso/torso-muscle-pectoral-incr', .7), ('torso/torso-scale-depth-incr', .35), ('neck/measure-neck-circ-incr', .5)]),
        dict(extra=both('arms', 'upperarm-muscle-decr', .9) + both('arms', 'lowerarm-muscle-decr', .8) + both('legs', 'upperleg-muscle-decr', .8) + both('legs', 'lowerleg-muscle-decr', .7) + [('torso/torso-muscle-dorsi-decr', .9), ('torso/torso-muscle-pectoral-decr', .8), ('torso/measure-shoulder-dist-decr', .35), ('neck/measure-neck-circ-decr', .5)])), 'age': (dict(age='old'), {}), 'female': (dict(sex='female'), {}),
    'shoulders': (dict(extra=[('torso/measure-shoulder-dist-incr', 1), ('torso/torso-vshape-incr', .5)]), dict(extra=[('torso/measure-shoulder-dist-decr', 1), ('torso/torso-vshape-decr', .5)])),
    'chest': (dict(extra=[('torso/torso-scale-depth-incr', .8), ('torso/torso-muscle-pectoral-incr', .8)]), dict(extra=[('torso/torso-scale-depth-decr', .8), ('torso/torso-muscle-pectoral-decr', .8)])),
    'belly': (dict(extra=[('stomach/stomach-tone-decr', 1), ('stomach/stomach-pregnant-incr', .45), ('torso/measure-waist-circ-incr', .6)]), dict(extra=[('stomach/stomach-tone-incr', 1), ('torso/measure-waist-circ-decr', .5)])),
    'hips': (dict(extra=[('hip/hip-scale-horiz-incr', .9), ('hip/hip-scale-depth-incr', .4), ('buttocks/buttocks-volume-incr', .7)] + both('legs', 'upperleg-scale-horiz-incr', .25)), dict(extra=[('hip/hip-scale-horiz-decr', .9), ('hip/hip-scale-depth-decr', .4), ('buttocks/buttocks-volume-decr', .7)] + both('legs', 'upperleg-scale-horiz-decr', .25))),
    'legs': (dict(extra=[('legs/upperlegs-height-incr', .8), ('legs/lowerlegs-height-incr', .8)]), dict(extra=[('legs/upperlegs-height-decr', .8), ('legs/lowerlegs-height-decr', .8)])),
    'arms': (dict(extra=[('arms/measure-upperarm-length-incr', .6), ('arms/measure-lowerarm-length-incr', .6)]), dict(extra=[('arms/measure-upperarm-length-decr', .6), ('arms/measure-lowerarm-length-decr', .6)])),
    'hands': (dict(extra=both('hands', 'hand-scale-incr', .6) + both('hands', 'hand-fingers-diameter-incr', .8)), dict(extra=both('hands', 'hand-scale-decr', .6) + both('hands', 'hand-fingers-diameter-decr', .8))),
    'neck': (dict(extra=[('neck/measure-neck-circ-incr', 1)]), dict(extra=[('neck/measure-neck-circ-decr', 1)])),
    'feet': (dict(extra=both('feet', 'foot-scale-incr', .6)), dict(extra=both('feet', 'foot-scale-decr', .6))),
}
# corrections for two sliders at once: mesh(both) - what the two add alone
PAIRS = {'weight*muscle': dict(wei='max', mus='max'), 'weight*female': dict(wei='max', sex='female'), 'muscle*female': dict(mus='max', sex='female')}
S = json.load(open(W + '/hero/dl/mh/default.mhskel')); SW = json.load(open(W + '/hero/dl/mh/default_weights.mhw'))['weights']
def joints(v):
    J = {k: v[i].mean(0) for k, i in S['joints'].items()}; H = {}
    h = lambda b: J[S['bones'][b]['head']]
    for s in 'LR':
        H |= {f'{s}_Clavicle': h('clavicle.' + s), f'{s}_UpperArm': h('upperarm01.' + s), f'{s}_Forearm': h('lowerarm01.' + s), f'{s}_Hand': h('wrist.' + s), f'{s}_Thigh': h('upperleg01.' + s), f'{s}_Calf': h('lowerleg01.' + s), f'{s}_Foot': h('foot.' + s), f'{s}_Toe0': h('toe2-1.' + s), f'{s}Eye': h('eye.' + s), f'{s}EyeBlinkTop': h('eye.' + s)}
        for f in range(5):
            for k in range(3): H[f'{s}_Finger{f}{k or ""}'] = h(f'finger{f + 1}-{k + 1}.{s}')
    H |= {'Pelvis': (H['L_Thigh'] + H['R_Thigh']) / 2, 'Spine': h('spine04'), 'Spine1': h('spine03'), 'Spine2': h('spine02'), 'Neck': h('neck01'), 'Head': h('head'), 'MJaw': h('jaw')}
    E = {f'{s}_Finger{f}2': J[S['bones'][f'finger{f + 1}-3.{s}']['tail']] for s in 'LR' for f in range(5)}
    return c(np.array([H[n] for n in RB])), {BI[k]: c(v) for k, v in E.items()}
def rbone(b):
    b, _, s = b.partition('.'); s = s and s + '_'
    if b.startswith('finger'): f, k = int(b[6]), int(b[8]); return f'{s}Finger{f - 1}{k - 1 or ""}'
    for p, n in (('metacarpal', 'Hand'), ('wrist', 'Hand'), ('lowerarm', 'Forearm'), ('upperarm', 'UpperArm'), ('shoulder', 'Clavicle'), ('clavicle', 'Clavicle'), ('upperleg', 'Thigh'), ('lowerleg', 'Calf'), ('foot', 'Foot'), ('toe', 'Toe0')):
        if b.startswith(p): return s + n
    if b in ('root', 'spine05', 'pelvis'): return 'Pelvis'
    if b == 'spine04': return 'Spine'
    if b == 'spine03': return 'Spine1'
    if b in ('spine02', 'spine01', 'breast'): return 'Spine2'
    return 'Neck' if b.startswith('neck') else 'Head'
WT = np.zeros((NV, 57))
for b, l in SW.items():
    k = BI[rbone(b)]
    for i, w in l: WT[i, k] += w
WT /= np.maximum(WT.sum(1, keepdims=True), 1e-9)
# our skeleton
def raw(name='Delivery_Male_01'):
    b = open(f'{W}/people/raw/{name}.raw', 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n])
    return {q['name'].replace('Bip01_', ''): np.array([-q['node'][0], q['node'][2], q['node'][1]]) / 100 for q in h['bones']}
R0 = raw(); JR = np.array([R0[n] for n in RB]); JM, EM = joints(human())
# turn and stretch of every bone: from MakeHuman's rest to ours, then kept for all shapes
CH = {'Pelvis': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head'}
for s in 'LR':
    CH |= {f'{s}_Clavicle': f'{s}_UpperArm', f'{s}_UpperArm': f'{s}_Forearm', f'{s}_Forearm': f'{s}_Hand', f'{s}_Hand': f'{s}_Finger2', f'{s}_Thigh': f'{s}_Calf', f'{s}_Calf': f'{s}_Foot', f'{s}_Foot': f'{s}_Toe0'}
    for f in range(5): CH |= {f'{s}_Finger{f}': f'{s}_Finger{f}1', f'{s}_Finger{f}1': f'{s}_Finger{f}2'}
def rot(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); k = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + k)
Q = np.tile(np.eye(3), (57, 1, 1)); L = np.ones(57); done = set()
for n in RB:
    i = BI[n]
    if n in CH: j = BI[CH[n]]; a, b = JM[j] - JM[i], JR[j] - JR[i]; Q[i] = rot(a, b); L[i] = np.linalg.norm(b) / np.linalg.norm(a)
    elif n in PAR: Q[i] = Q[BI[PAR[n]]]; L[i] = L[BI[PAR[n]]]
for s in 'LR':   # the palm needs its turn about the long axis too: middle knuckle and the line of the knuckles
    i, m, a, b = (BI[f'{s}_{x}'] for x in ('Hand', 'Finger2', 'Finger1', 'Finger4'))
    def fr(J): x = J[m] - J[i]; x /= np.linalg.norm(x); y = J[b] - J[a]; y -= x * (x @ y); y /= np.linalg.norm(y); return np.stack([x, y, np.cross(x, y)], 1)
    Q[i] = fr(JR) @ fr(JM).T
for n in ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'Head', 'MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop'): Q[BI[n]] = np.eye(3)
LH = 1.81 / 1.0
def pose(v):
    """mesh in MakeHuman's rest -> in our bind pose, with this body's own bone heads"""
    J, E = joints(v); X = c(v); N = np.zeros((57, 3)); st = np.empty(57)
    for n in RB:
        i = BI[n]
        if n not in PAR: N[i] = JR[i] + (J[i] - JM[i]) * L[i]; continue
        p = BI[PAR[n]]; off0 = JR[i] - JR[p]; own = Q[p] @ (J[i] - J[p]) * L[p]; own0 = Q[p] @ (JM[i] - JM[p]) * L[p]; N[i] = N[p] + off0 + (own - own0)
    g = GIRTH[:, None, None] * np.eye(3); D = np.einsum('bij,vbj->vbi', Q, X[:, None] - J[None]); dirs = AX; al = np.einsum('vbi,bi->vb', D, dirs); D = D * GIRTH[None, :, None] + (al * (L - GIRTH)[None])[..., None] * dirs[None]
    return np.einsum('vb,vbi->vi', WT, D + (N + SHIFT)[None]), N
AX = np.zeros((57, 3))
for n in RB:
    i = BI[n]
    if n in CH: d = JR[BI[CH[n]]] - JR[i]
    elif n in PAR and n in ('Head',): d = np.array([0, 0, 1.])
    elif n in PAR: d = AX[BI[PAR[n]]]
    AX[i] = d / np.linalg.norm(d)
GIRTH = np.full(57, 1.06)        # across the bone nothing is stretched but by the size of our man
_e = (BI['LEye'], BI['REye']); _X = c(human()); CROWN = 1.800; EM_ = JM[list(_e)].mean(0); ER_ = JR[list(_e)].mean(0); HS = (CROWN - ER_[2]) / (_X[:13380][:, 2].max() - EM_[2])   # our eyes and our crown
HB = [BI[n] for n in ('Head', 'MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop')]
for i in HB: GIRTH[i] = L[i] = HS
SHIFT = np.zeros((57, 3)); SHIFT[HB[0]] = ER_ - (JR[HB[0]] + (EM_ - JM[HB[0]]) * HS); SHIFT[HB[1]] = ER_ - (JR[HB[1]] + (EM_ - JM[HB[1]]) * HS)
if __name__ == '__main__':
    P0, N0 = pose(human()); fl0 = P0[np.unique(np.concatenate(FQ))][:, 2].min()
    use = np.unique(np.concatenate([np.array(f) for f in FQ])); mp = np.full(NV, -1); mp[use] = np.arange(len(use)); tri = np.array([t for f in FQ for t in ([f[0], f[1], f[2]], [f[0], f[2], f[3]])[:len(f) - 2]]); tri = mp[tri]
    print('neutral', len(use), 'height', P0[use][:, 2].max() - fl0, 'floor', fl0, 'ours: head', JR[5], N0[5])
    out = dict(p=P0[use], f=tri, w=WT[use], j=JR); names = []
    def delta(a):
        P, N = pose(human(**a)); lift = P[use][:, 2].min() - fl0; return (P - P0)[use] - [0, 0, lift], N - N0 - [0, 0, lift]
    top = lambda d: (P0[use] + d)[:, 2].max() - P0[use][:, 2].max(); H = [delta(q) for q in SHAPES['height']]; HK = [.20 / top(H[0][0]), .22 / -top(H[1][0])]; H = [(d * k, j * k) for (d, j), k in zip(H, HK)]
    def even(d): t = top(d[0]); h, r = (H[1], t / .22) if t > 0 else (H[0], -t / .20); return d[0] + h[0] * r, d[1] + h[1] * r
    for n, (a, b) in SHAPES.items():
        dp, dj = H[0] if n == 'height' else even(delta(a)); out[n + '+'] = dp; out[n + '+j'] = dj; out[n + '-'], out[n + '-j'] = H[1] if n == 'height' else even(delta(b)) if b else (-dp * .3, -dj * .3)
        print(n, 'height', [round(float((P0[use] + out[n + s])[:, 2].max() - fl0), 3) for s in '+-'], 'largest cm', [round(float(np.linalg.norm(out[n + s], axis=1).max() * 100), 1) for s in '+-'])
    for n, k, l in (('weight', 2.1, 1.5), ('muscle', 1.25, 1.2), ('age', .6, .6)):      # MakeHuman's ends are mild under clothes; its old ones have very short arms
        for t in ('+', '+j', '-', '-j'): out[n + t] = out[n + t] * (k if '+' in t else l)
    for n, a in PAIRS.items():
        x, y = n.split('*'); dp, dj = even(delta(a)); g = dict(weight=2.1, muscle=1.25); X = [out[q + '+'] / g.get(q, 1) for q in (x, y)]; XJ = [out[q + '+j'] / g.get(q, 1) for q in (x, y)]; out[n] = dp - X[0] - X[1]; out[n + 'j'] = dj - XJ[0] - XJ[1]; print(n, 'left over cm', round(float(np.linalg.norm(out[n], axis=1).max() * 100), 1))
    np.savez_compressed(OUTF, **out)
