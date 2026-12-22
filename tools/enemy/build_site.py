# Builds the outpost: old New Hampshire hill farm plus WARDEN's hardware. Usage: python build_site.py <textures> <out.glb> [names...]
import sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mesh import *
import mesh, bl
A = [a for a in sys.argv[1:] if not a.startswith('-')]; TX, OUT, ONLY = A[0], A[1], A[2:]
R = mesh.rng; U = lambda a, b: R.uniform(a, b); OBJ = {}
def obj(f): OBJ[f.__name__] = f; return f
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# One upright or lying board cut from the barn photo: strip 0..7 is a real plank in the picture. half: 0 red, 1 grey.
def board(m, p0, p1, w, t, half, normal, seg=4, tint=1., grime=None, curl=.0, end=0.):
    p0, p1 = np.array(p0, float), np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d); d /= L; n = nrm(normal); s = np.cross(d, n); k = R.integers(0, 8); u0 = half * .5 + (k + .06) / 16; u1 = half * .5 + (k + .94) / 16; v0 = R.random() * 3; dv = L / 2.05; fl = 1 if R.random() < .5 else -1; q = np.linspace(0, 1, seg + 1); T = tint * U(.86, 1.1)
    c = p0 + d * (q[:, None] * L) + n * (curl * (q[:, None] - .5) ** 2 * 4); g = np.ones(seg + 1) if grime is None else grime(c)
    e0, e1 = U(-end, end), U(-end, end)
    def strip(o0, o1, nn, ua, ub, k=1.):
        P, N, UV, C = [], [], [], []
        for i in range(seg + 1):
            for o, uu, e in ((o0, ua, e0 * (i == seg)), (o1, ub, -e0 * (i == seg))): P.append(c[i] + o + d * e); N.append(nn); UV.append((uu, v0 + fl * q[i] * dv)); C.append(np.ones(3) * T * g[i] * k)
        m.raw('barn', P, N, UV, C, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(seg)])
    h, b = s * w / 2, n * t / 2; strip(-h + b, h + b, n, u0, u1); strip(h - b, -h - b, -n, .5 + (u1 % .5), .5 + (u0 % .5), .82); strip(h + b, h - b, s, u1 - .008, u1, .7); strip(-h - b, -h + b, -s, u0, u0 + .008, .7)
    for i, sg in ((0, -1), (seg, 1)): m.raw('barn', [c[i] - h - b, c[i] + h - b, c[i] + h + b, c[i] - h + b], np.tile(d * sg, (4, 1)), [(u0 + .5 * (1 - half), 0), (u1 + .5 * (1 - half), 0), (u1 + .5 * (1 - half), .02), (u0 + .5 * (1 - half), .02)], np.ones(3) * T * .8, [(0, 1, 2, 3)])
def sheet(m, f, u0, u1, v0, v1, lift, tint, nu=3, nv=2, mat='iron', sc=None):       # one metal sheet on a surface f(u,v)->(point, normal); u across, v down the slope, metres
    o = R.random(2) * 5; k = 1 / (sc or SC[mat]); a, b = U(-.012, .012), U(0, .03); cu = R.random() ** 4 * .09
    def g(u, v):
        p, n = f(u0 + (u1 - u0) * u + a * (v - .5) * 2, v0 + (v1 - v0) * v); h = lift + b * v + cu * np.maximum(0, v - .6) ** 2 * 6 * (np.abs(u - .5) * 2) ** 2; return tuple(p[i] + n[i] * h for i in range(3))
    m.patch(mat, g, nu, nv, lambda u, v: ((u0 + (u1 - u0) * u) * k + o[0], -(v1 - v0) * v * k + o[1]), np.ones(3) * tint, sharp=False)
def window(m, c, w, h, n, panes=(2, 3), broken=.35, trim=1., mat='clap', deep=.1, casing=.11):
    # c: centre on the wall surface, n: outward normal. Frame, muntins and what is left of the glass.
    c = np.array(c, float); n = nrm(n); s = np.cross([0, 1, 0], n); Rm = np.stack([s, [0, 1, 0], n], 1); B = lambda x, y, z, sx, sy, sz, t=trim, g=None, mt=mat: m.box(mt, c + Rm @ np.array([x, y, z]), (sx, sy, sz), Rm, .004, t * U(.92, 1.05), g)
    for x in (-1, 1): B(x * (w / 2 + casing / 2), 0, .02, casing, h + .02, .045, g=1)
    B(0, h / 2 + casing * .6, .028, w + casing * 2.3, casing * 1.15, .06, g=0); B(0, -h / 2 - .03, .045, w + casing * 2.4, .05, .12, g=0)
    for x in (-1, 1): B(x * (w / 2 - .02), 0, -deep * .5, .045, h, deep * .5, g=1)
    B(0, 0, -deep * .45, w, .045, .045, g=0); B(0, h / 2 - .02, -deep * .5, w, .05, .05, g=0); B(0, -h / 2 + .025, -deep * .5, w, .06, .05, g=0)
    nx, ny = panes; ny *= 2
    for i in range(1, nx): B(-w / 2 + w * i / nx, 0, -deep * .5, .022, h, .028, g=1)
    for j in range(1, ny):
        if j != ny // 2: B(0, -h / 2 + h * j / ny, -deep * .5, w, .022, .028, g=0)
    for i in range(nx):
        for j in range(ny):
            x0, x1, y0, y1 = -w / 2 + w * i / nx, -w / 2 + w * (i + 1) / nx, -h / 2 + h * j / ny, -h / 2 + h * (j + 1) / ny; z = -deep * .5; r = R.random()
            if r < broken * .45: continue
            tl = U(-.012, .012); q = lambda x, y: c + Rm @ np.array([x, y, z + tl * (x - x0) / (x1 - x0)]); g = np.ones(3) * U(.7, 1)
            if r < broken:                                               # shards left in the putty
                cor = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; k = R.integers(0, 4); a, b, d = cor[k], cor[(k + 1) % 4], cor[(k + 3) % 4]; t1, t2 = U(.35, 1), U(.3, .95); P = [q(*a), q(*(np.array(a) + (np.array(b) - a) * t1)), q(*(np.array(a) + (np.array(b) - a) * t1 * .5 + (np.array(d) - a) * t2 * .3)), q(*(np.array(a) + (np.array(d) - a) * t2))]; m.raw('glass', P, [n] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], g, [(0, 1, 2), (0, 2, 3)])
            else: m.raw('glass', [q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1)], [n] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], g, [(0, 1, 2, 3)])

