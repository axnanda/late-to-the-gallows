"""The small tools of src/tales/gear.cpp, all our own shapes: model/gear/<groundear wirephone whistle mirror strips twoeyes timer warmcoat cord recorder pliers tin phone pedal trigger earstone ghosttag whisper pen echolamp cells>.
Metres, y up, standing on y = 0, front towards -z. Their fine grain is the shared one of cook_guns and cook_grain (tex/detail/...)."""
import numpy as np
from cooklib import *
TAU = 2 * np.pi
def M_(name, tint, rough, metal=0., detail='poly', mpu=.05, spec=.5, flags=0, **k): return material('gear/' + name, tint=(*tint, 1), rough=rough, metal=metal, detail='detail/' + detail, detailScale=1 / mpu, spec=spec, flags=DETAIL | flags, **k)
STEEL = M_('steel', (.46, .45, .43), .34, 1., 'steel'); DARK = M_('dark', (.10, .10, .10), .5, 1., 'park'); BRASS = M_('brass', (.62, .46, .22), .33, 1., 'steel'); TIN = M_('tin', (.50, .50, .49), .42, 1., 'steel'); ALU = M_('alu', (.62, .62, .62), .38, 1., 'anod')
OLIVE = M_('olive', (.105, .112, .062), .62, 0., 'cast'); BLACK = M_('black', (.022, .022, .023), .52, 0., 'poly'); GREY = M_('grey', (.17, .17, .165), .55, 0., 'poly'); RUBBER = M_('rubber', (.02, .02, .02), .8, 0., 'rubber'); CREAM = M_('cream', (.60, .54, .40), .34, 0., 'plain'); RED = M_('red', (.34, .035, .024), .4, 0., 'plain')
WOOD = M_('wood', (.33, .19, .09), .55, 0., 'wood', .12); STONE = M_('stone', (.15, .145, .135), .85, 0., 'g_rock', .2, .35); WEB = M_('web', (.13, .125, .085), .85, 0., 'web', .04, .3, CLOTH); WOOL = M_('wool', (.040, .042, .038), .95, 0., 'web', .045, .2, CLOTH | TWOSIDED); CORD = M_('cordage', (.30, .27, .19), .8, 0., 'web', .012, .3, CLOTH); FOIL = M_('foil', (.80, .80, .81), .2, 1., 'plain', .05, .5, TWOSIDED); TAPE = M_('tape', (.42, .38, .27), .5, 0., 'tape')
MIRROR = material('gear/mirror', tint=(.86, .87, .87, 1), rough=.03, metal=1.); LENS = material('gear/lens', tint=(.012, .014, .02, 1), rough=.05, spec=.7); SCREEN = material('gear/screen', tint=(.01, .012, .013, 1), rough=.1, spec=.6); EYE = material('gear/eye', tint=(.50, .56, .22, 1), rough=.08, metal=.75, spec=.8); WHITE = M_('white', (.62, .61, .57), .5, 0., 'plain'); LED = material('gear/led', tint=(1, .06, .03, 1), rough=.3, flags=GLOW, glowPower=2.5)
I4 = np.eye(4)
def at(x=0, y=0, z=0, rx=0, ry=0, rz=0):
    c, s = np.cos, np.sin; X = np.array([[1, 0, 0], [0, c(rx), -s(rx)], [0, s(rx), c(rx)]]); Y = np.array([[c(ry), 0, s(ry)], [0, 1, 0], [-s(ry), 0, c(ry)]]); Z_ = np.array([[c(rz), -s(rz), 0], [s(rz), c(rz), 0], [0, 0, 1]]); m = np.eye(4); m[:3, :3] = Y @ X @ Z_; m[:3, 3] = x, y, z; return m
