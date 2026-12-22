# Bakes branch pictures (colour + alpha, normal) for the foliage atlas with Cycles, seen straight on.
# Every picture has the branch base at the bottom middle and grows upward. Run: python bake.py <scratch> [cell ...]
import bpy, sys, os, numpy as np
B = sys.argv[1]; only = sys.argv[2:]; 
os.makedirs(B + '/cells', exist_ok=True)
def rnd(s): return np.random.default_rng(s)
def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def srgb(c): c = np.asarray(c, float) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

class Pile:                                    # collects quads and tubes per texture, with a colour per vertex
    def __init__(s): s.g = {}
    def add(s, tex, pos, uv, col, tri):
        g = s.g.setdefault(tex, [[], [], [], [], 0]); g[0].append(pos); g[1].append(uv); g[2].append(np.broadcast_to(col, (len(pos), 3))); g[3].append(tri + g[4]); g[4] += len(pos)
def tube(P, pts, r0, r1, col, sides=6):
    pts = np.asarray(pts, float); n = len(pts); t = nrm(np.gradient(pts, axis=0)); a = nrm(np.cross(t, [0.13, .2, 1.])); b = np.cross(t, a); th = np.arange(sides) / sides * 2 * np.pi
    r = np.linspace(r0, r1, n)[:, None, None]; v = pts[:, None] + r * (np.cos(th)[None, :, None] * a[:, None] + np.sin(th)[None, :, None] * b[:, None])
    i = np.arange(n - 1)[:, None] * sides + np.arange(sides)[None]; j = np.arange(n - 1)[:, None] * sides + (np.arange(sides) + 1)[None] % sides
    q = np.stack([i, j, j + sides, i + sides], -1).reshape(-1, 4); P.add('', v.reshape(-1, 3), np.zeros((n * sides, 2)), col, np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
G = 5; gu, gv = np.meshgrid(np.linspace(0, 1, G), np.linspace(0, 1, G)); QT = np.array([[a, a + 1, a + G + 1] for a in range(G * (G - 1)) if a % G < G - 1] + [[a, a + G + 1, a + G] for a in range(G * (G - 1)) if a % G < G - 1])
def leaf(P, r, name, base, along, face, size, col, curl=.35):   # one bent leaf with its stem at base
    f = nrm(np.asarray(face, float)); y = nrm(along - f * (along @ f)); x = np.cross(y, f); u = gu.ravel() - .5; v = gv.ravel()
    k = r.normal(0, curl); fold = abs(r.normal(.25, .2)); z = k * (v - .3) ** 2 + fold * np.abs(u) * .8 + r.normal(0, .12) * u * v
    P.add(name, base + size * (x[None] * u[:, None] + y[None] * v[:, None] + f[None] * z[:, None]), np.stack([gu.ravel(), v], -1), col, QT)
def path(r, p0, d, L, n=6, bend=.25, droop=0):
    p = [np.array(p0, float)]; d = nrm(np.array(d, float)); w = r.normal(0, bend, 3)
    for i in range(n): d = nrm(d + w / n + r.normal(0, .06, 3) + np.array([0, -droop / n, 0])); p.append(p[-1] + d * L / n)
    return np.array(p)
at = lambda p, t: p[min(int(t * (len(p) - 1)), len(p) - 2)] * (1 - (t * (len(p) - 1)) % 1) + p[min(int(t * (len(p) - 1)) + 1, len(p) - 1)] * ((t * (len(p) - 1)) % 1) if t < 1 else p[-1]

def twig(seed, names, size, L=1.0, sides=7, per=6, leafy=1., bark=(92, 78, 66), spread=.75, sat=.10, flat=.45, sub=1, twist=1.):
    r = rnd(seed); P = Pile(); bk = srgb(bark); main = path(r, (0, 0, 0), (0, 1, 0), L * .92, 8, .22); tube(P, main, .0062, .0022, bk); tw = [(main, .35)]
    for i in range(sides):
        t = .10 + .84 * (i + r.random() * .6) / sides; s = 1 if i % 2 else -1; o = at(main, t); l = L * spread * (1.05 - t * .72) * r.uniform(.45, .75) * min(1, .55 + t * 2)
        q = path(r, o, (s * r.uniform(.7, 1.1), r.uniform(.5, 1.0), r.normal(0, flat)), l, 6, .3); tube(P, q, .0036, .0014, bk, 5); tw.append((q, .15))
        for k in range(sub * 2):
            t2 = r.uniform(.25, .85); o2 = at(q, t2); q2 = path(r, o2, (s * r.uniform(.1, 1), r.uniform(.4, 1.1) * (1 if k % 2 else -.35) + .3, r.normal(0, flat)), l * r.uniform(.3, .5), 4, .3); tube(P, q2, .0022, .001, bk, 4); tw.append((q2, .1))
    for q, t0 in tw:
        n = max(2, round(per * r.uniform(.8, 1.2)))
        for i in range(n + 1):
            if r.random() > leafy: continue
            t = t0 + (1 - t0) * i / n; o = at(q, min(t, 1)); d = nrm(q[-1] - q[0]); s = 1 if i % 2 else -1; al = nrm(d * .6 + np.array([s * d[1], -s * d[0], 0]) * (0 if i == n else 1.1) + r.normal(0, .35, 3) + np.array([0, -.25, 0]))
            f = nrm(np.array([0, 0, 1.]) + r.normal(0, .55 * twist, 3)); z = o[2]; dep = np.clip(.86 + z * 1.1, .62, 1.06); v = r.normal(0, sat, 2); c = np.array([1 + v[0], 1 + v[0] + v[1] * 1.3, 1 + v[0] + v[1] * .5]) * dep
            leaf(P, r, names[r.integers(len(names))], o, al, f, size * r.uniform(.7, 1.12), np.clip(c, .3, 1.35))
    return P

def bare(seed, L=1.0, bark=(96, 84, 76), n=9, up=.8, fine=3, r0=.007, z=.35):     # leafless twigs for crowns against the sky
    r = rnd(seed); P = Pile(); bk = srgb(bark)
    def grow(p0, d, l, rad, lev):
        q = path(r, p0, d, l, 7, .35); tube(P, q, rad, max(rad * .35, .0012), bk * r.uniform(.8, 1.15), 5)
        if lev == 0: return
        k = max(3, round(n * (.62 ** (fine - lev))))
        for i in range(k):
            t = .15 + .82 * (i + r.random() * .5) / k; s = 1 if i % 2 else -1; dd = nrm(at(q, min(t + .1, 1)) - at(q, max(t - .1, 0))); side = np.array([dd[1], -dd[0], 0]) * s
            grow(at(q, t), nrm(dd * up + side * r.uniform(.5, .95) + np.array([0, 0, r.normal(0, z)])), l * r.uniform(.34, .55) * (1.12 - t * .5), max(rad * .55, .0016), lev - 1)
    grow((0, 0, 0), (0, 1, 0), L * .95, r0, fine); return P

def needles(P, r, q, L, W, n, ang, colA, colB, up=.3, tex='', planar=False, brown=.0):   # needles along a shoot, two-ranked or all round
    t = r.random(n); idx = t * (len(q) - 1); i = np.minimum(idx.astype(int), len(q) - 2); f = (idx - i)[:, None]; o = q[i] * (1 - f) + q[i + 1] * f; d = nrm(q[i + 1] - q[i])
    if planar: s = np.where(r.random(n) < .5, -1., 1.); side = np.stack([d[:, 1] * s, -d[:, 0] * s, r.normal(0, up, n)], -1)
    else: v = r.normal(size=(n, 3)); side = nrm(np.cross(d, v)); side[:, 2] = np.abs(side[:, 2]) * .8 + side[:, 2] * .2
    a = r.normal(ang, .13, n)[:, None]; v = nrm(d * np.cos(a) + side * np.sin(a)); l = (L * r.uniform(.7, 1.1, n) * (1 - .45 * t ** 6))[:, None]
    w = nrm(np.cross(v, np.array([0, 0, 1.]) + r.normal(0, .35, (n, 3)))) * W / 2; tip = o + v * l + np.array([0, -1, 0.]) * 0; mid = o + v * l * .55 + r.normal(0, .05, (n, 3)) * l
    p = np.stack([o - w * .6, o + w * .6, mid - w, mid + w, tip], 1).reshape(-1, 3); k = r.random(n)[:, None] ** 1.3; c = colA * (1 - k) + colB * k; c = c * np.clip(1 + (o[:, 2:] + v[:, 2:] * l) * 5, .5, 1.25)
    if brown: m = r.random(n) < brown; c[m] = srgb((150, 100, 50)) * r.uniform(.6, 1.1, (m.sum(), 1))
    c = np.repeat(c, 5, 0) * np.tile([[.75], [.75], [1.], [1.], [1.12]], (n, 1)); b = np.arange(n)[:, None] * 5
    P.add(tex, p, np.zeros((n * 5, 2)), c, np.vstack([b + [0, 1, 3], b + [0, 3, 2], b + [2, 3, 4]]))
def order3(P, r, main, k, fan, need, step, bk, thick, side=.8, t0=.05, flat=.12):   # a flat spray: side shoots, their side shoots, and short ones again, all with needles
    L = np.linalg.norm(main[-1] - main[0])
    for i in range(k):
        t = t0 + (.96 - t0) * (i + r.random() * .5) / k; s = 1 if i % 2 else -1; l = L * fan * (1.02 - t) ** .72 * r.uniform(.72, 1.12) * min(1, .5 + t * 3) + .05; q = path(r, at(main, t), (s * .92, side, r.normal(0, flat)), l, 9, .3); tube(P, q, thick, thick * .28, bk, 4); need(q, l)
        m = max(2, int(l / step)); g = [0, 0]
        for j in range(m):
            t2 = .08 + .88 * (j + r.random() * .6) / m; s2 = 1 if j % 2 else -1; dd = nrm(q[-1] - q[0]); l2 = l * .42 * (1.06 - t2) * r.uniform(.7, 1.25) + .022; q2 = path(r, at(q, t2), nrm(dd * .85 + np.array([dd[1], -dd[0], 0]) * s2 * .8 + np.array([0, 0, r.normal(0, flat)])), l2, 5, .3); need(q2, l2)
            for n in range(int(l2 / (step * 1.7))):
                t3 = .2 + .7 * r.random(); s3 = 1 if n % 2 else -1; d3 = nrm(q2[-1] - q2[0]); l3 = l2 * .4 * (1.1 - t3) + .015; q3 = path(r, at(q2, t3), nrm(d3 * .85 + np.array([d3[1], -d3[0], 0]) * s3 * .8 + np.array([0, 0, r.normal(0, flat)])), l3, 4, .3); need(q3, l3)
def hemlock(seed, L=1.05):                     # flat lacy sprays, short two-ranked needles, tips nodding
    r = rnd(seed); P = Pile(); bk = srgb((98, 76, 58)); A, C = srgb((40, 60, 34)), srgb((84, 104, 56)); main = path(r, (0, 0, 0), (0, 1, 0), L, 12, .22); tube(P, main, .0055, .0012, bk)
    need = lambda q, l: needles(P, r, q, .0125, .0021, int(16 + l * 900), 1.15, A, C, .25, planar=True, brown=.008)
    needles(P, r, main[6:], .012, .0022, 260, 1.15, A, C, planar=True); order3(P, r, main, 27, .46, need, .030, bk, .0024); return P
def pine(seed, L=1.3):                         # white pine: soft blue-green tufts at the shoot ends, bare wood between
    r = rnd(seed); P = Pile(); bk = srgb((104, 88, 74)); A, C = srgb((44, 66, 44)), srgb((106, 128, 82)); main = path(r, (0, 0, 0), (0, 1, 0), L * .9, 10, .25); tube(P, main, .0095, .003, bk); sh = [main[7:]]
    for i in range(17):
        t = .16 + .82 * i / 17; s = 1 if i % 2 else -1; l = L * .46 * (1.08 - t) ** .6 * r.uniform(.7, 1.1); q = path(r, at(main, t), (s * .85, .85, r.normal(0, .25)), l, 7, .35); tube(P, q, .0045, .002, bk, 5); sh.append(q[3:])
        for j in range(4):
            t2 = r.uniform(.3, .92); s2 = 1 if j % 2 else -1; dd = nrm(q[-1] - q[0]); q2 = path(r, at(q, t2), nrm(dd + np.array([dd[1], -dd[0], 0]) * s2 * .75 + np.array([0, 0, r.normal(0, .3)])), l * r.uniform(.28, .45), 5, .3); tube(P, q2, .0028, .0016, bk, 4); sh.append(q2[1:])
    for q in sh: l = np.linalg.norm(q[-1] - q[0]); needles(P, r, q, .078, .0016, int(70 + 560 * l), .72, A, C, brown=.03)
    return P
def fir(seed, L=1.38):                         # red spruce / balsam fir: brushy shoots, needles all round and swept forward
    r = rnd(seed); P = Pile(); bk = srgb((92, 76, 62)); A, C = srgb((36, 52, 36)), srgb((88, 108, 68)); main = path(r, (0, 0, 0), (0, 1, 0), L, 12, .16); tube(P, main, .0095, .002, bk)
    need = lambda q, l: needles(P, r, q, .0175, .0021, int(26 + l * 1150), .85, A, C, brown=.010)
    needles(P, r, main[3:], .018, .0021, 1300, .85, A, C); order3(P, r, main, 24, .42, need, .042, bk, .0036, .85, .07, .16); return P
def larch(seed, L=1.15):                       # tamarack in October: soft gold tufts along knobbly bare twigs
    r = rnd(seed); P = Pile(); bk = srgb((112, 88, 66)); A, C = srgb((186, 132, 48)), srgb((222, 178, 84)); main = path(r, (0, 0, 0), (0, 1, 0), L, 10, .25); tube(P, main, .007, .0016, bk); sh = [main]
    for i in range(20):
        t = .08 + .88 * i / 20; s = 1 if i % 2 else -1; l = L * .48 * (1.05 - t) ** .8 * r.uniform(.6, 1.15); q = path(r, at(main, t), (s * .95, .5, r.normal(0, .3)), l, 7, .35, .3); tube(P, q, .003, .001, bk, 4); sh.append(q)
    for q in sh:
        l = np.linalg.norm(q[-1] - q[0])
        for t in np.arange(.06, 1, .022 / max(l, .1)): o = at(q, t); d = nrm(q[-1] - q[0]); d2 = nrm(d * .3 + r.normal(0, 1, 3) * np.array([1, 1, .6])); needles(P, r, np.array([o, o + d2 * .004]), .024, .0017, 13, .9, A, C)
    return P
def pairs(seed, names, size, L, n, bark, leafy=1., sides=3, face=.35, berries=None, whorl=0, droop=-.2):   # shrub shoots with opposite leaves, or leaves in rosettes at the tips
    r = rnd(seed); P = Pile(); bk = srgb(bark); main = path(r, (0, 0, 0), (0, 1, 0), L, 9, .3); tube(P, main, .0052, .0022, bk); sh = [(main, .3)]
    for i in range(sides * 2): t = .22 + .6 * (i // 2 + r.random() * .3) / sides; s = 1 if i % 2 else -1; q = path(r, at(main, t), (s * .95, .55, r.normal(0, .3)), L * .5 * (1.1 - t) * r.uniform(.7, 1.2), 7, .3); tube(P, q, .0032, .0015, bk, 5); sh.append((q, .3))
    for q, t0 in sh:
        d = nrm(q[-1] - q[0]); pr = np.array([d[1], -d[0], 0])
        if whorl:
            for i in range(whorl): a = i * 2.4 + r.random(); al = nrm(d * r.uniform(.1, .8) + np.array([np.cos(a), np.sin(a), 0])); leaf(P, r, names[r.integers(len(names))], q[-1] - d * .03 * r.random(), al, nrm(np.array([0, 0, 1.]) + r.normal(0, .4, 3)), size * r.uniform(.7, 1.1), np.full(3, r.uniform(.7, 1.15)), .2)
        k = max(2, round(n * np.linalg.norm(q[-1] - q[0]) / L))
        for i in range(k + 1):
            for s in (-1, 1):
                if r.random() > leafy or (whorl and i < k * .5): continue
                t = t0 + (1 - t0) * i / k; al = nrm(d * (.45 + .5 * (i == k)) + pr * s + np.array([0, droop, 0]) + r.normal(0, .2, 3)); leaf(P, r, names[r.integers(len(names))], at(q, min(t, 1)), al, nrm(np.array([0, 0, 1.]) + r.normal(0, face, 3)), size * r.uniform(.65, 1.1) * (1.1 - .3 * t), np.full(3, r.uniform(.68, 1.12)) * r.uniform(.93, 1.07, 3), .35)
        if berries:
            for t in np.arange(.15, 1, .05):
                for m in range(r.integers(0, 4)): b = at(q, t) + r.normal(0, .006, 3); th = np.linspace(-1, 1, 4)[:, None] * np.array([0, .0042, 0]) + b; tube(P, th, .0042, .0036, srgb(berries) * r.uniform(.6, 1.1), 7)
    return P
def threads(P, seed, n=26):                    # witch hazel flowers: crumpled yellow threads
    r = rnd(seed); main = P.g[''][0][0]
    for i in range(n):
        o = main[r.integers(len(main) // 3, len(main))]
        for k in range(7): tube(P, path(r, o, r.normal(0, 1, 3), .016, 3, .8), .0009, .0006, srgb((222, 190, 60)), 3)
    return P
def single(name, seed, size=.92):
    P = Pile(); leaf(P, rnd(seed), name, np.array([0, .03, 0]), np.array([0, 1., 0]), np.array([.05, .05, 1.]), size, np.ones(3), .15); return P
L4 = lambda n, k: [f'{n}{i}' for i in range(k)]
CELLS = {                                      # name: (builder, view width m, view height m, pixels)
    'fir0': (lambda: fir(11), .75, 1.5, (512, 1024)), 'fir1': (lambda: fir(12), .75, 1.5, (512, 1024)), 'fir2': (lambda: fir(13), .75, 1.5, (512, 1024)),
    'hem0': (lambda: hemlock(5), .575, 1.15, (512, 1024)), 'hem1': (lambda: hemlock(8), .575, 1.15, (512, 1024)), 'pine0': (lambda: pine(4, 1.6), .85, 1.7, (512, 1024)), 'pine1': (lambda: pine(9, 1.6), .85, 1.7, (512, 1024)),
    'dead0': (lambda: bare(21, 1.6, (112, 104, 94), 13, .55, 3, .011, .25), .9, 1.8, (512, 1024)),
    'maple0': (lambda: twig(31, ['maple0', 'maple2', 'maple2', 'maple0', 'maple1'], .098, 1.3, 13, 5, .88, sub=2, twist=1.4, sat=.10), 1.3, 1.3, (512, 512)), 'maple2': (lambda: twig(33, L4('maple', 3), .095, 1.3, 11, 5, .42, sub=2, twist=1.4), 1.3, 1.3, (512, 512)),
    'birch0': (lambda: twig(41, L4('birch', 4), .060, 1.18, 14, 7, .85, (74, 56, 48), sub=3, twist=1.4, sat=.12), 1.2, 1.2, (512, 512)), 'birch1': (lambda: twig(42, L4('birch', 4), .060, 1.18, 12, 6, .45, (74, 56, 48), sub=3, twist=1.4), 1.2, 1.2, (512, 512)),
    'oak0': (lambda: twig(51, L4('oak', 3), .125, 1.3, 12, 5, .85, (100, 86, 72), sub=2, twist=1.4, sat=.12), 1.3, 1.3, (512, 512)),
    'beech0': (lambda: twig(61, L4('beech', 3), .095, .92, 9, 7, .95, (120, 112, 104), flat=.12, twist=.5), 1.0, 1.0, (512, 512)), 'beech1': (lambda: twig(62, L4('beech', 3), .095, .92, 8, 6, .6, (120, 112, 104), flat=.12, twist=.5), 1.0, 1.0, (512, 512)),
    'bare0': (lambda: bare(71, 1.25, (104, 94, 86), 9, .9, 3, .008), 1.3, 1.3, (512, 512)), 'bare2': (lambda: bare(73, 1.25, (92, 74, 66), 12, 1.1, 3, .005), 1.3, 1.3, (512, 512)),
    'berry0': (lambda: twig(81, L4('bramble', 2), .040, .46, 10, 9, .9, (110, 66, 50), sub=2, spread=.9, sat=.14), .5, .5, (512, 512)), 'dead1': (lambda: bare(22, .8, (118, 110, 100), 9, .5, 3, .009, .2), .85, .85, (512, 512)),
    'hobble0': (lambda: pairs(83, L4('hobble', 3), .165, .86, 5, (110, 82, 70), .9), 1.0, 1.0, (512, 512)), 'striped0': (lambda: pairs(84, L4('striped', 2), .165, .86, 5, (110, 104, 72), .92, face=.3, droop=-.5), 1.0, 1.0, (512, 512)),
    'laurel0': (lambda: pairs(85, L4('laurel', 2), .088, .62, 9, (106, 84, 66), .55, 4, .5, whorl=9), .7, .7, (512, 512)), 'larch0': (lambda: larch(86), 1.2, 1.2, (512, 512)),
    'winter0': (lambda: pairs(87, L4('bramble', 2), .04, .66, 9, (84, 74, 66), .04, 5, berries=(186, 32, 24)), .7, .7, (512, 512)), 'witch0': (lambda: threads(twig(88, ['birch0', 'birch3'], .085, 1.0, 9, 4, .5, (118, 106, 94), sub=1), 5, 60), 1.05, 1.05, (512, 512)),
}
for n in L4('maple', 4) + L4('oak', 3) + L4('birch', 4) + L4('beech', 3) + L4('striped', 2) + L4('hobble', 3): CELLS['one_' + n] = ((lambda n=n: single(n, 7)), 1.0, 1.0, (256, 256))

sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.samples = 32; sc.cycles.transparent_max_bounces = 64; sc.cycles.max_bounces = 0; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
def material(tex, mode):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; N = t.nodes; N.clear(); L = t.links; out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); im = None
    if tex:
        im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(tex if '/' in tex else f'{B}/leaf/{tex}.png', check_existing=True); im.extension = 'EXTEND'
    if mode == 'col':
        a = N.new('ShaderNodeVertexColor'); a.layer_name = 'c'
        if im: mx = N.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; L.new(im.outputs[0], mx.inputs[0]); L.new(a.outputs[0], mx.inputs[1]); L.new(mx.outputs[0], em.inputs[0])
        else: L.new(a.outputs[0], em.inputs[0])
    else:                                      # normal, turned to face the camera, stored 0..1
        g = N.new('ShaderNodeNewGeometry'); sp = N.new('ShaderNodeSeparateXYZ'); sg = N.new('ShaderNodeMath'); sg.operation = 'SIGN'; mu = N.new('ShaderNodeVectorMath'); mu.operation = 'SCALE'; ma = N.new('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = (.5,) * 3; ma.inputs[2].default_value = (.5,) * 3
        L.new(g.outputs['Normal'], sp.inputs[0]); L.new(sp.outputs[2], sg.inputs[0]); L.new(g.outputs['Normal'], mu.inputs[0]); L.new(sg.outputs[0], mu.inputs['Scale']); L.new(mu.outputs[0], ma.inputs[0]); L.new(ma.outputs[0], em.inputs[0])
    if im and '/' not in tex:
        tr = N.new('ShaderNodeBsdfTransparent'); mix = N.new('ShaderNodeMixShader'); th = N.new('ShaderNodeMath'); th.operation = 'GREATER_THAN'; th.inputs[1].default_value = .5; L.new(im.outputs[1], th.inputs[0]); L.new(th.outputs[0], mix.inputs[0]); L.new(tr.outputs[0], mix.inputs[1]); L.new(em.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], out.inputs[0])
    else: L.new(em.outputs[0], out.inputs[0])
    return m
for name, (fn, w, h, px) in CELLS.items():
    if only and not any(name.startswith(o) for o in only): continue
    P = fn(); obs = []
    for tex, (p, uv, c, t, _) in P.g.items():
        p = np.concatenate(p); uv = np.concatenate(uv); c = np.concatenate(c); t = np.concatenate(t); me = bpy.data.meshes.new('m'); me.vertices.add(len(p)); me.vertices.foreach_set('co', p.astype(np.float32).ravel()); me.loops.add(t.size); me.loops.foreach_set('vertex_index', t.astype(np.int32).ravel()); me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(len(t), dtype=np.int32) * 3)
        me.uv_layers.new(name='u').data.foreach_set('uv', uv[t.ravel()].astype(np.float32).ravel()); a = me.attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel()); me.update(); me.validate(); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o); obs.append((o, tex))
    cam.data.ortho_scale = max(w, h); cam.location = (0, h * .5 - h * .008, 5); sc.render.resolution_x, sc.render.resolution_y = px; sc.render.resolution_percentage = 100
    for mode in ('col', 'nor'):
        for o, tex in obs: o.data.materials.clear(); o.data.materials.append(material(tex, mode))
        sc.render.filepath = f'{B}/cells/{name}_{mode}.exr'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath); a = np.empty(px[0] * px[1] * 4, np.float32); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_get(a); np.save(f'{B}/cells/{name}_{mode}.npy', a.reshape(px[1], px[0], 4)[::-1]); bpy.data.images.remove(im); os.remove(sc.render.filepath)
    for o, _ in obs: bpy.data.meshes.remove(o.data)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    print('cell', name, flush=True)