W, L, EAVE, RIDGE, FL = 6., 9., 4.6, 9.2, .3
@obj
def barn():
    m = Mesh(); sag = lambda z: -.36 * np.exp(-((z - 1.2) / 7.5) ** 2) - .025 * np.sin(z * 1.1); slope = RIDGE - EAVE
    def roof(side):
        def f(u, v):                                                      # u along z, v metres down from the ridge
            z = u; SL = math.hypot(W, slope); x = side * (v / SL) * W; y = RIDGE - (v / SL) * slope + sag(z) * (1 - .72 * v / SL) - .05 * np.sin(np.pi * np.clip(v / SL, 0, 1)) ; n = nrm([side * slope, W, 0]); return (x, y, z), n
        return f
    top = lambda x, z: RIDGE - abs(x) / W * slope + sag(z) * (1 - .72 * abs(x) / W) - .14
    grime = lambda c: .62 + .38 * sm(-.1, 1.1, c[:, 1]) - .10 * sm(4.2, 7.5, c[:, 1])
    holes = {'f': [(-1.9, 1.9, -1, 3.3), (-.75, .75, 5.0, 6.7)], 'b': [(1.6, 2.8, -1, 2.3), (-.45, .45, 5.6, 6.6)], 'w': [(1.5, 2.7, -1, 2.3), (-6.1, -5.2, 1.5, 2.6), (6.0, 6.9, 1.5, 2.6)], 'e': [(-4.2, -2.6, 1.1, 2.1), (4.4, 5.3, 1.5, 2.6), (.6, 1.5, 1.5, 2.6)]}
    def wall(key, a0, a1, place, normal, tophi, redness):
        a = a0
        while a < a1 - .05:
            w = min(U(.19, .29), a1 - a); mid = a + w / 2; y1 = tophi(mid); y0 = U(-.06, .1) if R.random() > .12 else U(.1, .42); cuts = [(y0, y1)]
            for h0, h1, hy0, hy1 in holes[key]:
                if mid + w * .4 > h0 and mid - w * .4 < h1: cuts = [c for s in cuts for c in ((s[0], min(s[1], hy0)), (max(s[0], hy1), s[1])) if c[1] - c[0] > .12]
            gone = R.random() < .012
            for c in cuts:
                if gone and c[1] - c[0] > 2: c = (c[0], c[0] + U(.8, 2.4))
                red = R.random() < redness(mid, c); n = np.array(normal, float); j = U(-.012, .012); p = place(mid); lean = U(-.012, .012)
                board(m, np.array([p[0], c[0], p[1]]) + n * j, np.array([p[0], c[1], p[1]]) + n * (j + U(-.006, .006)) + np.cross(n, [0, 1, 0]) * lean, w - U(.004, .016), .026, 0 if red else 1, n, seg=max(2, int((c[1] - c[0]) / .8)), grime=grime, curl=U(-.012, .012), end=.02)
            a += w
    wall('f', -W, W, lambda a: (a, -L), (0, 0, -1), lambda a: top(a, -L), lambda a, c: .86); wall('b', -W, W, lambda a: (a, L), (0, 0, 1), lambda a: top(a, L), lambda a, c: .55)
    wall('w', -L, L, lambda a: (-W, a), (-1, 0, 0), lambda a: EAVE - .1 + sag(a) * .28, lambda a, c: .45); wall('e', -L, L, lambda a: (W, a), (1, 0, 0), lambda a: EAVE - .1 + sag(a) * .28, lambda a, c: .82)
    # faded white trim
    T = lambda c, s, g, t=.8: m.box('clap', c, s, None, .006, t * U(.9, 1.05), g, 3)
    for x in (-W, W):
        for z in (-L, L): T((x, EAVE / 2, z + .03 * np.sign(z)), (.16, EAVE + .1, .03), 1); T((x + .03 * np.sign(x), EAVE / 2, z), (.03, EAVE + .1, .16), 1)
    T((0, 3.38, -L - .035), (4.1, .17, .035), 0); T((-1.98, 1.65, -L - .035), (.15, 3.3, .035), 1); T((1.98, 1.65, -L - .035), (.15, 3.3, .035), 1); T((0, 6.78, -L - .03), (1.75, .13, .03), 0); T((0, 4.93, -L - .03), (1.75, .13, .03), 0); T((-.82, 5.85, -L - .03), (.12, 1.8, .03), 1); T((.82, 5.85, -L - .03), (.12, 1.8, .03), 1)
    # rake boards follow the sagging roof
    for z in (-L - .2, L + .2):
        for sd in (-1, 1):
            a, b = np.array([0, top(0, z) - .06, z]), np.array([sd * (W + .28), top(W + .28, z) - .06, z]); d = b - a; an = math.atan2(d[1], d[0] * sd); m.box('clap', (a + b) / 2, (np.linalg.norm(d), .19, .035), rotZ(an * sd) if sd > 0 else rotZ(-an), .005, .72, 0, 4)
    # sliding doors on a track, one hanging a little crooked; loft door ajar; small doors
    def door(cx, y0, z, w, h, R0, red, n=(0, 0, -1)):
        k = int(round(w / .235))
        for i in range(k): a = -w / 2 + (i + .5) * w / k; p = R0 @ np.array([a, 0, 0]); q = R0 @ np.array([a, h, 0]); board(m, np.array([cx, y0, z]) + p, np.array([cx, y0, z]) + q, w / k - .006, .028, red, R0 @ np.array(n, float), seg=4, grime=grime, end=.01)
        for y in (.35, h - .3, h / 2): m.box('clap', np.array([cx, y0, z]) + R0 @ np.array([0, y, -.03]), (w, .15, .028), R0, .004, .7, 0, 3)
        d = math.atan2(h / 2 - .33, w); m.box('clap', np.array([cx, y0, z]) + R0 @ np.array([0, h / 4 + .17, -.032]), (math.hypot(w, h / 2 - .33), .13, .026), R0 @ rotZ(d), .004, .68, 0, 3)
        m.box('clap', np.array([cx, y0, z]) + R0 @ np.array([0, h * .75 - .08, -.032]), (math.hypot(w, h / 2 - .33), .13, .026), R0 @ rotZ(-d), .004, .68, 0, 3)
    door(-2.98, .12, -L - .1, 2.0, 3.25, rotZ(.012), 0); door(2.86, .16, -L - .1, 2.0, 3.25, rotZ(-.022) @ rotX(.015), 0); m.box('steel', (0, 3.62, -L - .12), (8.2, .07, .05), None, .004, .45, 0); 
    for x in (-3.6, -2.3, 2.2, 3.6): m.box('steel', (x, 3.52, -L - .13), (.05, .26, .02), None, .003, .4, 1); m.lathe('steel', (x, 3.66, -L - .13), [(0, -.012), (.055, -.012), (.055, .012), (0, .012)], 14, .4, rotX(math.pi / 2))
    door(-1.44, 5.02, -L - .31, 1.4, 1.65, rotY(-.35), 0); door(3.42, .14, L + .06, 1.15, 2.15, rotY(math.pi) @ rotY(.0), 1); door(-W - .5, .14, 3.1, 1.15, 2.15, rotY(math.pi / 2 + .9), 1)
    m.box('timber', (0, 8.45, -L - .75), (.17, .2, 1.8), None, .01, .8, 2); m.lathe('steel', (0, 8.2, -L - 1.4), [(0, -.03), (.12, -.03), (.09, 0), (.12, .03), (0, .03)], 16, .35, rotZ(math.pi / 2)); m.tube('rope', [(.1, 8.2, -L - 1.4), (.1, 6.8, -L - 1.39), (.12, 5.6, -L - 1.36)], .012, 5)
    # frame: posts, girts, tie beams, braces, rafters, purlins
    B = lambda c, s, g=None, Rm=None, t=1.: m.box('timber', c, s, Rm, .012, t * U(.62, .85), g, max(1, int(max(s) / 1.6)))
    zs = np.linspace(-L + .16, L - .16, 6)
    for z in zs:
        for x in (-W + .14, W - .14, -2.15, 2.15): 
            hgt = EAVE - .2 if abs(x) > 3 else 5.0; B((x, hgt / 2 + .2, z), (.2, hgt - .1, .2), 1)
        B((0, EAVE - .1, z), (2 * W - .3, .22, .19), 0)
        for sd in (-1, 1): B((sd * (W - .55), EAVE - .55, z), (1.15, .13, .11), 0, rotZ(sd * -.78)); B((sd * 1.65, EAVE - .5, z), (1.0, .13, .11), 0, rotZ(sd * .78))
    for x in (-W + .1, W - .1):
        for y in (1.05, 2.75, EAVE - .12): 
            for a, b in zip(zs[:-1], zs[1:]):
                if x < 0 and y < 2.2 and a < 2.1 < b: continue
                B((x, y, (a + b) / 2), (.11, .13, b - a), 2)
    for y in (3.45, 5.0): B((0, y, L - .1), (2 * W - .3, .13, .11), 0)
    B((0, 3.55, -L + .1), (2 * W - .3, .16, .13), 0); B((0, 6.9, -L + .1), (5.2, .13, .1), 0); B((0, 4.75, -L + .1), (2 * W - .3, .13, .1), 0)
    SL = math.hypot(W, slope); an = math.atan2(slope, W)
    for z in np.arange(-L + .1, L, .92):
        for sd in (-1, 1): B((sd * W / 2, (RIDGE + EAVE) / 2 - .33 + sag(z) * .64, z), (SL - .05, .15, .055), 0, rotZ(-sd * (an + sag(z) * .06)))
    for sd in (-1, 1):
        for v in np.linspace(.3, SL - .1, 8): 
            for a, b in ((-L - .15, -3), (-3, 3), (3, L + .15)): p0, _ = roof(sd)(a, v); p1, _ = roof(sd)(b, v); p0, p1 = np.array(p0), np.array(p1); d = p1 - p0; m.box('timber', (p0 + p1) / 2 - np.array([0, .085, 0]), (.09, .04, np.linalg.norm(d)), rotX(-math.atan2(d[1], d[2])) @ rotZ(-sd * an), .006, .7, 2, 3)
    # roof sheets, four courses, a few lost or bent
    for sd in (-1, 1):
        f = roof(sd); n = 25; ws = (2 * L + .7) / n
        for i in range(n):
            for r_ in range(4):
                if (sd, i, r_) in ((-1, 15, 1), (-1, 16, 1), (-1, 6, 2), (1, 19, 1), (-1, 21, 0), (1, 8, 2)): continue
                v0 = r_ * 2.02 - .02; u0 = -L - .35 + i * ws; sheet(m, f, u0 - .05, u0 + ws + .05, v0, min(v0 + 2.22, SL + .38), .012 + .014 * (3 - r_) + .006 * (i % 2), np.array([1, 1, 1]) * U(.72, 1.02))
    m.patch('iron', lambda u, v: (np.cos(np.pi * v) * .2, RIDGE + .075 + sag(-L - .35 + (2 * L + .7) * u) + np.sin(np.pi * v) * .055 - .05, -L - .35 + (2 * L + .7) * u), 14, 4, lambda u, v: (v * .3, u * 12), (.6, .58, .56))
    # ventilator on the ridge
    zc = -2.; y = RIDGE + sag(zc); m.box('clap', (0, y + .35, zc), (1.12, .8, 1.12), None, .01, .72, 1)
    for k in range(6):
        for q in range(4): Rm = rotY(q * math.pi / 2); m.box('clap', np.array([0, y + .9 + k * .12, zc]) + Rm @ np.array([0, 0, -.5]), (.88, .1, .02), Rm @ rotX(-.6), .003, .6, 0)
    for a in (-1, 1):
        for b in (-1, 1): m.box('clap', (a * .5, y + 1.15, zc + b * .5), (.12, .9, .12), None, .008, .75, 1)
    m.box('shadow', (0, y + 1.15, zc), (.86, .8, .86), None, 0)
    for q in range(4): Rm = rotY(q * math.pi / 2); P = [Rm @ np.array(p) + np.array([0, y + 1.6, zc]) for p in ((-.72, 0, -.72), (.72, 0, -.72), (0, .62, 0))]; m.raw('iron', P, [Rm @ nrm([0, .72, -.62])] * 3, [(0, 0), (1, 0), (.5, .7)], (.6, .55, .5), [(0, 1, 2)])
    m.tube('steel', [(0, y + 2.15, zc), (0, y + 2.95, zc)], .012, 6, .3); m.box('steel', (.05, y + 2.75, zc), (.55, .02, .012), rotY(.7), .002, .3, 0); m.box('steel', (-.17, y + 2.8, zc + .16), (.16, .14, .008), rotY(.7), .001, .3)
    # floor boards, hay loft at the back, stalls, fieldstone skirt
    x = -W + .1
    while x < W - .1:
        w = U(.2, .3); z = -L + .05
        while z < L - .1: l = min(U(2.4, 4.5), L - .05 - z); board(m, (x + w / 2, FL - .02 + U(-.004, .004), z), (x + w / 2, FL - .02 + U(-.004, .004), z + l - .01), w - .008, .04, 1, (0, 1, 0), seg=3, tint=.62, grime=lambda c, x=x: .8 + .25 * np.exp(-((x) / 1.8) ** 2) * np.ones(len(c))); z += l
        x += w
    x = -W + .15
    while x < W - .2: w = U(.2, .3); board(m, (x + w / 2, 3.12, 2.35 + U(-.1, .1)), (x + w / 2, 3.12, L - .1), w - .01, .035, 1, (0, 1, 0), seg=4, tint=.7); x += w
    B((0, 2.96, 2.5), (2 * W - .3, .2, .16), 0); 
    for z in (4.4, 6.4, 8.4): B((0, 2.99, z), (2 * W - .3, .17, .1), 0)
    for z in (3.2, 6.1):
        for i, y in enumerate(np.arange(.45, 1.72, .26)): board(m, (-W + .15, y, z), (-2.2, y, z), .235, .035, 1, (0, 0, -1), seg=4, tint=.72)
        B((-2.2, 1.0, z), (.15, 1.5, .15), 1)
    for y in np.arange(.45, 1.72, .26): board(m, (-2.2, y, 3.2), (-2.2, y, 5.2), .235, .035, 1, (1, 0, 0), seg=3, tint=.72)
    skirt(m, W, L, [(-1.95, 1.95, 'f'), (1.6, 2.8, 'b')], .27)
    # earth ramp stones at the door
    for i in range(7): stone(m, (U(-2.3, 2.3), .02 + U(-.05, .05), -L - U(.3, .9)), (U(.35, .6), .22, U(.3, .45)))
    # loose hay
    for i in range(26): hayclump(m, (U(-5.3, 5.3), FL + .01, U(-3, 8.6)), U(.3, .9))
    for i in range(18): hayclump(m, (U(-5.3, 5.3), 3.15, U(3, 8.6)), U(.5, 1.3))
    return m