def put(m, w, pos, idx, uv, mat, angle=38):
    """hard edges where the surface bends more than angle: corners are split, then normals averaged over what bends less"""
    f = np.asarray(idx).reshape(-1, 3); p = np.asarray(pos, float)[f]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); area = np.linalg.norm(n, axis=1); ok = area > 1e-13; f, p, n = f[ok], p[ok], n[ok]; un = n / np.linalg.norm(n, axis=1, keepdims=True); P3 = p.reshape(-1, 3); key = np.round(P3 * 2e5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); order = np.argsort(inv); N = np.zeros_like(P3); start = np.r_[0, np.nonzero(np.diff(inv[order]))[0] + 1, len(order)]
    for a, b in zip(start[:-1], start[1:]):
        c = order[a:b]; t = c // 3; near_ = (un[t] @ un[t].T) > np.cos(np.radians(angle)); N[c] = near_ @ n[t]
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-20); U = np.asarray(uv, float)[f].reshape(-1, 2) if uv is not None else np.zeros((len(P3), 2)); q, r = transform(w, P3, N); q, r = np.round(q, 6), np.round(r, 3); m.add(q, r, np.round(U, 5), np.arange(len(P3)), mat)
def lathe(m, w, prof, mat, n=28, angle=38, squash=1.):
    """prof: [(radius, height)] from bottom to top, turned round y; texture in metres"""
    prof = np.array(prof, float); k = len(prof); a = np.linspace(0, TAU, n + 1); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; R = max(prof[:, 0].max(), 1e-4); pos = np.array([(r * np.cos(t), y, squash * r * np.sin(t)) for (r, y) in prof for t in a]); uv = np.array([(t * R, s) for s in l for t in a]); q = [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(k - 1) for j in range(n)]; put(m, w, pos, q, uv, mat, angle)
def rod(m, w, r, h, mat, n=20, bevel=None): b = min(r, h / 2) * .18 if bevel is None else bevel; lathe(m, w, [(0, 0), (r - b, 0), (r - b * .3, b * .3), (r, b), (r, h - b), (r - b * .3, h - b * .3), (r - b, h), (0, h)], mat, n)
def box(m, w, sx, sy, sz, mat, r=None, seg=3):
    """a box with round edges, its middle at the origin"""
    r = min(sx, sy, sz) * .16 if r is None else min(r, min(sx, sy, sz) * .499); h = np.array([sx, sy, sz]) / 2; t = np.linspace(-1, 1, 2 * seg + 2); edge = lambda H: np.r_[-(H - r) - r * np.sin(np.linspace(np.pi / 4, 0, seg + 1)) , (H - r) + r * np.sin(np.linspace(0, np.pi / 4, seg + 1))]
    for ax in range(3):
        for s in (-1, 1):
            u, v = [(1, 2), (2, 0), (0, 1)][ax]; A = np.linspace(-1, 1, 2 * (seg + 1)); g = 2 * (seg + 1); ts = np.r_[np.linspace(-1, 0, seg + 1), np.linspace(0, 1, seg + 1)]; pos = []; uv = []
            for i in range(g):
                for j in range(g):
                    si, sj = -1 if i <= seg else 1, -1 if j <= seg else 1; d = np.zeros(3); d[ax] = s; d[u] = np.tan(ts[i] * np.pi / 4) if True else 0; d[v] = np.tan(ts[j] * np.pi / 4); d /= np.linalg.norm(d); c = np.zeros(3); c[ax] = s * (h[ax] - r); c[u] = si * (h[u] - r); c[v] = sj * (h[v] - r); p = c + d * r; pos.append(p); uv.append((p[u], p[v]))
            q = []
            for i in range(g - 1):
                for j in range(g - 1): a, b, c_, d_ = i * g + j, (i + 1) * g + j, (i + 1) * g + j + 1, i * g + j + 1; q += [a, b, c_, a, c_, d_] if s > 0 else [a, c_, b, a, d_, c_]
            put(m, w, pos, q, uv, mat, 50)
