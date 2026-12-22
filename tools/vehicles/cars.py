# Pieces that several vehicles share, cut to size for each: doors with everything on them, jambs, bumpers, wheel arches, mirrors, engine bays.
from parts import *
off = lambda on, d: (lambda q: (lambda r: (r[0] - r[1] * d, r[1]))(on(q)))
GAP = .0024
def arch_line(z, rw, r, y0, n=None): a = math.degrees(math.asin((y0 - rw) / r)); return arc(z, rw, r, a, 180 - a, n)  # over a wheel, back to front
def flat(on):  # the same surface, but with its inward direction kept level: linings do not fold where the side turns into the roof
    def f(q): P, N = on(q); return P, unit(N * [1, .25, .35])
    return f
def frame_in(o, on, w, m, d0, d1):  # the return flange round an opening
    on = flat(on); o = resample(o, pick(.06, .2, .5)); a, n = on(o); b = on(inset(o, w))[0]; ms = []; inw = unit(b - a); ring_mesh(ms, [(a - n * d0, inw, 0), (a - n * d1, unit(inw + n * .3), 0), (b - n * d1, n, 0), (b - n * (d1 + .03), inw, 0)], o, m); return join(ms)
def liner(car, node, on, z, s, rw, r, y0, xin):  # inside of a wheel arch
    if Cfg.lod == 2: return
    a = A(arch_line(z, rw, r, y0))[:, :2][::pick(1, 2, 3)]; p, n = on(a); q = p.copy(); q[:, 0] = s * xin; k = len(p); nn = unit(np.column_stack([np.zeros(k), rw - p[:, 1], z - p[:, 2]])); F = [f for i in range(k - 1) for f in ((i, i + k, i + 1), (i + 1, i + k, i + k + 1))]; P = np.vstack([p - n * .008, q]); uv = np.vstack([a, a + 1]); wm = np.vstack([q, [[s * xin, rw - .05, z]]])
    car.add(node, Mesh(P, np.vstack([nn, nn]), uv, F, 'under'), Mesh(P, -np.vstack([nn, nn]), uv, A(F)[:, ::-1], 'under'), Mesh(wm, np.tile([s, 0, 0], (k + 1, 1)), wm[:, [2, 1]], [(i, i + 1, k) for i in range(k - 1)], 'under'), Mesh(wm, np.tile([s, 0, 0], (k + 1, 1)), wm[:, [2, 1]], [(i + 1, i, k) for i in range(k - 1)], 'under'))