def skirt(m, hx, hz, gaps, top):
    for z, nn in ((-hz, -1), (hz, 1)): m.patch('field', lambda u, v: (-hx - .06 + (2 * hx + .12) * u, -1.3 + (1.3 + top) * v, z + nn * (.05 + .015 * np.sin(u * 40) * np.sin(v * 9))), 18, 4, lambda u, v: (u * 2 * hx / 1.7, v * (1.3 + top) / 1.7), (.8, .8, .8))
    for x, nn in ((-hx, -1), (hx, 1)): m.patch('field', lambda u, v: (x + nn * (.05 + .015 * np.sin(u * 50) * np.sin(v * 9)), -1.3 + (1.3 + top) * v, -hz - .06 + (2 * hz + .12) * u), 22, 4, lambda u, v: (u * 2 * hz / 1.7, v * (1.3 + top) / 1.7), (.8, .8, .8))
# An angular fieldstone: a lumpy, split, slightly rounded block.
def stone(m, c, size, Rm=None, seed=None, n=6, mat='granite', tint=None):
    r = np.random.default_rng(R.integers(1 << 30) if seed is None else seed); Rm = rotY(U(0, 6.28)) @ rotX(U(-.12, .12)) if Rm is None else Rm; P = []; q = np.linspace(-1, 1, n)
    f = []; idx = {}
    def vid(p):
        k = tuple(np.round(p, 4))
        if k not in idx: idx[k] = len(P); P.append(p)
        return idx[k]
    for ax in range(3):
        for sg in (-1, 1):
            for i in range(n - 1):
                for j in range(n - 1): a, b = [k for k in range(3) if k != ax]; Q = []; [Q.append((lambda p: (p.__setitem__(ax, sg), p.__setitem__(a, q[i + di]), p.__setitem__(b, q[j + dj]), vid(p))[3])(np.zeros(3))) for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1))]; f.append(Q)
    P = np.array(P); S = nrm(P); P = P * .74 + S * .36
    for _ in range(7): d = nrm(r.normal(size=3)); h = r.uniform(.72, .98); k = P @ d; P -= np.outer(np.maximum(0, k - h), d)          # split faces
    ph = r.uniform(0, 6, (4, 3)); fr = r.uniform(1.5, 4.5, (4, 3)); P += S * sum(np.sin(P * fr[i] + ph[i]).prod(1) for i in range(4))[:, None] * .045
    P = P * np.array(size) / 2; N = np.zeros_like(P); f = np.array(f); e = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 3]] - P[f[:, 0]]); e *= np.sign((e * P[f].mean(1)).sum(1))[:, None]
    for k in range(4): np.add.at(N, f[:, k], e)
    N = nrm(N); o = r.random(2) * 5; ax = np.argmax(np.abs(N), 1); UV = np.array([(p[(a + 1) % 3], p[(a + 2) % 3]) for p, a in zip(P, ax)]) / .9 + o; t = r.uniform(.7, 1.15) if tint is None else tint
    m.raw(mat, P @ Rm.T + np.array(c), N @ Rm.T, UV, np.ones(3) * t * np.array([1, .99, .96]), f)
def hayclump(m, c, s):
    n = 9; a = np.linspace(0, 2 * np.pi, n + 1)[:-1]; r = s * (.6 + .5 * R.random(n)); P = np.vstack([[0, .05 + .06 * s, 0], np.stack([np.cos(a) * r, np.zeros(n), np.sin(a) * r * .8], -1)]) + np.array(c); N = np.vstack([[0, 1, 0], np.stack([np.cos(a) * .3, np.ones(n), np.sin(a) * .3], -1)]); UV = P[:, [0, 2]] * 1.1; m.raw('hay', P, N, UV, np.ones(3) * U(.5, .8), [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])

@obj
def house():
    m = Mesh(); X, Z, E, RD = 4.5, 3.7, 5.1, 8.1; f0 = .5; wy = [(1.0, 2.55), (3.55, 4.95)]; grime = lambda y: .72 + .28 * sm(.5, 1.6, y)
    win = {'f': [(-2.9, .95), (2.9, .95), (-1.75, .95), (1.75, .95)], 'b': [(-2.6, .95), (-.4, .95)], 'w': [(-1.6, .9), (1.5, .9)], 'e': [(-1.6, .9), (1.5, .9)]}; WH = [1.5, 1.32]
    def openings(k):
        o = [(c - w / 2, c + w / 2, yc - h / 2, yc + h / 2) for c, w in win[k][: 99] for yc, h in ((1.95, WH[0]), (4.2, WH[1])) if not (yc < 3 and k == 'f' and abs(c) < 1.8)]
        if k == 'f': o += [(-.5, .5, 0, 2.65), (-.45, .45, 3.54, 4.86)]
        if k == 'b': o += [(2.25, 3.25, 0, 2.6)]
        return o
    walls = {'f': (lambda a, e: (a, -Z - e), (0, 0, -1), X), 'b': (lambda a, e: (a, Z + e), (0, 0, 1), X), 'w': (lambda a, e: (-X - e, a), (-1, 0, 0), Z), 'e': (lambda a, e: (X + e, a), (1, 0, 0), Z)}
    ex = .118
    for key, (pl, n, H) in walls.items():
        O = openings(key); n = np.array(n, float); y = f0
        while y < (RD if key in 'we' else E + .02):
            h = H if y < E else H * (RD - y) / (RD - E); spans = [(-h, h)]
            for a0, a1, y0, y1 in O:
                if y + ex > y0 and y < y1: spans = [q for s in spans for q in ((s[0], min(s[1], a0)), (max(s[0], a1), s[1])) if q[1] - q[0] > .03]
            for s in spans:
                a = s[0]
                while a < s[1] - 1e-3:                                    # boards butt at random joints
                    b = min(s[1], a + U(2.4, 4.9)); b = s[1] if s[1] - b < .5 else b; seg = max(1, int((b - a) / .7)); dr = U(-.006, .006) * (R.random() < .3); gone = R.random() < .006
                    if gone: a = b; continue
                    row = R.integers(0, 5); u0 = R.random() * 4; v0, v1 = 1 - (row + .97) / 4.85, 1 - (row + .06) / 4.85; q = np.linspace(a, b - .002, seg + 1); t = U(.93, 1.03); P, N, UV, C, F = [], [], [], [], []
                    for i, g in enumerate(q):
                        d = dr * i / seg; lo, up = pl(g, .034), pl(g, .012); k = grime(np.array(y)) * t; P += [(lo[0], y + d, lo[1]), (up[0], y + ex + .012 + d, up[1]), (pl(g, .012)[0], y + d + .001, pl(g, .012)[1])]; nn = nrm(n + np.array([0, .18, 0])); N += [nn, nn, (0, -1, 0)]; UV += [(u0 + g / 1.1, v0), (u0 + g / 1.1, v1), (u0 + g / 1.1, v0 + .01)]; C += [np.ones(3) * k, np.ones(3) * k, np.ones(3) * k * .35]
                        if i < seg: j = 3 * i; F += [(j, j + 3, j + 4, j + 1), (j, j + 2, j + 5, j + 3)]
                    m.raw('clap', P, N, UV, C, F); a = b
            y += ex
        for a0, a1, y0, y1 in O:
            c = (a0 + a1) / 2; p = pl(c, .03)
            if y0 > .2: window(m, (p[0], (y0 + y1) / 2, p[1]), a1 - a0, y1 - y0, n, (2, 2) if key != 'f' or True else (3, 2), broken=.5 if key in 'fe' else .75, trim=.86)
            else:
                Rm = np.stack([np.cross([0, 1, 0], n), [0, 1, 0], n], 1)
                for sx in (-1, 1): m.box('clap', (p[0] + (a1 - a0 + .16) / 2 * sx, 1.55, p[1]), (.16, 2.2, .05), Rm, .005, .86, 1, 3)
                m.box('clap', (p[0], y1 + .1, p[1] + .02 * n[2]), (a1 - a0 + .5, .2, .09), Rm, .006, .86, 0)
        # inside face of the wall: old plaster, seen through the windows
        O2 = O + [(-H, H, E, 9)]; ys = sorted({f0, E, *[v for o in O for v in o[2:] if f0 < v < E]}); xs = sorted({-H, H, *[v for o in O for v in o[:2]]})
        for i in range(len(xs) - 1):
            for j in range(len(ys) - 1):
                if any(o[0] <= xs[i] + 1e-6 and xs[i + 1] <= o[1] + 1e-6 and o[2] <= ys[j] + 1e-6 and ys[j + 1] <= o[3] + 1e-6 for o in O): continue
                P = [(*[pl(a, -.12)[0]], y, pl(a, -.12)[1]) for a, y in ((xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1]))]; m.raw('plaster', P, [-n] * 4, [(a / 2, y / 2) for a, y in ((xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1]))], (.36, .34, .29), [(0, 1, 2, 3)])
    # corner boards, frieze, floors, inner walls, stairs
    for x in (-X, X):
        for z in (-Z, Z): m.box('clap', (x, (f0 + E) / 2, z), (.2, E - f0, .2), None, .008, .86, 1, 5)
    for z in (-Z - .05, Z + .05): m.box('clap', (0, E + .02, z), (2 * X + .1, .24, .04), None, .006, .82, 0, 6)
    for y, t in ((.5, .5), (3.02, .55), (E - .02, .5)): m.box('barn', (0, y, 0), (2 * X - .16, .06, 2 * Z - .16), None, 0, t, 0, sc=2, off=(.75, 0))
    m.box('plaster', (1.95, 1.75, .6), (5.1, 2.5, .12), None, 0, np.array([.36, .34, .29])); m.box('plaster', (-1.7, 1.75, 1.25), (.12, 2.5, 4.9), None, 0, np.array([.33, .32, .28]))
    for i in range(12): m.box('timber', (-2.2 - .0, .62 + i * .2, 3.3 - i * .24), (.9, .05, .27), None, .006, .6, 0)
    # roof: shingled slabs with a slight sag, overhang, fascia; chimney; broken gutter
    sl = RD - E; SL = math.hypot(Z, sl); sag = lambda x: -.09 * np.exp(-((x + .8) / 2.6) ** 2)
    for sd in (-1, 1):
        n = nrm([0, Z, sd * sl]); f = lambda u, v, lift=.0: ((u * 2 - 1) * (X + .32), RD + .1 - v * (SL + .38) / SL * sl + sag((u * 2 - 1) * X) * (1 - v) + lift * n[1], sd * (v * (SL + .38) / SL * Z) + lift * n[2])
        m.patch('shingle', lambda u, v: f(u, v, .05), 12, 8, lambda u, v: (u * (2 * X + .64) / 2.6, -v * (SL + .38) / 2.6), lambda P: np.ones(3) * np.ones((len(P), 1)) * (.9 + .15 * np.sin(P[:, :1] * 2.1)), sharp=False); m.patch('timber', lambda u, v: f(u, v, -.03), 8, 3, lambda u, v: (v * 4, u * 9), (.55, .55, .55))
        p = f(np.array([.5]), np.array([1.]), .0); m.box('clap', (0, p[1][0] - .02, p[2][0]), (2 * X + .64, .17, .03), None, .004, .8, 0, 6)
        for sx in (-1, 1): a = np.array([sx * (X + .32), RD + .1, 0]); b = np.array([sx * (X + .32), p[1][0], p[2][0]]); d = b - a; m.box('clap', (a + b) / 2, (.035, .2, np.linalg.norm(d)), rotX(-math.atan2(d[1], d[2]) if sd > 0 else -math.atan2(d[1], d[2])), .004, .8, 2, 5)
        g = [(x, p[1][0] - .02 - .0 * x, p[2][0] + sd * .07) for x in np.linspace(-X - .3, X * .4 if sd < 0 else X + .3, 12)]
        if sd < 0: g += [(x, p[1][0] - .02 - (x - X * .4) * .35, p[2][0] - .07) for x in np.linspace(X * .4 + .3, X + .2, 5)]
        m.tube('steel', g, .055, 8, .55)
    m.box('shingle', (0, RD + .16, 0), (2 * X + .64, .03, .3), None, .005, .7, 0, 8)
    m.box('field', (.9, RD + .25, .3), (.75, 1.9, .75), None, .02, np.array([.95, .68, .56]), 1, 4, sc=1.1); m.box('field', (.9, RD + 1.24, .3), (.9, .12, .9), None, .02, np.array([.8, .6, .5]), sc=1.1); m.lathe('steel', (.9, RD + 1.28, .3), [(.12, 0), (.12, .4), (.1, .4), (.1, 0)], 14, .5)
    skirt(m, X, Z, [], .5)
    # granite steps, front door hanging open, dish and cable WARDEN bolted on
    m.box('granite', (0, .28, -Z - .55), (1.9, .34, .85), None, .03, 1., 0, 3); m.box('granite', (0, .08, -Z - 1.0), (2.2, .3, .6), None, .03, .95, 0, 3); m.box('granite', (2.75, .24, Z + .5), (1.4, .3, .8), None, .03, .95, 0, 2)
    Rm = rotY(1.15); c = np.array([-.48, 1.58, -Z + .02]) + Rm @ np.array([.47, 0, 0]); m.box('paint', c, (.94, 2.08, .045), Rm, .004, np.array([.12, .17, .15]), 1)
    for y in (-.55, .1, .68): 
        for x in (-.22, .22): 
            for s_ in (-1, 1): m.box('paint', c + Rm @ np.array([x, y, s_ * .024]), (.33, .5, .012), Rm, .008, np.array([.10, .15, .13]), 1)
    m.lathe('steel', c + Rm @ np.array([.4, -.05, -.03]), [(0, -.07), (.028, -.06), (.028, -.03), (.01, -.02), (.01, .02)], 12, .5, Rm @ rotX(math.pi / 2))
    dish(m, (X - .5, E + .9, -Z + .1), .42, rotY(-.6) @ rotX(.5), .6); m.tube('rubber', [(X - .5, E + .6, -Z + .1), (X + .05, E - .1, -Z - .06), (X + .06, 2.4, -Z - .08), (X + .07, .1, -Z - .1)], .014, 6)
    return m
