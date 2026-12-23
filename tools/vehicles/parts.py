# Pieces every vehicle needs: wheels, seats, steering wheels, gauges, lamps, mirrors, wipers, axles, and the small things people leave lying about.
from kit import *
DEC = json.load(open(HERE + '/decals.json')); X, Y, Z = A([1., 0, 0]), A([0, 1., 0]), A([0, 0, 1.])
def basis(x, z): x = unit(A(x, float)); z = unit(A(z, float) - x * (A(z, float) @ x)); return np.stack([x, np.cross(z, x), z], 1)
def hero(f, *a, **k): return f(*a, **k) if Cfg.lod == 0 else None
def disc(r, name, m='plastic', n=None, k='gauge'): # a round picture in the xy plane, facing +z
    n = n or pick(40, 16, 8); q = circle(r, n); u0, v0, u1, v1 = DEC[name]; P = np.vstack([[[0, 0, 0]], np.column_stack([q, np.zeros(n)])]); uv = np.vstack([[[(u0+u1)/2, (v0+v1)/2]], np.column_stack([(u0+u1)/2 + q[:, 0] / r * (u1-u0)/2, (v0+v1)/2 + q[:, 1] / r * (v1-v0)/2])]); return Mesh(P, np.tile(Z, (n + 1, 1)), uv, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], m, k=k)
def quad(w, h, name, k='decal', nx=1, f=None):  # a flat (or bent by f(x, y) -> z) picture facing +z
    u0, v0, u1, v1 = DEC[name] if isinstance(name, str) else name; x = np.linspace(-w/2, w/2, nx + 1); P = []; UV = []; F = []
    for j, (y, v) in enumerate(((-h/2, v0), (h/2, v1))):
        for i, a in enumerate(x): P.append((a, y, f(a, y) if f else 0)); UV.append((u0 + (u1 - u0) * i / nx, v))
    for i in range(nx): a = i; b = i + nx + 1; F += [(a, a + 1, b), (a + 1, b + 1, b)]
    m = Mesh(P, np.tile(Z, (len(P), 1)), UV, F, 'white', k=k)
    if f: e = 1e-3; m.N = unit(A([[-(f(p[0] + e, p[1]) - f(p[0] - e, p[1])) / (2 * e), 0, 1] for p in P]))
    return m
