"""The people of the farm: guards, officers, riders, farmers. Bodies, clothes, faces and hair of the Microsoft Rocketbox avatars (MIT; data/folk/folk.xz made by tools/export/folk.py, pictures in assets/models/folk), dyed and dressed anew for a cold October, with gear of our own.
One model a person, model/folk/<id>.lfm: the 57 bones of everybody (tools/cook_people.py) + 23 of the face + 4 on which gear hangs and swings. data/folk-cast says who there is, data/folk-face how the bones of each face stand in every expression (src/anim/face.cpp).
What a person is made of stands in CAST; how the stuff of a body is dyed in STUFFS."""
import json, lzma, struct, sys, functools, numpy as np
from pathlib import Path
from PIL import Image
import lf, cooklib as cl, cook_people as cp
from cook_people import ss, lin, srgb, rgba, lum, norm, noise, CUT, TWO, SKIN, HAIR, CLOTH, DETAIL
INPUTS = ['assets/models/folk/*', 'data/people/people.xz', 'data/folk/folk.xz']
HAND = (9, 13, *range(27, 57)); HANGS = [('hangL', 0, (-.17, .93, .02)), ('hangR', 0, (.17, .93, .02)), ('hangF', 3, (-.10, 1.33, -.17)), ('hangB', 3, (0, 1.30, .16))]   # belt left, belt right, chest, back
# ---- the avatars
@functools.lru_cache(1)
def folk(data): b = lzma.decompress((Path(data) / 'folk/folk.xz').read_bytes()); n = int.from_bytes(b[:4], 'little'); return json.loads(b[4:4 + n]), memoryview(b)[4 + n:]
def avatar(data, n):
    H, b = folk(data); j = H['avatars'][n]; g = lambda k: np.frombuffer(b, j[k][1], int(np.prod(j[k][2])), j[k][0]).reshape(j[k][2])
    return dict(kinds=j['kinds'], bone=np.array(j['bone']).reshape(-1, 3), pos=g('pos').T / 16000., nor=norm(g('nor').T / 127.), uv=g('uv').T.astype(float), si=g('si').T.astype(int), sw=g('sw').T / 255., tri=np.cumsum(g('tri').astype(np.int64)).reshape(-1, 3), mat=g('mat').astype(int), pose=g('pose').astype(float))
def part(A, keep):                                                                                # some triangles of an avatar as a net of their own
    t = A['tri'][keep]; u, i = np.unique(t, return_inverse=True); return dict({k: A[k][u] for k in ('pos', 'nor', 'uv', 'si', 'sw')}, tri=i.reshape(-1, 3), old=u)
def join(*L):
    L = [l for l in L if len(l['pos'])]; o = np.cumsum([0] + [len(l['pos']) for l in L]); return dict({k: np.concatenate([l[k] for l in L]) for k in ('pos', 'nor', 'uv', 'si', 'sw')}, tri=np.concatenate([l['tri'] + a for l, a in zip(L, o)]))
def dense(si, sw, n=84): w = np.zeros((len(si), n)); np.add.at(w, (np.arange(len(si))[:, None], si), sw); return w
def four(w): q = np.argsort(-w, 1)[:, :4]; s = np.take_along_axis(w, q, 1); return q, s / np.maximum(s.sum(1, keepdims=True), 1e-9)
def finer(A, extra=()):                                                                           # every triangle in four, the new points on the curve that the normals of its ends make (so arms and noses are round); seams of the picture stay closed
    P, N, T = A['pos'], A['nor'], A['tri']; n = len(P); e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, i = np.unique(e, axis=0, return_inverse=True); i = i.reshape(3, -1) + n; a, b = u.T
    w = np.unique(np.round(P * 2e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1); M = np.zeros((w.max() + 1, 3)); np.add.at(M, w, N); M = norm(M)[w]; M = np.where(((M * N).sum(1) > .6)[:, None], M, N)   # one normal a place, but not over hard edges
    d = P[b] - P[a]; p = (P[a] + P[b]) / 2 - ((d * M[a]).sum(1)[:, None] * M[a] - (d * M[b]).sum(1)[:, None] * M[b]) / 8; l = np.linalg.norm(d, axis=1, keepdims=True); p = (P[a] + P[b]) / 2 + (lambda q: q * np.minimum(1, .16 * l / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)))(p - (P[a] + P[b]) / 2)
    r = dict(pos=np.r_[P, p], nor=np.r_[N, norm(N[a] + N[b] + 1e-9)], uv=np.r_[A['uv'], (A['uv'][a] + A['uv'][b]) / 2], tri=np.concatenate([np.stack([T[:, 0], i[0], i[2]], 1), np.stack([i[0], T[:, 1], i[1]], 1), np.stack([i[2], i[1], T[:, 2]], 1), np.stack([i[0], i[1], i[2]], 1)])); W = dense(A['si'], A['sw']); r['si'], r['sw'] = four(np.r_[W, (W[a] + W[b]) / 2])
    for k in extra: r[k] = np.r_[A[k], np.maximum(A[k][a], A[k][b]) if A[k].dtype.kind == 'b' else (A[k][a] + A[k][b]) / 2]
    return r
def islands(T, n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; return connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), shape=(n, n)), directed=False)[1]
GROUPS = dict(torso=(0, 1, 2, 3, 6, 10), arm=(7, 8, 11, 12), hand=HAND, leg=(14, 15, 18, 19), foot=(16, 17, 20, 21), neck=(4, 5)); GN = list(GROUPS)
def regions(A):                                                                                   # what every piece of the picture of a body belongs to: by the bones it hangs on. Number of GROUPS for each point
    W = dense(A['si'], A['sw']); l = islands(A['tri'], len(A['pos'])); S = np.zeros((l.max() + 1, len(GROUPS))); np.add.at(S, l, np.stack([W[:, list(g)].sum(1) for g in GROUPS.values()], 1)); return S.argmax(1)[l], l
# ---- bigger, thicker
def grown(P, si, sw, b, k, w, belly=0., muscle=0.):                                               # P: standing pose of the 180 cm man. k: size, w: -1 thin .. 1 heavy
    W = dense(si, sw); o = np.zeros_like(P); body = 1 + .15 * max(w, 0) + .10 * min(w, 0) + .05 * muscle; limb = 1 + .10 * max(w, 0) + .10 * min(w, 0) + .07 * muscle; done = np.zeros(len(P))
    for i in range(4): m = W[:, i]; q = P - b[i]; q = q * [body, 1, 1 + (body - 1) * 1.25]; o += (q + b[i]) * m[:, None]; done += m
    for i, e in ((7, 8), (8, 9), (11, 12), (12, 13), (14, 15), (15, 16), (18, 19), (19, 20)): u = norm((b[e] - b[i])[None])[0]; q = P - b[i]; al = (q @ u)[:, None] * u; f = limb if i < 14 else 1 + (limb - 1) * 1.15; o += (b[i] + al + (q - al) * f) * W[:, i][:, None]; done += W[:, i]
    for i in (6, 10): g = 1 + (body - 1) * .5; o += ((P - b[i]) * g + b[i]) * W[:, i][:, None]; done += W[:, i]
    o += P * (1 - done)[:, None]
    if belly: f = np.exp(-((P[:, 1] - 1.09) / .13) ** 2) * ss(.02, -.10, P[:, 2]) * W[:, :4].sum(1) * np.exp(-(P[:, 0] / .16) ** 2); o[:, 2] -= f * belly * .085
    return o * k
# ---- heads
def head_of(data, n, hat=True):                                                                   # face, mouth, hair planes of an avatar, without its eyes; where the balls of the eyes sit
    A = avatar(data, n); H = part(A, np.isin(A['mat'], [i for i, k in enumerate(A['kinds']) if 'head' in k])); l = islands(H['tri'], len(H['pos'])); U = H['uv']; what = np.zeros(len(U), int); eyes = {}   # 0 face, 1 mouth inside, 2 painted things that hang on it (tails, knots, brims)
    main = np.bincount(l).argmax()
    for q in range(l.max() + 1):
        m = l == q; a, b = U[m].min(0), U[m].max(0)
        if q == main: continue
        if m.sum() in range(60, 90) and np.linalg.norm(H['pos'][m].mean(0) - A['bone'][23 + (H['pos'][m][:, 0].mean() > 0)] - [0, 0, -.012]) < .009: what[m] = 9; P = H['pos'][m]; s = 0 if P[:, 0].mean() < 0 else 1; f = np.c_[2 * P, np.ones(len(P))]; x = np.linalg.lstsq(f, (P ** 2).sum(1), rcond=None)[0]; eyes[s] = (x[:3], float(np.sqrt(x[3] + x[:3] @ x[:3]))); continue
        what[m] = 1 if b[0] < .205 and a[1] > .6 else 2
    e = what[H['tri'][:, 0]]; F = part(H, e != 9); F['what'] = what[F['old']]; O = part(A, np.isin(A['mat'], [i for i, k in enumerate(A['kinds']) if 'opacity' in k])); return A, F, O, eyes
def eye_ball(c, r, side):                                                                         # the front of the ball, with the bulge of the cornea; the picture lies straight on it
    a = np.linspace(0, 1.45, 13); k = 24; P = [[0, 0, -1]]
    for x in a[1:]: q = np.arange(k) / k * 2 * np.pi; P += list(np.stack([np.sin(x) * np.cos(q), np.sin(x) * np.sin(q), np.full(k, -np.cos(x))], 1))
    P = np.array(P); r2 = np.hypot(P[:, 0], P[:, 1]); T = [[0, 1 + (i + 1) % k, 1 + i] for i in range(k)]
    for j in range(len(a) - 2): o = 1 + j * k; T += [t for i in range(k) for t in ([o + i, o + (i + 1) % k, o + k + i], [o + (i + 1) % k, o + k + (i + 1) % k, o + k + i])]
    n = P.copy(); P = P * (r - .0004 + .00055 * np.exp(-(r2 / .42) ** 4))[:, None]; n = norm(n + np.c_[P[:, :2] * 28 * np.exp(-(r2 / .42) ** 2)[:, None], np.zeros(len(P))]); b = 23 + side; return dict(pos=P + c, nor=n, uv=.5 + np.c_[P[:, 0], -P[:, 1]] / r * .5, si=np.tile([b, 0, 0, 0], (len(P), 1)), sw=np.tile([1., 0, 0, 0], (len(P), 1)), tri=np.array(T))
def loops(T):                                                                                     # open edges of a net, in order
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]).tolist(); have = {(a, b) for a, b in e}; go = {a: b for a, b in have if (b, a) not in have}; R = []
    while go:
        a, b = go.popitem(); r = [a]
        while b in go: r.append(b); b = go.pop(b)
        R.append(r)
    return R
def lids(F, c, ball):                                                                               # upper and lower rim of the opening round one eye as seen from before: a small picture of the depth of the skin and of the ball. From the nose outwards; places, and the points of the face beside them
    from scipy.spatial import cKDTree; s = 1e-4; W, H = 560, 340; o = c + [-.028, -.017, 0]
    def depth(P, T):
        z = np.full((H, W), 9.); q = P[T]; q = q[(np.abs(q.mean(1) - c)[:, :2] < [.034, .024]).all(1) & (q.mean(1)[:, 2] < c[2] + .004)]
        for t in q:
            u = (t[:, :2] - o[:2]) / s; x0, y0 = np.maximum(np.floor(u.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(u.max(0)).astype(int), [W - 1, H - 1]); d = (u[1, 0] - u[0, 0]) * (u[2, 1] - u[0, 1]) - (u[2, 0] - u[0, 0]) * (u[1, 1] - u[0, 1])
            if x1 < x0 or y1 < y0 or abs(d) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); a = ((X - u[0, 0]) * (u[2, 1] - u[0, 1]) - (u[2, 0] - u[0, 0]) * (Y - u[0, 1])) / d; b = ((u[1, 0] - u[0, 0]) * (Y - u[0, 1]) - (X - u[0, 0]) * (u[1, 1] - u[0, 1])) / d; k = (a >= 0) & (b >= 0) & (a + b <= 1); v = z[y0:y1 + 1, x0:x1 + 1]; e = t[0, 2] * (1 - a - b) + t[1, 2] * a + t[2, 2] * b; v[k] = np.minimum(v[k], e[k])
        return z
    f = F['tri'][F['what'][F['tri'][:, 0]] == 0]; zs, ze = depth(F['pos'], f), depth(ball['pos'], ball['tri']); see = ze < zs; mid = int(.017 / s); up, low = [], []
    for x in range(0, W, 6):
        y = np.flatnonzero(see[max(mid - 70, 0):mid + 90, x]) + max(mid - 70, 0)
        if len(y) < 4: continue
        a, b = y.max(), y.min(); up.append([o[0] + x * s, o[1] + (a + 1) * s, min(zs[min(a + 2, H - 1), x], ze[a, x]) - .0002]); low.append([o[0] + x * s, o[1] + b * s, min(zs[max(b - 2, 0), x], ze[b, x]) - .0002])
    if len(up) < 12: return None
    up, low = np.array(up), np.array(low); g = np.argsort(up[:, 0] * np.sign(c[0])); up, low = up[g], low[g]
    for q in (up, low): q[2:-2] = (q[:-4] + q[1:-3] + q[2:-2] + q[3:-1] + q[4:]) / 5
    sk = np.unique(f); T = cKDTree(F['pos'][sk]); return up, low, sk[T.query(up)[1]], sk[T.query(low)[1]]