def lip(car, node, on, line, m='paint', w=.036, h=.010): car.add(node, on_line(A(line)[:, :2], on, half_round(w, h), m, lift=.001, step=pick(.05, .16, .5)))
STRIP = [(-.024, 0), (-.020, .009), (.020, .009), (.024, 0)]
def strip(car, node, on, z0, z1, y, m='trim', prof=STRIP): car.add(node, on_line([(z0, y), (z1, y)], on, prof, m, lift=.0005))
def door(car, name, glass, s, on, outline, window, hz, card, belt, zs, paint='paint', dish=None, lines=(), vent=None, handle=(0, 0), arm=None, crank_at=None, seam=None, frameless=False, lever=None, speaker=None, pocket=None, body='body', pull='chrome', dark=False, cardm='vinyl', lining='inpaint', x=.96, lock=None, parent=None):
    """outline, window, card: (z, y[, r]) polygons. zs = (front, rear) ends of the belt moulding. handle, lever, crank_at, speaker, pocket, arm: (z, y) places."""
    car.node(name, (s * x, 0, hz)); w = rounded(window); o = rounded(outline); car.add(name, panel(o, on, paint, holes=[w], gap=GAP, deep=.030, rust=.75, step=pick(.05, .16, .45), dish=dish, lines=lines)); inn = off(flat(on), .078); gk = 'glass_dark' if dark else 'glass'
    if Cfg.lod == 2: car.add(glass, panel(w, on, 'lens', step=.6, deep=0, edge=False), k=gk); return
    car.add(body, frame_in(ccw(o), on, .05, lining, .010, .070)); car.add(name, panel([tuple(p) for p in inset(ccw(o), .022)], inn, lining, holes=[inset(ccw(w), .012)], deep=0, edge=False).flip(), frame_in(ccw(o), on, .021, lining, .030, .078)); ew = resample(ccw(w), .05); P, N = flat(on)(ew); ms = []; tn = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); t = unit(np.cross(N, tn)); ring_mesh(ms, [(P - N * .006, t, 0), (P - N * .080, t, 0)], ew, 'dash' if dark else lining); car.add(name, *ms, sweep(P - N * .008, [(-.010, -.006), (-.008, .008), (.004, .009), (.008, -.006)], 'seal', closed=True, N=N), on_line([(zs[0], belt), (zs[1], belt)], on, half_round(.020, .008), 'trim' if dark else 'chrome', lift=.001))
    if vent: car.add(name, on_line(vent, on, half_round(.022, .008), 'trim', lift=-.012))
    car.node(glass, (s * x, 0, hz), name, tag='pane'); car.add(glass, panel(inset(ccw(w), -.008), off(on, .026), 'lens', step=.12, deep=.004, edge=False), k=gk)
    cd = ccw(rounded(card)); puff = lambda q: .010 * smooth(0, .035, dist_to(cd, q)); car.add(name, panel(cd, off(flat(on), .083), cardm, dish=lambda q: -puff(q), edge=False, deep=0, step=.045).flip()); inw = lambda z, y, d=.095: (on([(z, y)])[0][0] - on([(z, y)])[1][0] * d, -on([(z, y)])[1][0])
    if arm: p, q = inw(*arm); car.add(name, at(sq(.42, .075, .075, .35, m='dash' if dark else 'vinyl'), p + q * .03, basis((0, 0, 1), q)))
    if speaker: p, q = inw(*speaker); car.add(name, at(lathe([(0, .004), (.062, .004), (.070, .009), (.076, .002)], 'plastic', 28), p, frame(q)), *([at(lathe([(r, .010), (r + .0022, .010), (r + .0022, .005)], 'trim', 24), p, frame(q)) for r in (.012, .024, .036, .048, .058)] if Cfg.lod == 0 else []))
    if pocket: p, q = inw(*pocket, .092); car.add(name, at(sq(.46, .15, .05, .3, m='dash' if dark else 'vinyl'), p + q * .012, basis((0, 0, 1), q)))
    if crank_at: p, q = inw(*crank_at); car.add(name, crank(p, q, 25 if s > 0 else 205))
    if lever: p, q = inw(*lever); car.add(name, at(plate(rrect(.12, .045, .010), .008, 'plastic', .003), p, basis((0, 0, s), q)), at(sweep(bezier((-.03, 0, .008), (.02, 0, .022), (.045, 0, .016)), rrect(.022, .007, .003), 'chrome', up=(0, 0, 1)), p, basis((0, 0, -1), q)))
    if lock: p, q = inw(*lock, .06); car.add(name, lathe([(.0045, 0), (.0045, .02), (.0075, .024), (.0075, .034), (0, .037)], 'knob', 12, 'y').move(*(p + [0, .01, 0])))
    if handle: car.add(name, *door_pull(*[q[0] for q in on([handle])], up=(0, 1, 0), m=pull))
    if not dark:
        for y in (outline[0][1] + .15, belt - .22): P, N = on([(hz - .012, y)]); car.add(body, lathe([(0, -.045), (.009, -.045), (.009, .045), (0, .045)], 'steel', 12, 'y').move(P[0][0] - s * .010, y, hz - .004))