def sq(w, h, d, e=.22, nu=None, nv=None, m='vinyl', e2=None):  # a cushion: a box with all its edges blown up
    nu = nu or pick(30, 14, 8); nv = nv or pick(18, 8, 5); e2 = e2 or e; g = lambda c, p: np.sign(c) * np.abs(c) ** p; f = lambda u, v: np.stack([w/2 * g(np.cos((v - .5) * pi), e2) * g(np.cos(u * 2 * pi), e), h/2 * g(np.sin((v - .5) * pi), e2), d/2 * g(np.cos((v - .5) * pi), e2) * g(np.sin(u * 2 * pi), e)], 1)
    o = surface(f, nu, nv, m); fn = np.cross(o.P[o.F[:, 1]] - o.P[o.F[:, 0]], o.P[o.F[:, 2]] - o.P[o.F[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-9; o.F = o.F[ok]; fn = fn[ok]; n = np.zeros_like(o.P); [np.add.at(n, o.F[:, i], fn) for i in range(3)]
    key = np.round(o.P * 2000).astype(int); uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); s = np.zeros((len(uq), 3)); np.add.at(s, inv, n); o.N = unit(s[inv])
    if np.sum(o.N * o.P) < 0: o.N = -o.N; o.F = o.F[:, ::-1]
    return o

# ------------------------------------------------------------------ wheels: axis along x, outside towards +x
def walls(m):  # the rubber of a side wall lies flat on it (u, v are places, not ways round): cutting the mesh down afterwards cannot smear it
    if Cfg.lod == 2: return [m]
    side = np.abs(m.N[m.F].mean(1)[:, 0]) > .55; out = []
    for q in (side, ~side):
        k, i = np.unique(m.F[q], return_inverse=True); out.append(Mesh(m.P[k], m.N[k], m.P[k][:, [1, 2]] if q is side else m.UV[k], i.reshape(-1, 3), 'tyre', m.C[k]))
    return out
def tyre(R=.375, w=.235, rim=.206, tread='at', lug=.010, n=44, bulge=1.05, text=None):
    h = w / 2; s = R - rim; b = bulge; prof = [(rim - .002, -h * .78), (rim + s * .05, -h * .90), (rim + s * .22, -h * b), (rim + s * .48, -h * b * 1.03), (rim + s * .72, -h * b), (rim + s * .86, -h * .93), (R - lug * 1.15, -h * .82), (R - lug, -h * .5), (R - lug * .9, 0)]; prof = prof + [(r, -q) for r, q in prof[-2::-1]]
    if Cfg.lod == 0: prof = [tuple(p) for p in catmull(prof, 2)]
    if Cfg.lod == 2: prof = prof[::3] if prof[-1] == prof[::3][-1] else prof[::3] + [prof[-1]]
    ms = walls(lathe(prof, 'tyre', pick(56, 24, 12), 'x', 70)); blocks = []
    if Cfg.lod == 0: ms += [lathe([(rim + s * a - .0035, x * (h * b * k - .0012)), (rim + s * a - .0014, x * (h * b * k + .0014)), (rim + s * a + .0014, x * (h * b * k + .0014)), (rim + s * a + .0035, x * (h * b * k - .0012))][::x], 'tyre', 56, 'x', 60) for x in (1, -1) for a, k in ((.17, .995), (.36, 1.018), (.66, 1.012))]   # rings on the wall: the guard of the rim and two more
    def block(a, x, la, lx, skew=0, top=0., dip=0.):  # one tread block standing on the carcass
        r0 = R - lug * 1.3 - dip; r1 = R - top; q = []; k = .82
        for r, kk in ((r0, 1.), (r1, k)):
            for sa, sx in ((-1, -1), (1, -1), (1, 1), (-1, 1)): aa = a + (sa * la / 2 * kk + skew * sx * lx / 2) / R; q.append((x + sx * lx / 2 * (kk + (1 - kk) * .4), r * math.cos(aa), r * math.sin(aa)))
        q = A(q); F = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]; P = []; N = []; T = []; c = q.mean(0)
        for f in F[:5]:
            o = len(P); v = q[list(f)]; nn = unit(np.cross(v[1] - v[0], v[2] - v[0])); fl = nn @ (v.mean(0) - c) < 0; nn = -nn if fl else nn; P += list(v); N += [nn] * 4; T += [(o, o + 2, o + 1), (o, o + 3, o + 2)] if fl else [(o, o + 1, o + 2), (o, o + 2, o + 3)]
        return Mesh(P, N, A(P)[:, [0, 2]], T, 'tyre')
    if tread == 'at' and Cfg.lod == 0:
        p = 2 * pi / n; L = 2 * pi * R / n
        for i in range(n): blocks += [block(i * p, -h * .68, L * .70, w * .19, .18), block(i * p + p * .5, -h * .33, L * .74, w * .135, -.35), block(i * p, 0, L * .78, w * .12, .3), block(i * p + p * .5, h * .33, L * .74, w * .135, -.35), block(i * p, h * .68, L * .70, w * .19, .18)]
    if tread == 'street' and Cfg.lod == 0:
        p = 2 * pi / n; L = 2 * pi * R / n
        for i in range(n): blocks += [block(i * p, -h * .66, L * .86, w * .24, .1), block(i * p, -h * .24, L * .9, w * .15, .3), block(i * p, h * .24, L * .9, w * .15, .3), block(i * p, h * .66, L * .86, w * .24, .1)]
    if tread == 'ag' and Cfg.lod < 2:
        for i in range(n):
            for sg in (-1, 1): blocks.append(block((i + (.5 if sg > 0 else 0)) * 2 * pi / n, sg * h * .46, .045, h * .98, -sg * .9, dip=lug * .15))
    if tread == 'rib' and Cfg.lod == 0: ms += [lathe([(R - lug * 1.2, x - w * .07), (R, x - w * .055), (R, x + w * .055), (R - lug * 1.2, x + w * .07)], 'tyre', 48, 'x', 30) for x in (-h * .6, 0, h * .6)]
    if text and Cfg.lod == 0:
        u0, v0, u1, v1 = DEC[text]; r0, r1 = rim + s * .42, rim + s * .60; k = 40
        for off in (0., pi):
            t = np.linspace(0, 1.9, k + 1) + off; P = np.concatenate([np.column_stack([np.full(k + 1, h * b * 1.03 + .0012), r * np.cos(t), r * np.sin(t)]) for r in (r0, r1)]); uv = np.concatenate([np.column_stack([np.linspace(u1, u0, k + 1), np.full(k + 1, v)]) for v in (v0, v1)]); F = []
            for i in range(k): F += [(i, i + k + 1, i + 1), (i + 1, i + k + 1, i + k + 2)]
            m = Mesh(P, np.tile(X, (len(P), 1)), uv, F, 'white', k='decal'); fn = np.cross(m.P[m.F[0][1]] - m.P[m.F[0][0]], m.P[m.F[0][2]] - m.P[m.F[0][0]]); m.F = m.F if fn[0] > 0 else m.F[:, ::-1]; ms.append(m)
    return ms + blocks
def barrel(out, m, t=.0035, seg=None):  # the well of a rim: the sheet seen from the hub's side, with its rolled lip
    ins = [(r - t, x) for r, x in out]; ins[0] = (out[0][0] - .0015, out[0][1] + .0015); ins[1] = (out[1][0] - .0052, out[1][1]); b = lathe(ins, m, seg or pick(56, 24, 10), 'x', 40); c = b.P * [0, 1, 1]
    if np.sum(b.N * c) > 0: b.flip()
    if Cfg.lod: return b
    return join([b, lathe([(out[0][0], out[0][1]), (out[0][0] + .0014, out[0][1] - .003), (out[1][0], out[1][1])], m, 56, 'x', 60)])
def steel_rim(R=.206, w=.19, holes=8, lugs=8, m='rim', cap='chrome', dish=.045):
    h = w / 2; out = [(R + .012, h + .002), (R + .013, h - .006), (R + .002, h - .010), (R - .008, h - .030), (R - .012, h - .060), (R - .030, h - .075), (R - .034, -h * .3), (R - .012, -h * .5), (R - .004, -h + .012), (R + .012, -h)]; ms = [lathe(out, m, pick(56, 24, 10), 'x', 40)] if Cfg.lod == 2 else [barrel(out, m)]
    f = lambda r: np.interp(r, [0, .058, .075, .10, .135, R - .040, R - .028], [dish + .020, dish + .020, dish + .010, dish - .008, dish + .012, dish - .004, dish - .016])
    def on(q): r = np.hypot(q[:, 0], q[:, 1]); e = 1e-3; d = (f(r + e) - f(r - e)) / (2 * e); k = np.where(r > 1e-6, d / np.maximum(r, 1e-6), 0); return np.column_stack([q, f(r)]), unit(np.column_stack([-q[:, 0] * k, -q[:, 1] * k, np.ones(len(q))]))
    H = [circle(.0165 if holes > 5 else .03, pick(12, 6, 4), .148 * math.cos(a), .148 * math.sin(a)) for a in np.arange(holes) * 2 * pi / holes] if Cfg.lod < 2 else []; R2 = basis((0, 0, -1), (1, 0, 0))
    kr = R / .206; sc = lambda q: q.scale(1, kr, kr); R0 = R; R = .206; ms.append(sc(panel(circle(R - .017, pick(56, 24, 10)), on, m, H, step=pick(.03, .08, .3), r=.002, deep=.008).turn(R2)))
    if Cfg.lod < 2:
        for a in np.arange(lugs) * 2 * pi / lugs + .2: ms.append(sc(lathe([(0, dish + .036), (.007, dish + .036), (.0105, dish + .031), (.0105, dish + .012)], 'zinc', 6, 'x', 25).move(0, .0825 * math.cos(a), .0825 * math.sin(a))))
    ms.append(sc(lathe([(0, dish + .062), (.030, dish + .060), (.045, dish + .050), (.052, dish + .030), (.056, dish + .012)], cap, pick(28, 14, 8), 'x', 50))); R = R0; ms.append(tube([(h - .012, R * .92, 0), (h + .018, R * .90, 0)], .004, 'seal', 6)); return ms
def brake(r=.15, m='cast'): return [lathe([(0, -.02), (.06, -.02), (.065, -.045), (r, -.05), (r, -.075), (.05, -.08), (0, -.08)], m, pick(28, 12, 6), 'x', 30)] if Cfg.lod < 2 else []

# ------------------------------------------------------------------ inside
def seat(x, y, z, w=.52, mats=('vinyl', 'cloth'), arm=False, lean=14, base=.20, back=.62, head=True):  # y: top of the cushion, z: hip line
    v, c = mats; ms = []; cu = sq(w, .17, .54, .30, m=v).warp(lambda P: P + np.column_stack([np.zeros(len(P)), np.where(P[:, 1] > 0, -.020 * np.cos(np.clip(P[:, 0] / w * 2, -1, 1) * 1.2) * (P[:, 1] / .085) + .012 * np.clip(-P[:, 2] / .27, 0, 1), 0), np.zeros(len(P))])); ms.append(at(cu, (x, y - .075, z - .09), rot('x', 5)))
    ins = surface(lambda a, b: np.stack([(a - .5) * w * .70, .034 * ((1 - np.abs(2 * a - 1) ** 7) * (1 - np.abs(2 * b - 1) ** 7)).clip(0) ** .45 - .020 + .0035 * np.abs(np.sin(b * .42 * pi / .07)) - .012 * np.cos((2 * a - 1) * 1.2), (b - .5) * .42], 1), pick(22, 9, 4), pick(40, 11, 4), c, (0, 1, 0)); ms.append(at(ins, (x, y + .006, z - .10), rot('x', 5)))
    R = rot('x', lean); by = y - .02; bz = z + .20; b = sq(w * .98, back, .15, .28, m=v).warp(lambda P: P + np.column_stack([-P[:, 0] * .16 * np.clip(P[:, 1] / back + .5, 0, 1) ** 2, np.zeros(len(P)), np.where(P[:, 2] < 0, .022 * np.cos(np.clip(P[:, 0] / w * 2, -1, 1) * 1.3), 0)])); ms.append(at(b.move(0, back / 2, 0), (x, by, bz), R))
    bi = sq(w * .62, back * .78, .05, .34, m=c).warp(lambda P: P + np.column_stack([np.zeros((len(P), 2)), np.where(P[:, 2] < 0, -.004 * np.abs(np.sin(P[:, 1] * pi / .075)), 0)])); ms.append(at(bi.move(0, back * .48, -.050), (x, by, bz), R)); head and ms.append(at(sq(w * .56, .16, .10, .4, m=v).move(0, back + .11, .005), (x, by, bz), R))
    if Cfg.lod < 2 and head: ms += [at(tube([(q, back - .02, 0), (q, back + .06, .004)], .006, 'chrome', 8), (x, by, bz), R) for q in (-.07, .07)]
    if Cfg.lod < 2: ms.append(box(w * .82, base * .8, .42, 'plastic', .015, (x, y - .16 - base * .4, z - .06)))
    if arm: ms.append(at(sq(.065, .06, .34, .35, m=v), (x + arm * (w / 2 + .03), y + .19, z + .02)))
    return ms
def steering_wheel(R=.195, spokes=2, m='plastic', pad='dash', thick=.0140, dish=.045):  # local: +z towards the driver, +y up; turns about z
    ms = [tube([(R * math.cos(a), R * math.sin(a), 0) for a in np.arange(pick(64, 24, 12)) * 2 * pi / pick(64, 24, 12)], thick, m, pick(14, 8, 4), closed=True)]
    if Cfg.lod == 0:
        t = np.arange(260) * 2 * pi / 260; rr = R - thick * .9; ms[0].warp(lambda P: P * [1, 1, 1] - unit(P * [1, 1, 0]) * (.0016 * (np.cos(np.arctan2(P[:, 1], P[:, 0]) * 60) > .2) * (np.hypot(P[:, 0], P[:, 1]) < R - .004))[:, None])
    ang = {2: (182, -2), 3: (180, 0, -90), 4: (160, 20, 215, -35)}[spokes]
    for a in ang: c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); ms.append(sweep(bezier((c * .035, s * .035, -dish), (c * R * .55, s * R * .55, -dish * .9), (c * (R - .004), s * (R - .004), -.002)), rrect(.034, .011, .005), m, up=(0, 0, 1), scale=lambda t: 1.25 - .45 * t))
    if spokes == 2 and Cfg.lod < 2:  # the horn pad of an old van: a broad cushion across both spokes, a welt round it, three ribs, a blank badge
        ms.append(sq(.215, .096, .040, .22, m='softdash', nu=pick(36, 12), nv=pick(14, 6)).warp(lambda P: P + np.column_stack([np.zeros((len(P), 2)), np.where(P[:, 2] > 0, .006 * (1 - (P[:, 0] / .108) ** 2) - .003 * np.exp(-((np.maximum(np.abs(P[:, 0]) - .078, np.abs(P[:, 1]) - .026)) / .0035) ** 2), 0)])).move(0, -.004, -dish + .020))
        if Cfg.lod == 0: ms += [at(sq(.125, .0035, .004, .3, m=m), (0, -.004 + y, -dish + .0455)) for y in (-.022, -.0135, .0135, .022)] + [at(lathe([(0, .0030), (.013, .0026), (.0155, .0012), (.0160, 0)], 'trim', 28), (0, -.004, -dish + .0455))]
    elif pad == 'softdash': ms += [sq(.175, .125, .046, .62, m=pad, nu=pick(32, 12), nv=pick(14, 6)).move(0, -.006, -dish + .020), at(lathe([(0, .0022), (.0185, .0018), (.0195, 0)], 'trim', pick(28, 10)), (0, -.004, -dish + .0425))]  # a round cushion with the bag under it, a blank badge
    else: ms.append(sq(.155, .085, .042, .35, m=pad, nu=28, nv=12).move(0, -.004, -dish + .020))
    ms.append(lathe([(.030, -.12), (.034, -.03), (.028, -.01)], m, 20)); return ms
