# Body-shop kit: builds vehicles panel by panel, the way real ones are put together. Numpy geometry, no modelling by hand.
# Vehicle frame: metres, x right, y up, z back (front is -z), ground at y 0. Run with the bpy python (only mathutils is used): python van.py
import math, json, os, struct, sys, time
import numpy as np
import bpy  # brings mathutils along
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from mathutils.bvhtree import BVHTree
A = np.array; pi = math.pi
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../..')
class Cfg: lod = 0
X3 = A([1., 0, 0])
def pick(a, b, c=2): return (a, b, c)[Cfg.lod]

# ------------------------------------------------------------------ materials: one table for python and the shader (src/vehicles/mats.js is written from it)
# name: colour (linear), roughness, metalness, detail layer, tiles per metre, bump, clearcoat, rust, dirt, chip (what shows where the edge is worn: 0 nothing, 1 primer+steel, 2 bright metal)
LAYERS = ['paint', 'grain', 'vinyl', 'cloth', 'carpet', 'rubber', 'steel', 'rust', 'cast', 'mud', 'wood', 'tread']
MATS = {}
def mat(n, col, rough, metal=0, layer='paint', scale=2., bump=1., coat=0, rust=0, dirt=1, chip=0): MATS[n] = dict(i=len(MATS), col=col, rough=rough, metal=metal, layer=LAYERS.index(layer), scale=scale, bump=bump, coat=coat, rust=rust, dirt=dirt, chip=chip)
mat('paint', (1, 1, 1), .42, 0, 'paint', 1.7, .10, .75, 1, 1, 1); mat('paint2', (1, 1, 1), .5, 0, 'paint', 1.7, .10, .5, 1, 1, 1); mat('inpaint', (1, 1, 1), .5, 0, 'paint', 1.7, .10, .2, .5, .5, 1)
mat('chrome', (.62, .62, .61), .16, 1, 'steel', 3, .25, 0, .55, .8, 0); mat('steel', (.36, .355, .345), .42, 1, 'steel', 2.4, .8, 0, .5, 1, 0); mat('blacksteel', (.022, .022, .022), .55, .2, 'cast', 3, .8, 0, .8, 1, 1); mat('zinc', (.42, .42, .40), .5, .9, 'steel', 2, .8, 0, .25, 1, 0)
mat('trim', (.018, .018, .019), .62, 0, 'grain', 6, 1.0, 0, 0, 1, 0); mat('trimgrey', (.10, .10, .10), .6, 0, 'grain', 6, 1.0, 0, 0, 1, 0); mat('seal', (.010, .010, .010), .78, 0, 'rubber', 5, .6, 0, 0, 1, 0); mat('tyre', (.017, .0165, .016), .86, 0, 'rubber', 4, 1.0, 0, 0, 1.05, 0); mat('rim', (.30, .30, .30), .45, .85, 'steel', 3, .6, 0, .7, 1.0, 1); mat('rimdark', (.03, .03, .03), .5, .3, 'cast', 3, .6, 0, .5, 1.0, 1)
mat('under', (.016, .0135, .011), .94, 0, 'cast', 2, 1.0, 0, .9, .8, 0); mat('cast', (.10, .10, .10), .62, .7, 'cast', 3, 1.2, 0, .8, 1.2, 0); mat('dash', (.050, .036, .026), .66, 0, 'grain', 9, .55, 0, 0, .45, 0); mat('dashtop', (.026, .021, .017), .70, 0, 'vinyl', 2.2, .55, 0, 0, .7, 0); mat('plastic', (.021, .0205, .020), .58, 0, 'grain', 8, .5, 0, 0, .4, 0); mat('knob', (.010, .010, .010), .30, 0, 'grain', 9, .3, 0, 0, .25, 0)
mat('vinyl', (.070, .041, .024), .44, 0, 'vinyl', 2.6, .8, 0, 0, .35, 0); mat('cloth', (.165, .128, .088), .95, 0, 'cloth', 7, .9, 0, 0, .5, 0); mat('carpet', (.040, .033, .026), .98, 0, 'carpet', 2.2, 1.2, 0, 0, 1.1, 0); mat('liner', (.36, .33, .28), .95, 0, 'cloth', 7, .8, 0, 0, .5, 0); mat('board', (.20, .155, .11), .85, 0, 'wood', 3, .6, 0, 0, .8, 0)
mat('dark', (.004, .004, .004), .95, 0, 'grain', 4, .3, 0, 0, .3, 0); mat('white', (.62, .61, .58), .45, 0, 'grain', 5, .4, 0, 0, .6, 0); mat('paper', (.66, .63, .56), .9, 0, 'cloth', 3, .3, 0, 0, .4, 0); mat('orange', (.62, .10, .012), .5, 0, 'grain', 5, .5, 0, 0, .8, 0); mat('red', (.30, .018, .010), .42, 0, 'grain', 5, .4, 0, 0, .7, 0); mat('green', (.035, .10, .048), .4, .1, 'paint', 3, .5, .3, .2, .7, 2); mat('yellow', (.56, .33, .02), .5, 0, 'paint', 3, .5, .2, .6, 1, 1)
mat('wood', (.27, .165, .085), .8, 0, 'wood', 3, 1.2, 0, 0, 1, 0); mat('copper', (.45, .20, .09), .4, 1, 'steel', 3, .6, 0, .2, .8, 0); mat('radiator', (.05, .05, .052), .55, .6, 'steel', 6, 1, 0, .3, 1.2, 0); mat('canvas', (.10, .105, .07), .95, 0, 'cloth', 3, 1.4, 0, 0, 1, 0); mat('battery', (.012, .012, .014), .5, 0, 'grain', 5, .5, 0, 0, .8, 0); mat('lens', (.8, .8, .8), .1, 0, 'grain', 1, 0, 0, 0, .3, 0)
# CARS: stuffs that were missing. Added at the end: the numbers of the others stay
mat('card', (.205, .148, .094), .62, 0, 'grain', 6, .8, 0, 0, .45, 0); mat('grip', (.013, .011, .0095), .46, 0, 'vinyl', 6, .35, 0, 0, .15, 0); mat('argent', (.27, .27, .262), .40, .55, 'grain', 5, .25, 0, 0, .8, 0); mat('tread', (.30, .30, .29), .45, .8, 'tread', 3.4, 1.1, 0, .6, 1, 0); mat('tape', (.36, .365, .36), .42, .1, 'cloth', 12, .3, 0, 0, .5, 0); mat('primer', (.115, .060, .042), .86, 0, 'paint', 2, .3, 0, .8, 1, 0); mat('greyprimer', (.155, .158, .155), .86, 0, 'paint', 2, .3, 0, .6, 1, 0)
mat('bareplank', (.225, .195, .160), .88, 0, 'wood', 3, 1.5, 0, 0, 1, 0); mat('newplank', (.46, .315, .175), .72, 0, 'wood', 3, .9, 0, 0, .7, 0); mat('softdash', (.018, .0185, .020), .62, 0, 'grain', 7, .8, 0, 0, .3, 0); mat('seatfab', (.034, .036, .040), .92, 0, 'cloth', 8, 1, 0, 0, .35, 0); mat('seatskin', (.024, .024, .026), .48, 0, 'grain', 5, .9, 0, 0, .3, 0); mat('palecard', (.105, .108, .112), .70, 0, 'grain', 7, .7, 0, 0, .3, 0); mat('satin', (.36, .365, .37), .30, .9, 'steel', 5, .15, 0, 0, .4, 0); mat('gloss', (.0055, .0055, .006), .10, 0, 'grain', 1, 0, .5, 0, .4, 0); mat('moulded', (.032, .033, .034), .66, 0, 'grain', 5, 1.1, 0, 0, .9, 0)
mat('oily', (.012, .010, .008), .28, .2, 'cast', 3, 1.0, 0, .1, .7, 0); mat('iron', (.075, .070, .064), .62, .65, 'cast', 3, 1.1, 0, 1, 1, 2); mat('white2', (.33, .32, .29), .52, 0, 'paint', 2, .15, .2, .9, 1, 1); mat('shell', (1, 1, 1), .52, 0, 'grain', 4, .5, .15, 0, 1, 0)
def write_mats():
    r = lambda x: round(x, 4); s = '// Written by tools/vehicles/kit.py: what each material number means. Do not edit here.\n// [r, g, b, roughness, metalness, detail layer, tiles per metre, bump, clearcoat, rust, dirt, chip]\nexport const LAYERS = ' + json.dumps(LAYERS) + ';\nexport const MATS = {\n' + ''.join('  %s: [%s],\n' % (k, ', '.join(str(r(x)) for x in [*m['col'], m['rough'], m['metal'], m['layer'], m['scale'], m['bump'], m['coat'], m['rust'], m['dirt'], m['chip']])) for k, m in MATS.items()) + '};\n'
    open(ROOT + '/src/vehicles/mats.js', 'w').write(s)