def tube(m, w, path, r, mat, n=8, closed=False):
    path = np.array(path, float); k = len(path); T = np.gradient(path, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); u = np.cross(T[0], [0, 1, 0] if abs(T[0][1]) < .9 else [1, 0, 0]); pos = []; uv = []; l = 0; q = []
    for i in range(k):
        u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); v = np.cross(T[i], u); l += np.linalg.norm(path[i] - path[i - 1]) if i else 0
        for j in range(n + 1): a = j / n * TAU; pos.append(path[i] + (u * np.cos(a) + v * np.sin(a)) * r); uv.append((j / n * TAU * r, l))
    for i in range(k - 1):
        for j in range(n): a, b, c, d = i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j; q += [a, b, c, a, c, d]
    put(m, w, pos, q, uv, mat, 80)
def coil(r, turns, h, n=26, wob=.0, y=0., seed=1): g = np.random.default_rng(seed); t = np.linspace(0, turns * TAU, int(turns * n)); e = 1 + wob * np.sin(t * .37 + g.random() * 6); return np.c_[np.cos(t) * r * e, y + h * t / t[-1] + wob * r * np.sin(t * 1.7) * .3, np.sin(t) * r * e]
def sheet(m, w, f, nu, nv, mat, angle=60):
    """a surface out of f(u, v) with u, v from 0 to 1"""
    U, V = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij'); pos = np.array([f(a, b) for a, b in zip(U.ravel(), V.ravel())]); q = [x for i in range(nu - 1) for j in range(nv - 1) for x in (i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, i * nv + j, (i + 1) * nv + j + 1, (i + 1) * nv + j)]; s = np.linalg.norm(pos.max(0) - pos.min(0)); put(m, w, pos, q, np.c_[U.ravel(), V.ravel()] * s, mat, angle)