# Parabolic dish facing -z with feed arm. r radius.
def dish(m, c, r, Rm, tint=.7, shroud=0.):
    c = np.array(c, float); prof = [(r * k, r * .32 * k * k) for k in np.linspace(0, 1, 7)]
    if shroud: 
        m.lathe('paint', c, [(r, -.05), (r, shroud), (r - .012, shroud), (r - .012, 0)], 40, tint, Rm @ rotX(-math.pi / 2), sc=1); m.lathe('paint', c, [(0, -.12), (r * .4, -.12), (r, -.05)], 40, tint * .8, Rm @ rotX(-math.pi / 2)); m.lathe('paint', c, [(r - .012, shroud - .01), (r * .6, shroud + .02), (0, shroud + .035)], 40, tint * 1.12, Rm @ rotX(-math.pi / 2), sc=3)
    else: m.lathe('paint', c, prof, 32, tint, Rm @ rotX(-math.pi / 2)); m.lathe('paint', c, [(q, y - .012) for q, y in prof] + [prof[-1]], 32, tint * .7, Rm @ rotX(-math.pi / 2)); m.tube('steel', [c + Rm @ np.array(p) for p in ((0, -r * .95, -r * .3), (0, -r * .4, -r * .8), (0, 0, -r * .95))], .012, 6, .6); m.box('paint', c + Rm @ np.array([0, .01, -r * .97]), (.07, .07, .12), Rm, .01, .5)
    m.box('steel', c + Rm @ np.array([0, 0, .12]), (r * .4, r * .4, .1), Rm, .01, .5)

def ironwall(m, p0, p1, y0, y1, n, tint=.9, side=0):
    p0, p1 = np.array(p0, float), np.array(p1, float); L_ = np.linalg.norm(p1 - p0); d = (p1 - p0) / L_; k = max(1, round(L_ / .78)); f = lambda u, v: ((p0[0] + d[0] * u, y1 - v, p0[1] + d[1] * u), np.array([n[0], 0, n[1]]))
    for i in range(k): sheet(m, f, i * L_ / k - .04, (i + 1) * L_ / k + .04, U(-.02, .02), y1 - y0 + U(-.05, .04), .02 + .008 * (i % 2), np.ones(3) * tint * U(.75, 1.05), 2, 3)
def pole_shed(w, l, eave, ridge, posts, closed, sagk=.06):
    m = Mesh(); X, Z = w / 2, l / 2; B = lambda c, s, g=None, Rm=None: m.box('timber', c, s, Rm, .01, U(.65, .9), g, max(1, int(max(s) / 1.5)))
    top = lambda z: ridge + (eave - ridge) * (z + Z) / (2 * Z)               # mono-pitch: high at the open front
    for x in posts:
        B((x, top(-Z) / 2 - .2, -Z + .1), (.16, top(-Z) + .3, .16), 1); B((x, top(Z) / 2 - .2, Z - .1), (.15, top(Z) + .3, .15), 1); an = math.atan2(ridge - eave, 2 * Z); B((x, (ridge + eave) / 2 - .12, 0), (.07, .17, 2 * Z + .7), 2, rotX(an))
        if abs(x) < X - .3 or True: B((x + .38, top(-Z) - .5, -Z + .1), (.85, .09, .07), 0, rotZ(.8))
    B((0, top(-Z) - .12, -Z + .1), (w, .18, .09), 0); B((0, top(Z) - .12, Z - .1), (w, .16, .09), 0)
    for q in np.linspace(-Z - .2, Z + .2, 6): B((0, top(q) + .0, q), (w + .3, .05, .09), 0, rotX(math.atan2(ridge - eave, 2 * Z)))
    n = nrm([0, 2 * Z, ridge - eave]); f = lambda u, v: ((u, ridge + .06 + (eave - ridge) * (v - .35) / (2 * Z) - sagk * np.exp(-((u - 1) / 2.4) ** 2), -Z - .35 + v), n); k = round((w + .5) / .8)
    for i in range(k):
        for a, b in ((0, Z + .5), (Z + .3, 2 * Z + .7)): sheet(m, f, -X - .25 + i * (w + .5) / k - .05, -X - .25 + (i + 1) * (w + .5) / k + .05, a, b, .012 + .015 * (a == 0) + .007 * (i % 2), np.ones(3) * U(.65, 1.0))
    if 'b' in closed: ironwall(m, (-X, Z), (X, Z), -.25, eave - .08, (0, 1)); B((0, .5, Z - .04), (w, .1, .05), 0); B((0, 1.6, Z - .04), (w, .1, .05), 0)
    for key, x, nn in (('w', -X, -1), ('e', X, 1)):
        if key in closed:
            f2 = lambda u, v: ((x, top(-Z + u) - .05 - v, -Z + u), np.array([nn, 0, 0])); kk = round(l / .78)
            for i in range(kk): sheet(m, f2, i * l / kk - .04, (i + 1) * l / kk + .04, 0, top(-Z + (i + .5) * l / kk) + .1, .02 + .008 * (i % 2), np.ones(3) * U(.7, 1.0), 2, 3)
            B((x * .995, .5, 0), (.05, .1, l), 2); B((x * .995, 1.6, 0), (.05, .1, l), 2)
    return m