def jamb(car, node, o, on, m='inpaint'): Cfg.lod < 2 and car.add(node, frame_in(ccw(rounded(o)), on, .05, m, .010, .070))
def bumper(car, node, z, sg, y, h=.185, reach=.965, m='chrome', pad=True, brackets=True, wrap=.22, bolts=(-.70, -.28, .28, .70)):
    car.node(node); bend = lambda x: z - sg * (.075 * (np.abs(x) / reach) ** 2.4 + wrap * np.clip(np.abs(x) - reach + .105, 0, 1) ** 1.5); f = lambda u, v: np.column_stack([(2 * u - 1) * reach, y + (v - .5) * h, bend((2 * u - 1) * reach) - sg * .055 * np.abs(2 * v - 1) ** 3.2]); b = surface(f, pick(46, 14, 6), pick(13, 6, 3), m, (0, 0, sg)); i = b.copy().flip(); i.P = i.P - [0, 0, sg * .003]; i.M[:] = MATS['steel']['i']; car.add(node, b, i if Cfg.lod < 2 else None)
    if Cfg.lod == 2: return bend
    if pad: xs = np.linspace(-reach + .10, reach - .10, 40); car.add(node, sweep(np.column_stack([xs, np.full(40, y + .012), bend(xs) + sg * .001]), [(-.026, 0), (-.022, .013), (.022, .013), (.026, 0)], 'trim', N=np.tile([0, 0, sg], (40, 1))))
    car.add(node, *[lathe([(0, .006), (.011, .005), (.013, 0)], 'chrome', 12).turn(basis((sg, 0, 0), (0, 0, sg))).move(x, y - .055, float(bend(A([x]))[0]) - sg * .006) for x in bolts], *([box(.05, .10, .20, 'blacksteel', .006, (x, y, z - sg * .14)) for x in (-.44, .44)] if brackets else [])); return bend
def number_plate(car, node, pic, x, y, z, sg): R = rot('y', 180) if sg < 0 else None; Cfg.lod < 2 and car.add(node, at(plate(rrect(.31, .157, .006), .003, 'blacksteel', .001), (x, y, z), R), at(quad(.305, .152, pic), (x, y, z + sg * .0045), R))
def mirror(car, name, door_name, on, s, c, arms, size=(.175, .275), m='chrome', turn=16, spot=True):  # a mirror on a stalk; c its middle, arms: (z, y) feet on the door
    if Cfg.lod == 2: car.node(name, c, door_name); car.add(name, box(size[0], size[1], .04, m, 0, c)); return
    P = [on([a])[0][0] for a in arms]; c = A(c, float); T = rot('y', -s * turn); car.node(name, tuple(P[0]), door_name); w, h = size
    if len(arms) > 1: car.add(name, tube([P[0], P[0] + [s * .10, .10, 0], c + [0, h * .6, 0], c + [0, -h * .6, 0], P[1] + [s * .08, .05, 0], P[1]], .0065, m, pick(10, 6, 4)))
    else: car.add(name, sweep([P[0], (P[0] + c) / 2 + [0, -.01, 0], c - [s * w * .3, h * .1, 0]], rrect(.05, .028, .010), m, up=(0, 1, 0)))
    car.add(name, at(sq(w, h, .042 if len(arms) > 1 else .09, .16, m=m, e2=.2), c + [0, 0, -.006 if len(arms) > 1 else -.03], T)); gl = h - .015 - (.10 if spot else 0); car.add(name, at(plate(rrect(w - .017, gl, .016), .002, 'lens', 0), c + T @ A([0, .05 if spot else 0, .017]), T), *([at(plate(circle(.048, 24), .004, 'lens', .002), c + T @ A([0, -h / 2 + .055, .017]), T)] if spot else []), k='mirror')