# ---- who there is. body/head: avatars. fat -1..1, belly, muscle; dye: colour (sRGB) of torso, arm, leg, hand (None = bare), foot; weave of torso and legs (cp.STUFF); wear 0..1; hat; got: gear; walk: stride sway bounce toe wide slump arms chin limp
_W = dict(plain=(.98, .01, .006, .03, 0, 0, 1.15, 0, 0), heavy=(.9, .045, .004, .2, .035, -.03, .8, 0, 0), stiff=(1.04, 0, -.004, .03, .01, -.05, .8, -.03, 0), young=(1.06, .012, .012, .02, -.005, .06, 1.25, .04, 0), old=(.84, .02, -.006, .12, .02, .17, .55, .06, .08), sad=(.93, .015, 0, .06, .005, .14, .7, .12, 0), woman=(.97, .03, .002, .02, -.018, -.02, .9, 0, 0), woman2=(1.02, .012, .003, .03, -.008, 0, .85, -.01, 0), lame=(.9, .03, 0, .1, .015, .06, .9, .02, .3))
def C(kind, body, head, tall, age, fat, walk, dye, weave=(0, 0), hat='', got=(), belly=0., muscle=0., eye='brown', wear=.5, beard=0., grey=0., tape=.0, hair='', tan=1.): return dict(kind=kind, body=body, head=head, tall=tall, age=age, fat=fat, walk=_W[walk], dye=dye, weave=weave, hat=hat, got=got, belly=belly, muscle=muscle, eye=eye, wear=wear, beard=beard, grey=grey, tape=tape, hair=hair, tan=tan)
CAST = dict(                                                                                      # who takes which post says ORDER
    tully=C('guard', 'Gardener_Male_01', 'Male_Adult_05', 1.76, 59, .5, 'heavy', ('#4a3d28', '#46391f', '#37352f', '#3b2f22', '#2b2620'), (0, 11), 'beanie:#2e3a2c', ('radio', 'lamp'), .5, 0, 'blue', .8, .4, .45),
    wade=C('guard', 'Military_Male_04', 'Military_Male_04', 1.84, 35, .1, 'plain', ('#5a563f', '#4e4c38', '#4a4836', '#34312a', '#4c3e2c'), (2, 0), 'cap:#4a4838', ('radio', 'headset', 'sling'), 0, .3, 'hazel', .6, .5),
    beck=C('guard', 'Male_Adult_18', 'Male_Adult_11', 1.79, 20, -.6, 'young', ('#5b5a5c', '#58575a', '#26282d', None, '#3a3630'), (5, 11), 'beanie:#23262e', ('rig', 'radio', 'scarf'), 0, 0, 'green', .5, .05),
    cole=C('guard', 'Police_Male_02', 'Military_Male_02', 1.80, 45, .35, 'heavy', ('#33342f', '#393a35', '#33342f', '#2a2826', '#242220'), (2, 0), '', ('radio', 'headset'), .1, .5, 'brown', .5, .7),
    luis=C('guard', 'Male_Adult_04', 'Male_Adult_17', 1.70, 35, .05, 'plain', ('#3a3f34', '#383d33', '#4a4234', '#2c2a28', '#3b342c'), (4, 0), '', ('radio', 'pack'), 0, 0, 'brown', .5, .7),
    jun=C('guard', 'Construction_Male_06', 'Business_Male_02', 1.73, 30, -.2, 'stiff', ('#3f4752', '#3c444f', '#33363c', None, '#4c4336'), (0, 0), '', ('headset', 'lamp', 'glasses'), 0, 0, 'dark', .35, .05),
    erik=C('guard', 'Construction_Male_02', 'Male_Adult_16', 1.87, 25, -.4, 'young', ('#5a4a33', '#574730', '#3a3f48', '#4c4030', '#3c3226'), (0, 11), 'beanie:#5b2f26', ('radio', 'sling', 'scarf'), 0, 0, 'blue', .6, .15),
    marcus=C('guard', 'Medical_Male_02', 'Male_Adult_12', 1.91, 35, 0, 'stiff', ('#3b4031', '#393e30', '#2f322e', '#26241f', '#26241f'), (4, 4), '', ('radio', 'lamp'), 0, .5, 'dark', .5, .45, tape=.3),
    fitch=C('guard', 'Fire_Male_06', 'Male_Adult_13', 1.85, 42, .6, 'sad', ('#5d4c35', '#5a4932', '#4a4032', '#2b2824', '#2a2622'), (0, 0), 'beanie:#33353a', ('radio',), .4, .2, 'grey', .9, .9, tape=.25),
    orrin=C('guard', 'Construction_Male_02', 'Business_Male_07', 1.77, 65, -.3, 'old', ('#474b42', '#454940', '#403a31', '#3a2f24', '#372e25'), (0, 0), 'cap:#4e4433', ('lamp', 'radio', 'scarf'), .2, 0, 'blue', .8, .6, .6),
    dana=C('guard', 'Security_Female_01', 'Female_Adult_02', 1.72, 35, -.1, 'woman2', ('#33373d', '#31353b', '#3b3a33', '#24231f', '#24221f'), (4, 0), 'beanie:#3c3a36', ('radio', 'rig'), 0, .2, 'hazel', .45),
    carla=C('guard', 'Medical_Female_03', 'Female_Adult_11', 1.67, 29, .1, 'woman', ('#5a2f28', '#572d26', '#30333a', '#2a2724', '#2c2722'), (4, 11), '', ('radio', 'lamp'), 0, 0, 'dark', .5, tape=.28),
    boyd=C('guard', 'Police_Male_02', 'Police_Male_07', 1.88, 31, .2, 'heavy', ('#4b4636', '#5a4c3c', '#494535', '#2a2826', '#33291f'), (2, 0), 'cap:#2c2d2c', ('radio', 'headset', 'sling'), 0, .8, 'hazel', .6, .6),
    hollis=C('guard', 'Delivery_Male_01', 'Delivery_Male_01', 1.82, 38, .2, 'plain', ('#6a4038', '#6a4038', '#3b4048', '#4a3a28', '#4a3a29'), (1, 11), 'own', ('rig', 'lamp'), .2, .3, 'brown', .7, .3),
    petra=C('guard', 'Female_Adult_04', 'Female_Adult_17', 1.75, 41, 0, 'woman2', ('#4a3627', '#483426', '#4b4a3c', '#2a2622', '#2b251f'), (3, 0), 'beanie:#474b44', ('radio', 'sling', 'scarf'), 0, .2, 'grey', .7),
    nils=C('guard', 'Construction_Male_08', 'Business_Male_04', 1.78, 56, .8, 'heavy', ('#59543a', '#4a463c', '#373b42', '#5a4b34', '#4b3d2c'), (2, 11), 'cap:#33413a', ('radio', 'lamp', 'pack'), .8, .2, 'blue', .85, .7, .4),
    ramos=C('guard', 'Male_Adult_20', 'Wood_Male_01', 1.74, 44, .3, 'plain', ('#42362a', '#42362a', '#33353a', None, '#2f2a24'), (5, 11), 'own', ('rig', 'radio'), .3, .2, 'brown', .75, .6),
    harlan=C('officer', 'Police_Male_03', 'Male_Adult_03', 1.82, 64, .3, 'old', ('#33373c', '#33373c', '#33363c', None, '#1f1c1a'), (1, 1), '', ('radio',), .35, 0, 'blue', .15, .2),
    vance=C('officer', 'Medical_Male_02', 'Medical_Male_03', 1.79, 52, .2, 'stiff', ('#2c3440', '#2a323e', '#26282c', '#201e1c', '#1f1c1a'), (4, 1), '', ('radio', 'headset'), .3, 0, 'grey', .15, .5, .3, tape=.02),
    dale=C('rider', 'Construction_Male_02', 'Business_Male_07', 1.79, 61, .4, 'lame', ('#3d4a55', '#3b4853', '#4a443a', None, '#4a3d2d'), (11, 0), 'cap:#6a5a3e', (), .5, 0, 'grey', .8, .8, .8),
    kay=C('rider', 'Female_Adult_14', 'Female_Adult_14', 1.66, 24, -.2, 'woman', ('#6a6258', '#6a6258', '#3a4454', None, '#4a4038'), (9, 11), '', (), 0, 0, 'green', .3),
    thib=C('rider', 'Delivery_Male_01', 'Medical_Male_03', 1.74, 47, .7, 'heavy', ('#445a4a', '#445a4a', '#3b4048', None, '#4a3a29'), (1, 11), 'beanie:#6a4a2a', ('scarf',), .8, 0, 'brown', .6, .7),
    reese=C('rider', 'Male_Adult_12', 'Male_Adult_08', 1.70, 34, -.1, 'plain', ('#46566a', '#46566a', '#4a4438', None, '#3a332c'), (11, 0), '', (), 0, .2, 'hazel', .5, .35),
    micah=C('rider', 'Male_Adult_20', 'Male_Adult_01', 1.81, 19, -.7, 'young', ('#5a3034', '#5a3034', '#33353c', None, '#5a5650'), (5, 11), '', (), 0, 0, 'brown', .35),
    joy=C('rider', 'Female_Adult_04', 'Female_Adult_12', 1.63, 29, .2, 'woman', ('#3a4a44', '#384842', '#3a3d48', None, '#3c332a'), (3, 11), '', (), 0, 0, 'hazel', .3),
    ruth=C('farmer', 'Medical_Female_03', 'Female_Adult_09', 1.68, 48, .3, 'woman2', ('#5c5a3e', '#5a583c', '#3f4a58', '#6a5636', '#3a3a2c'), (4, 11), 'beanie:#8a7c60', ('lamp',), 0, 0, 'blue', .85, 0, .5, tape=.02),
    orrin2=C('farmer', 'Male_Adult_05', 'Business_Male_07', 1.77, 65, -.2, 'old', ('#6a5a42', '#4a5648', '#4a4a48', '#5a4a30', '#3c3226'), (0, 11), 'beanie:#5a5044', ('scarf',), .2, 0, 'blue', .85, .9, .9))
def V(body, face, hat, tall, age, fat, walk, got):                                                # a further man who shares his clothes' picture with one and his face with another, but neither with somebody who has both: a mesh, no picture
    a, b = CAST[body], CAST[face]; h = CAST[hat]['hat'] if hat else ''; return dict(a, kind='guard', head=b['head'], tall=tall, age=age, fat=fat, walk=_W[walk], hat=h, got=got, bt=body, ft=face, ht=hat, **{k: b[k] for k in ('eye', 'beard', 'grey', 'hair', 'tan')})
CAST |= dict(tessier=V('thib', 'vance', '', 1.77, 52, .8, 'heavy', ('lamp',)), wendt=V('erik', 'micah', 'dale', 1.79, 27, .1, 'plain', ('lamp', 'radio')), sutter=V('nils', 'reese', 'fitch', 1.75, 34, .2, 'stiff', ('radio', 'scarf')), novak=V('fitch', 'luis', '', 1.80, 36, .1, 'plain', ('radio', 'pack')),
    baptiste=V('boyd', 'marcus', 'beck', 1.86, 33, .2, 'heavy', ('radio', 'sling')), keane=V('luis', 'orrin', 'nils', 1.78, 63, .1, 'old', ('radio', 'sling')), odom=V('hollis', 'wade', 'tully', 1.81, 37, 0, 'plain', ('rig', 'radio')), mercer=V('cole', 'fitch', 'boyd', 1.83, 44, .2, 'stiff', ('radio', 'headset')),
    renner=V('marcus', 'erik', 'thib', 1.85, 26, -.2, 'young', ('lamp', 'radio')), quist=V('orrin2', 'harlan', 'orrin2', 1.74, 64, -.1, 'old', ('scarf',)), albee=V('tully', 'beck', 'wade', 1.73, 22, -.3, 'young', ('radio', 'lamp')))
OWN = [n for n, c in CAST.items() if 'bt' not in c]                                              # those with pictures of their own
ORDER = 'tully wade beck cole carla jun dana marcus orrin erik tessier wendt hollis sutter novak baptiste keane odom mercer renner quist albee boyd nils luis ramos fitch petra'.split()   # src/mind/men.cpp takes the guards in this order: Dunphy, Brandt, Amsden, Pell, Ortiz (a woman), the technician, Colby (a woman), Moody, Fitch, Grady; Voss, Lamb, Teague and Burke come with the truck
CLOSE = ORDER[:8] + ['harlan']                                                                    # these one meets most often: cloth twice as fine
HEAL = dict(Military_Male_04=[(.14, .52, .21, .635), (.795, .53, .87, .64), (.605, .60, .655, .695), (.465, .35, .53, .38), (.55, .92, .60, .965)], Police_Male_02=[(.43, .255, .565, .315), (.39, .42, .485, .47)], Medical_Male_02=[(.385, .275, .61, .34), (.545, .48, .60, .55), (.825, .51, .885, .575)], Fire_Male_06=[(.425, .23, .565, .29)],
    Security_Female_01=[(.425, .225, .575, .28), (.375, .465, .44, .505)], Police_Male_03=[(.10, .465, .175, .555), (.825, .465, .90, .555), (.54, .415, .60, .48), (.41, .455, .47, .48)]); HEAL['Medical_Female_03'] = HEAL['Medical_Male_02']