# ------------------------------------------------------------------ meshes
class Mesh:
    def __init__(s, P, N, UV, F, m='paint', C=None, k='car'):
        s.P = np.asarray(P, float).reshape(-1, 3); s.N = np.asarray(N, float).reshape(-1, 3); s.UV = np.asarray(UV, float).reshape(-1, 2); s.F = np.asarray(F, int).reshape(-1, 3); n = len(s.P)
        s.M = np.full(n, MATS[m]['i'] if isinstance(m, str) else m, float); s.C = np.asarray(C, float).reshape(-1, 4) if C is not None else np.tile([1., 0, 0, 0], (n, 1)); s.k = k
    def copy(s): m = Mesh(s.P.copy(), s.N.copy(), s.UV.copy(), s.F.copy(), 0, s.C.copy(), s.k); m.M = s.M.copy(); return m
    def move(s, x=0, y=0, z=0): s.P = s.P + [x, y, z]; return s
    def turn(s, R, at=(0, 0, 0)): R = np.asarray(R); s.P = (s.P - at) @ R.T + at; s.N = s.N @ R.T; return s
    def scale(s, x, y=None, z=None):
        k = A([x, x if y is None else y, x if z is None else z], float); s.P = s.P * k; s.N = unit(s.N / k)
        if np.prod(k) < 0: s.F = s.F[:, ::-1]
        return s
    def mirror(s): m = s.copy(); m.P[:, 0] *= -1; m.N[:, 0] *= -1; m.F = m.F[:, ::-1]; return m
    def flip(s): s.F = s.F[:, ::-1]; s.N = -s.N; return s
    def refine(s, L):  # cuts long edges in half until none is longer than L, so that shade and dents have corners to work with
        for _ in range(6):
            F = s.F; E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.reshape(3, -1).T; n0 = len(s.P); q = np.round(s.P * 1e5).astype(np.int64); long = np.linalg.norm(s.P[u[:, 0]] - s.P[u[:, 1]], axis=1) > L
            if not long.any(): break
            mid = np.full(len(u), -1); mid[long] = n0 + np.arange(long.sum()); a, b = u[long].T; half = lambda X: np.concatenate([X, (X[a] + X[b]) / 2]); s.P = half(s.P); s.UV = half(s.UV); s.C = half(s.C); s.N = np.concatenate([s.N, unit(s.N[a] + s.N[b])]); s.M = np.concatenate([s.M, s.M[a]]); out = []
            for f, m in zip(F, mid[inv]):
                k = (m >= 0).sum()
                if k == 0: out.append(tuple(f))
                elif k == 3: out += [(f[0], m[0], m[2]), (m[0], f[1], m[1]), (m[2], m[1], f[2]), (m[0], m[1], m[2])]
                elif k == 1: i = int(np.argmax(m >= 0)); x, y, z = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; out += [(x, m[i], z), (m[i], y, z)]
                else: i = int(np.argmin(m >= 0)); x, y, z = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; e, g = m[(i + 1) % 3], m[(i + 2) % 3]; out += [(e, z, g), (x, y, e), (x, e, g)]
            s.F = A(out, int)
        return s
    def warp(s, f):  # f(P) -> P; normals by finite differences
        e = 1e-3; P0 = s.P; t = unit(np.cross(s.N, np.where(np.abs(s.N[:, :1]) > .8, [[0, 1., 0]], [[1., 0, 0]]))); b = np.cross(s.N, t); s.P = f(P0); a = f(P0 + t * e) - s.P; c = f(P0 + b * e) - s.P; s.N = unit(np.cross(a, c)); return s
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def join(ms):
    ms = [m for m in ms if m is not None and len(m.F)]
    if not ms: return None
    o = 0; F = []
    for m in ms: F.append(m.F + o); o += len(m.P)
    r = Mesh(np.concatenate([m.P for m in ms]), np.concatenate([m.N for m in ms]), np.concatenate([m.UV for m in ms]), np.concatenate(F), 0, np.concatenate([m.C for m in ms]), ms[0].k); r.M = np.concatenate([m.M for m in ms]); return r
def rot(axis, deg):
    a = math.radians(deg); x, y, z = unit(A({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis] if isinstance(axis, str) else axis)); c, s = math.cos(a), math.sin(a); t = 1 - c
    return A([[t*x*x+c, t*x*y-s*z, t*x*z+s*y], [t*x*y+s*z, t*y*y+c, t*y*z-s*x], [t*x*z-s*y, t*y*z+s*x, t*z*z+c]])
def frame(z, up=(0, 1, 0)): z = unit(A(z, float)); x = np.cross(up, z); x = unit(x) if np.linalg.norm(x) > 1e-6 else A([1., 0, 0]); return np.stack([x, np.cross(z, x), z], 1)   # columns: right, up, forward

# ------------------------------------------------------------------ curves
def spline(pts):  # monotone cubic through (t, value) pairs, vectorised
    p = A(sorted(pts), float); x, y = p[:, 0], p[:, 1]; h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1): m[i] = 0 if d[i-1] * d[i] <= 0 else (h[i-1] + h[i]) * 3 / ((2*h[i] + h[i-1]) / d[i-1] + (h[i] + 2*h[i-1]) / d[i])
    def f(t):
        t = np.clip(np.asarray(t, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, t, side='right') - 1, 0, len(h) - 1); u = (t - x[i]) / h[i]; u2, u3 = u*u, u*u*u
        return (2*u3 - 3*u2 + 1) * y[i] + (u3 - 2*u2 + u) * h[i] * m[i] + (3*u2 - 2*u3) * y[i+1] + (u3 - u2) * h[i] * m[i+1]
    return f
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rounded(pts, r=.02, seg=None):  # polygon corners (u, v[, r]) -> outline with round corners
    n = len(pts); out = []; seg = seg or pick(5, 2, 1)
    for i in range(n):
        p = A(pts[i][:2], float); q = pts[i][2] if len(pts[i]) > 2 else (r[i] if isinstance(r, (list, tuple)) else r); a = A(pts[i-1][:2], float) - p; b = A(pts[(i+1) % n][:2], float) - p; la, lb = np.linalg.norm(a), np.linalg.norm(b)
        if q <= 1e-4 or la < 1e-9 or lb < 1e-9: out.append(p); continue
        a /= la; b /= lb; c = np.clip(a @ b, -1, 1); half = math.acos(c) / 2
        if half > pi / 2 - .06: out.append(p); continue
        d = min(q / math.tan(half), la * .49, lb * .49); q = d * math.tan(half); m = unit(a + b) * (q / math.sin(half)) + p; v0 = p + a * d - m; v1 = p + b * d - m; a0 = math.atan2(v0[1], v0[0]); da = math.atan2(v0[0]*v1[1] - v0[1]*v1[0], v0 @ v1); k = max(1, round(seg * abs(da) / 1.5))
        for j in range(k + 1): t = a0 + da * j / k; out.append(m + q * A([math.cos(t), math.sin(t)]))
    return A(out)