def engine_bay(car, D=(0, 0, 0), wide=1.60, wall=1.23, side=1.10):  # an American V8 of the old kind; worked out for the van
    if Cfg.lod: return
    t = Car(); t.node('body'); b = t.add; h = wide / 2
    b('body', box(1.50, .02, .80, 'under', .004, (0, .52, -1.95)), box(wide + .12, wall - .61, .02, 'inpaint', .004, (0, (wall + .61) / 2, -1.50)), *[box(.02, side - .58, .72, 'inpaint', .004, (s * h, (side + .58) / 2, -1.90)) for s in (-1, 1)], box(.76, .46, .045, 'radiator', .006, (0, .82, -2.24)), *[box(.80, .035, .06, 'blacksteel', .006, (0, y, -2.24)) for y in (.585, 1.055)], tube([(0, 1.05, -2.24), (0, 1.09, -2.23)], .03, 'zinc', 14), at(quad(.12, .05, 'warn'), (0, 1.075, -2.205), rot('x', -80)))
    b('body', at(sq(.46, .34, .62, .22, m='cast'), (0, .74, -1.75)), *[at(sq(.12, .10, .54, .3, m='blacksteel'), (s * .20, .93, -1.74), rot('z', -s * 24)) for s in (-1, 1)], lathe([(0, 0), (.19, 0), (.20, .012), (.20, .075), (.185, .088), (.03, .092), (.03, .10), (0, .10)], 'blacksteel', 36, 'y').move(0, 1.00, -1.72), lathe([(0, .10), (.014, .10), (.016, .118), (0, .122)], 'zinc', 12, 'y').move(0, 1.0, -1.72), box(.18, .19, .26, 'battery', .012, (.58, .84, -2.00)), *[lathe([(0, 0), (.011, 0), (.009, .02), (0, .021)], 'steel', 12, 'y').move(.58, .935, z) for z in (-2.08, -1.92)], tube(bezier((.58, .955, -2.08), (.56, 1.05, -1.96), (.34, .90, -1.80), (.24, .72, -1.70)), .0075, 'red', 8), tube(bezier((.58, .955, -1.92), (.66, 1.02, -1.80), (.74, .80, -1.65), (.78, .72, -1.62)), .0075, 'seal', 8), box(.20, .17, .16, 'white', .02, (-.62, .86, -2.05)), box(.16, .13, .22, 'white', .02, (-.62, .86, -1.72)), at(sq(.24, .13, .16, .3, m='cast'), (-.55, 1.02, -1.55)))
    b('body', *[at(plate(rounded([(-.03, .03), (.03, .03), (.045, .17), (-.035, .17)], .015), .003, 'zinc', .001), (0, .80, -2.12), rot('z', a) @ rot('y', 24)) for a in range(0, 360, 60)], lathe([(0, .05), (.05, .05), (.055, 0)], 'cast', 18).turn(rot('y', 180)).move(0, .80, -2.09), tube(bezier((.22, 1.03, -2.22), (.25, 1.06, -2.10), (.12, .98, -2.05), (.05, .95, -1.98)), .021, 'seal', 12), tube(bezier((-.25, .62, -2.22), (-.30, .60, -2.05), (-.18, .62, -1.98)), .021, 'seal', 12), *[tube(bezier((s * .10, 1.02, -1.62 - k * .085), (s * .24, 1.05, -1.62 - k * .09), (s * .34, .90, -1.60 - k * .10), (s * .27, .76, -1.55 - k * .10)), .0042, 'seal', 6) for s in (-1, 1) for k in range(4)])
    for L in t.nodes['body']['m'].items(): car.add('body', *[m.move(*D) for m in L[1]], k=L[0])
def dished(b, d=.0075, w=.016): b = ccw(b); return lambda q: -d * smooth(-.004, w, np.where(inside(b, q), 1, -1) * dist_to(b, q))
def pressed(b): return (ccw(b), (-.006, .0, .006, .013, .020), True)
def cant(car, on, T_, x, y, z0, z1, m='liner', drop=.045, node='cab'):  # closes the gap between the headliner and the top of the door frames
    if Cfg.lod == 2: return
    zs = np.linspace(z0, z1, pick(16, 6, 2)); a = T_([(x if np.ndim(x) == 0 else x(z), z) for z in zs])[0] - [0, drop - .002, 0]; p, n = flat(on)([(z, y) for z in zs]); b = p - n * .086; c = a * .45 + b * .55 + (a - b)[:, [1, 0, 2]] * [0, 0, 0] + [0, .012, 0]; P = np.concatenate([a, c, b]); k = len(zs); mid = unit(np.cross(b[1] - b[0], a[0] - b[0])); mid = mid if mid[1] < 0 else -mid; F = [f for r in (0, k) for i in range(k - 1) for f in ((r + i, r + i + k, r + i + 1), (r + i + 1, r + i + k, r + i + k + 1))]; F = A(F)
    if np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ mid < 0: F = F[:, ::-1]
    car.add(node, Mesh(P, np.tile(mid, (len(P), 1)), P[:, [2, 0]], F, m))