# ---- pictures
lu = lambda a: a[..., :3] @ np.array([.25, .62, .13])
def hexed(s): return lin(np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255.)
def where(assets):
    import os
    for p in (Path(assets) / 'models/folk', Path(os.environ.get('LF_FOLK', '/nowhere'))):
        if p.exists(): return p
    raise RuntimeError('assets/models/folk is missing: see docs/CREDITS.md, Microsoft Rocketbox')
def pic(assets, n, size=2048, mode='RGB'):
    for e in ('webp', 'jpg', 'png'):
        p = where(assets) / f'{n}.{e}'
        if p.exists(): return np.asarray(Image.open(p).convert(mode).resize((size, size), Image.LANCZOS), np.float32) / 255
    return None
def blur(a, s): from scipy.ndimage import gaussian_filter; return gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='nearest')
def heal(a, box):                                                                                 # letters and badges go: the cloth beside them grows over the place, its fine grain comes from just above or below
    h, w = a.shape[:2]; x0, y0, x1, y1 = (int(round(v * s)) for v, s in zip(box, (w, h, w, h))); H, W = y1 - y0, x1 - x0; e = max(4, H // 12); X, Y = np.meshgrid(np.linspace(0, 1, W), np.linspace(0, 1, H)); X, Y = X[..., None], Y[..., None]; edge = lambda q, ax: np.median(q, ax)
    T, B, L, R = edge(a[y0 - e:y0, x0:x1], 0), edge(a[y1:y1 + e, x0:x1], 0), edge(a[y0:y1, x0 - e:x0], 1), edge(a[y0:y1, x1:x1 + e], 1); sm = lambda v: cl_smooth(v, max(3, len(v) // 10)); T, B, L, R = map(sm, (T, B, L, R)); u = (T[None] * (1 - Y) + B[None] * Y); v = (L[:, None] * (1 - X) + R[:, None] * X); wx, wy = np.minimum(X, 1 - X) + .03, np.minimum(Y, 1 - Y) + .03; f = (u / wy + v / wx) / (1 / wy + 1 / wx)
    s = y1 + e if y1 + e + H < h else y0 - H - e; q = a[s:s + H, x0:x1]; f = f + (q - blur(q, 6)) * .8; a[y0:y1, x0:x1] = np.clip(f, 0, 1)
def cl_smooth(v, s): from scipy.ndimage import gaussian_filter1d; return gaussian_filter1d(v, s, axis=0, mode='nearest')
def paint(A, tris, val, n=1024, back=0.):                                                         # one number per triangle -> picture, grown over its edges
    from PIL import ImageDraw; from scipy.ndimage import grey_dilation; im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im); U = A['uv'][tris] * n
    for t, v in zip(U, np.broadcast_to(val, len(tris))): d.polygon([tuple(p) for p in t], fill=int(v))
    a = np.asarray(im).copy()
    for _ in range(6): g = grey_dilation(a, (5, 5)); a = np.where(a == 0, g, a)
    return a
def spread(A, tris, v, n=512):                                                                    # a value per point, painted into the picture
    from scipy.interpolate import griddata; u = np.unique(tris); s = A['uv'][u] * n; Y, X = np.mgrid[:n:4, :n:4]; g = griddata(s, v[u], (X, Y), 'linear'); m = griddata(s, v[u], (X, Y), 'nearest'); return np.asarray(Image.fromarray(np.where(np.isnan(g), m, g).astype(np.float32)).resize((n, n), Image.BILINEAR))
def up(a, n): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BILINEAR))
FACEBOX = (.355, .335, .415, .37)                                                                 # cheek
def skin_tone(assets, head): a = lin(pic(assets, head + '__head_color', 1024)); x0, y0, x1, y1 = (int(v * 1024) for v in FACEBOX); return np.median(a[y0:y1, x0:x1].reshape(-1, 3), 0)
def body_paint(out, assets, data, who):
    c = CAST[who]; n = 2048; A = avatar(data, c['body']); B = part(A, np.isin(A['mat'], [i for i, k in enumerate(A['kinds']) if k == 'body'])); r, _ = regions(B); rt = r[B['tri'][:, 0]]; reg = paint(B, B['tri'], rt + 1); reg = np.asarray(Image.fromarray(reg).resize((n, n), Image.NEAREST)); a = pic(assets, c['body'] + '__body_color', n).copy(); N = pic(assets, c['body'] + '__body_normal', 1024).copy(); s = pic(assets, c['body'] + '__body_specular', 1024, 'L')
    for b in HEAL.get(c['body'], []): heal(a, b); heal(N, b)
    a = lin(a); L = lu(a); o = a.copy(); skin = np.asarray(cp.fair(skin_tone(assets, c['head']) * c['tan'])); skin = lu(skin) + (skin - lu(skin)) * .90; glove = np.zeros((n, n), bool); isskin = np.zeros((n, n), np.float32)
    red = np.clip((a[..., 0] / np.maximum(a[..., 2], 1e-4) - 1.9) * 2.2, 0, 1) * (L > .03)          # skin among cloth
    for name, col in zip(('torso', 'arm', 'leg', 'hand', 'foot'), c['dye']):
        m = reg == GN.index(name) + 1
        if not m.any(): continue
        if name == 'hand':
            q = L[m]; md = max(np.median(q[q > .004]) if (q > .004).any() else .1, .01)
            if col is None:
                sk = m & (red > .4); f = a / np.maximum(blur(np.where(m[..., None], a, md), 60), .01); o[m] = (np.clip(f, .4, 1.7)[m] ** .9) * skin * .93; isskin[m] = 1
            else: f = np.clip(L / np.maximum(blur(np.where(m, L, md), 40), .01), .45, 1.6); o[m] = hexed(col) * (f[m] ** .55)[:, None]; glove |= m
            continue
        q = L[m]; q = q[q > .002]; md = np.median(q) if len(q) else .05; f = np.clip(L[m] / md, .12, 1.15 if name == 'foot' else 14) ** (.8 if md > .02 else .62); tape = f > 2.6; own = hexed(col)
        f = np.where(tape, 1, f); v = own * f[:, None]; v = np.where(tape[:, None], np.maximum(own * 1.3, c['tape'] * np.array([.92, .95, 1.]) * np.clip(L[m] / np.maximum(md, .01) / 8, .5, 1.3)[:, None]), v); sat = np.clip((a[m].max(1) - a[m].min(1)) / np.maximum(a[m].max(1), 1e-4), 0, 1); v = v * (.62 if name == 'foot' else .9); o[m] = v * .9 + .1 * np.minimum(a[m] * (lu(own) / md), own.max() * 3)
        if name in ('torso', 'arm') and c['dye'][3] is None and c['body'] in ('Male_Adult_20',): k = m & (blur(red * (L > .11), 3) > .5); o[k] = skin * np.clip(L[k] / max(np.median(L[k]) if k.any() else 1, .01), .5, 1.5)[:, None]; isskin[k] = 1
    if c['body'] in ('Delivery_Male_01',):                                                        # checked shirt keeps its checks in the new colours
        m = np.isin(reg, (1, 2)); t = a * (hexed(c['dye'][0]) / np.maximum(np.median(a[m], 0), .01)); o[m] = np.clip(t[m], 0, .6)
    y = up(spread(B, B['tri'], B['pos'][:, 1]), n); front = up(spread(B, B['tri'], B['pos'][:, 2]), n); w = c['wear']; big, mid, fine = noise(n, n, 160, 3 + len(who)), noise(n, n, 24, 5), noise(n, n, 4, 7); cloth = (reg > 0) & (isskin == 0)
    mud = np.clip(ss(.55, .02, y) * 1.15 + big * .5 + mid * .4 - .92 + .22 * (w - .5), 0, 1) * cloth * w; earth = np.array([.085, .062, .042]); o = o * (1 - .75 * mud[..., None]) + earth * (.7 + .6 * fine[..., None]) * .75 * mud[..., None]                # October mud up the legs
    grime = np.clip(mid * .9 + fine * .35 - .62, 0, 1) * cloth * w; o = o * (1 - .5 * grime[..., None]); pale = np.clip(np.abs(N * 2 - 1)[..., :2].sum(-1) * .8, 0, .5); pale = up(blur(pale, 1.5), n) * cloth * w * .5; o = o * (1 + pale[..., None]) + pale[..., None] * .012   # rubbed pale on creases and seams
    o = np.clip(o * (.93 + .14 * big[..., None]), .003, .8); T = f'folk/{who}'; near_ = who in CLOSE[:4]; cloth_tex(out, T, o, (2048, 2048) if near_ else (2048, 1024))
    k = lambda v, d=1024: np.asarray(Image.fromarray(v.astype(np.float32)).resize((d, d), Image.BILINEAR)); cl.texture(out, T + '_n', rgba(N), 'normal', size=1024 if near_ else (1024, 512), flip=FLIP)
    lea = k((reg == GN.index('foot') + 1) | glove & (c['weave'][0] != 9)); sk = k(isskin); rough = np.clip(.90 - .45 * s - .22 * lea * (1 - s), .3, .96) if c['weave'][0] != 3 else np.clip(.74 - .35 * s, .3, .9); rough = rough * (1 - sk) + (.52 - .1 * s) * sk; rough = np.clip(rough + .3 * k(mud), .2, .97); cl_surface(out, T + '_s', rough, np.clip(s - .75, 0, 1) * 2 * (1 - sk) * 0, sk * .35, 512 if near_ else 256)
    return f'paint {who}'
def bc1(a):                                                                                       # half the bytes of BC7; on cloth, over which a weave lies anyway, nobody sees it
    h, w = a.shape[:2]; B = a[..., :3].astype(np.float32).reshape(h // 4, 4, w // 4, 4, 3).transpose(0, 2, 1, 3, 4).reshape(-1, 16, 3); mid = B.mean(1, keepdims=True); d = B - mid; C = np.einsum('bij,bik->bjk', d, d); x = np.abs(d).max(1) * [1, 1.01, .99] + 1e-3; x = x.astype(np.float32)
    for _ in range(6): x = np.einsum('bij,bj->bi', C, x); x = x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-6)
    t = np.einsum('bij,bj->bi', d, x); lo, hi = t.min(1, keepdims=True), t.max(1, keepdims=True); e = (hi - lo) / 16; E = [mid[:, 0] + x * (hi - e), mid[:, 0] + x * (lo + e)]; K = np.array([31, 63, 31], np.float32); W3 = np.array([1, 0, 2 / 3, 1 / 3], np.float32)
    def pick(E):
        Q = [np.clip(np.rint(np.clip(e, 0, 255) / 255 * K), 0, K).astype(np.uint32) for e in E]; q = [v[:, 0] << 11 | v[:, 1] << 5 | v[:, 2] for v in Q]; f = q[0] < q[1]; c0, c1 = np.where(f, q[1], q[0]), np.where(f, q[0], q[1]); un = lambda c: np.stack([c >> 11, c >> 5 & 63, c & 31], 1) / K * 255; P = un(c0)[:, None] * W3[None, :, None] + un(c1)[:, None] * (1 - W3)[None, :, None]; D = ((B[:, :, None] - P[:, None]) ** 2).sum(-1); i = D.argmin(-1); i[c0 == c1] = 0; return c0, c1, i, np.take_along_axis(D, i[..., None], 2)[..., 0].sum(1)
    o = pick(E); w_ = W3[o[2]]; aa, bb, ab = (w_ * w_).sum(1), ((1 - w_) ** 2).sum(1), (w_ * (1 - w_)).sum(1); de = aa * bb - ab * ab; ok = de > 1e-3; de = np.where(ok, de, 1)[:, None]; X, Y = np.einsum('bi,bij->bj', w_, B), np.einsum('bi,bij->bj', 1 - w_, B); E2 = [np.where(ok[:, None], (X * bb[:, None] - Y * ab[:, None]) / de, mid[:, 0]), np.where(ok[:, None], (Y * aa[:, None] - X * ab[:, None]) / de, mid[:, 0])]; o2 = pick(E2); z = o2[3] < o[3]
    c0, c1, i = np.where(z, o2[0], o[0]), np.where(z, o2[1], o[1]), np.where(z[:, None], o2[2], o[2]); r = np.empty((len(B), 2), '<u4'); r[:, 0] = c0 | c1 << 16; r[:, 1] = (i.astype(np.uint32) << (2 * np.arange(16, dtype=np.uint32))).sum(1, dtype=np.uint32); return r.tobytes()