def arc(cu, cv, r, a0, a1, n=None): n = n or pick(22, 10, 6); t = np.radians(np.linspace(a0, a1, n)); return [(cu + r * math.cos(x), cv + r * math.sin(x), 0) for x in t]
def rrect(w, h, r, cu=0, cv=0, seg=None): return rounded([(cu - w/2, cv - h/2), (cu + w/2, cv - h/2), (cu + w/2, cv + h/2), (cu - w/2, cv + h/2)], r, seg)
def circle(r, n, cu=0, cv=0): t = np.arange(n) * 2 * pi / n; return np.stack([cu + r * np.cos(t), cv + r * np.sin(t)], 1)
def area(p): x, y = p[:, 0], p[:, 1]; return .5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))
def ccw(p): p = np.asarray(p, float)[:, :2]; return p if area(p) > 0 else p[::-1]
def resample(p, step, closed=True):
    p = np.asarray(p, float); q = np.vstack([p, p[:1]]) if closed else p; out = []
    for a, b in zip(q[:-1], q[1:]):
        n = max(1, int(math.ceil(np.linalg.norm(b - a) / step - 1e-6))); out += [a + (b - a) * i / n for i in range(n)]
    if not closed: out.append(q[-1])
    return A(out)
def inset(p, d):  # shrink a ccw outline by d (mitred)
    a = unit(p - np.roll(p, 1, 0)); b = unit(np.roll(p, -1, 0) - p); na = np.stack([-a[:, 1], a[:, 0]], 1); nb = np.stack([-b[:, 1], b[:, 0]], 1); m = na + nb; k = 2 / np.maximum(np.sum(m * m, 1), .5); return p + m * (k * d)[:, None] if np.ndim(d) == 0 else p + m * k[:, None] * np.asarray(d)[:, None]
def inside(p, q):  # points q in polygon p (even-odd)
    x, y = q[:, 0], q[:, 1]; r = np.zeros(len(q), bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        if a[1] == b[1]: continue
        c = (a[1] > y) != (b[1] > y); r ^= c & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
    return r
def dist_to(p, q):  # distance of points q from outline p
    d = np.full(len(q), 1e9)
    for a, b in zip(p, np.roll(p, -1, 0)): e = b - a; L = max(e @ e, 1e-12); t = np.clip(((q - a) @ e) / L, 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * e, axis=1))
    return d
def dist_open(p, q, closed=False):
    if closed: return dist_to(p, q)
    d = np.full(len(q), 1e9)
    for a, b in zip(p[:-1], p[1:]): e = b - a; L = max(e @ e, 1e-12); t = np.clip(((q - a) @ e) / L, 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * e, axis=1))
    return d
def cdt(loops, extra=None):  # triangulate the region inside loops[0] minus the others. Returns points, faces
    V = []; E = []
    for l in loops: n = len(V); V += [Vector(q) for q in l]; E += [(n + i, n + (i + 1) % len(l)) for i in range(len(l))]
    nb = len(V)
    if extra is not None and len(extra): V += [Vector(q) for q in extra]
    v, e, f, ov, oe, of = delaunay_2d_cdt(V, E, [], 0, 1e-6); P = A([tuple(q) for q in v]); F = A([tuple(t) for t in f if len(t) == 3], int); c = P[F].mean(1); ok = inside(np.asarray(loops[0]), c)
    for l in loops[1:]: ok &= ~inside(np.asarray(l), c)
    F = F[ok]; a = P[F]; s = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]); F[s < 0] = F[s < 0][:, ::-1]; F = F[np.abs(s) > 1e-10]
    first = {}
    for i, o in enumerate(ov):
        for j in o:
            if j < nb: first[j] = i
    return P, F, [first.get(i, i) for i in range(nb)]

# ------------------------------------------------------------------ the reference body: a dense loft that panels are drawn on
class Body:
    def __init__(s, P, F):
        s.P = P; s.F = F; a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; fn = np.cross(b - a, c - a); N = np.zeros_like(P)
        for i in range(3): np.add.at(N, F[:, i], fn)
        s.N = unit(N); s.T = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(int(i) for i in f) for f in F])
    def shoot(s, o, d):
        h = s.T.ray_cast(Vector(o), Vector(d)); i = h[2]
        if i is None:
            h = s.T.find_nearest(Vector(o) + Vector(d) * 3.0); i = h[2]
        p = A(h[0]); f = s.F[i]; a, b, c = s.P[f]; v0, v1, v2 = b - a, c - a, p - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; k = d00 * d11 - d01 * d01 or 1e-12; v = (d11 * d20 - d01 * d21) / k; w = (d00 * d21 - d01 * d20) / k; n = s.N[f[0]] * (1 - v - w) + s.N[f[1]] * v + s.N[f[2]] * w; return p, unit(n)
    # views: side(+1 right, -1 left) takes (z, y); top takes (x, z); front/back take (x, y)
    def side(s, sx): return lambda q: s._many([((sx * 4, v, u), (-sx, 0, 0)) for u, v in q], A([sx, 0, 0]))
    def top(s): return lambda q: s._many([((u, 5, v), (0, -1, 0)) for u, v in q], A([0, 1, 0]))
    def bottom(s): return lambda q: s._many([((u, -2, v), (0, 1, 0)) for u, v in q], A([0, -1, 0]))
    def front(s): return lambda q: s._many([((u, v, -6), (0, 0, 1)) for u, v in q], A([0, 0, -1]))
    def back(s): return lambda q: s._many([((u, v, 7), (0, 0, -1)) for u, v in q], A([0, 0, 1]))
    def _many(s, rays, out):
        r = [s.shoot(o, d) for o, d in rays]; P = A([x[0] for x in r]); N = A([x[1] for x in r]); N[(N @ out) < 0] *= -1; return P, N
def loft_body(zs, section, bend=None):  # section(z) -> half outline [(x, y)] bottom to top centre, same count each
    R = []
    for z in zs: h = np.asarray(section(z)); full = np.vstack([h, h[-2::-1] * [-1, 1]]); R.append(np.column_stack([full[:, 0], full[:, 1], np.full(len(full), z)]))
    R = A(R); n, k = R.shape[:2]; P = R.reshape(-1, 3); F = []
    for i in range(n - 1):
        for j in range(k - 1): a = i * k + j; F += [(a, a + 1, a + k), (a + 1, a + k + 1, a + k)]
    # close both ends with fans to a centre line
    P = list(P); 
    for e, (i, sg) in enumerate([(0, 1), (n - 1, -1)]):
        c = len(P); m = R[i]; P.append(A([0, (m[:, 1].min() + m[:, 1].max()) / 2, m[0, 2]]))
        for j in range(k - 1): F.append((i * k + j, c, i * k + j + 1) if sg > 0 else (i * k + j + 1, c, i * k + j))
        F.append((i * k + k - 1, c, i * k) if sg > 0 else (i * k, c, i * k + k - 1))
    P = A(P); P = bend(P) if bend else P; return Body(P, A(F, int))