def gauge(car, node, p, R, r, pic, needle=None, a0=225, a1=-45, bezel='plastic', depth=.012, parent=None):
    car.add(node, at(disc(r, pic), p, R)); 
    if Cfg.lod == 0: car.add(node, at(lathe([(r * 1.10, .002), (r * 1.06, depth), (r * 1.0, depth * .92), (r * .985, .0005)], bezel, 40), p, R)); 
    if needle and Cfg.lod == 0:
        car.node(needle, p, parent or node, R=R); n = [plate([(-r * .16, -r * .022), (r * .80, -r * .008), (r * .80, r * .008), (-r * .16, r * .022)], .0016, 'orange', .0003).move(0, 0, .004), lathe([(0, .0085), (r * .085, .008), (r * .10, .003)], 'knob', 16)]; car.add(needle, *[at(m, p, R) for m in n])
def knob(p, n, r=.011, h=.018, m='knob'): return at(lathe([(0, h), (r * .82, h), (r * .95, h * .85), (r, h * .3), (r * 1.15, 0)], m, pick(18, 8, 5)), p, frame(n, (0, 1, 0) if abs(unit(A(n, float))[1]) < .9 else (0, 0, 1)))
def cup(p, h=.105): return at(join([lathe([(0, .002), (.026, .002), (.028, 0), (.0345, h), (.0355, h + .001), (.033, h)], 'paper', 28, 'y'), lathe([(.0365, h - .004), (.0368, h + .004), (.034, h + .008), (.030, h + .012), (0, h + .012)], 'plastic', 28, 'y'), lathe([(.0315, h * .28), (.0352, h * .30), (.0372, h * .74), (.0335, h * .76)], 'board', 28, 'y')]), p)
def thermos(p, R=None): return at(join([lathe([(0, 0), (.040, 0), (.044, .004), (.044, .016), (.0425, .020), (.0425, .20), (.040, .215), (.030, .235), (.030, .240)], 'green', 28, 'y'), lathe([(.0445, .0), (.045, .012), (.0445, .024)], 'steel', 28, 'y'), lathe([(.040, .228), (.042, .234), (.040, .298), (.037, .303), (0, .303)], 'steel', 28, 'y'), sweep(bezier((.042, .19, 0), (.082, .19, 0), (.082, .06, 0), (.042, .06, 0)), rrect(.018, .006, .002), 'plastic', up=(0, 0, 1))]), p, R)
def spiral(a, b, r=.008, turns=26, sag=.12, wire=.0022, m='seal'):  # a curly microphone cord
    n = pick(turns * 9, 30, 6); t = np.linspace(0, 1, n); a, b = A(a, float), A(b, float); c = a + (b - a) * t[:, None] - Y * (sag * 4 * t * (1 - t))[:, None]; T = unit(np.gradient(c, axis=0)); u = unit(np.cross(T, X + .01)); v = np.cross(T, u); w = t * turns * 2 * pi; return sweep(c + u * (np.cos(w) * r)[:, None] + v * (np.sin(w) * r)[:, None], circle(wire, 5), m, angle=70) if Cfg.lod == 0 else None