def screw(m, w, r=.0022): lathe(m, w, [(r, 0), (r, r * .35), (r * .75, r * .7), (0, r * .7)], STEEL, 12); box(m, w @ at(y=r * .7), r * 1.5, r * .12, r * .26, DARK, seg=1)
# ---- the tools
def groundear(m):                                                       # a rod in the soil, a brass bell with a skin on it, two tubes to the ears
    rod(m, at(y=-.05), .0052, .30, STEEL, 16); lathe(m, at(y=.246), [(.006, 0), (.011, .002), (.013, .012), (.026, .020), (.030, .026), (.030, .032), (.028, .034), (.0265, .0335), (0, .0325)], BRASS, 36); lathe(m, at(y=.2787), [(.0262, 0), (.02, .0012), (0, .0016)], CREAM, 32); lathe(m, at(y=.12), [(.0085, 0), (.0105, .002), (.0105, .055), (.0085, .057)], RUBBER, 20); rod(m, at(.012, .262, 0, rz=-1.2), .0035, .026, BRASS, 12)
    t = np.linspace(0, 1, 60)[:, None]; a = np.array([.036, .272, 0]); 
    for s in (-1, 1): P1 = np.array([.10, .30, .02 * s]); P2 = np.array([.17, .004, .02 + .05 * s]); P3 = np.array([.05 + .05 * s, .0045, .17]); tube(m, I4, (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * P1 + 3 * (1 - t) * t ** 2 * P2 + t ** 3 * P3, .0034, RUBBER, 10); lathe(m, at(*(P3 + [0, 0, .0]), rx=np.pi / 2), [(.0034, 0), (.0038, .012), (.0065, .016), (.0072, .021), (.005, .026), (0, .027)], CREAM, 18)
def wirephone(m):                                                       # an old field telephone in a canvas case, its handset on top, a drum of wire beside it
    box(m, at(y=.075), .20, .15, .10, WEB, .008); box(m, at(y=.152), .206, .012, .106, WEB, .005); sheet(m, I4, lambda u, v: (.03 * (v - .5) , .158 - .09 * max(0, u - .5) * 2 if u > .5 else .1585, .05 - .104 * min(1, u * 2) - .0015), 12, 3, WEB); rod(m, at(0, .10, -.0535, rx=-np.pi / 2), .007, .003, BRASS, 18)
    lathe(m, at(-.075, .182, 0, rz=0), [(0, -.022), (.018, -.022), (.024, -.017), (.025, -.006), (.017, .004), (0, .006)], BLACK, 28); lathe(m, at(.075, .182, 0), [(0, -.022), (.017, -.022), (.023, -.017), (.024, -.006), (.017, .004), (0, .006)], BLACK, 28); t = np.linspace(-1, 1, 24); tube(m, I4, np.c_[t * .075, .186 + .018 * (1 - t ** 4), t * 0], .0105, BLACK, 16)
    tube(m, I4, np.r_[np.c_[np.linspace(.095, .125, 8), np.linspace(.172, .02, 8), np.linspace(.01, .04, 8)], np.c_[np.linspace(.13, .19, 8), np.full(8, .006), np.linspace(.05, .02, 8)]], .003, RUBBER, 8); W_ = at(.20, .058, .01, rz=np.pi / 2, ry=.35)
    for y in (-.034, .034): lathe(m, W_ @ at(y=y), [(.008, -.0015), (.055, -.0015), (.0575, 0), (.055, .0015), (.008, .0015)], OLIVE, 36)
    rod(m, W_ @ at(y=-.045), .008, .09, STEEL, 16); tube(m, W_, coil(.041, 17, .058, 30, .012, -.029), .0021, RUBBER, 6); tube(m, W_, coil(.044, 16, .054, 30, .02, -.027, 3), .0019, OLIVE, 6)
def whistle(m): tube_ = [(0, 0), (.0042, 0), (.0048, .0006), (.0048, .036), (.0056, .037), (.0056, .043), (.0048, .044), (.0044, .058), (.0036, .060), (0, .060)]; lathe(m, at(0, .0056, -.03, rx=np.pi / 2), tube_, STEEL, 24); box(m, at(0, .0098, .006), .0045, .002, .0035, DARK, seg=1); t = np.linspace(0, TAU, 28); tube(m, I4, np.c_[np.sin(t) * .006, .0056 + 0 * t, -.0365 + np.cos(t) * .006], .0008, STEEL, 8); c = np.linspace(0, 1, 90)[:, None]; tube(m, I4, np.c_[.012 + .05 * np.sin(c * 5.2) * c + .01 * np.sin(c * 21), .0016 + 0 * c, -.043 - .02 * np.cos(c * 7) - .035 * c], .0014, CORD, 7)
def mirror(m): lathe(m, at(0, .055, 0, rx=np.pi / 2), [(0, -.003), (.0485, -.003), (.052, -.0015), (.0525, .001), (.051, .003), (.049, .0025), (.0485, .0012)], STEEL, 48); lathe(m, at(0, .055, 0, rx=np.pi / 2), [(.0486, .0012), (0, .0012)], MIRROR, 48); t = np.linspace(-.6, .6, 20); tube(m, I4, np.c_[np.sin(t) * .04, .0555 - np.cos(t) * .04 - .012, .02 + 0 * t], .0016, STEEL, 8); lathe(m, at(0, .108, 0, rx=np.pi / 2), [(.0022, -.0012), (.0045, -.0012), (.0045, .0012), (.0022, .0012), (.0022, -.0012)], STEEL, 20)
def strips(m):
    g = np.random.default_rng(4); box(m, at(y=.011), .062, .022, .036, WEB, .005)
    for i in range(46): x, z, a, l, b = g.uniform(-.026, .026), g.uniform(-.012, .012), g.uniform(0, TAU), g.uniform(.03, .075), g.uniform(.5, 1.6); d = np.array([np.cos(a), 0, np.sin(a)]); s = np.array([-d[2], 0, d[0]]) * .0011; sheet(m, I4, lambda u, v: np.array([x, .02, z]) + d * l * u * .8 + np.array([0, l * (u * b - u * u * b * 1.15), 0]) + s * (v * 2 - 1) + np.array([0, .0004 * np.sin(u * 40 + i), 0]), 9, 2, FOIL, 25)
def twoeyes(m):
    g = np.random.default_rng(2); t = np.linspace(0, 1, 26); tube(m, I4, np.c_[.012 * np.sin(t * 5), -.08 + t * .84, .008 * np.cos(t * 7)], .0085, WOOD, 10); tube(m, I4, np.c_[(t - .5) * .13, .722 + .012 * np.sin(t * 4), 0 * t - .012], .006, WOOD, 9); tube(m, at(.004, .72, -.006, rx=.5), coil(.0125, 5, .012, 18, .05, -.006), .0017, CORD, 6)
    for s in (-1, 1): W_ = at(s * .036, .724, -.024, rx=-np.pi / 2); lathe(m, W_, [(0, -.006), (.0135, -.006), (.0152, -.004), (.0152, .001), (.0135, .0025)], DARK, 28); lathe(m, W_, [(.0135, .0016), (.0125, .0042), (.008, .0066), (0, .0076)], EYE, 28)
def timer(m):                                                           # enamel, thirty years in a drawer
    lathe(m, at(y=0), [(0, 0), (.030, 0), (.034, .002), (.0355, .006), (.034, .024), (.031, .027), (.0305, .0275)], CREAM, 48); lathe(m, at(y=.0275), [(.0305, 0), (.0325, .0015), (.0325, .005), (.031, .008), (.024, .0165), (.021, .0185), (0, .0195)], RED, 48)
    for i in range(24): a = i / 24 * TAU; box(m, at(np.sin(a) * .0322, .031, np.cos(a) * .0322, ry=a), .0024, .0055, .0014, RED, seg=1)
    for i in range(60): a = i / 60 * TAU; k = i % 5 == 0; box(m, at(np.sin(a) * .0351, .0205 if k else .0215, np.cos(a) * .0351, ry=a), .0008 if k else .0004, .006 if k else .004, .0006, BLACK, seg=1)
    box(m, at(0, .0475, 0), .008, .006, .036, RED, .0025); box(m, at(0, .0509, -.012), .0012, .0006, .010, WHITE, seg=1)
def coat(m):                                                            # a coat over a stake, slumped, bottles and tape inside: warm for ten minutes
    g = np.random.default_rng(9); ph = g.uniform(0, TAU, 5); fold = lambda a, h: 1 + .10 * np.sin(a * 7 + ph[0] + h * 2) * (1 - h) + .05 * np.sin(a * 13 + ph[1]) * (1 - h) + .04 * np.sin(h * 23 + a * 3 + ph[2]) + .03 * np.sin(h * 11 - a * 5 + ph[3])
    def body(u, v): a = u * TAU; h = v; r = np.interp(h, [0, .12, .45, .72, .84, .92, 1.], [.25, .235, .20, .205, .175, .085, .066]); y = np.interp(h, [0, .5, .84, 1.], [.004, .38, .64, .745]); r *= fold(a, h); return (np.cos(a) * r * (1.12 if h < .9 else 1), y + .012 * np.sin(a * 2 + 1) * h, np.sin(a) * r * .72 - .04 * h * h)
    sheet(m, I4, lambda u, v: body(1 - u, v), 72, 34, WOOL)
    for s in (-1, 1): t = np.linspace(0, 1, 22); p = np.c_[s * (.19 + .07 * np.sin(t * 2.4)), .60 - .47 * t + .03 * np.sin(t * 9), -.03 - .10 * t]; R = .048 * (1 - .25 * t) * (1 + .10 * np.sin(t * 27 + s)); 
    for s in (-1, 1):
        def arm(u, v): a = (1 - u) * TAU; k = v; c = np.array([s * (.165 + .085 * np.sin(k * 2.2)), .615 - .46 * k, -.02 - .11 * k * k]); r = (.052 - .012 * k) * (1 + .11 * np.sin(k * 25 + a * 2 + s) + .05 * np.sin(k * 41 - a)); return c + np.array([np.cos(a) * r, .25 * r * np.cos(a) * s, np.sin(a) * r])
        sheet(m, I4, arm, 28, 26, WOOL)
    sheet(m, I4, lambda u, v: (.076 * np.cos((1 - u) * TAU) * (1 + .06 * v) * (1 + .05 * np.sin(u * 40)), .715 + .060 * v - .02 * np.sin(u * TAU) , .060 * np.sin((1 - u) * TAU) * (1 + .08 * v) - .040), 48, 6, WOOL)
    for i in range(4): rod(m, at(.012, .30 + i * .10, -.188 + .012 * i - (.02 if i == 0 else 0) + .02 * (i == 3), rx=-np.pi / 2 + .12), .0085, .003, DARK, 16)
    rod(m, at(0, -.05, -.03), .012, .82, WOOD, 12)
def cord(m): [tube(m, at(y=.008 + .009 * k, ry=k), coil(.052 - .002 * k, 5, .008, 40, .035, 0, k + 2), .0024, CORD, 8) for k in range(3)]; tube(m, at(.05, .016, 0, ry=.2), coil(.017, 6, .02, 20, .03, -.01) @ np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]]).T, .0024, CORD, 8)
def recorder(m):
    box(m, at(y=.009), .042, .018, .105, BLACK, .004); box(m, at(0, .0183, -.021), .032, .0012, .030, SCREEN, .0004, 1); 
    for i in range(3): box(m, at(-.011 + .011 * i, .0186, .012), .0085, .002, .006, RED if i == 1 else GREY, .0008)
    for i in range(5):
        for j in range(8): rod(m, at(-.012 + .0034 * j, .0178, .030 + .0034 * i), .0009, .0005, DARK, 8)
    for s in (-1, 1): lathe(m, at(s * .011, .009, -.052, rx=-np.pi / 2), [(.0065, 0), (.0068, .002), (.0066, .008), (.004, .0105), (0, .011)], STEEL, 20)
    rod(m, at(.0165, .0165, .044), .0012, .002, LED, 10)