def cloth_tex(out, name, col, size):                                                              # colour (linear) without holes, written as BC1
    a = np.asarray(col, np.float32)[..., :3]; w, h = size
    while a.shape[1] > w: a = (a[:, ::2] + a[:, 1::2]) / 2
    while a.shape[0] > h: a = (a[::2] + a[1::2]) / 2
    g = np.random.default_rng(1); bs = []; m = int(np.log2(max(w, h))) + 1
    for _ in range(m):
        q = np.clip(srgb(np.clip(a, 0, 1)) * 255 + g.random(a.shape, np.float32)[..., :1] * .8 + .1, 0, 255); y, x = max(4, q.shape[0]), max(4, q.shape[1]); q = q[np.arange(y) % q.shape[0]][:, np.arange(x) % q.shape[1]]; bs.append(bc1(q)); 
        if a.shape[1] > 1: a = (a[:, ::2] + a[:, 1::2]) / 2
        if a.shape[0] > 1: a = (a[::2] + a[1::2]) / 2
    p = Path(out) / 'tex' / (name + '.lft'); p.parent.mkdir(parents=True, exist_ok=True); lf.write_texture(p, 'BC1s', w, h, b''.join(bs), 1, m, 0); return name
def cl_surface(out, name, rough, metal, thin, size=512): cp.surface(out, name, rough, metal, thin, size=size)
FLIP = False
# ---- the picture of a head. All avatars share one layout: eyes at (.43, .28), mouth (.5, .405), ears (.25, .355), all in 0..1 of the picture
def blob(U, V, x, y, rx, ry): return np.exp(-((np.abs(U - .5) - abs(x - .5)) / rx) ** 2 - ((V - y) / ry) ** 2)   # on both sides of the face
def hairy(a, tone):                                                                               # where hair grows, 0..1: on the skull, and separately as beard. From how much darker (or for grey and fair hair: how much less red) the picture is than the cheek
    n = len(a); V, U = np.mgrid[:n, :n] / float(n); L = np.log(np.maximum(lu(a), 1e-4)) - np.log(lu(tone)); red = np.log(np.maximum(a[..., 0], 1e-4) / np.maximum(a[..., 2], 1e-4)) - np.log(tone[0] / tone[2]); d = np.maximum(-L - .45, (np.abs(red) - .55) * 1.3); rough = blur(np.abs(L - blur(L, 3)), 5); d = blur(np.clip(d * 1.4 + (rough - .06) * 5, 0, 1), 4)
    face = ((np.abs(U - .5) < .155 + .02 * ss(.24, .12, V)) & (V > .15) & (V < .52)) ; ear = (np.abs(np.abs(U - .5) - .25) < .055) & (V > .29) & (V < .44); skull = ss(.35, .6, d) * ~face * ~ear * ss(.50, .44, V) * (V < .5); beard = ss(.25, .55, blur(np.clip(-L - .28, 0, 1), 3) * 1.6) * ss(.355, .375, V) * ss(.56, .50, V) * (np.abs(U - .5) < .19) * (1 - np.exp(-((U - .5) / .052) ** 4 - ((V - .405) / .017) ** 4)); return skull, beard
def strokes(n, count, seed, long, dirf, keep):                                                    # single hairs drawn as thin lines
    from PIL import ImageDraw; g = np.random.default_rng(seed); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); x, y = g.random((2, count)); k = keep[(y * len(keep)).astype(int), (x * len(keep)).astype(int)] > g.random(count)
    for a, b, l, t, v in zip(x[k], y[k], g.random(k.sum()), g.normal(0, .45, k.sum()), g.random(k.sum())): u, w = dirf(a, b); c, s = np.cos(t), np.sin(t); L = long * (.5 + l); d.line([(a * n, b * n), ((a + (u * c - w * s) * L) * n, (b + (u * s + w * c) * L) * n)], fill=int(130 + 125 * v), width=1)
    return np.asarray(im, np.float32) / 255