# ------------------------------------------------------------------ sheet metal
def panel(outline, on, m='paint', holes=(), step=None, r=.0022, deep=.016, uv=None, edge=True, rust=0, hem_holes=True, back=False, dish=None, hem_mat=None, gap=0, lines=()):
    """A pressed panel: outline (and holes) in the view of `on`, meshed fine enough to dent, with a rolled hem all round. dish(q)->offset along the normal (metres)."""
    step = step or pick(.055, .16, .45); r = pick(r, 0, 0); loops0 = [ccw(outline)] + [ccw(h) for h in holes]
    if gap: loops0[0] = inset(loops0[0], gap)
    loops = [resample(l, pick(step, step, step)) for l in loops0]; signs = [1] + [-1] * len(holes); face = [inset(l, r * s) for l, s in zip(loops, signs)] if r else loops; lo = loops[0].min(0); hi = loops[0].max(0); extra = []
    if edge and Cfg.lod == 0:
        for l, s in zip(loops, signs):
            q = inset(l, .013 * s); ok = inside(loops[0], q)
            for h in loops[1:]: ok &= ~inside(h, q)
            d = np.min([dist_to(x, q) for x in loops], 0); extra.append(q[ok & (d > .010)])
    gx = np.arange(lo[0] + step / 2, hi[0], step); gy = np.arange(lo[1] + step / 2, hi[1], step * .87); G = A([(x + (step / 2 if j % 2 else 0), y) for j, y in enumerate(gy) for x in gx]) if len(gx) and len(gy) else np.zeros((0, 2))
    if len(G):
        ok = inside(loops[0], G); d = np.min([dist_to(x, G) for x in loops], 0); ok &= d > min(step * .42, .03 if Cfg.lod == 0 else 1)
        for h in loops[1:]: ok &= ~inside(h, G)
        extra.append(G[ok])
    for l, offs, closed in lines:  # mesh lines that follow a pressing, so its shading is clean: (outline, distances to either side, closed)
        if Cfg.lod == 2: break
        l = np.asarray(l, float)[:, :2]; l = resample(ccw(l) if closed else l, step * .8, closed); t = unit((np.roll(l, -1, 0) - np.roll(l, 1, 0)) if closed else np.gradient(l, axis=0)); nn = np.stack([-t[:, 1], t[:, 0]], 1); near = np.concatenate([l + nn * o for o in (offs if Cfg.lod == 0 else offs[::3])]); ok = inside(loops[0], near) & (np.min([dist_to(x, near) for x in loops], 0) > .004)
        for h in loops[1:]: ok &= ~inside(h, near)
        for i, e in enumerate(extra): extra[i] = e[dist_open(l, e, closed) > max(abs(o) for o in offs) + step * .22]
        extra.append(near[ok])
    P2, F, first = cdt(face, np.concatenate(extra) if extra else None); P, N = on(P2)
    def lift(q, P, N):
        if dish is None: return P, N
        e = 2e-3; h = dish(q); du = (dish(q + [e, 0]) - dish(q - [e, 0])) / (2 * e); dv = (dish(q + [0, e]) - dish(q - [0, e])) / (2 * e); hot = np.hypot(du, dv) > 1e-4; tu, tv = np.tile(X3, (len(q), 1)), np.tile(X3, (len(q), 1)); ku, kv = np.ones(len(q)), np.ones(len(q)); E = 1.5e-2
        if hot.any(): qh = q[hot]; Pu = on(qh + [E, 0])[0] - on(qh - [E, 0])[0]; Pv = on(qh + [0, E])[0] - on(qh - [0, E])[0]; tu[hot] = unit(Pu); tv[hot] = unit(Pv); ku[hot] = np.linalg.norm(Pu, axis=1) / E / 2; kv[hot] = np.linalg.norm(Pv, axis=1) / E / 2
        return P + N * h[:, None], unit(N - tu * (du / np.maximum(ku, .3))[:, None] - tv * (dv / np.maximum(kv, .3))[:, None])
    P, N = lift(P2, P, N); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); turned = np.sum(fn * N[F[:, 0]]) < 0
    if turned: F = F[:, ::-1]
    d = np.min([dist_to(x, P2) for x in loops], 0) if Cfg.lod == 0 else np.full(len(P2), .05); C = np.zeros((len(P), 4)); C[:, 0] = 1; C[:, 1] = np.clip(1 - d / .012, 0, 1) if edge else 0; C[:, 3] = rust * np.exp(-d / .10) if np.isscalar(rust) else rust(P)
    ms = [Mesh(P, N, P2 if uv is None else uv(P2), F, m, C)]
    if deep and Cfg.lod < 2:
        base = 0
        for l, s in zip(face, signs):
            n = len(l); idx = [first[base + i] for i in range(n)]; base += n
            if s < 0 and not hem_holes: continue
            p, nn = P[idx], N[idx]; tan = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)); t = unit(np.cross(tan, nn)); cen = on(inset(l, .004 * s))[0]; t[np.sum(t * (p - cen), 1) < 0] *= -1; rings = [(p, nn, 1)]
            if r: rings += [(p + t * r * math.sin(a) - nn * r * (1 - math.cos(a)), nn * math.cos(a) + t * math.sin(a), 1) for a in (pi / 4, pi / 2)]
            else: rings += [(p, t, 0)]
            q = rings[-1][0]; rings += [(q - nn * deep, t, .25)]; ring_mesh(ms, rings, l, m if hem_mat is None else hem_mat, rust)
    if back and Cfg.lod == 0: b = Mesh(P - N * .0012, -N, P2, F[:, ::-1], m); b.C[:, 0] = .6; ms.append(b)
    return join(ms)
def ring_mesh(ms, rings, l, m, rust=0):
    n = len(rings[0][0]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([rings[0][0], rings[0][0][:1]]), axis=0), axis=1))]); P = []; N = []; U = []; C = []; w = 0
    for k, (p, q, e) in enumerate(rings):
        if k: w += float(np.mean(np.linalg.norm(p - rings[k-1][0], axis=1)))
        P.append(np.vstack([p, p[:1]])); N.append(np.vstack([q, q[:1]])); U.append(np.column_stack([L, np.full(n + 1, w)])); C.append(np.tile([1, e, 0, (rust if np.isscalar(rust) else .4)], (n + 1, 1)))
    F = []
    for k in range(len(rings) - 1):
        for i in range(n): a = k * (n + 1) + i; b = a + n + 1; F += [(a, b, a + 1), (a + 1, b, b + 1)]
    P = np.concatenate(P); N = np.concatenate(N); F = A(F, int); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); mid = N[F].sum(1); bad = np.sum(fn * mid, 1) < 0; F[bad] = F[bad][:, ::-1]; ms.append(Mesh(P, unit(N), np.concatenate(U), F, m, np.concatenate(C)))

# ------------------------------------------------------------------ swept, turned, cut and cast pieces
def fix(P, F, N=None, angle=38):  # smooth normals that break at sharp edges; returns split P, N, F and index map
    P = np.asarray(P, float); F = np.asarray(F, int); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fu = unit(fn); by = {}
    for i, f in enumerate(F):
        for v in f: by.setdefault(int(v), []).append(i)
    c = math.cos(math.radians(angle)); NP = []; NN = []; src = []; NF = F.copy()
    for v, fs in by.items():
        groups = []
        for i in fs:
            for g in groups:
                if any(fu[i] @ fu[j] > c for j in g): g.append(i); break
            else: groups.append([i])
        for g in groups:
            n = unit(fn[g].sum(0)); k = len(NP); NP.append(P[v]); NN.append(n); src.append(v)
            for i in g: NF[i][F[i] == v] = k
    return A(NP), A(NN), NF, A(src, int)