def pliers(m):
    for s in (-1, 1): t = np.linspace(0, 1, 26); p = np.c_[s * (.006 + .021 * np.sin(np.minimum(1, t * 1.25) * 1.9) ** 1.2), .008 + 0 * t, .010 + .105 * t]; tube(m, I4, p, .0056, RED, 12); box(m, at(-s * .0045, .008, -.022, ry=s * .12), .0085, .011, .040, DARK, .003); box(m, at(-s * .003, .008, -.002, ry=-s * .5), .018, .010, .024, DARK, .003)
    rod(m, at(0, .0015, -.001), .0072, .0145, STEEL, 24)
def tin(m):
    box(m, at(y=.0135), .096, .025, .062, TIN, .006); box(m, at(y=.0235), .0985, .011, .0645, TIN, .005); lathe(m, at(0, .0288, 0) , [(.021, 0), (.0215, .0005), (.0205, .0009), (0, .0009)], RED, 36, squash=.75); [box(m, at(s * .028, .020, .033), .012, .008, .002, STEEL, .0008) for s in (-1, 1)]; rod(m, at(-.034, .020, .034, rz=-np.pi / 2), .0016, .068, STEEL, 10)
def phone(m): box(m, at(y=.0045), .071, .008, .148, BLACK, .0035, 4); box(m, at(y=.0087), .0665, .0006, .1425, SCREEN, .0003, 1); box(m, at(-.0215, .0008, -.056), .021, .0016, .024, DARK, .0007); g = np.random.default_rng(5); [tube(m, I4, np.c_[np.linspace(a, b, 6) , np.full(6, .00905), np.linspace(-.07, -.02, 6) + g.normal(0, .0015, 6)], .00012, WHITE, 4) for a, b in ((.01, .032), (.012, -.018))]
def pedal(m): box(m, at(y=.014), .060, .028, .085, GREY, .006); box(m, at(0, .031, .008), .034, .008, .050, DARK, .003); rod(m, at(0, .034, -.02, rx=-1.1), .006, .075, STEEL, 18); rod(m, at(0, .066, -.084, rx=-1.1), .015, .008, RUBBER, 24); tube(m, I4, np.c_[.026 + .004 * np.sin(np.linspace(0, 5, 20)), np.linspace(.024, .13, 20), .03 + .01 * np.linspace(0, 1, 20) ** 2], .0011, RUBBER, 7); rod(m, at(-.02, .0275, .034), .002, .002, LED, 10); [screw(m, at(sx * .024, .028, sz * .036)) for sx in (-1, 1) for sz in (-1, 1)]
def trigger(m): box(m, at(y=.015), .038, .030, .098, OLIVE, .007); box(m, at(0, .0315, -.018, rx=-.09), .020, .005, .046, RED, .002); rod(m, at(0, .030, .031), .0062, .008, BLACK, 20); tube(m, I4, np.c_[np.full(16, .012), .016 + 0 * np.linspace(0, 1, 16), np.linspace(-.048, -.135, 16)], .0016, RUBBER, 8); [screw(m, at(s * .014, .030, .043)) for s in (-1, 1)]
def rock(m, w, r, seed, mat, nu=84, nv=48, flat=.62, cut=None):
    g = np.random.default_rng(seed); D = g.normal(size=(18, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); L_ = g.uniform(.80, 1.02, 18); fr = g.normal(size=(9, 3)) * 5; ph = g.uniform(0, TAU, 9)
    def f(u, v): a = u * TAU; b = (v - .5) * np.pi; d = np.array([np.cos(b) * np.cos(a), np.sin(b), np.cos(b) * np.sin(a)]); s = np.min(np.where(D @ d > .12, L_ / np.maximum(D @ d, .12), 9)); s = min(s, 1.08); s += .012 * np.sin(fr @ d + ph).sum() / 3 + .006 * np.sin(3.3 * fr[::-1] @ d + ph).sum() / 3; p = d * s * r * np.array([1.15, flat, .95]); p[1] = max(p[1], -r * flat * .62) + r * flat * .62; return p
    sheet(m, w, f, nu, nv, mat, 50)
def earstone(m): rock(m, I4, .052, 6, STONE); rod(m, at(.0, .002, -.0485, rx=-np.pi / 2), .0034, .003, DARK, 16); tube(m, I4, np.c_[-.03 - .02 * np.linspace(0, 1, 14), .004 + .012 * np.sin(np.linspace(0, 3, 14)), .03 + .06 * np.linspace(0, 1, 14)], .0007, RUBBER, 6)
def ghosttag(m): box(m, at(y=.0065), .038, .013, .038, GREY, .0045); box(m, at(0, .0132, 0), .022, .0008, .012, WHITE, .0003, 1); rod(m, at(.0135, .0128, .0135), .0011, .001, LED, 10); t = np.linspace(0, 1, 20); tube(m, I4, np.c_[.019 + .02 * t, .007 + .035 * t * t, -.012 - .025 * t], .0008, RUBBER, 6); [rod(m, at(sx * .0125, -.0002, sz * .0125), .0045, .0022, STEEL, 16) for sx in (-1, 1) for sz in (-1, 1)]
def whisper(m):                                                         # a flat plate of small mouths, a grip, a strap
    box(m, at(y=.115), .19, .19, .026, BLACK, .008)
    for i in range(11):
        for j in range(11 - (i & 1)): x = -.075 + .015 * j + .0075 * (i & 1); lathe(m, at(x, .040 + .015 * i, -.0135, rx=-np.pi / 2), [(.0062, 0), (.0062, .0016), (.0052, .0022), (.0046, .0012), (0, .0009)], ALU, 14)
    box(m, at(0, .010, .03, rx=.2), .034, .10, .030, RUBBER, .009); box(m, at(.05, .150, .0165), .05, .032, .007, GREY, .002); rod(m, at(.066, .152, .0195, rx=np.pi / 2), .006, .006, DARK, 20); rod(m, at(.036, .158, .0195, rx=np.pi / 2), .0014, .0015, LED, 10); t = np.linspace(0, 1, 40); tube(m, at(z=.012), np.c_[-.095 - .05 * np.sin(t * np.pi), .20 - .17 * t, .035 * np.sin(t * TAU)], .0042, WEB, 8)
def pen(m): W_ = at(0, .0075, .068, rx=-np.pi / 2); lathe(m, W_, [(0, 0), (.0058, 0), (.0068, .001), (.0068, .046), (.0074, .047), (.0074, .092), (.0066, .094), (.0066, .118), (.0074, .120), (.0074, .132), (.0062, .135), (.0044, .135), (.0040, .131)], DARK, 32); lathe(m, W_, [(.0044, .1305), (0, .1312)], LENS, 24); [lathe(m, W_ @ at(y=.050 + .0036 * i), [(.0074, 0), (.0079, .0006), (.0079, .0016), (.0074, .0022)], DARK, 28) for i in range(11)]; box(m, at(0, .0146, .008), .0055, .0032, .012, RUBBER, .0012); box(m, at(0, .0160, -.032), .010, .0002, .016, TAPE, .0001, 1); tube(m, I4, np.c_[np.full(12, -.001), .0155 + .002 * np.sin(np.linspace(0, 3.1, 12)), np.linspace(.060, .022, 12)], .0011, STEEL, 8)
def echolamp(m):
    W_ = at(0, .050, -.05, rx=-np.pi / 2); lathe(m, W_, [(.022, -.03), (.026, -.026), (.030, 0), (.043, .012), (.046, .016), (.046, .040), (.0435, .042), (.041, .040), (.040, .030)], OLIVE, 44); lathe(m, W_, [(.0405, .031), (.020, .0335), (0, .034)], LENS, 40); [box(m, W_ @ at(np.cos(a) * .0465, .028, np.sin(a) * .0465, ry=-a), .003, .022, .006, RUBBER, .001) for a in np.linspace(0, TAU, 14, endpoint=False)]; box(m, at(0, .050, .035), .058, .062, .12, OLIVE, .010); box(m, at(0, .083, .040), .042, .004, .07, DARK, .0015); box(m, at(0, .0095, .035), .066, .019, .10, RUBBER, .005)
    t = np.linspace(0, 1, 24); tube(m, I4, np.c_[0 * t, .080 + .042 * np.sin(np.clip(t * 1.0, 0, 1) * np.pi) ** .45, -.012 + .098 * t], .0058, RUBBER, 12); rod(m, at(.0295, .062, .05, rz=-np.pi / 2), .009, .006, STEEL, 24); rod(m, at(-.018, .0815, .010), .0018, .002, LED, 10); [screw(m, at(sx * .022, .081, .035 + sz * .05), .0026) for sx in (-1, 1) for sz in (-1, 1)]
def cells(m):
    for i in range(4): W_ = at(-.0165 + .011 * i * 1.02, .0072, .025, rx=-np.pi / 2); lathe(m, W_, [(0, 0), (.0045, 0), (.0052, .0008), (.0053, .002), (.0053, .015)], BRASS, 26); lathe(m, W_, [(.00535, .015), (.00535, .046), (.0051, .047)], BLACK, 26); lathe(m, W_, [(.0051, .047), (.0044, .0476), (.0021, .0477), (.0021, .0492), (.0017, .0497), (0, .0497)], STEEL, 24)
    t = np.linspace(0, TAU, 44); [tube(m, I4, np.c_[.0245 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .35, .0072 + .0068 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .5, z + 0 * t], .0011, RED, 6) for z in (.008, -.012)]
ALL = dict(groundear=groundear, wirephone=wirephone, whistle=whistle, mirror=mirror, strips=strips, twoeyes=twoeyes, timer=timer, warmcoat=coat, cord=cord, recorder=recorder, pliers=pliers, tin=tin, phone=phone, pedal=pedal, trigger=trigger, earstone=earstone, ghosttag=ghosttag, whisper=whisper, pen=pen, echolamp=echolamp, cells=cells)
def jobs(A): return list(ALL)
def one(job, out, assets, data):
    m = Model('gear/' + job); ALL[job](m); p = np.concatenate([n['pos'] for n in m.nets]); s = float(np.linalg.norm(p.max(0) - p.min(0))); m.occlusion(reach=float(np.clip(s * .12, .004, .10)), rays=48, power=.9); return m.write(out, (1, .4, .14, .04))