@obj
def shed(): m = pole_shed(12, 6, 2.7, 3.7, [-5.9, -2, 2, 5.9], 'bwe'); [stone(m, (U(-5.5, 5.5), .0, 3.1), (.5, .3, .35)) for _ in range(6)]; return m
@obj
def genshed(): m = pole_shed(6.4, 4.6, 2.5, 3.1, [-3.1, 0, 3.1], 'bw', .03); m.box('concrete', (0, -.12, 0), (5.2, .3, 3.2), None, .02, .8, 0, 4, sc=2); return m

# ---------------------------------------------------------------- WARDEN's hardware
GREEN, DARK, SAND = np.array([.20, .215, .17]), np.array([.105, .11, .11]), np.array([.36, .325, .255])
def decal(m, name, c, w, Rm): u0, v0, u1, v1, asp = DEC[name]; h = w / asp; q = [np.array(c) + Rm @ np.array(p) for p in ((-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0))]; n = Rm @ np.array([0, 0, 1.]); m.raw('decal', q, [n] * 4, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], (1, 1, 1), [(0, 1, 2, 3)])
DEC = bl.decals(TX)
def bolts(m, pts, r, Rm, tint=.5):
    for p in pts: m.lathe('steel', p, [(r, 0), (r, r * .7), (r * .7, r), (0, r)], 6, tint, Rm @ rotX(-math.pi / 2))
def louvre(m, c, w, h, Rm, n, tint, mat='paint'):
    c = np.array(c, float); m.box('shadow', c + Rm @ np.array([0, 0, -.03]), (w, h, .01), Rm, 0)
    for i in range(n): m.box(mat, c + Rm @ np.array([0, -h / 2 + (i + .5) * h / n, 0]), (w, h / n * .95, .006), Rm @ rotX(.65), .001, tint, 0)
    for s in (-1, 1): m.box(mat, c + Rm @ np.array([s * (w / 2 + .012), 0, .0]), (.03, h + .05, .05), Rm, .004, tint, 1); m.box(mat, c + Rm @ np.array([0, s * (h / 2 + .012), 0]), (w + .05, .03, .05), Rm, .004, tint, 0)
F, B_, L_, R_ = np.eye(3) @ rotY(math.pi), np.eye(3), rotY(-math.pi / 2), rotY(math.pi / 2)      # faces: front -z, back +z, left -x, right +x
@obj
def server():
    m = Mesh(); X, H, Z = 3.03, 2.6, 1.22; col = GREEN * .95; y0 = .16; P = lambda c, s, t=1., g=None, Rm=None, b=.006, mt='paint': m.box(mt, c, s, Rm, b, col * t if mt == 'paint' else t, g, max(1, int(max(s))))
    # corner posts, rails, castings, corrugated steel sides
    for x in (-1, 1):
        for z in (-1, 1):
            P((x * (X - .08), y0 + H / 2, z * (Z - .07)), (.16, H - .2, .14), 1, 1)
            for y in (.06, H - .06): P((x * (X - .09), y0 + y, z * (Z - .08)), (.18, .12, .17), .85); m.box('shadow', (x * (X - .09), y0 + y, z * (Z + .006)), (.08, .05, .004), None, 0); m.box('shadow', (x * (X + .001), y0 + y, z * (Z - .08)), (.004, .05, .07), None, 0)
    for z in (-1, 1): P((0, y0 + .07, z * (Z - .05)), (2 * X - .36, .14, .1), .9, 0); P((0, y0 + H - .06, z * (Z - .05)), (2 * X - .36, .1, .08), 1, 0)
    for x in (-1, 1): P((x * (X - .06), y0 + .07, 0), (.1, .14, 2 * Z - .3), .9, 2); P((x * (X - .06), y0 + H - .06, 0), (.1, .12, 2 * Z - .3), 1, 2)
    def corr(p0, p1, n, gaps=()):
        p0, p1 = np.array(p0), np.array(p1); l = np.linalg.norm(p1 - p0); d = (p1 - p0) / l; k = int(l / .278); u = []; 
        for i in range(k): b = i * l / k; q = l / k; u += [(b, 0), (b + q * .25, 0), (b + q * .5, 1), (b + q * .75, 1)]
        u.append((l, 0)); ya, yb = y0 + .13, y0 + H - .1; PP = []; 
        for (a, h0), (b, h1) in zip(u[:-1], u[1:]):
            if any(g0 < (a + b) / 2 < g1 for g0, g1 in gaps): continue
            A_, B2 = p0 + d * a - n * h0 * .036, p0 + d * b - n * h1 * .036; e = nrm(n * (b - a) + d * (h1 - h0) * .036); q = [(*[A_[0]], ya, A_[1]), (B2[0], ya, B2[1]), (B2[0], yb, B2[1]), (A_[0], yb, A_[1])]; m.raw('paint', q, [np.array([e[0], 0, e[1]])] * 4, [(a / 1.6, 0), (b / 1.6, 0), (b / 1.6, 1.5), (a / 1.6, 1.5)], col * (.94 if h0 + h1 == 2 else 1.02), [(0, 1, 2, 3)])
    corr((-X + .16, -Z + .025), (X - .16, -Z + .025), np.array([0, -1.]), [(3.9, 4.95)]); corr((X - .16, Z - .025), (-X + .16, Z - .025), np.array([0, 1.])); corr((-X + .02, Z - .14), (-X + .02, -Z + .14), np.array([-1., 0]))
    P((0, y0 + H - .03, 0), (2 * X - .2, .02, 2 * Z - .2), 1, 0); 
    for x in np.linspace(-X + .4, X - .4, 9): P((x, y0 + H - .012, 0), (.28, .02, 2 * Z - .35), 1.03, 2)
    # cargo doors with lock rods at the right end
    for z in (-1, 1):
        P((X - .02, y0 + H / 2, z * .53), (.05, H - .3, 1.02), .98, 1); 
        for y in (.55, 1.3, 2.05): P((X + .004, y0 + y, z * .53), (.02, .5, .8), 1.04)
        for q in (.25, .82): m.tube('steel', [(X + .05, y0 + .08, z * q), (X + .05, y0 + H - .12, z * q)], .017, 8, .55); [m.box('steel', (X + .045, y0 + y, z * q), (.04, .09, .08), None, .006, .5) for y in (.14, .9, 1.75, H - .2)]; m.box('steel', (X + .075, y0 + 1.18, z * q - .16), (.012, .035, .38), None, .004, .55)
    # man door, card reader with status light, louvres, cooling, conduit, cable glands
    dx = 1.4; P((dx, y0 + 1.16, -Z + .01), (.98, 2.12, .07), .9, 1); P((dx, y0 + 1.18, -Z - .025), (.8, 1.9, .03), 1.06, 1); m.box('rubber', (dx, y0 + 1.18, -Z - .012), (.85, 1.96, .02), None, .004); m.box('steel', (dx - .32, y0 + 1.1, -Z - .07), (.04, .3, .05), None, .01, .5, 1); louvre(m, (dx, y0 + .5, -Z - .045), .5, .35, F, 7, col * .95)
    m.box('paint', (dx - .72, y0 + 1.35, -Z - .02), (.13, .2, .06), None, .008, DARK); m.box('led_g', (dx - .72, y0 + 1.41, -Z - .052), (.05, .012, .006), None, 0); m.box('screen', (dx - .72, y0 + 1.35, -Z - .052), (.08, .06, .004), None, 0)
    for x in (-2.35, -.75): louvre(m, (x, y0 + 1.9, -Z - .01), .9, .7, F, 12, col)
    for x in (-2.2, -.9): fanunit(m, (x, y0 + .82, -Z - .3), F)
    m.tube('steel', [(-2.9, y0 + .3, -Z - .03), (-2.9, y0 + 2.45, -Z - .03), (-2.9, y0 + 2.68, -Z + .1), (-2.9, y0 + 2.68, .6)], .03, 8, .6); 
    for i in range(5): m.tube('rubber', [(-X - .02, y0 + .5 + i * .07, -.5 + i * .09), (-X - .16, y0 + .42 + i * .06, -.5 + i * .09), (-X - .3, y0 + .1, -.55 + i * .1), (-X - .5, .02, -.6 + i * .1), (-X - 1.3, -.02, -.4 + i * .05)], .021, 7)
    P((-X - .02, y0 + .62, -.3), (.06, .6, .7), .85)
    # roof: whip aerials, small dome, warning strip light, lifting straps
    m.lathe('paint', (-1.7, y0 + H, .3), [(.2, 0), (.2, .1), (.17, .24), (.1, .32), (0, .35)], 24, .72); [m.tube('steel', [(x, y0 + H, .85), (x, y0 + H + 1.5, .85)], [.012, .004], 6, .25) for x in (-.6, .1, .8)]; m.box('paint', (1.9, y0 + H + .1, .2), (.9, .2, .7), None, .02, col * 1.05); louvre(m, (1.9, y0 + H + .1, -.16), .8, .13, F, 4, col)
    m.box('paint', (0, y0 + H - .02, -Z - .04), (1.4, .05, .06), None, .008, DARK); m.box('led_w', (0, y0 + H - .05, -Z - .045), (1.3, .012, .04), None, 0)
    for x in (-2.6, -.9, .9, 2.6): m.box('timber', (x, .06, 0), (.26, .2, 2.7), None, .012, .7, 2)
    for i in range(2): m.box('steel', (dx, y0 - .02 - i * .13, -Z - .22 - i * .24), (.9, .035, .24), None, .005, .5, 0)
    decal(m, 'warden', (-.1, y0 + 1.95 - .55, -Z - .013), .85, F); decal(m, 'keepout', (dx + .02, y0 + 1.72, -Z - .043), .5, F); decal(m, 'volt', (-X - .052, y0 + .72, -.3), .26, L_); decal(m, 'unit', (X + .016, y0 + 2.05, .53), .55, R_); decal(m, 'fid', (2.45, y0 + 1.7, -Z - .013), .3, F); decal(m, 'warden', (0, y0 + 1.5, Z + .013), 1.5, B_)
    return m