def sweep(path, prof, m='trim', up=None, closed=False, caps=True, N=None, angle=40, scale=None, uvs=1):
    """prof: closed 2-D outline (a, b) carried along path; b points to `up` (or to the surface normals N)."""
    p = np.asarray(path, float); n = len(p); T = unit((np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)); prof = np.asarray(prof, float); prof = prof if area(prof) > 0 else prof[::-1]; k = len(prof)
    if N is None:
        u = A(up if up is not None else ((0, 1, 0) if abs(T[0][1]) < .9 else (0, 0, 1)), float); N = []
        for t in T:
            u = u - t * (u @ t)
            if np.linalg.norm(u) < 1e-6: u = A([1., 0, 0]) - t * t[0]
            u = unit(u); N.append(u)
        N = A(N)
    else: N = unit(N - T * np.sum(N * T, 1)[:, None])
    B = np.cross(T, N); S = np.ones(n) if scale is None else np.asarray([scale(i / max(1, n - 1)) for i in range(n)]); R = p[:, None] + B[:, None] * (prof[None, :, :1] * S[:, None, None]) + N[:, None] * (prof[None, :, 1:] * S[:, None, None]); P = R.reshape(-1, 3); F = []; nn = n if closed else n - 1
    for i in range(nn):
        for j in range(k): a, b = i * k + j, i * k + (j + 1) % k; c, d = ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k; F += [(a, c, b), (b, c, d)]
    if caps and not closed:
        q, f, _ = cdt([ccw(prof)]); 
        for i, sg in ((0, -1), (n - 1, 1)): o = len(P); P = np.vstack([P, p[i] + B[i] * q[:, :1] * S[i] + N[i] * q[:, 1:] * S[i]]); F += [tuple(o + x for x in (t if sg < 0 else t[::-1])) for t in f]
    P, F = P, A(F, int); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); c = P.mean(0) if not closed else None; q0 = R[0].mean(0); s = np.sum(fn[0] * (P[F[0]].mean(0) - q0))
    if s < 0: F = F[:, ::-1]
    NP, NN, NF, src = fix(P, F, angle=angle); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); W = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]); uv = A([(L[min(v // k, n - 1)], W[v % k]) if v < n * k else (0, 0) for v in src]) * uvs; return Mesh(NP, NN, uv, NF, m)
def tube(path, r, m='trim', seg=None, closed=False, caps=True, scale=None): seg = seg or pick(10, 6, 4); return sweep(path, circle(r, seg), m, closed=closed, caps=caps, angle=60, scale=scale)
def bezier(*p, n=None): n = n or pick(14, 7, 4); p = A(p, float); t = np.linspace(0, 1, n)[:, None]; k = len(p) - 1; return sum(math.comb(k, i) * (1 - t) ** (k - i) * t ** i * p[i] for i in range(k + 1))
def catmull(pts, n=None, closed=False):
    n = n or pick(8, 4, 2); p = A(pts, float); out = []; L = len(p); seg = L if closed else L - 1
    for i in range(seg):
        a, b, c, d = (p[(i - 1) % L], p[i], p[(i + 1) % L], p[(i + 2) % L]) if closed else (p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, L - 1)])
        for t in np.arange(n) / n: out.append(.5 * ((2 * b) + (c - a) * t + (2*a - 5*b + 4*c - d) * t*t + (3*b - a - 3*c + d) * t**3))
    if not closed: out.append(p[-1])
    return A(out)
def lathe(prof, m='trim', seg=None, axis='z', angle=35, arc_=360, mats=None):  # prof [(r, h)]; turns about the axis, h along it
    seg = seg or pick(28, 14, 8); p = A([q[:2] for q in prof], float); n = len(p); full = arc_ >= 360; k = seg if full else seg + 1; t = np.radians(np.linspace(0, arc_, seg + 1))[:k]; P = A([[(r * math.cos(a), r * math.sin(a), h) for a in t] for r, h in p]).reshape(-1, 3); F = []
    for i in range(n - 1):
        for j in range(seg):
            a, b = i * k + j, i * k + (j + 1) % k; c, d = a + k, b + k
            if p[i][0] > 1e-6: F.append((a, b, c))
            if p[i+1][0] > 1e-6: F.append((b, d, c))
    F = A(F, int); NP, NN, NF, src = fix(P, F, angle=angle); W = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); rm = max(p[:, 0].max() * (.8 if p[:, 0].min() > .4 * p[:, 0].max() else .6), .01); uv = A([(t[v % k] * rm, W[v // k]) for v in src])
    if full and p[:, 0].max() > .08:  # the seam: the last strip ends at a whole turn and not at nought again
        fj = A([j for i in range(n - 1) for j in range(seg) for q in ((p[i][0] > 1e-6), (p[i+1][0] > 1e-6)) if q]); last = np.nonzero(fj == seg - 1)[0]; at0 = {}
        for f in last:
            for c in range(3):
                q = int(NF[f, c])
                if src[q] % k == 0: at0.setdefault(q, len(NP) + len(at0)); NF[f, c] = at0[q]
        if at0: q = A(list(at0), int); NP = np.concatenate([NP, NP[q]]); NN = np.concatenate([NN, NN[q]]); uv = np.concatenate([uv, uv[q] + [2 * pi * rm, 0]])
    o = Mesh(NP, NN, uv, NF, m)
    if np.sum(np.sum(np.cross(NP[NF[:, 1]] - NP[NF[:, 0]], NP[NF[:, 2]] - NP[NF[:, 0]]) * NP[NF].mean(1), 1)) < 0 and p[:, 0].max() > 1e-6: o.flip()
    if mats: o.M = A([MATS[mats(p[v // k][0], p[v // k][1])]['i'] for v in src], float)
    return o if axis == 'z' else o.turn({'x': rot('y', 90), 'y': rot('x', -90)}[axis])
def plate(outline, h, m='trim', bevel=.002, seg=2, holes=(), back=True, step=None, uvk=1):  # an outline in xy, thickness h along +z, all edges eased
    o = ccw(outline); H = [ccw(x) for x in holes]; bevel = min(bevel, h / 2.01); seg = pick(seg, 1, 1); ms = []; signs = [1] + [-1] * len(H); ls = [o] + H
    if Cfg.lod == 2: bevel = 0
    if step: ls = [resample(l, step) for l in ls]
    top = [inset(l, bevel * s) for l, s in zip(ls, signs)] if bevel else ls; extra = None
    if step: lo, hi = o.min(0), o.max(0); G = A([(x, y) for x in np.arange(lo[0] + step/2, hi[0], step) for y in np.arange(lo[1] + step/2, hi[1], step)]).reshape(-1, 2); extra = G[inside(o, G) & (dist_to(o, G) > step * .4)]
    P2, F, _ = cdt(top, extra); n = len(P2)
    for z, sg in ((h, 1),) + (((0, -1),) if back else ()): ms.append(Mesh(np.column_stack([P2, np.full(n, z)]), np.tile([0, 0, sg], (n, 1)), P2 * uvk, F if sg > 0 else F[:, ::-1], m))
    for l, s in zip(ls, signs):
        a = unit(np.roll(l, -1, 0) - np.roll(l, 1, 0)); nout = np.stack([a[:, 1], -a[:, 0]], 1) * s
        sharp = np.sum(unit(l - np.roll(l, 1, 0)) * unit(np.roll(l, -1, 0) - l), 1) < .8
        if sharp.any():  # duplicate sharp corners so side faces stay flat
            q = []; nn = []; e1 = unit(l - np.roll(l, 1, 0)); e2 = unit(np.roll(l, -1, 0) - l)
            for i in range(len(l)):
                if sharp[i]: q += [i, i]; nn += [A([e1[i][1], -e1[i][0]]) * s, A([e2[i][1], -e2[i][0]]) * s]
                else: q.append(i); nn.append(nout[i])
            q = A(q); nout = A(nn)
        else: q = np.arange(len(l))
        lb = (inset(l, bevel * s) if bevel else l)[q]; lq = l[q]; rings = []; z3 = lambda p, z: np.column_stack([p, np.full(len(p), z)]); n3 = lambda w: unit(np.column_stack([nout * math.cos(w), np.full(len(nout), math.sin(w))]))
        if bevel:
            for i in range(seg + 1): w = pi / 2 * (1 - i / seg); rings.append((z3(lb + (lq - lb) * math.cos(w), h - bevel + bevel * math.sin(w)), n3(w), .9))
            for i in range(seg + 1): w = -pi / 2 * i / seg; rings.append((z3(lb + (lq - lb) * math.cos(w), bevel + bevel * math.sin(w)), n3(w), .9))
        else: rings = [(z3(lq, h), n3(0), 0), (z3(lq, 0), n3(0), 0)]
        ring_mesh(ms, rings, l, m)
    return join(ms)
def box(w, h, d, m='trim', r=.004, at=(0, 0, 0), seg=2, rc=None): o = plate(rrect(w, h, min(rc if rc is not None else r, w * .49, h * .49), seg=pick(max(1, seg), 1, 1)) if (rc or r) > 0 else rrect(w, h, 0), d, m, min(r, d * .49), seg); return o.move(at[0], at[1], at[2] - d / 2)   # centred
def loft(rings, m='trim', angle=50, caps=True, closed=True, step=None, uv=None):  # rings of equal count, any 3-D positions
    R = A(rings, float); n, k = R.shape[:2]; P = R.reshape(-1, 3); F = []
    for i in range(n - 1):
        for j in range(k if closed else k - 1): a, b = i * k + j, i * k + (j + 1) % k; F += [(a, b, a + k), (b, b + k, a + k)]
    if caps:
        for i, sg in ((0, 1), (n - 1, -1)):
            c = R[i].mean(0); o = len(P); P = np.vstack([P, c])
            for j in range(k): F.append((i * k + (j + 1) % k, i * k + j, o) if sg > 0 else (i * k + j, i * k + (j + 1) % k, o))
    F = A(F, int); cen = P.mean(0); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); vol = np.sum(np.einsum('ij,ij->i', P[F[:, 0]] - cen, fn))
    if vol < 0: F = F[:, ::-1]
    F = F[np.linalg.norm(fn, axis=1) > 1e-12]; NP, NN, NF, src = fix(P, F, angle=angle); L = np.concatenate([[0], np.cumsum([np.mean(np.linalg.norm(R[i+1] - R[i], axis=1)) for i in range(n - 1)])]); W = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R[n // 2], axis=0), axis=1))]); return Mesh(NP, NN, A([(L[min(v // k, n - 1)], W[v % k]) if v < n * k else (0, 0) for v in src]), NF, m)
def surface(f, nu, nv, m='trim', out=None, closed_u=False):  # f(u, v) -> points, u and v 0..1
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij'); P = f(u.ravel(), v.ravel()); e = 1e-3; N = unit(np.cross(f(u.ravel() + e, v.ravel()) - f(u.ravel() - e, v.ravel()), f(u.ravel(), v.ravel() + e) - f(u.ravel(), v.ravel() - e))); F = []
    for i in range(nu - 1):
        for j in range(nv - 1): a = i * nv + j; F += [(a, a + nv, a + 1), (a + 1, a + nv, a + nv + 1)]
    g = P.reshape(nu, nv, 3); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g[:, nv // 2], axis=0), axis=1))]); W = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g[nu // 2], axis=0), axis=1))]); o = Mesh(P, N, np.stack(np.meshgrid(L, W, indexing='ij'), -1).reshape(-1, 2), F, m)
    if out is not None and np.sum(o.N @ A(out, float)) < 0: o.N = -o.N
    fn = np.cross(o.P[o.F[:, 1]] - o.P[o.F[:, 0]], o.P[o.F[:, 2]] - o.P[o.F[:, 0]])
    if np.sum(np.sum(fn * o.N[o.F[:, 0]], 1)) < 0: o.F = o.F[:, ::-1]
    return o
def on_line(line, on, prof, m, closed=False, lift=0, caps=True, step=None, angle=45):  # a moulding, seal or drip rail along a line drawn on the body
    q = resample(np.asarray(line, float)[:, :2], step or pick(.035, .12, .4), closed); P, N = on(q); return sweep(P + N * lift, prof, m, closed=closed, caps=caps, N=N, angle=angle)
def half_round(w, h, n=None): n = n or pick(6, 3, 2); t = np.linspace(0, pi, n + 1); return np.vstack([np.stack([-w/2 * np.cos(t), h * np.sin(t)], 1), [[w/2, -.004], [-w/2, -.004]]])
def screw(p, n, r=.006, m='steel', slot=True): s = lathe([(0, .0022), (r * .6, .0020), (r, .0006), (r, -.001)], m, pick(12, 6, 4)); return s.turn(frame(n, (0, 1, 0) if abs(unit(A(n, float))[1]) < .9 else (0, 0, 1))).move(*p) if Cfg.lod == 0 else None
def at(m, p=(0, 0, 0), R=None): return (m.turn(R) if R is not None else m).move(*p)
def decal(corners, rect, k='decal', m='white', bend=None):  # a quad (top left, top right, bottom right, bottom left) showing a rectangle (u0, v0, u1, v1) of the decal sheet
    c = A(corners, float); u0, v0, u1, v1 = rect; n = unit(np.cross(c[1] - c[0], c[3] - c[0])) * -1; return Mesh(c, np.tile(n, (4, 1)), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], [(0, 3, 2), (0, 2, 1)], m, k=k)

# ------------------------------------------------------------------ the whole vehicle: named nodes with a turning point, each holding meshes by kind of material
class Car:
    def __init__(s): s.nodes = {}; s.order = []; s.indoors = False
    def node(s, name, pivot=(0, 0, 0), parent=None, R=None, tag=None):
        if name not in s.nodes: s.nodes[name] = dict(name=name, pivot=A(pivot, float), parent=parent, R=R, m={}, tag=tag); s.order.append(name)
        return s.nodes[name]
    def add(s, name, *ms, k=None):
        n = s.node(name)
        for m in ms:
            if isinstance(m, (list, tuple)): s.add(name, *m, k=k); continue
            if m is None or not len(m.F): continue
            if not k and len(m.M) and MATS_WOOD(int(m.M[0])): grain(m)
            n['m'].setdefault(k or m.k, []).append(m)
    def bake(s, rays=48, reach=1.1):  # contact shade per corner of the mesh, all doors shut (ao.c)
        import subprocess; t0 = time.time(); tmp = os.environ.get('VEH_TMP', '/tmp'); tri = []; pts = []; use = []
        for n in s.nodes.values():
            for k, L in n['m'].items():
                if k.startswith('glass'): continue
                for m in L:
                    if m.k == 'car' and Cfg.lod < 2: m.refine((.28, .5)[Cfg.lod])
                    tri.append(m.P[m.F].reshape(-1, 9)); pts.append(np.column_stack([m.P, m.N])); use.append(m)
        T = np.concatenate(tri).astype('f4'); P = np.concatenate(pts).astype('f4'); exe = tmp + '/ao'
        if not os.path.exists(exe) or os.path.getmtime(exe) < os.path.getmtime(HERE + '/ao.c'): subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', HERE + '/ao.c', '-o', exe, '-lm'])
        def run(P, rays, reach):
            open(tmp + '/ao.in', 'wb').write(struct.pack('<i', len(T)) + T.tobytes() + struct.pack('<i', len(P)) + P.tobytes()); subprocess.check_call([exe, tmp + '/ao.in', tmp + '/ao.out', str(rays), str(reach)]); return np.fromfile(tmp + '/ao.out', 'f4')
        O = run(P, rays, reach); i = 0
        for m in use: m.C[:, 0] = np.clip(O[i:i + len(m.P)], .02, 1); i += len(m.P)
        # inside the cab the only light is what comes through the glass, so the rays there run until they are out; what is thrown back by seats and roof is a small even share
        room = [m for n in s.nodes.values() for k, L in n['m'].items() if k == 'car' for m in L if len(m.P) and (inner(s, n) or n['name'].startswith('door') and np.mean(m.N[:, 0] * np.sign(m.P[:, 0])) < -.25)]
        if room and s.indoors:
            pts = np.concatenate([np.column_stack([m.P, m.N]) for m in room]).astype('f4'); O = run(pts, rays * 3, 9.); near = run(pts, rays, .30); i = 0  # near: the light that wanders about in the cab reaches a flat face better than a corner
            for m in room: q, c = O[i:i + len(m.P)].astype(float), near[i:i + len(m.P)].astype(float); i += len(m.P); m.C[:, 0] = np.clip(.022 + .085 * near_edge(m, c) + .88 * near_edge(m, q), .02, 1)
        for m in use: calm(m)
        print('  shade: %d points, %.0f s' % (len(P), time.time() - t0))
    def tris(s): return {n['name']: sum(len(m.F) for L in n['m'].values() for m in L) for n in s.nodes.values()}

def near_edge(m, q):  # the rim of a lining is tucked behind the next piece and sees nothing; without this it would drag its dark across the part one looks at
    F = m.F; n = len(q); a = np.zeros(n); c = np.zeros(n)
    for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): ok = q[F[:, j]] > .06; np.add.at(a, F[ok, i], q[F[ok, j]]); np.add.at(c, F[ok, i], 1)
    return np.where((q < .05) & (c > 0), np.maximum(q, .6 * a / np.maximum(c, 1)), q)
MATS_WOOD = lambda i: i in [MATS[k]['i'] for k in ('wood', 'board', 'bareplank', 'newplank')]
def grain(m):  # the fibres of a board run along it, on every face
    if len(m.P) < 4: return m
    d = np.linalg.svd(m.P - m.P.mean(0), full_matrices=False)[2][0]; s = m.P @ d; key = np.round(m.N).astype(int); uv = m.UV.copy()
    for k in np.unique(key, axis=0):
        i = np.nonzero((key == k).all(1))[0]; t = s[i] - s[i].mean(); c = np.abs((uv[i] - uv[i].mean(0)).T @ t)
        if c[1] > c[0]: uv[i] = uv[i][:, ::-1]
    m.UV = uv; return m
def calm(m, r=.13):  # CARS: a handle or a strip lies dark on one corner of the sheet, and the big triangles behind it drag that dark across the door. In the middle of a panel no corner is darker than half of those around it; the shade of small things comes from the picture (gfx.js, ambient occlusion)
    s = np.isin(np.round(m.M).astype(int), [MATS[k]['i'] for k in ('paint', 'paint2', 'shell')]) & (m.C[:, 1] < .01)
    if s.sum() < 12: return
    from mathutils.kdtree import KDTree
    ix = np.nonzero(s)[0]; T = KDTree(len(ix)); [T.insert(Vector(m.P[i]), j) for j, i in enumerate(ix)]; T.balance(); a = m.C[ix, 0].copy(); N = m.N[ix]
    for j, i in enumerate(ix): q = [k for _, k, d in T.find_n(Vector(m.P[i]), 14) if d < r * 2.2 and N[k] @ N[j] > .6]; m.C[i, 0] = max(a[j], .97 * float(np.median(a[q]))) if len(q) > 5 else a[j]
def inner(car, n):  # is this piece inside the cab?
    while n: 
        if n['name'] == 'cab': return True
        n = car.nodes.get(n['parent']) if n['parent'] else None
    return False
def dirt(car, clear=.35, top=1.2, wheels=(), rw=.4):  # masks B: where road dirt settles; A gets rust along low edges and round the arches
    for n in car.nodes.values():
        for k, L in n['m'].items():
            for m in L:
                P = m.P; low = np.clip(1 - (P[:, 1] - clear * .6) / (top - clear * .6), 0, 1) ** 1.3; up = np.clip(m.N[:, 1], 0, 1) * .35; arch = np.zeros(len(P))
                for x, z in wheels: d = np.hypot(P[:, 1] - rw, P[:, 2] - z); arch = np.maximum(arch, np.clip(1 - (d - rw) / .35, 0, 1) * (np.sign(P[:, 0]) == np.sign(x))); arch = np.maximum(arch, .7 * np.clip(1 - np.abs(P[:, 2] - z - .55) / .6, 0, 1) * low * (np.sign(P[:, 0]) == np.sign(x)))
                if inner(car, n): m.C[:, 2] = np.clip(up * .34 + .30 * np.clip(1 - (P[:, 1] - .45) / .35, 0, 1), 0, 1); m.C[:, 3] *= .3; continue
                if m.k == 'car' and len(m.M) and m.M[0] == MATS['inpaint']['i'] and n['name'].startswith(('door', 'slide', 'back', 'hatch')): m.C[:, 2] = np.clip(up * .5 + low * .35, 0, 1); m.C[:, 3] *= .15; continue
                m.C[:, 2] = np.clip(low * .8 + up + arch * .7, 0, 1); m.C[:, 3] = np.clip(m.C[:, 3] + (arch * .5 + low * .35) * (.35 + .65 * m.C[:, 1]), 0, 1)

# ------------------------------------------------------------------ writing .glb (packed afterwards by pack.mjs)
# All pieces are merged by kind: car (table materials), print (decal sheet), glass, lamp. JOINTS_0 = (bone, material or lamp slot, tag, 0); the bones are plain nodes with their pivots.
LAMPS = ['head', 'red', 'amber', 'white', 'drl', 'led', 'reflector', 'bulb', 'mirror', 'screen', 'warn_0', 'warn_1', 'warn_2', 'warn_3', 'warn_4', 'beacon']
def kind_of(k):  # -> kind, slot, tag
    if k == 'decal': return 'print', 0, 0
    if k == 'gauge': return 'print', 0, 1
    if k == 'digits': return 'print', 0, 2  # shows the speed as figures (shade.js)
    if k.startswith('glass') or k == 'cover': return 'glass', 0, {'glass': 0, 'glass_gauge': 1, 'glass_dark': 2, 'cover': 3}.get(k, 0)
    if k == 'car': return 'car', None, 0
    if k == 'lens_head': return 'glass', 0, 4
    n = k.replace('lens_', ''); return 'lamp', LAMPS.index(n if n in LAMPS else 'white'), int(k.startswith('lens_'))
def rim(m):  # how far every corner of a pane is from the edge of the glass, in millimetres (0..255): the shader draws the green edge, the printed band and the teeth that stay in a frame with it
    key = np.round(m.P * 2e4).astype(np.int64); _, w = np.unique(key, axis=0, return_inverse=True); w = w.ravel()[m.F]; E = np.sort(np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]), 1); u, i, n = np.unique(E, axis=0, return_index=True, return_counts=True); i = i[n == 1]; F = m.F; ends = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])[i]; d = np.full(len(m.P), 1e9)
    for a, b in ends: p, e = m.P[a], m.P[b] - m.P[a]; t = np.clip(((m.P - p) @ e) / max(e @ e, 1e-12), 0, 1); d = np.minimum(d, np.linalg.norm(m.P - p - t[:, None] * e, axis=1))
    return np.clip(np.round(d * 1000), 0, 255) if len(ends) else np.full(len(m.P), 255)
def write(path, lods, wheels=(), bones=None):
    """lods: [Car, ...] near to far, wheels: the same for one wheel (outside +x, axle at the origin)."""
    bufs = []; views = []; acc = []; meshes = []; nodes = []; scene = []; car = lods[0]; ids = {n: i for i, n in enumerate(car.order)}
    def buf(a, target): b = a.tobytes(); off = sum(len(x) for x in bufs); bufs.append(b + b'\0' * (-len(b) % 4)); views.append(dict(buffer=0, byteOffset=off, byteLength=len(b), target=target)); return len(views) - 1
    def accessor(a, kind, comp, target=34962, mm=False, norm=False):
        d = dict(bufferView=buf(a, target), componentType=comp, count=len(a), type=kind)
        if mm: d['min'] = [float(x) for x in a.min(0)]; d['max'] = [float(x) for x in a.max(0)]
        if norm: d['normalized'] = True
        acc.append(d); return len(acc) - 1
    def merged(c, name):
        G = {}
        for q in c.nodes.values():
            for k, L in q['m'].items():
                for m in L:
                    if len(m.F): kd, slot, tag = kind_of(k); J = np.zeros((len(m.P), 4), 'u1'); J[:, 0] = ids.get(q['name'], 0) if name[0] == 'l' else 0; J[:, 1] = m.M if slot is None else rim(m) if kd == 'glass' else slot; J[:, 2] = tag; G.setdefault(kd, []).append((m, J))
        for kd, L in G.items():
            off = np.cumsum([0] + [len(m.P) for m, _ in L[:-1]]); P = np.concatenate([m.P for m, _ in L]); N = unit(np.concatenate([m.N for m, _ in L])); Fc = np.concatenate([m.F + o for (m, _), o in zip(L, off)]); bad = np.linalg.norm(N, axis=1) < .5
            if bad.any(): fn = np.cross(P[Fc[:, 1]] - P[Fc[:, 0]], P[Fc[:, 2]] - P[Fc[:, 0]]); acc_ = np.zeros_like(P); [np.add.at(acc_, Fc[:, i], fn) for i in range(3)]; acc_ = unit(acc_); acc_[np.linalg.norm(acc_, axis=1) < .5] = [0, 0, 1]; N[bad] = acc_[bad]  # a corner without a direction would draw as a broken pixel
            q8 = lambda a: np.round(a * 8192) / 8192
            a = dict(POSITION=accessor(q8(P).astype('<f4'), 'VEC3', 5126, mm=True), NORMAL=accessor(N.astype('<f4'), 'VEC3', 5126), TEXCOORD_0=accessor((np.round(np.concatenate([m.UV for m, _ in L]) * 4096) / 4096).astype('<f4'), 'VEC2', 5126), JOINTS_0=accessor(np.concatenate([J for _, J in L]), 'VEC4', 5121))
            if kd == 'car': a['COLOR_0'] = accessor(np.round(np.clip(np.concatenate([m.C for m, _ in L]), 0, 1) * 255).astype('u1'), 'VEC4', 5121, norm=True)
            F = Fc; meshes.append(dict(name=name + ':' + kd, primitives=[dict(attributes=a, indices=accessor(F.ravel().astype('<u4'), 'SCALAR', 5125, 34963), material=0)])); scene.append(len(nodes)); nodes.append(dict(name=name + ':' + kd, mesh=len(meshes) - 1))
    for name in car.order:
        n = car.nodes[name]; par = car.nodes[n['parent']] if n['parent'] else None; R = n['R'] if n['R'] is not None else np.eye(3); d = dict(name='bone:' + name, extras=dict(at=[round(float(x), 5) for x in n['pivot']], up=n['parent'] or '', R=[round(float(x), 6) for x in np.asarray(R).ravel()], tag=n['tag'] or '')); scene.append(len(nodes)); nodes.append(d)
    for i, c in enumerate(lods): merged(c, 'lod%d' % i)
    for i, c in enumerate(wheels): merged(c, 'wheel%d' % i)
    j = dict(asset=dict(version='2.0', generator='tools/vehicles/kit.py'), scene=0, scenes=[dict(nodes=scene)], nodes=nodes, meshes=meshes, materials=[dict(name='x')], accessors=acc, bufferViews=views, buffers=[dict(byteLength=sum(len(b) for b in bufs))]); s = json.dumps(j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4); b = b''.join(bufs)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(b)) + struct.pack('<I4s', len(s), b'JSON') + s + struct.pack('<I4s', len(b), b'BIN\0') + b); print(' ', os.path.basename(path), '%.1f MB' % ((28 + len(s) + len(b)) / 1e6), len(car.order), 'bones,', len(meshes), 'meshes')
INDOORS = ('van', 'pickup', 'suv')
def export(name, build, wheel, spots, rw, clear=.35, turn=None, lods=3):
    """Build every distance version, shade it with its wheels on, and write TMP/name.glb. spots: [(x, z, wheel key)]."""
    tmp = os.environ.get('VEH_TMP', '/tmp'); C = []; W = []; t0 = time.time(); hold = {}
    for l in range(lods):
        if wheel is None:  # the wheels are pieces of the body (hub0 .. hub3): front and rear differ
            Cfg.lod = l; c = build(l); c.indoors = name in INDOORS; c.bake(rays=(64, 40, 32)[l]); dirt(c, clear=clear, wheels=spots, rw=rw); [m.C.__setitem__((slice(None), 2), .55) for n, q in c.nodes.items() if n.startswith('hub') for L in q['m'].values() for m in L]; C.append(c); print(name, 'lod', l, sum(c.tris().values()), 'triangles, %.0f s' % (time.time() - t0)); continue
        Cfg.lod = l; c = build(l); Cfg.lod = l; w = wheel(l); body = join([m for L in w.nodes['wheel']['m'].values() for m in L])
        for x, z in spots: q = body.copy(); q = q if x > 0 else q.turn(rot('y', 180)); c.add('w', q.move(x, rw, z)) if c.nodes.get('w') else (c.node('w'), c.add('w', q.move(x, rw, z)))
        c.indoors = name in INDOORS; c.bake(rays=(64, 40, 32)[l]); dirt(c, clear=clear, wheels=spots, rw=rw); w.bake(rays=48); [m.C.__setitem__((slice(None), 2), .55) for L in w.nodes['wheel']['m'].values() for m in L]; c.nodes.pop('w'); c.order.remove('w'); C.append(c); W.append(w); print(name, 'lod', l, sum(c.tris().values()), '+ 4 x', sum(w.tris().values()), 'triangles, %.0f s' % (time.time() - t0))
    write(tmp + '/' + name + '.glb', C, W); write_mats()

def main(name, full, shots, paint):  # python van.py out.jpg front,back [hide=a,b] [lod=0] [noshade]
    t0 = time.time(); o = dict(a.split('=', 1) for a in sys.argv[3:] if '=' in a); c = full(int(o.get('lod', 0))); T = c.tris(); print('triangles', sum(T.values()), {k: v for k, v in sorted(T.items(), key=lambda x: -x[1])[:16]}, '%.0f s' % (time.time() - t0))
    if len(sys.argv) < 3: return
    import preview; c.indoors = name in INDOORS; 'noshade' in sys.argv or c.bake(rays=24); preview.dump(c, paint, o.get('hide', '').split(',')); preview.sheet(sys.argv[1], shots, sys.argv[2].split(','), cols=int(o.get('cols', 2))); print('%.0f s' % (time.time() - t0))