def apost(car, on, we, door_o, y0, z1, m='dash', node='cab', deep=.104, bulge=.030):  # the trim of a windshield pillar: from the glass, round, to the edge of the door opening
    if Cfg.lod == 2: return
    q = resample(inset(ccw(rounded(door_o)), .064), .02); q = q[(q[:, 1] > y0) & (q[:, 0] < z1) & (q[:, 1] - q[:, 0] > 1.4)]; q = q[np.argsort(q[:, 1] + q[:, 0])]; we = A(we, float); n = pick(18, 7, 2)
    def along(P, k): L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, L[-1], k); return np.column_stack([np.interp(t, L, P[:, i]) for i in range(P.shape[1])])
    keep = we[:, 1] > y0 - .03; a = along(we[keep], n); d, nd = flat(on)(along(q, n)); inn = -nd; w = unit(d - a); D = d + inn * deep; G = lambda f, g: a * (1 - f) + D * f + inn * g
    row = [a - w * .016 + inn * .010, a - w * .012 + inn * .034, a - w * .002 + inn * .066, G(.30, .068 + bulge * .55), G(.55, .050 + bulge * .75), G(.80, .018 + bulge * .62), D + inn * bulge * .22, D + w * .004 - inn * .002, D + w * .004 - inn * .030]; k = len(row); P = np.stack(row, 1); T = np.gradient(P, axis=0); S = np.gradient(P, axis=1); N = unit(np.cross(T.reshape(-1, 3), S.reshape(-1, 3))); cen = np.repeat(inn, k, 0)
    if np.sum(N * cen) < 0: N = -N
    P = P.reshape(-1, 3); F = A([f for i in range(n - 1) for j in range(k - 1) for f in ((i * k + j, i * k + k + j, i * k + j + 1), (i * k + j + 1, i * k + k + j, i * k + k + j + 1))]); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    if np.sum(fn * N[F[:, 0]]) < 0: F = F[:, ::-1]
    U = np.stack(np.meshgrid(np.linspace(0, .55, n), np.linspace(0, .16, k), indexing='ij'), -1).reshape(-1, 2); car.add(node, Mesh(P, N, U, F, m))
def ledge(car, F_, xw, yw, yb, zb, m='dashtop', node='cab', bow=.0):  # the strip between the dash and the foot of the windshield
    if Cfg.lod == 2: return
    xs = np.linspace(-xw, xw, pick(24, 8, 2)); a, n = F_([(x, yw) for x in xs]); a = a - n * .012; b = np.column_stack([xs, np.full(len(xs), yb), zb - bow * np.maximum(0, np.abs(xs) - .55) ** 1.5]); c = a * .55 + b * .45 - [0, .012, 0]; P = np.concatenate([a, c, b]); k = len(xs); F = A([f for r in (0, k) for i in range(k - 1) for f in ((r + i, r + k + i, r + i + 1), (r + i + 1, r + k + i, r + k + i + 1))]); N = np.tile(unit(np.cross(b[k // 2] - a[k // 2], [1., 0, 0]) * 1.), (len(P), 1)); N = N if N[0, 1] > 0 else -N
    if np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ N[0] < 0: F = F[:, ::-1]
    car.add(node, Mesh(P, N, P[:, [0, 2]], F, m))
def header(car, F_, T_, top, xb, zb, drop, m='liner', node='cab'):  # from the upper edge of the windshield back to the headliner. top: (x, y) points of that edge, left to right
    if Cfg.lod == 2: return
    n = pick(24, 8, 2); t = A(top, float); xs = np.linspace(t[0, 0], t[-1, 0], n); a, na = F_([(x, y) for x, y in zip(xs, np.interp(xs, t[:, 0], t[:, 1]))]); b, _ = T_([(x / abs(t[0, 0]) * xb, zb) for x in xs]); a = a - na * .012; b = b - [0, drop, 0]; c = a * .5 + b * .5 - [0, .012, 0]; P = np.concatenate([a, c, b]); F = A([f for r in (0, n) for i in range(n - 1) for f in ((r + i, r + n + i, r + i + 1), (r + i + 1, r + n + i, r + n + i + 1))]); N = np.tile(unit(np.cross(b[n // 2] - a[n // 2], [1., 0, 0])), (len(P), 1)); N = N if N[0, 1] < 0 else -N
    if np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ N[0] < 0: F = F[:, ::-1]
    car.add(node, Mesh(P, N, P[:, [0, 2]], F, m))
def hole_wall(o, on, d0, d1, m='liner'):  # the inside edge of a hole, seen from inside it
    o = resample(ccw(o), pick(.05, .2, .5)); P, N = on(o); t = unit(np.cross(N, unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)))); ms = []; ring_mesh(ms, [(P - N * d0, t, 0), (P - N * d1, t, 0)], o, m); return join(ms + [x.copy().flip() for x in ms])