def fanunit(m, c, Rm):
    c = np.array(c, float); Q = lambda p, s, t=.62, b=.012, mt='paint': m.box(mt, c + Rm @ np.array(p, float), s, Rm, b, t); 
    for y in (-.36, .36): Q((0, y, 0), (.95, .03, .4))
    for x in (-.46, .46): Q((x, 0, 0), (.03, .72, .4))
    m.box('shadow', c + Rm @ np.array([0, 0, .1]), (.9, .7, .02), Rm, 0); Q((0, 0, -.18), (.93, .72, .02), .5)
    for y in np.linspace(-.32, .32, 5): pass
    Rl = Rm @ rotX(math.pi / 2); o = c + Rm @ np.array([-.08, 0, .19]); m.lathe('paint', o, [(.33, -.06), (.345, .0), (.36, .012), (.37, 0), (.37, -.06)], 32, .6, Rl)
    for r in np.linspace(.05, .32, 8): m.tube('steel', [o + Rm @ np.array([math.cos(a) * r, math.sin(a) * r, .006]) for a in np.linspace(0, 2 * math.pi, 25)], .0035, 4, .35, caps=False)
    for a in np.arange(5) * 2 * math.pi / 5: b = rotZ(a); m.box('rubber', o + Rm @ (b @ np.array([.17, 0, -.05])), (.24, .11, .006), Rm @ b @ rotX(.45), 0)
    m.lathe('rubber', o, [(.06, -.09), (.06, 0), (.03, .004), (0, .004)], 16, 1, Rl)
    for s in (-.41, .41): Q((s, 0, .19), (.1, .7, .02)); 
    Q((0, .33, .19), (.93, .05, .02)); Q((0, -.33, .19), (.93, .05, .02))
@obj
def mast():
    m = Mesh(); H = 18.; r = .27; leg = [np.array([math.cos(a), 0, math.sin(a)]) * r for a in (math.pi / 2, math.pi / 2 + 2 * math.pi / 3, math.pi / 2 + 4 * math.pi / 3)]; up = np.array([0, 1., 0])
    m.box('concrete', (0, .05, 0), (1.5, .5, 1.5), None, .03, .85, sc=1.5)
    for p in leg: m.tube('steel', [p + up * y for y in np.linspace(.25, H, 7)], .026, 8, .72); m.box('steel', p + up * .3, (.18, .03, .18), None, .004, .6)
    st = .52; n = int((H - .5) / st)
    for i in range(n):
        y = .45 + i * st
        for k in range(3):
            a, b = leg[k], leg[(k + 1) % 3]; m.tube('steel', [a + up * y, b + up * (y + st) if i % 2 else b + up * (y + st)], .009, 5, .68, caps=False)
            if i % 6 == 0: m.tube('steel', [a + up * y, b + up * y], .011, 5, .68, caps=False)
    for y in (6, 12): [m.box('steel', p + up * y, (.12, .05, .12), None, .005, .6) for p in leg]
    # feeder cables and ladder rungs
    for i in range(4): m.tube('rubber', [(.03 + i * .035, .5, -.1), (.03 + i * .035, 6, -.1), (.03 + i * .035, 11 + i * 1.4, -.1), (.1 + i * .05, 11.3 + i * 1.4, -.3)], .015, 6)
    for y in np.arange(1.2, 17, .36): m.tube('steel', [(-.2, y, .16), (.2, y, .16)], .008, 5, .6, caps=False)
    dish(m, (0, 13.6, -.62), .62, np.eye(3), .74, .34); dish(m, (.5, 11.4, .3), .45, rotY(-2.1), .74, .26); dish(m, (-.5, 15.2, .22), .32, rotY(1.9) @ rotX(.12), .7); dish(m, (-.1, 9.4, -.5), .3, rotY(.5), .72, .18)
    for p, y in (((.28, 11.4, .16), 0), ((-.28, 15.2, .12), 0), ((0, 13.6, -.35), 0), ((-.05, 9.4, -.32), 0)): m.box('steel', p, (.12, .3, .3), None, .01, .55)
    for k in range(3):                                                   # flat panel antennas near the top
        a = .5 + k * 2 * math.pi / 3; Rm = rotY(a); c = up * 16.6 + Rm @ np.array([0, 0, -.52]); m.box('paint', c, (.24, 1.35, .1), Rm, .02, .74, 1); m.tube('steel', [up * 16.1 + Rm @ np.array([0, 0, -.44]), up * 17.2 + Rm @ np.array([0, 0, -.44])], .03, 8, .6); m.tube('steel', [up * 16.6, up * 16.6 + Rm @ np.array([0, 0, -.44])], .02, 6, .6); m.tube('rubber', [c - up * .68, c - up * .9 + Rm @ np.array([0, 0, .2]), up * 15.4], .012, 6)
    m.tube('steel', [(0, H, 0), (0, H + 1.6, 0)], [.02, .005], 6, .4); m.lathe('led_r', (.0, H + .1, 0), [(.05, 0), (.06, .06), (.045, .12), (0, .14)], 16); m.lathe('paint', (0, H, 0), [(.32, 0), (.32, .02), (.07, .03), (.07, .1)], 24, .5)
    # equipment cabinet at the foot
    m.box('paint', (.75, .95, -.55), (.62, 1.3, .5), None, .012, .62, 1); m.box('paint', (.75, .95, -.808), (.54, 1.2, .018), None, .006, .66, 1); m.box('steel', (.55, .95, -.83), (.03, .18, .03), None, .006, .5); louvre(m, (.75, 1.38, -.822), .36, .16, F, 5, .6); m.box('led_g', (.93, 1.2, -.82), (.03, .012, .006), None, 0); decal(m, 'volt', (.78, 1.12, -.819), .2, F); m.box('concrete', (.75, .16, -.55), (.8, .3, .7), None, .02, .8, sc=1.5)
    [m.tube('rubber', [(.6 + i * .05, .35, -.32), (.4 + i * .04, .5, -.2), (.1 + i * .03, .6, -.12)], .014, 6) for i in range(4)]
    return m
@obj
def genset():
    m = Mesh(); X, Z = 1.65, .56; c = SAND * .95; P = lambda q, s, t=1., g=None, Rm=None, b=.012: m.box('paint', q, s, Rm, b, c * t, g, max(1, int(max(s) / .8)))
    P((0, .2, 0), (3.3, .32, 1.12), .55); [m.box('shadow', (x, .2, -Z - .002), (.32, .12, .004), None, 0) for x in (-.6, .6)]                # fuel tank skid with fork pockets
    P((0, 1.0, 0), (3.2, 1.24, 1.04), 1, 0, None, .035); P((0, 1.655, 0), (3.28, .06, 1.12), .96, 0, None, .02)
    for sg, Rm in ((-1, F), (1, B_)):
        for x in (-1.02, 0, 1.02): P((x, .98, sg * .528), (.94, 1.06, .03), 1.03, 1); m.box('steel', (x + .36, 1.0, sg * .555), (.05, .13, .03), None, .008, .4); [m.box('steel', (x - .45, y, sg * .55), (.05, .09, .02), None, .004, .5) for y in (.6, 1.35)]
        louvre(m, (-1.02, .82, sg * .55), .7, .5, Rm, 10, c); louvre(m, (0, .82, sg * .55), .7, .5, Rm, 10, c)
    m.box('shadow', (-1.606, 1.0, 0), (.02, 1.0, .86), None, 0)                                       # radiator end: fins behind a grille
    for y in np.arange(.54, 1.48, .035): m.tube('steel', [(-1.625, y, -.42), (-1.625, y, .42)], .004, 4, .4, caps=False)
    for z in np.arange(-.42, .43, .12): m.tube('steel', [(-1.63, .5, z), (-1.63, 1.5, z)], .005, 4, .4, caps=False)
    P((1.606, 1.12, 0), (.02, .6, .7), .9); m.box('rubber', (1.618, 1.2, -.1), (.012, .32, .36), None, .006); m.box('screen', (1.626, 1.24, -.1), (.004, .13, .2), None, 0); [m.lathe('steel', (1.62, 1.08, z), [(.012, 0), (.012, .015), (0, .016)], 10, .5, rotZ(-math.pi / 2)) for z in (-.22, -.14, -.06)]; m.lathe('paint', (1.62, 1.12, .2), [(.03, 0), (.045, .02), (.045, .035), (0, .04)], 16, np.array([.5, .05, .04]), rotZ(-math.pi / 2)); m.box('led_g', (1.626, 1.34, -.02), (.004, .012, .03), None, 0)
    m.tube('steel', [(-.9, 1.66, .2), (-.9, 2.05, .2)], .06, 14, np.array([.5, .38, .3])); m.lathe('steel', (-.9, 1.68, .2), [(.11, 0), (.11, .015), (.06, .02)], 16, .4); m.box('steel', (-.86, 2.1, .2), (.13, .008, .13), rotZ(.7), .001, .3); m.box('shadow', (-.9, 2.049, .2), (.09, .004, .09), None, 0)
    m.tube('steel', [(0, 1.68, -.12), (0, 1.8, -.1), (0, 1.8, .1), (0, 1.68, .12)], .018, 8, .4); m.lathe('steel', (1.2, 1.68, .25), [(.05, 0), (.05, .04), (.035, .05), (0, .05)], 14, .35)
    for i in range(3): m.tube('rubber', [(1.62, .62, -.25 + i * .1), (1.74, .55, -.25 + i * .1), (1.85, .1, -.3 + i * .12), (2.2, .0, -.5 + i * .16), (3.1, -.01, -.9 + i * .1)], .022, 7)
    decal(m, 'volt', (1.02, 1.32, -.546), .22, F); decal(m, 'hot', (1.3, 1.32, -.546), .2, F); decal(m, 'unit', (-.02, 1.33, -.546), .5, F); decal(m, 'diesel', (1.02, 1.32, .546), .3, B_)
    return m