def crank(p, n, a=0, L=.085): R = frame(n) @ rot('z', a); return at(join([lathe([(0, .014), (.016, .014), (.020, .008), (.020, 0)], 'plastic', 18), sweep([(0, 0, .010), (L * .5, 0, .016), (L, 0, .020)], rrect(.014, .008, .003), 'plastic', up=(0, 0, 1)), lathe([(0, .050), (.010, .049), (.0115, .040), (.009, .020)], 'knob', 14).move(L, 0, 0)]), p, R)
def visor(w=.40, h=.15): return [at(sq(w, h, .022, .2, m='liner', e2=.35), (0, -h / 2 + .01, 0)), tube([(-w * .46, 0, 0), (w * .50, 0, 0), (w * .54, .012, 0)], .0045, 'chrome', 8)]

# ------------------------------------------------------------------ outside
def sealed_beam(w=.198, h=.142, r=.016):  # a rectangular headlamp unit, facing +z; origin at the middle of the lens
    ms = {'reflector': [], 'lens_head': [], 'car': [], 'bulb': []}; f = lambda q: .012 - .9 * (q[:, 0] ** 2 / w + q[:, 1] ** 2 / h) * .12
    def on(q): e = 1e-3; z = f(q); dx = (f(q + [e, 0]) - f(q - [e, 0])) / (2 * e); dy = (f(q + [0, e]) - f(q - [0, e])) / (2 * e); return np.column_stack([q, z]), unit(np.column_stack([-dx, -dy, np.ones(len(q))]))
    ms['lens_head'].append(panel(rrect(w, h, r), on, 'lens', step=pick(.02, .08, .3), deep=.010, edge=False))
    if Cfg.lod < 2: g = (lambda u, v: np.stack([np.cos(u * 2 * pi) * v * w * .48, np.sin(u * 2 * pi) * v * h * .48, -.055 + .05 * v ** 2], 1)) if r > w * .4 else (lambda u, v: np.stack([(u - .5) * w * .94, (v - .5) * h * .94, -.055 + .05 * ((2 * u - 1) ** 2 + (2 * v - 1) ** 2) / 2.3], 1)); ms['reflector'].append(surface(g, pick(12, 5, 3) * (2 if r > w * .4 else 1), pick(10, 5, 3), 'chrome', (0, 0, 1))); ms['bulb'].append(sq(.020, .020, .034, .8, 10, 8, 'lens').move(0, 0, -.034)); 
    ms['car'].append(plate(rrect(w + .034, h + .034, min(r + .008 if r < .03 else r + .016, (min(w, h) + .033) / 2)), .014, 'chrome', .004, holes=[rrect(w + .002, h + .002, r)]).move(0, 0, -.004)); ms['car'].append(plate(rrect(w + .01, h + .01, .02), .004, 'dark', 0).move(0, 0, -.062))
    return ms