def face_paint(out, assets, data, who):
    c = CAST[who]; n = 2048; H = c['head'] + '__head_'; a = lin(pic(assets, H + 'color', n)); N = pic(assets, H + 'normal', 1024); s = pic(assets, H + 'specular', 1024, 'L'); g = np.random.default_rng(sum(who.encode())); V, U = np.mgrid[:n, :n] / float(n); x0, y0, x1, y1 = (int(v * n) for v in FACEBOX); tone = np.median(a[y0:y1, x0:x1].reshape(-1, 3), 0); up_ = V < .70
    if c['head'] == 'Military_Male_02':                                                           # his field cap: the pattern of an army off, his crew's black on
        L = lu(a); e = srgb(a); q = ss(.47, .50, V) * (1 - ss(.27, .36, (e[..., 0] - e[..., 2]) / np.maximum(e.max(-1), .02))) * (1 - ((V > .62) & (U < .115 + .10 * (V > .75)))) * (1 - ((V > .84) & (U < .33))); q = np.clip(blur(q, 1.5) * 1.3, 0, 1); q[int(.565 * n):int(.62 * n), int(.82 * n):int(.96 * n)] = 1; f = np.clip(blur(L, 14) / .16, .35, 1.8); a = a * (1 - q[..., None]) + hexed('#2b2c2b') * (f * (1 + .10 * np.clip(L / np.maximum(blur(L, 14), .01) - 1, -1, 1)))[..., None] * q[..., None]
        up_ = up_ * (1 - q)
    hood = c['hat'] == 'own'; skull, beard = hairy(a, tone); skin = (1 - skull) * up_; m = skin[..., None]
    f = a - blur(a, 2.2); a = np.clip(a + f * (.40 * m + .30), 0, 1)                                # crisp
    b = blur(g.standard_normal((n // 4, n // 4)), 5); b = up(b / b.std(), n); b2 = blur(g.standard_normal((n // 2, n // 2)), 1.6); b2 = up(b2 / b2.std(), n); a = a * (1 + m * (b[..., None] * [.030, .048, .052] + b2[..., None] * [.035, .055, .055]))   # uneven blood under the skin
    cold = 1.1 * blob(U, V, .5, .335, .022, .022) + .55 * blob(U, V, .385, .335, .035, .035) + .8 * blob(U, V, .25, .355, .05, .06) + .25 * blob(U, V, .5, .47, .03, .02); a = a * (1 + (np.clip(cold, 0, 1) * (.6 + .5 * (c['age'] > 45)) * skin)[..., None] * [.05, -.17, -.12])   # an October night on nose, cheeks and ears
    under = blob(U, V, .43, .303, .03, .010); a = a * (1 - (under * (.10 + .0035 * max(c['age'] - 25, 0)))[..., None] * [.7, 1, .9])                                   # tired eyes
    k = int(g.integers(9, 26) * (1 + (c['age'] > 50))); q = np.zeros((n, n), np.float32)
    for x, y, r, d in zip(np.clip(.5 + g.normal(0, .12, k), .05, .95), .2 + .35 * g.random(k), .6 + g.gamma(1.6, .8, k), g.random(k)): i, j = int(y * n), int(x * n); w = int(r * 3 + 4); Y, X = np.mgrid[-w:w + 1, -w:w + 1]; sl = q[max(i - w, 0):i + w + 1, max(j - w, 0):j + w + 1]; z = np.exp(-((X / r) ** 2 + (Y / (r * (1 + .4 * d))) ** 2) ** 1.4) * (.25 + .6 * d); sl[:] = np.maximum(sl, z[:sl.shape[0], :sl.shape[1]])
    a = a * (1 - (q * skin)[..., None] * [.45, .62, .66])                                          # moles, spots of the sun
    jaw = np.clip(blob(U, V, .5, .475, .10, .045) + blob(U, V, .39, .44, .045, .055) + .9 * blob(U, V, .5, .383, .038, .011), 0, 1) * (1 - np.exp(-((U - .5) / .052) ** 4 - ((V - .405) / .016) ** 4)) * ss(.60, .53, V)
    if c['beard'] > 0: a = a * (1 - (jaw * c['beard'] * .16 * skin)[..., None] * [1.1, .9, .7]); t = strokes(n, int(52000 * c['beard']), 5, .0034, lambda x, y: ((x - .5) * .8, 1.), np.clip(jaw, 0, 1)[::4, ::4]); a = a * (1 - .62 * (t * (lu(tone) > .03))[..., None]) + (t * c['grey'] * .07)[..., None]
    if c['grey']: k = np.clip(skull + beard, 0, 1) * c['grey']; L = lu(a)[..., None]; st = strokes(n, 60000, 8, .012, lambda x, y: ((x - .5) * .3, 1.), k[::4, ::4]); a = a * (1 - k[..., None] * .75) + (L * 1.5 + .012) * k[..., None] * .75 + st[..., None] * .10
    if c['age'] > 55: a = a * (1 - (np.clip(noise(n, n, 40, 9) - .62, 0, 1) * 1.2 * skin * ss(.45, .2, V))[..., None] * [.4, .6, .6])
    L = lu(a)[..., None]; a = L + (a - L) * .90; hold = np.where(V < .70, 1 - .5 * blur(ss(.75, 1., skull), 14), 0) * np.where(V < .70, up_, 1); a = a * (1 + hold[..., None] * (np.asarray(cp.fair(tone * c['tan'])) / tone - 1)); T = f'folk/{who}_face'; cl.texture(out, T, rgba(srgb(a)), 'color', size=(2048, 1024) if who in CLOSE else 1024)                    # across a face lie 3.4 pictures points a millimetre, downwards half of that
    e = N[..., :2] - .5; w = blur(e, 9); e = e - .55 * w; q = np.linalg.norm(e, axis=-1, keepdims=True); N = np.dstack([.5 + e * np.minimum(1, .30 / np.maximum(q, 1e-4)), N[..., 2]])   # the big shapes are in the net by now: as they stood, ears and folds shone like glass
    cl.texture(out, T + '_n', rgba(np.clip((N - [.5, .5, 1]) * [1.15, 1.15, 1] + [.5, .5, 1], 0, 1)), 'normal', size=(1024, 512) if who in CLOSE else 512, flip=FLIP); k = lambda v: v[::2, ::2]
    lips = k(np.exp(-((U - .5) / .046) ** 4 - ((V - .405) / .013) ** 4)); oil = k(np.clip(blob(U, V, .5, .33, .03, .05) + .7 * blob(U, V, .5, .20, .09, .04), 0, 1)); mouth = k((V > .72) & (U < .20)); r = np.clip(.60 - .22 * s - .10 * oil + .05 * k(b2) * k(skin), .40, .8); r = r * (1 - lips) + .40 * lips; r = np.where(k(skull) > .5, .62, r); r = np.where(mouth, .22, r); thin = k(np.clip(blob(U, V, .25, .355, .045, .06) + .6 * blob(U, V, .5, .345, .022, .012), 0, 1)); cl_surface(out, T + '_s', r, 0., thin * k(skin), 512 if who in CLOSE else 256)
    np.save(Path(out) / f'{who}.hair.npy', np.stack([skull, beard])[:, ::4, ::4].astype(np.float16)) if 0 else None; return f'face {who}'
IRIS = dict(brown=(.085, .040, .016), dark=(.030, .015, .008), blue=(.10, .155, .215), green=(.095, .115, .055), hazel=(.115, .078, .030), grey=(.14, .155, .165))
EYEW = .037                                                                                       # metres that the picture of an eye covers
def eye_paint(out, assets, col):
    n = 512; V, U = (np.mgrid[:n, :n] + .5) / n - .5; R = np.hypot(U, V); a = np.arctan2(V, U); ir = lin(pic(assets, 'eye-iris', 1024)); sc = lin(pic(assets, 'eye-sclera', 1024)); at = lambda p, r: p[np.clip((.5 + np.sin(a) * r) * 1024, 0, 1023).astype(int), np.clip((.5 + np.cos(a) * r) * 1024, 0, 1023).astype(int)]
    ri, rp = .00590 / EYEW, .00225 / EYEW; w = at(sc, np.maximum(.21 + (R - ri) * 1.05, .19)); w = w * [.72, .78, .80] / np.maximum(np.median(w[(R > .2) & (R < .3)], 0), .01) * .40; w = w * (1 - .35 * ss(.2, .42, R)[..., None] * [.3, 1, 1])
    t = at(ir, .13 + (R - rp) / (ri - rp) * .27); L = lu(t); L = L / np.median(L[(R > rp) & (R < ri)]); f = np.array(IRIS[col]) * (np.clip(L, .2, 3.2) ** 1.25)[..., None]; f = f * (1 + .5 * np.exp(-((R - rp * 1.35) / (.16 * ri)) ** 2)[..., None] * [1.1, .7, .3]); f = f * (1 - .72 * ss(.80 * ri, 1.0 * ri, R))[..., None]; f = f * ss(rp * .93, rp * 1.07, R)[..., None] + .0015
    o = f + (w - f) * ss(ri * .965, ri * 1.045, R)[..., None]; o = o * ((1 - .62 * ss(.01, -.105, V)) * (1 - .40 * ss(.05, .125, V)))[..., None]; cl.texture(out, f'folk/eye-{col}', rgba(srgb(np.clip(o, 0, 1))), 'color', size=512); return f'eye {col}'   # the upper lid keeps the light away from the upper part
def strand_paint(out):                                                                            # one picture for all hair: 8 tufts of single strands side by side, root above. Lashes and brows have a picture of their own
    from PIL import ImageDraw
    for name, w, h, tiles, per, thin, bend, gap in (('hair', 1024, 512, 8, (70, 58, 46, 34, 60, 40, 24, 14), 1.5, .10, .25), ('lash', 512, 128, 4, (15, 19, 12, 24), 2.2, .22, .6), ('brow', 512, 256, 4, (13, 17, 10, 8), 1.6, .30, .4)):
        S = 4; g = np.random.default_rng(7); C = Image.new('LA', (w * S, h * S)); d = ImageDraw.Draw(C); tw = w * S / tiles
        for t in range(tiles):
            for i in range(per[t]):
                x = (.12 + .76 * g.random()) if name != 'lash' else (i + .5) / per[t] * .94 + .03; l = (.62 + .38 * g.random()) if name != 'lash' else .6 + .38 * g.random(); b = g.normal(0, bend); b2 = g.normal(0, bend * .6); v = int(np.clip(g.normal(190, 38), 90, 255)); q = np.linspace(0, 1, 14); X = (x + (b * q ** 2 + b2 * np.sin(q * 5) * .25) * .5 - (x - .5) * .25 * q ** 1.5) * tw + t * tw; X = np.clip(X, t * tw + S * 2, (t + 1) * tw - S * 2); Y = q * l * h * S
                for j in range(13): d.line([(X[j], Y[j]), (X[j + 1], Y[j + 1])], fill=(int(v * (.62 + .38 * q[j])), 255), width=max(1, int(thin * S * (1 - q[j] ** 2.5 * .75) + .5)))
        a = np.asarray(C.resize((w, h), Image.BOX), np.float32) / 255; from scipy.ndimage import maximum_filter; col = np.where(a[..., 1] > .02, a[..., 0], 0); fill = blur(col, 6) / np.maximum(blur((a[..., 1] > .02).astype(np.float32), 6), .02); col = np.where(a[..., 1] > .3, col, fill)
        cl.texture(out, f'folk/{name}', rgba(np.repeat(col[..., None], 3, 2), a[..., 1:]), 'color', size=(w, h), cut=.4)
    return 'strands'
# ---- cards: hair, beard, brows, lashes
def near(P, si, sw, q): from scipy.spatial import cKDTree; i = cKDTree(P).query(q)[1]; return si[i], sw[i]
def cards(p, n, d, long, wide, lift, tile, tiles, g, rows=3, droop=.35, side=None):               # p roots, n skin, d which way it grows; every card a strip of rows quads that rises and bends back
    k = len(p); d = norm(d - (d * n).sum(1)[:, None] * n); x = norm(np.cross(d, n)) if side is None else side; s = np.linspace(0, 1, rows + 1); V, N, U = [], [], []
    for t in s:
        c = p + d * (long * t * (1 - .15 * t))[:, None] + n * (long * (lift * t - droop * lift * t * t) + .0006)[:, None]
        for e in (-.5, .5): V.append(c + x * (wide * e * (1 - .25 * t))[:, None]); N.append(norm(n + x * e * .7 + d * .25)); U.append(np.stack([(tile + .03 + .94 * (e + .5)) / tiles, np.full(k, t * .98 + .005)], 1))
    v = np.stack(V, 1).reshape(-1, 3); T = [[2 * r, 2 * r + 1, 2 * r + 2] for r in range(rows)] + [[2 * r + 1, 2 * r + 3, 2 * r + 2] for r in range(rows)]; m = 2 * (rows + 1); t = (np.arange(k)[:, None, None] * m + np.array(T)[None]).reshape(-1, 3); return dict(pos=v, nor=np.stack(N, 1).reshape(-1, 3), uv=np.stack(U, 1).reshape(-1, 2), tri=t)
def scatter(F, tris, dens, per_m2, g):                                                            # points on the skin, as many as the picture says
    P = F['pos'][tris]; ar = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2; k = g.poisson(ar * per_m2); i = np.repeat(np.arange(len(tris)), k); r = g.random((2, len(i))); r = np.where(r.sum(0) > 1, 1 - r, r); w = np.stack([1 - r.sum(0), *r], 1)[..., None]; t = tris[i]; uv = (F['uv'][t] * w).sum(1); m = len(dens); v = dens[np.clip((uv[:, 1] * m).astype(int), 0, m - 1), np.clip((uv[:, 0] * m).astype(int), 0, m - 1)]; q = g.random(len(i)) < v
    return (F['pos'][t] * w).sum(1)[q], norm((F['nor'][t] * w).sum(1))[q], uv[q], v[q]
def on_skin(F, A): A['si'], A['sw'] = near(F['pos'], F['si'], F['sw'], A['pos']); return A
# ---- what is worn on the head. Cut out of the avatars that wear it, then fitted: nothing of the skull may come out
SWEEP = lambda u: np.interp(np.abs(u - .5), [0, .12, .2, .28, .5], [.178, .190, .25, .305, .335])
def hat_of(data, kind):
    if kind == 'beanie': A, F, _, _ = head_of(data, 'Delivery_Male_01'); q = part(F, F['what'][F['tri'][:, 0]] == 0); return clipped(q, q['uv'][:, 1] - SWEEP(q['uv'][:, 0]) - .004), 'Delivery_Male_01__head'
    A = avatar(data, 'Security_Female_01'); return part(A, np.isin(A['mat'], [i for i, k in enumerate(A['kinds']) if k == 'hat'])), 'Security_Female_01__hat'
def fit(H, F, gap, women=False, tries=14):                                                        # shift the hat over this skull, then push out what is too near
    from scipy.spatial import cKDTree; P = H['pos'].copy(); top = F['pos'][(F['what'] == 0)]; n = F['nor'][F['what'] == 0]; T = cKDTree(top); w = np.unique(np.round(H['pos'] * 1e5).astype(int), axis=0, return_inverse=True)[1].reshape(-1)
    for _ in range(tries): d, i = T.query(P, k=4); q = ((P[:, None] - top[i]) * n[i]).sum(2).mean(1); u = np.maximum(gap - q, 0); M = np.zeros(w.max() + 1); np.maximum.at(M, w, u); P = P + norm(n[i].mean(1)) * M[w][:, None] * .8
    return dict(H, pos=P)
def clipped(A, v):                                                                                # what of a net lies where v < 0, cut straight through the triangles
    T = A['tri']; V = {k: list(A[k]) for k in ('pos', 'nor', 'uv')}; W = list(dense(A['si'], A['sw'])); at = {}; out = []
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in at: a, b = k; t = v[a] / (v[a] - v[b]); at[k] = len(V['pos']); [q.append(q[a] * (1 - t) + q[b] * t) for q in (*V.values(), W)]
        return at[k]
    for t in T:
        i = v[t] < 0; n = i.sum()
        if n == 3: out.append(t)
        elif n: k = int(np.argmax(i)) if n == 1 else int(np.argmin(i)); a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; out += [[a, cut(a, b), cut(a, c)]] if n == 1 else [[b, c, cut(a, b)], [c, cut(a, c), cut(a, b)]]
    si, sw = four(np.array(W)); return part(dict(pos=np.array(V['pos']), nor=norm(np.array(V['nor'])), uv=np.array(V['uv']), si=si, sw=sw, tri=np.array(out)), slice(None))
def one_sided(O, mid):                                                                            # planes of hair came twice, back to back: one of each stays, turned outwards, lit like the head beneath
    w = np.unique(np.round(O['pos'] * 1e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1); k = np.unique(np.sort(w[O['tri']], 1), axis=0, return_index=True)[1]; A = part(O, np.sort(k)); r = norm(A['pos'] - mid); n = np.where(((A['nor'] * r).sum(1) < 0)[:, None], -A['nor'], A['nor']); A['nor'] = norm(n * .12 + r); t = A['tri']; P = A['pos'][t]; f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); A['tri'] = np.where(((f * A['nor'][t].sum(1)).sum(1) < 0)[:, None], t[:, ::-1], t); return A
def hem(H, thick=.006):                                                                           # the open edge of a cap gets an inner side
    w, f = np.unique(np.round(H['pos'] * 1e5).astype(int), axis=0, return_index=True, return_inverse=True)[1:]; f = f.reshape(-1); T = f[H['tri']]; out = []; n0 = len(H['pos']); V = {k: [H[k]] for k in ('pos', 'nor', 'uv', 'si', 'sw')}; cnt = n0
    for r in loops(T):
        if len(r) < 8: continue
        i = w[np.array(r)]; c = H['pos'][i].mean(0); inn = H['pos'][i] - H['nor'][i] * thick + [0, .004, 0]; V['pos'] += [H['pos'][i], inn]; V['nor'] += [norm(H['nor'][i] * .3 - [0, 1, 0]), norm(-H['nor'][i] - [0, 1, 0])]; V['uv'] += [H['uv'][i]] * 2; V['si'] += [H['si'][i]] * 2; V['sw'] += [H['sw'][i]] * 2; k = len(i); a = np.arange(k); b = (a + 1) % k; out += [np.stack([cnt + a, cnt + k + a, cnt + b], 1), np.stack([cnt + b, cnt + k + a, cnt + k + b], 1)]; cnt += 2 * k
    return dict({k: np.concatenate(v) for k, v in V.items()}, tri=np.concatenate([H['tri']] + out)) if out else H
def hat_paint(out, assets, data, who):
    c = CAST[who]; k, col = c['hat'].split(':'); H, src = hat_of(data, k); n = 1024; a = lin(pic(assets, src + '_color', n)); N = pic(assets, src + '_normal', n); m = up(paint(H, H['tri'], 255, 512), n) > 0; L = lu(a)
    if k == 'cap': heal_all(a, L)
    L = lu(a); md = np.median(L[m]); f = np.clip(L / md, .25, 4) ** .75; f = np.where(m, f, 1); o = hexed(col) * f[..., None]; o = o * (.86 + .28 * noise(n, n, 90, 3))[..., None] + (np.clip(noise(n, n, 8, 4) - .72, 0, 1) * .05 * m)[..., None]; cloth_tex(out, f'folk/{who}_hat', np.clip(o * .78, 0, .8), (1024, 1024) if k == 'beanie' else (512, 512)); cl.texture(out, f'folk/hat-{k}_n', rgba(N), 'normal', size=1024 if k == 'beanie' else 512, flip=FLIP); return f'hat {who}'
def heal_all(a, L): lo_ = blur(L, 45); m = np.clip((np.abs(L - lo_) / np.maximum(lo_, .003) - .45) * 2.5, 0, 1); m = np.clip(blur(m, 5) * 3, 0, 1); b = blur(a * (1 - m[..., None]), 40) / np.maximum(blur(1 - m, 40), 1e-4)[..., None]; a[:] = a * (1 - m[..., None]) + b * m[..., None]   # lettering on a cap is what stands out from the cloth
# ---- a person
def tall_of(c): return 1.735 if 'Female' in c['body'] else 1.80
def coarse(P, N, U, tri, want, err=.05):                                                          # fewer triangles, on the same points
    import ctypes; pos = np.ascontiguousarray(P, np.float32); at = np.ascontiguousarray(np.concatenate([N, U], 1), np.float32); w = np.array([.2] * 3 + [.3] * 2, np.float32); idx = np.ascontiguousarray(tri.reshape(-1), np.uint32); r = np.empty(len(idx), np.uint32); e = ctypes.c_float(0); Z = ctypes.c_size_t
    k = cl.L().mesh_simplify(cl.P(r), cl.P(idx), Z(len(idx)), cl.P(pos), Z(len(pos)), cl.P(at), cl.P(w), Z(5), None, Z(min(want * 3, len(idx))), ctypes.c_float(err), 8 | 32, 0, ctypes.byref(e)); return r[:k].reshape(-1, 3).astype(np.int64)
def SIDE(n=1024): V, U = np.mgrid[:n, :n] / float(n); return 1 - ss(.23, .27, V) * (np.abs(U - .5) < .225) - ss(.37, .40, V) * (np.abs(U - .5) >= .225)   # no tufts in front of the ears and in the neck: there hair lies close, the picture has it
HAIRS = dict(short=(.013, .0075, .42, 60000), mid=(.026, .011, .34, 34000), long=(.045, .014, .26, 26000), stub=(.006, .0055, .5, 60000))
def person(out, assets, data, who):
    c = CAST[who]; H, _ = folk(data); g = np.random.default_rng(sum(who.encode())); A = avatar(data, c['body']); isb = [i for i, k in enumerate(A['kinds']) if k == 'body']; B = part(A, np.isin(A['mat'], isb)); r, _ = regions(B); Ah, F, O, eyes = head_of(data, c['head']); women = 'Female' in c['head']; b = A['bone'].copy(); bh = Ah['bone']; k = c['tall'] / tall_of(c)
    off = (b[5] - bh[5]) if np.linalg.norm(b[5] - bh[5]) > .002 else np.zeros(3); F['pos'] = F['pos'] + off; O['pos'] = O['pos'] + off; eyes = {q: (x + off, y) for q, (x, y) in eyes.items()}; b[57:] = bh[57:] + off; b[22:27] = bh[22:27] + off
    S = cp.Shape(np.concatenate([b, np.zeros((len(HANGS), 3))])); T = f"folk/{c.get('bt', who)}"; hatk = c['hat'].split(':')[0]
    neck = r == GN.index('neck'); cut = (B['pos'][B['tri']][..., 1] > b[5][1] + .10).all(1); B['tri'] = B['tri'][~cut]
    fat = lambda P, si, sw: grown(P, si, sw, b, k, c['fat'], c['belly'], c['muscle'])
    def put(M, mats, lod0=True, lod1=True, sub=True, light=None):                                  # mats: one per triangle; the finest level is the subdivided one
        t0 = M['tri']; D = finer(M) if sub else M; m0 = np.broadcast_to(mats, len(t0)); m4 = np.tile(m0, 4) if sub else m0; D = dict(D, pos=fat(D['pos'], D['si'], D['sw'])); col = np.ones((len(D['pos']), 4)); col[:, 1] = .5
        o = S.add(dict(D, sw=D['sw'] * 255), D['uv'], col)
        if lod0: S.put(0, D['tri'] + o, m4)
        if lod1: S.put(1, t0 + o, m0); return o, D, t0, m0
        return o, D, t0, m0
    # body
    uvm = cp.uv_metres(B, B['tri']); W0, W1 = c['weave']; de = lambda q: dict(zip(('detail', 'detailScale'), cp.stuff(q, uvm)[:2])); fz = lambda q: cp.stuff(q, uvm)[2]; base = dict(color=T, normal=T + '_n', surf=T + '_s')
    cloth = lambda q, nm: S.mat(name=nm, **base, flags=CLOTH | DETAIL | TWO, spec=fz(q), bump=1.1, **de(q), **cp.folds(uvm)); up_, legs = cloth(W0, 'cloth'), cloth(W1, 'trousers'); lea = S.mat(name='gear', **base, flags=CLOTH | DETAIL, spec=0., **de(3)); skin = S.mat(name='skin', **base, flags=SKIN | DETAIL, spec=.36, bump=1.1, **de(7)); knit = S.mat(name='gloves', **base, flags=CLOTH | DETAIL, spec=.1, **de(3))
    rt = r[B['tri'][:, 0]]; mats = np.select([rt == 0, rt == 1, rt == 2, rt == 3, rt == 4], [up_, up_, skin if c['dye'][3] is None else knit, legs, lea], skin); body = put(B, mats)
    # equipment of the avatar itself: plates, holsters, belts
    eq = [i for i, q in enumerate(A['kinds']) if q in ('equipment', 'equpiment')]
    if eq and c['kind'] == 'guard': E = part(A, np.isin(A['mat'], eq)); put(E, S.mat(name='gear', color=f"folk/{c.get('bt', who)}_kit", normal=f"folk/{c['body']}_kit_n", rough=.8, spec=.12, flags=CLOTH), sub=False)
    # head
    f, h = F['tri'][F['what'][F['tri'][:, 0]] == 0], F['tri']; hm = cp.uv_metres(F, f); hd = lambda q: dict(zip(('detail', 'detailScale'), cp.stuff(q, hm)[:2])); TF = f"folk/{c.get('ft', who)}_face"; fb = dict(color=TF, normal=TF + '_n', surf=TF + '_s'); face = S.mat(name='face', **fb, flags=SKIN | DETAIL, spec=.36, bump=1.15, **hd(10)); mouth = S.mat(name='mouth', **fb, flags=SKIN, spec=.5); own = S.mat(name='own-hat' if c['hat'] == 'own' else 'tail', **fb, flags=(CLOTH if c['hat'] == 'own' else HAIR) | TWO, spec=.4, rough=1.)
    kind = F['what'][h[:, 0]]; hood = c['hat'] == 'own'
    if hood and c['head'] == 'Delivery_Male_01': cu = F['uv'][h]; kind = np.where((kind == 0) & (cu[..., 1] < SWEEP(cu[..., 0]) - .004).all(1), 2, kind)
    hatted = hatk in ('beanie', 'cap')
    keep = np.ones(len(h), bool) if not hatted else kind != 2                                      # knots and tails go under the hat
    F = dict(F, tri=h[keep]); put(F, np.array([face, mouth, own])[kind[keep]])
    # eyes, wet rims, lashes
    eye = S.mat(name='eye', color=f"folk/eye-{c['eye']}", rough=.10, spec=.4, tint=[.74, .71, .70, 1]); lash = S.mat(name='lashes', color='folk/lash', tint=[.05, .035, .028, 1] if not women else [.02, .016, .014, 1], rough=.95, spec=.03, flags=HAIR | CUT | TWO, cut=.35)
    for q, (x, y) in eyes.items():
        E = eye_ball(x, y, q); d = E['pos'] - x; E['uv'] = .5 + np.c_[d[:, 0], -d[:, 1]] / EYEW; put(E, eye, sub=False); L = lids(F | dict(what=F['what']), x, E)
        if L is None: print(who, 'no lids', q); continue
        u, l, iu, il = L; sg = np.sign(x[0]); m = len(l); s = np.linspace(0, 1, m); out_ = norm(np.c_[(s - .45) * .9 * sg, np.zeros(m), -np.ones(m)]); inn = lambda P, a, dy: x + norm(P - x + [0, dy, 0]) * (np.linalg.norm(P - x, axis=1, keepdims=True) * 0 + y + a)
        for rim, i_, ln, sy in ((u, iu, .0088 if women else .0066, 1), (l, il, .0040, -1)):          # lashes: a fringe that bends away from the lid
            a = s[2:-1] if sy > 0 else s[4:-1]; w = slice(2, -1) if sy > 0 else slice(4, -1); P0 = rim[w] + [0, 0, -.0002]; z = out_[w]; L_ = ln * (.55 + .6 * a)[:, None]; rows = [P0, P0 + z * L_ * .55 + np.array([0, sy * -.05, 0]) * L_ + np.c_[a * sg * .3, a * 0, a * 0] * L_, P0 + z * L_ * .85 + np.array([0, sy * .42, 0]) * L_ + np.c_[a * sg * .6, a * 0, a * 0] * L_]
            m2 = len(P0); V = np.stack(rows, 1).reshape(-1, 3); U_ = np.stack([np.repeat(a * 2 / 4 * 2 % 4 / 1., 3) * .5, np.tile([.01, .5, .97], m2)], 1); j = np.arange(m2 - 1)[:, None] * 3; t = np.concatenate([np.concatenate([j + e, j + 3 + e, j + 1 + e], 1) for e in (0, 1)] + [np.concatenate([j + 1 + e, j + 3 + e, j + 4 + e], 1) for e in (0, 1)]); put(dict(pos=V, nor=np.repeat(norm(z + [0, sy * .5, 0]), 3, 0), uv=U_, si=np.repeat(F['si'][i_[w]], 3, 0), sw=np.repeat(F['sw'][i_[w]], 3, 0), tri=t), lash, sub=False, lod1=False)
    # hair: what the avatar has, and tufts of our own on the painted skull
    a = lin(pic(assets, c['head'] + '__head_color', 1024)); x0, y0, x1, y1 = (int(v * 1024) for v in FACEBOX); tone = np.median(a[y0:y1, x0:x1].reshape(-1, 3), 0); skull, beard = hairy(a, tone); sk = F['tri'][F['what'][F['tri'][:, 0]] == 0]
    def shade(mask, dflt): m = mask > .6; v = np.median(a[m], 0) if m.sum() > 400 else np.array(dflt); v = v * (1 - .8 * c['grey']) + lu(v) * 1.6 * c['grey'] + .10 * c['grey']; return [*np.clip(v * 2.1, .012, .55).tolist(), 1]
    if len(O['pos']) and not hatted: O = one_sided(O, b[5] + [0, .09, .0]); put(O, S.mat(name='strands', color=f"folk/{c.get('ft', who)}_locks", rough=.62, spec=.15, flags=HAIR | CUT | TWO, cut=.36), sub=False)
    hatline = lambda uv: uv[:, 1] > SWEEP(uv[:, 0]) - .012
    style = c['hair'] or ('mid' if c['head'] in ('Male_Adult_11', 'Male_Adult_13', 'Medical_Male_03', 'Police_Male_07', 'Male_Adult_16') else '' if 'Female' in c['head'] or c['head'] in ('Business_Male_04', 'Male_Adult_12') else 'stub' if c['head'].startswith('Military') else 'short')
    if style and not hood and not len(O['pos']):
        ln, wd, li, per = HAIRS[style]; p, n, uv, v = scatter(F, sk, skull * SIDE(), per, g); z = hatline(uv) if hatted else np.ones(len(p), bool); p, n, v = p[z], n[z], v[z]; crown = np.array([.012, 0, b[5][2] + .075]) * [1, 0, 1]; d = p - crown; d[:, 1] = 0; d = norm(d) * .8 + [0, -.55, 0]; d = d + g.normal(0, .28, d.shape); q = len(p); e = np.clip((v if not hatted else v * .8) ** 1.5, .25, 1) * (.55 + .45 * ss(b[23][1] + .02, b[23][1] + .07, p[:, 1])); z = g.random(q) < e + .15; p, n, d, e = p[z], n[z], d[z], e[z]; q = len(p); K = cards(p, n, d, ln * e * (.7 + .6 * g.random(q)), wd * (.8 + .5 * g.random(q)), li * e * (.6 + .5 * g.random(q)), g.integers(0, 6, q), 8, g, rows=2 if ln < .02 else 3); put(on_skin(F, K), S.mat(name='strands', color='folk/hair', tint=shade(skull, [.05, .035, .025]), rough=.5, spec=.3, flags=HAIR | CUT | TWO, cut=.4), sub=False, lod1=False)
    if c['head'] in ('Male_Adult_05', 'Delivery_Male_01', 'Male_Adult_04'):                          # only what is long enough to stand off the skin; stubble is in the picture
        full = True; dens = beard; p, n, uv, v = scatter(F, sk, dens, 42000 if full else 26000, g); q = len(p)
        if q > 30: d = np.array([0, -1., 0]) + np.c_[p[:, 0] * 3, np.zeros(q), np.full(q, -.25)] + g.normal(0, .3, (q, 3)); ln = .013 if full else .0062; K = cards(p, n, d, ln * (.6 + .7 * g.random(q)), (.0065 if full else .0048) * (.8 + .5 * g.random(q)), .38 * (.7 + .6 * g.random(q)), g.integers(3, 8, q), 8, g, rows=2); put(on_skin(F, K), S.mat(name='beard', color='folk/hair', tint=shade(beard, [.05, .035, .025]), rough=.55, spec=.25, flags=HAIR | CUT | TWO, cut=.42), sub=False, lod1=False)
    V, U = np.mgrid[:1024, :1024] / 1024.; L = lu(a); bz = blob(U, V, .435, .248, .046, .012); dk = np.clip((np.log(lu(tone)) - np.log(np.maximum(blur(L, 2), 1e-4)) - .30) * 2.5, 0, 1) * (bz > .30); p, n, uv, v = scatter(F, sk, dk, 260000, g); q = len(p)
    if q > 20: sg = np.sign(p[:, 0]); e = np.clip((np.abs(p[:, 0]) - .012) / .04, 0, 1); d = np.c_[sg * (.55 + .6 * e), .75 - 1.1 * e, np.zeros(q)] + g.normal(0, .16, (q, 3)); K = cards(p, n, d, .0072 * (.7 + .6 * g.random(q)), .0042 * (.8 + .4 * g.random(q)), .20 + .12 * g.random(q), g.integers(0, 4, q), 4, g, rows=2); put(on_skin(F, K), S.mat(name='brows', color='folk/brow', tint=shade(dk, [.05, .035, .025]), rough=.6, spec=.2, flags=HAIR | CUT | TWO, cut=.4), sub=False, lod1=False)
    if hatted:
        M, src = hat_of(data, hatk); srcb = avatar(data, 'Delivery_Male_01' if hatk == 'beanie' else 'Security_Female_01')['bone']; e0, e1 = srcb[23:25].mean(0), b[23:25].mean(0); sc = (1.03 if hatk == 'beanie' else 1.10) * ((.93 if women else 1) if hatk == 'beanie' else (.94 if women else 1)); M['pos'] = (M['pos'] - e0) * sc + e1; M['si'] = np.tile([5, 0, 0, 0], (len(M['pos']), 1)); M['sw'] = np.tile([1., 0, 0, 0], (len(M['pos']), 1)); M = fit(M, F, .0045 if hatk == 'beanie' else .003); M = hem(M, .005) if hatk == 'beanie' else M; hk = cp.uv_metres(M, M['tri']); st = cp.stuff(9 if hatk == 'beanie' else 0, hk); put(M, S.mat(name='hat', color=f"folk/{c.get('ht', who)}_hat", normal=f'folk/hat-{hatk}_n', rough=.92, spec=st[2], flags=CLOTH | DETAIL | TWO, detail=st[0], detailScale=st[1], bump=1.2))
    gear_of(S, who, c, body, b, fat, k, put, dict(F, pos=fat(F['pos'], F['si'], F['sw'])))
    # coarse level of everything solid
    P = np.concatenate([v[0] for v in S.v]); N = np.concatenate([v[1] for v in S.v]); U = np.concatenate([v[2] for v in S.v]); L1 = [(m, t) for l, m, t in S.tris if l == 1 and not S.mats[m]['flags'] & CUT and S.mats[m]['name'] not in ('eye', 'mouth', 'wet')]; tot = sum(len(t) for _, t in L1); want = 2600
    for m, t in L1: q = coarse(P, N, U, t, max(24, int(want * len(t) / tot * (1.7 if S.mats[m]['name'] == 'face' else 1)))); S.put(2, q, np.full(len(q), m)) if len(q) else None
    par = list(json.loads(json.dumps(cp.shapes(data)[0]['rig']['parents']))); names = list(cp.shapes(data)[0]['rig']['bones']); face_ = H['face']; bones = b * k; hang = np.array([h[2] for h in HANGS]); rig = dict(parents=par + [22 if 57 + i in H['jawed'] else 5 for i in range(len(face_))] + [h[1] for h in HANGS], bones=names + face_ + [h[0] for h in HANGS]); S.bones = np.concatenate([bones, HUNG.get(who, hang) * k])
    v, t = S.write(Path(out) / f'model/folk/{who}.lfm', rig, [0, .0035, .013], shade=True); return f'{who}: {v} points, triangles {t}, {len(S.mats)} materials'
# ---- gear of our own, laid on the body as it is after fattening. What dangles hangs on the four last bones
def rbox(size, r, n=5):                                                                           # a box with round edges
    h = np.array(size) / 2.; r = min(r, h.min() * .98); t = np.linspace(-1, 1, n); V, T, U = [], [], []
    for ax in range(3):
        for sg in (-1, 1):
            a, b = np.meshgrid(t, t); q = np.zeros((n * n, 3)); q[:, ax] = sg; q[:, (ax + 1) % 3] = a.ravel(); q[:, (ax + 2) % 3] = b.ravel(); q = np.sign(q) * np.abs(q) ** .55 * h; o = len(V) * n * n; i = np.arange(n - 1); i = (i[:, None] * n + i[None]).ravel() + o; f = np.concatenate([np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1)]); T.append(f if sg > 0 else f[:, ::-1]); V.append(q); U.append(np.stack([a.ravel() * h[(ax + 1) % 3], b.ravel() * h[(ax + 2) % 3]], 1) * 2)
    q = np.concatenate(V); c = np.clip(q, -(h - r), h - r); m = norm(q - c + 1e-12); return dict(pos=c + m * r, nor=m, uv=np.concatenate(U), tri=np.concatenate(T))
def tube(path, r, sides=6, up=(0, 0, 1)):
    P = np.asarray(path, float); r = np.broadcast_to(r, len(P)); d = norm(np.gradient(P, axis=0)); x = norm(np.cross(d, np.asarray(up, float)) + 1e-9); y = np.cross(x, d); a = np.arange(sides + 1) / sides * 2 * np.pi; n = (np.cos(a)[None, :, None] * x[:, None] + np.sin(a)[None, :, None] * y[:, None]); V = P[:, None] + n * r[:, None, None]; m = sides + 1; i = (np.arange(len(P) - 1)[:, None] * m + np.arange(sides)[None]).ravel(); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    T = np.concatenate([np.stack([i, i + 1, i + m], 1), np.stack([i + 1, i + m + 1, i + m], 1)]); q = V.reshape(-1, 3); t0 = T[0]; T = T if np.cross(q[t0[1]] - q[t0[0]], q[t0[2]] - q[t0[0]]) @ n.reshape(-1, 3)[t0[0]] > 0 else T[:, ::-1]; return dict(pos=q, nor=n.reshape(-1, 3), uv=np.stack([np.tile(a / 6.28, len(P)), np.repeat(l * 20, m)], 1), tri=T)
def lathe(prof, sides=14): p = np.array(prof, float); q = tube(np.c_[np.zeros((len(p), 1)), p[:, 1:2], np.zeros((len(p), 1))] + [0, 0, 0], p[:, 0], sides); return q
def turned(M, R, at): return dict(M, pos=M['pos'] @ np.asarray(R).T + at, nor=norm(M['nor'] @ np.asarray(R).T))
def frame_of(n, up=(0, 1, 0)): z = norm(np.asarray(n, float)[None])[0]; x = np.cross(up, z); x = x / np.linalg.norm(x); return np.stack([x, np.cross(z, x), z], 1)   # things face +z before they are laid on
def tied(M, bone): n = len(M['pos']); return dict(M, si=np.tile([bone, 0, 0, 0], (n, 1)), sw=np.tile([1., 0, 0, 0], (n, 1)))
def soft(M, q=9): d = np.random.default_rng(q).random(3) * 6; f = np.sin(M['pos'] * 55 + d).sum(1) * .0011; return dict(M, pos=M['pos'] + M['nor'] * f[:, None])   # cloth pouches are never quite even
def gear_of(S, who, c, body, b, fat, k, put, F):
    D = body[1]; P = D['pos'] / k; t = D['tri']; A0, E1, E2 = P[t[:, 0]], P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]; arm = np.isin(D['si'][t[:, 0], 0], [7, 8, 9, 11, 12, 13, *range(27, 57)]); got = c['got']; col = lambda h: [*hexed(h).tolist(), 1]
    def ray(o, d, arms=False, far=.5):                                                                    # the outermost cloth along a line; place, normal
        o, d = np.array(o, float), np.array(d, float) / np.linalg.norm(d); h = np.cross(d, E2); a = (E1 * h).sum(1); a = np.where(np.abs(a) < 1e-12, 1e-12, a); s_ = o - A0; u = (s_ * h).sum(1) / a; q = np.cross(s_, E1); v = (d * q).sum(1) / a; w = (E2 * q).sum(1) / a; ok = (u >= -.01) & (v >= -.01) & (u + v <= 1.01) & (w > 0) & (w < far) & (arms | ~arm)
        if not ok.any(): return o + d * .14, d
        i = np.flatnonzero(ok)[w[ok].argmax()]; n = D['nor'][t[i]].mean(0); return o + d * w[i], n / np.linalg.norm(n)
    def lay(M, m, lod1=True): n = len(M['pos']); col_ = np.ones((n, 4)); col_[:, 1] = .5; o = S.add(dict(M, pos=M['pos'] * k, sw=M['sw'] * 255), M['uv'], col_); S.put(0, M['tri'] + o, np.full(len(M['tri']), m)); S.put(1, M['tri'] + o, np.full(len(M['tri']), m)) if lod1 else None
    cord_ = cp.stuff(2, .5); web = lambda h: S.mat(name='webbing', tint=col(h), rough=.9, spec=.12, flags=CLOTH | DETAIL | TWO, detail=cord_[0], detailScale=cord_[1], bump=1.); plastic = S.mat(name='plastic', tint=[.016, .016, .017, 1], rough=.46, spec=.5); rubber = S.mat(name='rubber', tint=[.012, .012, .012, 1], rough=.72, spec=.4); metal = S.mat(name='steel', tint=[.30, .30, .31, 1], rough=.38, metal=1.); lens = S.mat(name='glass-lens', tint=[.10, .11, .12, 1], rough=.06, spec=.8)
    skinned = lambda M: dict(M, **dict(zip(('si', 'sw'), near(P, D['si'], D['sw'], M['pos'])))); hang = np.array([h[2] for h in HANGS], float)
    def ribbon(pts, wide, m, off=.004, thick=.0025):
        u = np.linspace(0, len(pts) - 1, (len(pts) - 1) * (5 if len(pts) < 20 else 2) + 1); mix = lambda a: np.stack([np.interp(u, np.arange(len(pts)), np.array(a)[:, j]) for j in range(3)], 1); p0 = mix([p for p, _ in pts]); n0 = norm(mix([n for _, n in pts])); pts = [ray(p - n * .07, n, True, .13) if 0 < i < len(p0) - 1 else (p, n) for i, (p, n) in enumerate(zip(p0, n0))]; pts = [(a if np.linalg.norm(a - p) < .05 else p, n) for (a, _), p, n in zip(pts, p0, n0)]   # follow the cloth closely
        q = np.array([p + n * off for p, n in pts]); n = norm(np.array([n for _, n in pts])); q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4; d = norm(np.gradient(q, axis=0)); x = norm(np.cross(d, n)); K = len(q); V = np.stack([q - x * wide / 2, q - x * wide / 2 + n * thick, q + x * wide / 2 + n * thick, q + x * wide / 2], 1); N = np.stack([-x, norm(n - x * .4), norm(n + x * .4), x], 1); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; U = np.stack([np.tile([0, .01, .06, .07], K), np.repeat(l * 2, 4)], 1); i = (np.arange(K - 1)[:, None] * 4 + np.arange(3)[None]).ravel(); T = np.concatenate([np.stack([i, i + 1, i + 4], 1), np.stack([i + 1, i + 5, i + 4], 1)])
        lay(skinned(dict(pos=V.reshape(-1, 3), nor=N.reshape(-1, 3), uv=U, tri=T)), m)
    round_ = lambda y, tilt, turn_, n=40, a0=0, a1=2 * np.pi: [ray((0, y + tilt * np.cos(a - turn_) * .16, .01), (np.sin(a), 0, -np.cos(a))) for a in np.linspace(a0, a1, n)]
    if 'rig' in got:                                                                              # chest rig: belt round the ribs, four pouches, shoulder straps
        m = web(['#4b452f', '#3a3c36', '#54492f'][sum(who.encode()) % 3]); ribbon(round_(1.225, 0, 0), .05, m)
        for x in (-.115, -.040, .040, .115): p, n = ray((x * .8, 1.20, 0), (x * 1.2, 0, -1)); R = frame_of(n * [1, .25, 1]); lay(skinned(turned(soft(rbox((.070, .150, .036), .012, 7), int(x * 100) + 40), R, p + n * .017)), m); lay(skinned(turned(rbox((.074, .050, .044), .010, 5), R, p + n * .018 + [0, .058, 0])), m)
        for s_ in (-1, 1):
            sh = b[7][1]; over = [ray((s_ * x, sh - .10, z), (0, 1, 0), True, .24) for x, z in ((.112, -.035), (.114, -.010), (.114, .015), (.110, .040))]; q = [ray((s_ * x, y, 0), (0, 0, -1)) for x, y in ((.090, 1.255), (.098, sh - .14), (.108, sh - .08))] + over + [ray((s_ * x, y, .02), (0, 0, 1)) for x, y in ((.100, sh - .07), (.080, sh - .14), (.045, 1.24))]; ribbon(q, .042, m, .005)
    if 'sling' in got:                                                                            # the strap of the rifle, from the left shoulder to the right hip
        m = web('#2b2a25'); q = []
        for a in np.linspace(0, 2 * np.pi, 46): y = 1.24 + .20 * np.cos(a); up_ = np.cos(a); q.append(ray((-.075 * up_, y, .01), (-np.sin(a * 1.) * .25 - .55 * up_ * abs(up_), .55 * max(up_ - .75, 0) * 3, -np.sin(a) if abs(np.sin(a)) > .05 else .05)))
        ribbon(q, .036, m, .007 if 'rig' not in got else .016)
    if 'radio' in got:
        p, n = ray((0, .975, .0), (-1, 0, .10)); at = p + n * .024 + [0, .015, 0]; hang[0] = at; R = frame_of(n * [1, 0, 1]); H = 80
        for M, m in ((rbox((.056, .112, .034), .006), plastic), (turned(rbox((.040, .030, .003), .001, 3), np.eye(3), [0, .022, .0175]), lens), (turned(rbox((.036, .040, .004), .001, 3), np.eye(3), [0, -.025, .0165]), rubber), (tube([[.017, .055, 0], [.017, .075, 0], [.017, .195, -.004]], [.0055, .005, .0036], 7), rubber), (tube([[-.014, .055, 0], [-.014, .068, 0], [-.014, .069, 0]], [.007, .007, .001], 8), rubber), (turned(rbox((.062, .070, .040), .008), np.eye(3), [0, -.030, 0]), web('#26241f'))): lay(tied(turned(M, R, at + [0, -.055, 0]), H), m, len(M['tri']) > 60)
        q, n2 = ray((-.105, 1.385, 0), (-.05, 0, -1)); R2 = frame_of(n2 * [1, .6, 1]); mic = q + n2 * .016; lay(tied(turned(rbox((.044, .062, .026), .008), R2, mic), 3), plastic); lay(tied(turned(rbox((.030, .026, .004), .001, 3), R2, mic + n2 * .013 + [0, .008, 0]), 3), rubber)
        s_ = np.linspace(0, 1, 30); way = [ray((-.02 - .085 * (1 - v) * 0 - .10 * v ** .5 * 0, 1.0 + .35 * v, 0), (-1 + .82 * ss(.15, .95, v), 0, -.9 * ss(.1, .9, v) + .05)) for v in s_]; q = np.array([a + b_ * .011 for a, b_ in way]); q = np.concatenate([[at + [0, .005, 0]], q[1:], [mic - [0, .03, 0]]]); q[1:-1] = (q[:-2] + q[1:-1] + q[2:]) / 3; v = np.linspace(0, 1, 300); f = np.stack([np.interp(v, np.linspace(0, 1, len(q)), q[:, j]) for j in range(3)], 1); d = norm(np.gradient(f, axis=0)); x = norm(np.cross(d, [0, 0, 1.])); y = np.cross(d, x); a = v * 2 * np.pi * 42; e = .0042 * ss(0, .06, v) * ss(1, .94, v); f = f + x * (np.cos(a) * e)[:, None] + y * (np.sin(a) * e)[:, None]; lay(skinned(tube(f, .0013, 4)), rubber, False)
    if 'lamp' in got:                                                                             # a torch on the belt, head down
        p, n = ray((0, .965, 0), (1, 0, -.25)); at = p + n * .022; hang[1] = at; M = tube([[0, y, 0] for y in (.020, .0201, .012, .010, -.085, -.092, -.110, -.128, -.130, -.1301)], [.001, .012, .0135, .0125, .0125, .015, .0205, .0215, .0195, .017], 14, (0, 0, 1)); lay(tied(turned(M, np.eye(3), at), 81), plastic); lay(tied(turned(tube([[0, -.127, 0], [0, -.1275, 0]], [.0185, .0005], 14), np.eye(3), at), 81), lens, False); lay(tied(turned(rbox((.034, .034, .034), .006), frame_of(n * [1, 0, 1]), at + [0, -.01, 0]), 81), web('#26241f'))
    top = F['pos'][F['what'] == 0] / k; ear = np.array([np.abs(top[(np.abs(top[:, 1] - b[5][1] - .075) < .05)][:, 0]).max() - .004, b[23][1] - .012, b[23][2] + .086])
    if 'headset' in got:
        cap = .012 if ':' in c['hat'] else .004; crown = top[np.abs(top[:, 0]) < .02][:, 1].max() + cap + .006; a = np.linspace(-1, 1, 26) * np.pi / 2; lay(tied(tube(np.c_[np.sin(a) * (ear[0] + .012), ear[1] + .02 + np.cos(a) ** .8 * (crown - ear[1] - .02), np.full(26, ear[2] - .012)], .0052, 6), 5), plastic)
        for s_ in (-1, 1): R = frame_of((s_, 0, 0)); cup = lambda pr, out_: (lambda M: dict(M, pos=M['pos'] * [.82, 1, 1]))(tube([[0, 0, z] for z, _ in pr], [q for _, q in pr], 22, (0, 1, 0))) | {}; lay(tied(turned(cup([(-.004, .024), (.006, .030), (.012, .0295), (.016, .026), (.018, .018), (.0185, .017), (.0175, .016), (.0175, .0005)], 0), R, ear * [s_, 1, 1] + [s_ * .004, 0, 0]), 5), plastic); lay(tied(turned(cup([(-.010, .022), (-.012, .030), (-.007, .0345), (-.001, .0345), (.003, .030), (.0035, .020)], 0), R, ear * [s_, 1, 1] + [s_ * .003, 0, 0]), 5), rubber)
        m0 = ear * [-1, 1, 1] + [-.028, -.02, -.015]; m1 = np.array([-.030, b[22][1] - .030 if b[22][1] < b[23][1] - .05 else b[23][1] - .085, b[23][2] - .043]); v = np.linspace(0, 1, 12)[:, None]; q = m0 * (1 - v) + m1 * v + np.array([-.018, -.006, 0]) * (np.sin(v * np.pi)); lay(tied(tube(q, .0021, 5), 5), rubber); lay(tied(turned(rbox((.010, .009, .016), .004), np.eye(3), m1), 5), rubber)
    if 'scarf' in got:                                                                            # a tube of wool round the neck, pushed together in folds, higher at the back than in front
        A, K = 56, 15; g = np.random.default_rng(sum(who.encode()) + 3); a = np.linspace(0, 2 * np.pi, A); y0 = b[4][1] + .012; mid = np.array([0, y0, b[4][2] - .004]); Q = np.concatenate([top, P[(D['si'][:, 0] < 6)]]); Q = Q[np.abs(Q[:, 1] - y0 - .012) < .035] - mid; an = np.arctan2(Q[:, 0], -Q[:, 2]); ra = np.hypot(Q[:, 0], Q[:, 2])
        rad = np.array([np.percentile(q, 80) if len(q := ra[(np.abs((an - x + np.pi) % (2 * np.pi) - np.pi) < .30) & (ra < .115)]) else .066 for x in a]); rad = blur(np.tile(rad[:-1], 3)[:, None], 1.5)[A - 1:2 * A - 2, 0]; rad = np.r_[rad, rad[0]]; rad = np.clip(rad, .054, .070)
        w = np.linspace(-1, 1, K); ph = g.random(4) * 6; fold = sum(h * np.sin(m * a[:, None] + n * w[None] * 3.1 + q) for h, m, n, q in ((.0040, 1, 2.2, ph[0]), (.0028, 2, 3.3, ph[1]), (.0016, 5, 1.3, ph[2]), (.0010, 9, .8, ph[3]))); R = rad[:, None] + .006 + .012 * np.sqrt(np.clip(1 - w ** 4, 0, 1))[None] + .022 * np.clip(-w - .1, 0, 1)[None] ** 1.5 + fold * (1 - w ** 6)[None]; Y = y0 - .004 + (.040 * w)[None] - .016 * np.cos(a)[:, None] * (1 + .3 * w[None])
        V = np.stack([np.sin(a)[:, None] * R, Y, mid[2] - np.cos(a)[:, None] * R], 2); V[-1] = V[0]; du = np.gradient(V, axis=0); du[0] = du[-1] = du[0] + du[-1]; N = norm(np.cross(du, np.gradient(V, axis=1)).reshape(-1, 3)); out_ = np.repeat(np.c_[np.sin(a), a * 0, -np.cos(a)], K, 0); N = N * np.sign((N * out_).sum(1).sum()); i = (np.arange(A - 1)[:, None] * K + np.arange(K - 1)[None]).ravel(); T = np.concatenate([np.stack([i, i + 1, i + K], 1), np.stack([i + 1, i + K + 1, i + K], 1)]); q = V.reshape(-1, 3); f = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); T = T if (f * N[T[:, 0]]).sum() > 0 else T[:, ::-1]
        wool = cp.stuff(1, .4); m = S.mat(name='scarf', tint=col(['#4c493c', '#40282a', '#30353a', '#5a4d38', '#343b2e'][sum(who.encode()) % 5]), rough=.95, spec=.08, flags=CLOTH | DETAIL | TWO, detail=wool[0], detailScale=wool[1], bump=1.4); h = np.tile(.12 + .30 * ss(-.4, 1, w), A); si = np.zeros((A * K, 4), int); si[:, 0] = 4; si[:, 1] = 5; sw = np.zeros((A * K, 4)); sw[:, 0] = 1 - h; sw[:, 1] = h; lay(dict(pos=q, nor=N, uv=np.stack([np.repeat(a / 6.283, K), np.tile(w * .1 + .1, A)], 1), tri=T, si=si, sw=sw), m)
    if 'pack' in got:                                                                             # a small rucksack: bag, lid, front pocket, straps over the shoulders
        m = web(['#3d3a2e', '#2f3336', '#4c4030'][sum(who.encode()) % 3]); p, n = ray((0, 1.27, 0), (0, 0, 1)); at = p + np.array([0, 0, .055]); lay(tied(soft(turned(rbox((.27, .38, .125), .045, 11), np.eye(3), at), 3), 3), m); lay(tied(soft(turned(rbox((.255, .10, .150), .035, 9), np.eye(3), at + [0, .165, .012]), 4), 3), m); lay(tied(soft(turned(rbox((.20, .17, .05), .020, 9), np.eye(3), at + [0, -.075, .078]), 5), 3), m); lay(tied(tube([[-.025, at[1] + .20, at[2] - .03], [-.02, at[1] + .245, at[2] - .03], [.02, at[1] + .245, at[2] - .03], [.025, at[1] + .20, at[2] - .03]], .005, 6), 3), m)
        for s_ in (-1, 1):
            lay(tied(turned(rbox((.022, .030, .008), .003, 5), np.eye(3), at + [s_ * .07, .10, .092]), 3), plastic); sh = b[7][1]; q = [ray((s_ * x, y, 0), (s_ * o, 0, -1)) for x, y, o in ((.135, 1.16, .9), (.112, 1.24, .25), (.104, sh - .14, .05), (.108, sh - .08, 0))] + [ray((s_ * x, sh - .10, z), (0, 1, 0), True, .24) for x, z in ((.112, -.035), (.114, .0), (.108, .035))] + [ray((s_ * .095, sh - .08, .02), (0, 0, 1))]; ribbon(q, .045, m, .006, .004)
    if 'glasses' in got:
        for s_ in (-1, 1):
            e = b[23 if s_ < 0 else 24]; a = np.linspace(0, 2 * np.pi, 25); q = np.c_[e[0] + np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7 * .0245, e[1] - .003 + np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .75 * .0175, e[2] - .034 + .006 * np.abs(np.cos(a)) * (np.sign(np.cos(a)) == s_)]; lay(tied(tube(q, .0013, 5), 5), plastic); lay(tied(tube([[e[0] + s_ * .025, e[1] + .003, e[2] - .028], [ear[0] * s_ * .93, e[1] + .004, e[2] + .01], [ear[0] * s_ * .95, e[1] + .003, ear[2] - .015], [ear[0] * s_ * .95, e[1] - .016, ear[2] + .006]], .0014, 5), 5), plastic)
        e = (b[23] + b[24]) / 2; lay(tied(tube([[-.0085, e[1], e[2] - .034], [0, e[1] + .003, e[2] - .037], [.0085, e[1], e[2] - .034]], .0013, 5), 5), plastic)
    HUNG[who] = hang