@obj
def booth():
    m = Mesh(); c = DARK * 1.9; S = 1.0; P = lambda q, s, t=1., g=None: m.box('paint', q, s, None, .01, c * t, g, max(1, int(max(s))))
    m.box('concrete', (0, 0, 0), (2.4, .24, 2.4), None, .02, .8, sc=2)
    for x in (-1, 1):
        for z in (-1, 1): P((x * S, 1.32, z * S), (.1, 2.4, .1), .9, 1)
    for z in (-1, 1): P((0, .6, z * S), (1.9, .95, .06), 1, 0); P((0, 2.44, z * S), (1.9, .18, .07), .95, 0); m.raw('glass', [(-.95, 1.08, z * S), (.95, 1.08, z * S), (.95, 2.35, z * S), (-.95, 2.35, z * S)], [(0, 0, z)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (.8, .8, .8), [(0, 1, 2, 3)]); P((0, 1.1, z * S), (1.9, .05, .1), .9, 0)
    P((-S, .6, 0), (.06, .95, 1.9), 1, 2); P((-S, 2.44, 0), (.07, .18, 1.9), .95, 2); m.raw('glass', [(-S, 1.08, -.95), (-S, 1.08, .95), (-S, 2.35, .95), (-S, 2.35, -.95)], [(-1, 0, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (.8, .8, .8), [(0, 1, 2, 3)])
    P((S, 1.3, .55), (.06, 2.3, .85), 1, 1); P((S, 2.44, 0), (.07, .18, 1.9), .95, 2); P((0, 2.6, 0), (2.7, .1, 2.7), .85); P((0, 2.68, 0), (2.5, .06, 2.5), .8)
    P((-.55, .98, 0), (.7, .04, 1.8), 1.3); m.box('rubber', (-.6, 1.18, -.35), (.04, .34, .55), rotY(.15), .008); m.box('screen', (-.578, 1.18, -.352), (.004, .3, .5), rotY(.15), 0); m.box('paint', (-.55, 1.05, .45), (.3, .1, .36), None, .01, DARK)
    m.box('paint', (.3, .5, -.45), (.42, .06, .42), None, .015, DARK * .7); m.tube('steel', [(.3, .1, -.45), (.3, .5, -.45)], .03, 8, .4); m.box('paint', (.48, .8, -.45), (.05, .5, .4), None, .02, DARK * .7)
    m.box('led_w', (0, 2.53, -1.36), (1.0, .02, .015), None, 0); m.box('paint', (0, 2.56, -1.36), (1.1, .05, .06), None, .008, DARK); decal(m, 'stop', (0, .62, -S - .032), .62, F); decal(m, 'warden', (-S - .032, .66, 0), 1.2, L_); decal(m, 'keepout', (.62, .66, S + .032), .5, B_)
    m.tube('steel', [(.9, 2.7, .9), (.9, 3.9, .9)], [.012, .004], 6, .3); m.lathe('paint', (-.8, 2.7, -.8), [(.12, 0), (.12, .08), (.08, .15), (0, .17)], 20, .7)
    return m
@obj
def boom():                                                              # barrier arm across the road, 6.4 m
    m = Mesh(); m.box('concrete', (0, .05, 0), (.7, .3, .6), None, .02, .8, sc=1.5); m.box('paint', (0, .68, 0), (.36, 1.0, .32), None, .02, np.array([.62, .42, .05]), 1); m.box('paint', (0, 1.2, 0), (.4, .05, .36), None, .015, DARK); m.lathe('steel', (0, 1.0, -.16), [(.09, 0), (.09, .06), (.05, .08), (0, .08)], 18, .4, rotX(-math.pi / 2)); decal(m, 'volt', (0, .8, -.165), .16, F); m.box('led_r', (0, 1.25, 0), (.06, .05, .06), None, .01)
    for i in range(12): x = .25 + i * .52; m.box('paint', (x + .26, 1.0, -.21), (.52, .1, .045), None, .003, np.array([.6, .58, .55]) if i % 2 else np.array([.5, .045, .035]), 0)
    m.box('paint', (-.5, 1.0, -.21), (.6, .16, .1), None, .01, DARK, 0); [m.tube('steel', [(1.2 + k * 1.3, .98, -.21), (1.2 + k * 1.3 + .12, .42, -.21)], .006, 5, .5) for k in range(4)]; m.tube('steel', [(1.3, .42, -.21), (5.25, .42, -.21)], .006, 5, .5)
    return m
@obj
def bale():                                                              # net-wrapped round bale, lying on its side, axis along x
    m = Mesh(); r = .74; n = 40; RR = rotZ(math.pi / 2); w = .6
    m.patch('hay', lambda u, v: (-w + 2 * w * v, .7 + (r + .012 * np.sin(u * 131) * np.sin(v * 17) - .05 * np.exp(-((v - .5) / .52) ** 8) * 0) * np.sin(u * 2 * np.pi) * np.where(np.sin(u * 2 * np.pi) < -.9, .95, 1), (r + .02 * np.sin(u * 60 + v * 5)) * np.cos(u * 2 * np.pi) * 1.03), 44, 6, lambda u, v: (v * 1.1, u * 4), lambda P: np.ones(3) * (.78 + .2 * sm(.0, 1.1, P[:, 1]))[:, None], sharp=False)
    for sx in (-1, 1): m.patch('hay', lambda u, v: (sx * (w + .03 * np.sin(v * 21) * (1 - v)), .7 + r * v * np.sin(u * 2 * np.pi) * np.where((np.sin(u * 2 * np.pi) < -.9) & (v > .9), .95, 1), r * v * np.cos(u * 2 * np.pi) * 1.03), 44, 9, lambda u, v: (u * 5 + v * 2.2, v * .75), lambda P: np.ones(3) * (.62 + .22 * np.hypot(P[:, 1] - .7, P[:, 2]) / r)[:, None])
    for i in range(34): a = R.random() * 6.28; x = U(-w, w); p = np.array([x, .7 + r * math.sin(a), r * math.cos(a)]); q = nrm([U(-.6, .6), math.sin(a), math.cos(a)]); m.tube('hay', [p - q * .02, p + q * U(.05, .13) + np.array([U(-.05, .05), -.02, U(-.05, .05)])], .003, 3, .9, caps=False)
    [hayclump(m, (U(-.9, .9), .0, U(-.9, .9)), U(.3, .6)) for _ in range(5)]
    return m
@obj
def pallets():
    m = Mesh(); y = 0
    for k in range(6):
        Rm = rotY(U(-.06, .06)); o = np.array([U(-.03, .03), y, U(-.03, .03)]); B = lambda c, s, g: m.box('timber', o + Rm @ np.array(c, float), s, Rm, .004, U(.75, 1.15), g)
        for z in (-.45, 0, .45): B((0, .055, z), (1.2, .09, .045), 0)
        for x in np.linspace(-.55, .55, 5): B((x, .008, 0), (.1, .017, 1.0), 2)
        for x in np.linspace(-.55, .55, 7): 
            if R.random() > .05: B((x, .11, 0), (.1, .018, 1.0), 2)
        y += .122
    m.box('timber', (.1, y + .14, .05), (.8, .28, .55), rotY(.12), .006, .9, 0); return m
@obj
def woodpile():                                                          # split firewood between two stakes, 4.6 m
    m = Mesh(); y = .1
    for x in (-2.32, 2.32): m.box('timber', (x, .7, .0), (.09, 1.6, .09), rotZ(U(-.04, .04)), .008, .8, 1)
    for z in (-.12, .12): m.tube('timber', [(-2.4, .05, z), (2.4, .05, z)], .05, 8, .7)
    while y < 1.32:
        x = -2.25; h = U(.13, .17); amp = 0
        while x < 2.22:
            w = U(.12, .23); r = w / 2 / .87; k = R.integers(3, 5) if R.random() < .8 else 9; a0 = U(0, 6.28); a = a0 + np.arange(k) * 2 * np.pi / k + (R.random(k) - .5) * .35; l = U(.42, .5); rr = r * (U(.85, 1.1)); P = np.stack([np.cos(a) * rr, np.sin(a) * rr * h / w * 1.1], -1); c = np.array([x + w / 2, min(y + h / 2, 1.32), U(-.03, .03)]); yaw = rotY(U(-.05, .05)); new = U(.8, 1.35)
            for i in range(k): p, q = P[i], P[(i + 1) % k]; e = nrm([q[1] - p[1], -(q[0] - p[0]), 0]); bark = (R.random() < .4); QQ = np.array([(p[0], p[1], -l / 2), (q[0], q[1], -l / 2), (q[0], q[1], l / 2), (p[0], p[1], l / 2)]); m.raw('timber', QQ @ yaw.T + c, [yaw @ e] * 4, np.array([(0, 0), (.16, 0), (.16, .6), (0, .6)]) + R.random(2) * 3, (np.array([.45, .4, .36]) if bark else np.array([1.15, .98, .78])) * new * .8, [(0, 1, 2, 3)])
            for s in (-1, 1): m.raw('timber', np.vstack([np.c_[P, np.full(k, s * l / 2)]]) @ yaw.T + c, [(0, 0, s)] * k, P * 1.2 + R.random(2) * 3, np.array([1.25, 1.02, .74]) * new * .9, [tuple(range(k))])
            x += w * .96
        y += h * .9
    m.patch('iron', lambda u, v: ((u - .5) * 3.4 + .4, 1.44 + .04 * np.sin(u * 9) - .06 * v, (v - .5) * .75), 8, 2, lambda u, v: (u * 2.2, v * .5), (.8, .75, .7)); [stone(m, (x, 1.52, U(-.1, .1)), (.3, .16, .22), n=4) for x in (-.8, .3, 1.5)]
    return m
@obj
def fueltank():
    m = Mesh(); c = np.array([.42, .36, .30]); m.lathe('paint', (0, 1.08, 0), [(0, -.98), (.3, -.96), (.44, -.88), (.47, -.8), (.47, .8), (.44, .88), (.3, .96), (0, .98)], 28, c, rotZ(math.pi / 2))
    for x in (-.6, .6):
        for z in (-.32, .32): m.tube('steel', [(x, 0, z * 1.35), (x, .8, z)], .025, 8, .45)
        m.tube('steel', [(x, .35, -.4), (x, .35, .4)], .018, 6, .45)
    m.tube('steel', [(-.3, 1.55, 0), (-.3, 1.72, 0)], .04, 10, .5); m.lathe('steel', (-.3, 1.7, 0), [(.055, 0), (.055, .05), (0, .055)], 12, .4); m.tube('rubber', [(.85, .72, -.1), (1.05, .6, -.1), (1.08, .2, -.15), (.9, .02, -.4), (.4, .02, -.7)], .017, 7); decal(m, 'diesel', (0, 1.08, -.474), .36, F); m.lathe('steel', (.9, .85, 0), [(.07, 0), (.07, .16), (.05, .18), (0, .18)], 14, .5, rotX(math.pi)); return m
@obj
def spool():
    m = Mesh(); r = .57; Rl = rotX(math.pi / 2)
    for z in (-.36, .36):
        for k in range(9):
            a = -r + (k + .5) * 2 * r / 9; h = math.sqrt(max(.01, r * r - a * a)); m.box('timber', (a, r, z), (2 * r / 9 - .006, 2 * h, .045), None, .004, U(.8, 1.15), 1, 2)
        for s in (-.22, .22): m.box('timber', (0, r + s, z + np.sign(z) * .035), (.95 if abs(s) < .3 else .7, .13, .025), None, .004, .85, 0)
    m.lathe('timber', (0, r, 0), [(.2, -.34), (.2, .34)], 18, .8, Rl)
    for i in range(3):                                                   # layers of black cable
        rr = .25 + i * .05; t = np.linspace(0, 12 * 2 * math.pi, 220); m.tube('rubber', np.stack([np.cos(t) * rr, r + np.sin(t) * rr, (-.3 + .6 * t / t[-1]) * (1 if i % 2 else -1)], -1), .026, 5)
    m.tube('rubber', [(.35, r - .1, .2), (.5, .3, .25), (.55, .03, .3), (.9, .02, .5), (1.5, .02, .3)], .026, 6); return m
@obj
def desk():                                                              # field table with WARDEN's local console
    m = Mesh(); m.box('paint', (0, .74, 0), (1.8, .035, .8), None, .006, SAND, 0); [m.tube('steel', [(x, 0, z), (x * .96, .73, z * .94)], .016, 8, .4) for x in (-.82, .82) for z in (-.34, .34)]
    for x, a in ((-.42, .22), (.28, -.18)):
        Rm = rotY(a); c = np.array([x, 1.06, .12]); m.box('paint', c, (.62, .4, .045), Rm, .012, DARK); m.box('screen', c + Rm @ np.array([0, .01, -.024]), (.57, .34, .003), Rm, 0); m.box('paint', c + np.array([0, -.24, .03]), (.07, .14, .05), Rm, .01, DARK); m.box('paint', c + np.array([0, -.295, .02]), (.26, .015, .2), Rm, .005, DARK)
    m.box('paint', (-.1, .77, -.2), (.44, .02, .15), rotY(.05), .005, DARK * .8); m.box('paint', (.7, .92, .05), (.24, .32, .5), None, .015, GREEN); louvre(m, (.7, .95, -.205), .18, .16, F, 5, GREEN); m.box('led_g', (.76, .81, -.202), (.03, .01, .004), None, 0)
    m.box('paint', (.35, .25, .1), (.55, .42, .5), None, .02, GREEN * 1.1); [m.box('steel', (.35 + s * .2, .38, -.16), (.05, .06, .02), None, .005, .4) for s in (-1, 1)]; m.lathe('paint', (-.7, .758, -.2), [(.035, 0), (.04, .09), (.036, .09), (.032, .01), (0, .01)], 16, np.array([.3, .32, .3])); [m.tube('rubber', [(x, .8, .3), (x + .1, .76, .42), (x + .15, .3, .45), (x + .3, .02, .5), (1.2, .02, .8)], .008, 5) for x in (-.4, -.1, .3)]
    return m
@obj
def tarp():
    m = Mesh(); boxes = [((-.5, .32, .1), (1.3, .64, 1.1)), ((.6, .3, -.1), (1.0, .6, 1.2)), ((-.1, .9, .1), (1.5, .55, .8)), ((.75, .72, .3), (.5, .3, .5))]
    for c, s in boxes: m.box('timber', c, s, None, .01, .7)
    P, F_, UV = bl.cloth(boxes, 3.9, 3.1, 46, 37); N = np.zeros_like(P); e = np.cross(P[F_[:, 1]] - P[F_[:, 0]], P[F_[:, 3]] - P[F_[:, 0]]); e *= np.sign(e[:, 1].sum())
    for k in range(4): np.add.at(N, F_[:, k], e)
    m.raw('canvas', P, nrm(N), UV, np.array([.17, .18, .125]) * (.8 + .3 * sm(.1, 1.1, P[:, 1]))[:, None], F_)
    for y, z in ((.72, -.75), (.5, .72)): pass
    for i in range(6): stone(m, (U(-1.7, 1.7), .06, R.choice([-1.25, 1.25]) + U(-.1, .1)), (.3, .2, .25), n=4)
    return m
def one_stone(i):
    def f(): m = Mesh(); s = [(.62, .3, .42), (.5, .26, .46), (.42, .34, .36), (.74, .24, .44), (.36, .22, .34), (.55, .4, .4)][i]; stone(m, (0, 0, 0), s, np.eye(3), 40 + i, 4, tint=1.); return m
    f.__name__ = f'stone_{i}'; return f
for i in range(6): obj(one_stone(i))
@obj
def rail():                                                              # split cedar rail, 3.1 m
    m = Mesh(); k = 5; z = np.linspace(-1.55, 1.55, 7); a = np.arange(k + 1) * 2 * np.pi / k; rr = np.array([.05, .062, .045, .06, .052, .05]); P = np.array([[x, math.sin(q) * r * (1 - .25 * abs(x / 1.55) ** 6) + .012 * math.sin(x * 2.1), math.cos(q) * r * 1.25] for x in z for q, r in zip(a, rr)]); N = nrm(P * np.array([0, 1, .7]) + 1e-6)
    m.raw('timber', P, N, [(j * .09, i * .64) for i in range(7) for j in range(k + 1)], (.95, .93, .9), [(i * (k + 1) + j, i * (k + 1) + j + 1, (i + 1) * (k + 1) + j + 1, (i + 1) * (k + 1) + j) for i in range(6) for j in range(k)]); return m
@obj
def railpost(): m = Mesh(); m.box('timber', (0, .42, 0), (.13, 1.75, .15), None, .02, .85, 1, 4); return m
@obj
def fpost(): m = Mesh(); m.tube('steel', [(0, -.4, 0), (0, 2.28, 0)], .03, 10, .75); m.lathe('steel', (0, 2.28, 0), [(.034, 0), (.034, .02), (.02, .045), (0, .05)], 10, .7); [m.lathe('steel', (0, y, 0), [(.036, -.015), (.036, .015)], 10, .6) for y in (.2, 1.1, 2.1)]; return m
@obj
def fpanel():                                                            # chain-link, 2.4 m: wire is a photographed cut-out, rails are real
    m = Mesh(); m.tube('steel', [(-1.2, 2.2, 0), (1.2, 2.2, 0)], .02, 8, .75); m.tube('steel', [(-1.2, .1, 0), (1.2, .1, 0)], .004, 4, .6, caps=False)
    m.patch('wire', lambda u, v: (-1.2 + 2.4 * u, .06 + 2.13 * v, .02 * np.sin(u * 9.4) * np.sin(v * 3.1) - .022), 4, 4, lambda u, v: (u * 2.4 / .33, v * 2.13 / .33), (1, 1, 1), sharp=False); return m
@obj
def pole():                                                              # utility pole with cross-arm, transformer and climbing scars, 8.6 m
    m = Mesh(); m.tube('timber', [(0, y, 0) for y in np.linspace(-.6, 8.6, 8)], np.linspace(.16, .115, 8), 14, .62); m.box('timber', (0, 8.0, -.14), (2.3, .11, .09), None, .008, .7, 0, 3); [m.box('steel', (s * .42, 7.72, -.14), (.03, .66, .008), rotZ(s * .95), .002, .5) for s in (-1, 1)]
    for x in (-1.05, -.55, .55, 1.05): m.lathe('paint', (x, 8.06, -.14), [(.014, 0), (.014, .08), (.05, .07), (.055, .1), (.035, .12), (.045, .15), (.03, .18), (0, .19)], 14, np.array([.34, .26, .2]))
    m.lathe('paint', (.0, 6.2, -.42), [(0, 0), (.2, .01), (.21, .03), (.21, .85), (.225, .86), (.225, .9), (.1, .96), (0, .96)], 24, .5); [m.lathe('paint', (x, 7.14, -.42), [(.03, 0), (.05, .03), (.03, .06), (.05, .09), (.03, .12), (.045, .15), (.012, .2), (0, .24)], 12, np.array([.3, .2, .15])) for x in (-.09, .09)]; [m.box('steel', (0, y, -.2), (.2, .05, .16), None, .005, .45) for y in (6.4, 6.9)]
    m.tube('rubber', [(.09, 7.36, -.42), (.3, 7.7, -.3), (.55, 8.2, -.14)], .008, 5); m.tube('rubber', [(-.09, 7.36, -.42), (-.3, 7.7, -.3), (-.55, 8.2, -.14)], .008, 5); m.tube('rubber', [(.14, 6.3, -.2), (.16, 4, -.02), (.17, .1, -.02)], .014, 6); return m

if __name__ == '__main__':
    names = [n for n in OBJ if not ONLY or n in ONLY or any(o.endswith('*') and n.startswith(o[:-1]) for o in ONLY)]; made = []
    for n in names: mesh.rng = R = np.random.default_rng(abs(hash(n)) % 1000 if False else sum(map(ord, n))); globals()['R'] = R; m = OBJ[n](); made.append((n, m)); print(n, m.count(), 'triangles', list(m.m))
    bl.export(made, TX, OUT, ao=0 if '-noao' in sys.argv else 1)