def put(car, node, d, p, R=None):
    for k, L in d.items(): car.add(node, *[at(m, p, R) for m in L if m is not None], k=k)
def lamp(outline, on, colour, deep=.03, bezel='trim', step=None): return {colour: [panel(outline, on, 'lens', step=step or pick(.03, .1, .4), r=.004, deep=deep, edge=False)]}
def door_pull(p, n, up=(0, 1, 0), m='chrome'): R = frame(n, up); return [at(plate(rrect(.17, .052, .012), .010, m, .003), p, R), at(sweep(bezier((-.068, 0, .008), (-.060, 0, .034), (.030, 0, .034), (.044, 0, .010)), rrect(.026, .008, .003), m, up=(0, 0, 1)), p, R), at(lathe([(0, .016), (.011, .015), (.013, .008)], m, 16).move(.068, 0, 0), p, R)]
def wiper(L=.42, blade=.46): return [lathe([(0, .030), (.012, .028), (.016, .012), (.018, 0)], 'trim', 16), sweep([(0, 0, .018), (L * .30, 0, .022), (L, 0, .010)], rrect(.016, .007, .002), 'trim', up=(0, 0, 1), scale=lambda t: 1.2 - .55 * t), at(sweep([(-blade / 2, 0, .010), (-blade * .25, 0, .016), (0, 0, .018), (blade * .25, 0, .016), (blade / 2, 0, .010)], rrect(.010, .008, .002), 'trim', up=(0, 0, 1)), (L, 0, -.006), rot('z', 9)), at(sweep([(-blade / 2, 0, 0), (blade / 2, 0, 0)], [(-.0035, .006), (.0035, .006), (.001, -.008), (-.001, -.008)], 'seal', up=(0, 0, 1)), (L, 0, .0), rot('z', 9))]   # along +x, z off the glass
def leaf_axle(car, z, track=.80, y=.375, diff=True, springs=True, drop=0):
    if Cfg.lod == 2: return car.add('body', tube([(-track, y, z), (track, y, z)], .05, 'under', 6))
    car.add('body', tube([(-track + .06, y, z), (track - .06, y, z)], .042, 'under', pick(14, 8, 6)))
    if diff: car.add('body', at(sq(.30, .27, .26, .7, m='under'), (0, y, z)), at(lathe([(.02, .20), (.045, .16), (.07, .06), (.11, 0)], 'under', 16), (0, y + .01, z - .30), rot('y', 0)))
    if springs:
        for s in (-1, 1): car.add('body', *[sweep(bezier((s * .53, y + .13 + i * .012, z - .66 + i * .09), (s * .53, y - .03 + i * .012, z), (s * .53, y + .13 + i * .012, z + .66 - i * .09)), rrect(.062, .009, .002), 'under', up=(0, 1, 0)) for i in range(pick(4, 1, 1))], tube([(s * .47, y - .02, z + .06), (s * .42, y + .34, z + .16)], .026, 'under', 10))
def frame_rails(car, z0, z1, y=.42, x=.44, h=.13): car.add('body', *[box(.065, h, z1 - z0, 'under', .008, (s * x, y, (z0 + z1) / 2)) for s in (-1, 1)], *[box(2 * x, h * .7, .07, 'under', .006, (0, y, z0 + (z1 - z0) * k)) for k in (.03, .3, .55, .8, .97)])
def exhaust(car, pts, r=.028, muffler=None, tip=True): car.add('body', tube(catmull(pts, pick(6, 3, 1)), r, 'cast', pick(12, 6, 4)), *( [at(sq(.26, .16, .52, .45, m='cast'), muffler)] if muffler else []))
def underside(car, on, outline, y): car.add('body', panel(outline, on, 'under', step=.3, edge=False, deep=0))