HUNG = {}
def kit_paint(out, assets, data, body, whos):
    e = pic(assets, body + '__equipment_color', 1024); N = pic(assets, body + '__equipment_normal', 1024)
    if e is None: return
    cl.texture(out, f'folk/{body}_kit_n', rgba(N), 'normal', size=512, flip=FLIP)
    for w in whos: a = lin(e); L = lu(a); md = np.median(L[L > .004]); o = hexed(CAST[w]['dye'][0]) * np.clip(L / md, .1, 5)[..., None] ** .85 * .8; heal_all(o, lu(o)) if 0 else None; cloth_tex(out, f'folk/{w}_kit', np.clip(o, 0, .7), (1024, 1024))
    return f'kit {body}'
def locks_paint(out, assets, who):
    c = CAST[who]; im = pic(assets, c['head'] + '__opacity_color', 2048, 'RGBA'); a = lin(im[..., :3]); L = lu(a)[..., None]; a = a * (1 - c['grey']) + (L * 1.5 + .03) * c['grey']; cl.texture(out, f'folk/{who}_locks', rgba(srgb(np.clip(a, 0, 1)), im[..., 3:]), 'color', size=1024, cut=.36); return f'locks {who}'
def cast(out, data):                                                                              # lines as in people-cast (tools/cook_people.py), and how every face moves
    H, _ = folk(data); mid = np.asarray(cp.shapes(data)[0]['rig']['bind']); leg = lambda b: np.linalg.norm(b[14] - b[15]) + np.linalg.norm(b[15] - b[16]); t = ''; f = f"{len(H['shapes'])} {len(H['face']) + 3} {' '.join(H['shapes'])}\n"; d = b''
    for n in ORDER + [n for n in CAST if n not in ORDER]:
        c = CAST[n]; A = avatar(data, c['body']); k = c['tall'] / tall_of(c); w = c['fat']; t += f"{n} {c['kind']} {c['tall']} {leg(A['bone'] * k) / leg(mid):.4f} {1 + .22 * w + .15 * c['belly']:.3f} {1 + .15 * w + .1 * c['muscle']:.3f} {c['age']} " + ' '.join(map(str, c['walk'])) + f" {.05 if c['body'] in ('Military_Male_04', 'Police_Male_02') else 0}\n"
        p = avatar(data, c['head'])['pose'].reshape(len(H['shapes']), -1, 6).copy(); p[..., :3] *= k; f += n + '\n'; d += p.astype('<f4').tobytes()
    q = Path(out) / 'data'; q.mkdir(parents=True, exist_ok=True); (q / 'folk-cast').write_text(t); e = f.encode(); (q / 'folk-face').write_bytes(struct.pack('<I', len(e)) + e + b'\0' * (-(len(e) + 4) % 4) + d); return f'cast {len(CAST)}'
def jobs(assets):
    r = ['cast', 'strands'] + [f'eye {k}' for k in sorted({c['eye'] for c in CAST.values()})]
    r += [f'person {w}' for w in CAST if w not in OWN]
    for w in OWN: c = CAST[w]; r += [f'person {w}', f'body {w}', f'face {w}'] + ([f'hat {w}'] if ':' in c['hat'] else [])
    return r + ['locks', 'kits']
def one(name, out, assets, data):
    cp._CLOTH[0] = cp.has_cloth(assets) or True; w, *a = name.split()
    if w == 'cast': return cast(out, data)
    if w == 'strands': return strand_paint(out)
    if w == 'eye': return eye_paint(out, assets, a[0])
    if w == 'locks': return [locks_paint(out, assets, n) for n, c in CAST.items() if n in OWN and ':' not in c['hat'] and pic(assets, c['head'] + '__opacity_color', 8, 'RGBA') is not None]
    if w == 'kits': return [kit_paint(out, assets, data, b, [n for n in OWN if CAST[n]['body'] == b]) for b in sorted({c['body'] for c in CAST.values()})]
    return dict(person=person, body=body_paint, face=face_paint, hat=hat_paint)[w](out, assets, data, a[0])
