# A small flat trailer behind the pickup or the tractor: angle steel, plank floor, low sides, one axle.
from cars import *
R0, TX, AZ = .33, .80, .08
def angle(a, b, w=.05, t=.005, up=(0, 1, 0), m='paint', out=1): return sweep([a, b], [(0, 0), (w * out, 0), (w * out, t), (t * out, t), (t * out, w), (0, w)], m, up=up)
def build(lod=0):
    Cfg.lod = lod; LO = lod < 2; H = lod == 0; car = Car(); car.node('body'); B = lambda *m, k=None: car.add('body', *m, k=k); P1 = 'paint'; X0, Z0, Z1, YF, YT = .665, -1.20, 1.26, .600, .945
    rail = lambda a, b, w, h, m=P1: B(box(*[max(abs(b[i] - a[i]), (w if i != 1 else h)) if abs(b[i] - a[i]) > 1e-6 else (h if i == 1 else w) for i in range(3)], m, .004, tuple((A(a) + A(b)) / 2)))
    rail((-X0, .555, Z0), (-X0, .555, Z1), .045, .07); rail((X0, .555, Z0), (X0, .555, Z1), .045, .07); [rail((-X0, .545, z), (X0, .545, z), .045, .05) for z in ((Z0 + .02, -.70, -.20, .30, .80, Z1 - .02) if LO else (Z0 + .02, Z1 - .02))]
    # planks, each a little different
    rng = np.random.RandomState(4); n = 8 if LO else 1; w = 2 * X0 / n
    for i in range(n): x = -X0 + w * (i + .5); m = box(w - .006 * LO, .036, Z1 - Z0 - .02, 'newplank' if i in (2, 5) else 'bareplank', .003, (x, YF - .004 + rng.uniform(-.003, .003), (Z0 + Z1) / 2 + rng.uniform(-.006, .006))); m.UV = m.UV + rng.uniform(0, 3, 2); B(m); H and B(*[lathe([(0, .004), (.008, .003), (.010, 0)], 'steel', 10, 'y').move(x + d, YF + .012, z) for z in (Z0 + .04, -.70, -.20, .30, .80, Z1 - .04) for d in (-.045, .045)])
    # sides: posts, top rail, two boards or mesh
    for s in (-1, 1):
        for z in ((Z0 + .02, -.40, .42, Z1 - .02) if LO else (Z0 + .02, Z1 - .02)): rail((s * (X0 + .005), .56, z), (s * (X0 + .005), YT, z), .04, 0)
        rail((s * (X0 + .005), YT, Z0), (s * (X0 + .005), YT, Z1), .045, .045)
        for y in ((.685, .815) if LO else (.75,)): m = box(.022, .115 if LO else .26, Z1 - Z0 - .05, 'newplank' if s > 0 and y > .8 else 'bareplank', .003, (s * (X0 - .028), y, (Z0 + Z1) / 2)); m.UV = m.UV + rng.uniform(0, 3, 2); B(m)
        if H: B(*bolts_([(s * (X0 - .040), y, z) for z in (Z0 + .03, -.40, .42, Z1 - .03) for y in (.685, .815)], (-s, 0, 0)))
        fz = np.radians(np.linspace(12, 168, pick(26, 12, 6))); a = surface(lambda u, v, s=s: (lambda t: np.stack([s * (.685 + .235 * v + .008 * (v > .93)), R0 + np.sin(t) * (.405 - .030 * np.clip((v - .9) / .1, 0, 1)), AZ - np.cos(t) * (.405 - .030 * np.clip((v - .9) / .1, 0, 1))], 1))(np.radians(12 + 156 * u)), pick(28, 12, 6), pick(14, 6, 3), P1, (0, 1, 0)); b = a.copy(); b.P = b.P - b.N * .003; B(a, b.flip()); LO and B(tube([(s * .66, .56, AZ - .30), (s * .80, .60, AZ - .28)], .010, P1, 6), tube([(s * .66, .56, AZ + .30), (s * .80, .60, AZ + .28)], .010, P1, 6))
    rail((-X0, YT, Z0 + .02), (X0, YT, Z0 + .02), .045, .045); [B(box(2 * X0 - .05, .115 if LO else .26, .022, 'bareplank', .003, (0, y, Z0 + .055))) for y in ((.685, .815) if LO else (.75,))]
    # the gate at the back: hinged at the floor
    car.node('tailgate', (0, .575, Z1 + .022)); G = lambda *m: car.add('tailgate', *m); zg = Z1 + .024; G(box(2 * X0 + .04, .040, .034, P1, .004, (0, .600, zg)), box(2 * X0 + .04, .040, .034, P1, .004, (0, .930, zg)), *[box(.040, .36, .034, P1, .004, (x, .765, zg)) for x in ((-X0, -.23, .23, X0) if LO else (-X0, X0))]); G(*[box(2 * X0 - .02, .115 if LO else .26, .020, 'bareplank', .003, (0, y, zg - .014)) for y in ((.695, .825) if LO else (.76,))]); LO and G(*[tube([(s * X0, .90, zg + .024), (s * (X0 + .045), .90, zg + .024)], .008, 'steel', 8) for s in (-1, 1)], *[tube([(x - .05, .578, zg), (x + .05, .578, zg)], .013, 'steel', 10) for x in (-.5, .5)])
    if H:  # weld beads where posts meet rails, the ends of the boards, a rolled tarpaulin tied to the front
        bead = lambda p, d: B(tube([(p[0] + d[0] * t + .0012 * math.sin(i * 2.4), p[1] + d[1] * t, p[2] + d[2] * t) for i, t in enumerate(np.linspace(-.5, .5, 9))], .0042, 'cast', 5))
        for s in (-1, 1):
            for z in (Z0 + .02, -.40, .42, Z1 - .02): bead((s * (X0 + .025), .593, z), (0, 0, .040)); bead((s * (X0 + .025), .919, z), (0, 0, .040)); bead((s * (X0 + .010), .593, z + .021), (.030, 0, 0))
        B(at(sq(1.12, .125, .135, .75, 26, 12, 'green'), (0, .690, Z0 + .145)), *[tube([(x + .0675 * 0, .690 + .070 * math.cos(t), Z0 + .145 + .073 * math.sin(t)) for t in np.arange(16) * pi / 8], .005, 'canvas', 5, closed=True) for x in (-.38, .02, .40)])
    # tongue: two arms to the coupler, jack, chains, wire
    for s in (-1, 1): B(sweep([(s * .50, .505, -.90), (s * .045, .470, -2.08)], rrect(.045, .07, .004), P1, up=(0, 1, 0)))
    B(box(.075, .07, .30, P1, .006, (0, .475, -2.02)), loft([[(x, y, z) for x, y in rounded([(-w, .435, .01), (w, .435, .01), (w * .8, t, .02), (-w * .8, t, .02)], seg=pick(4, 2, 1))] for z, w, t in ((-1.98, .045, .53), (-2.14, .045, .535), (-2.20, .042, .530), (-2.27, .036, .512), (-2.305, .022, .49))], 'zinc', 40))
    if LO:
        B(at(sq(.022, .025, .13, .4, 10, 8, m='zinc'), (0, .555, -2.10), rot('x', 12)), tube([(0, .20, -1.96) if 0 else (.10, .04, -2.05), (.10, .72, -2.05)], .026, 'zinc', pick(16, 8)), lathe([(0, 0), (.085, 0), (.085, .008), (.028, .014), (.028, .05)], 'zinc', pick(24, 12), 'y').move(.10, .012, -2.05), tube([(.10, .72, -2.05), (.10, .735, -2.05), (.10, .735, -1.95)], .008, 'zinc', 8), at(sq(.024, .055, .024, .6, 10, 8, m='seal'), (.10, .765, -1.95)), box(.10, .05, .06, 'zinc', .006, (.05, .48, -2.05)))
        for s in (-1, 1):
            pts = bezier((s * .03, .44, -1.98), (s * .10, .30, -2.05), (s * .09, .28, -2.20), (s * .05, .43, -2.28), n=pick(26, 9)); 
            if H: B(*[at(tube([(.009 * math.cos(t), 0, .0145 * math.sin(t)) for t in np.arange(10) * 2 * pi / 10], .0026, 'zinc', 5, closed=True), pts[i], frame(unit(pts[i + 1] - pts[i])) @ rot('z', 90 * (i % 2)) @ rot('x', 0)) for i in range(len(pts) - 1)])
            else: B(tube(pts, .006, 'zinc', 4))
        B(tube(bezier((.0, .51, -1.90), (.06, .60, -2.05), (.03, .60, -2.25), (.02, .50, -2.33)), .006, 'seal', 6))
        # springs, axle
        for s in (-1, 1): B(*[sweep(bezier((s * .60, .44 + i * .008, AZ - .34 + .05 * i), (s * .60, .36 + i * .008, AZ), (s * .60, .44 + i * .008, AZ + .34 - .05 * i)), rrect(.045, .007, .001), 'under', up=(0, 1, 0)) for i in range(pick(4, 1))], *[box(.05, .10, .012, P1, .003, (s * .60, .49, AZ + d)) for d in (-.35, .35)], *[tube([(s * .60 + e, .32, AZ + d), (s * .60 + e, .43, AZ + d)], .006, 'steel', 6) for e in (-.028, .028) for d in (-.03, .03)])
    B(box(1.46, .045, .045, 'under', .004, (0, R0 + .03, AZ))); B(*[tube([(s * .70, R0, AZ), (s * .80, R0, AZ)], .022, 'cast', pick(12, 8, 5)) for s in (-1, 1)])
    # lamps, plate, reflectors
    for i, s in enumerate((-1, 1)): n = 'tail' + 'LR'[i]; car.node(n); p = (s * .755, .57, Z1 + .02); car.add(n, at(plate(rrect(.115, .075, .010), .030, 'lens', .006), p), k='lens_red'); car.add('body', box(.125, .085, .03, 'trim', .006, (p[0], p[1], p[2] - .012)), box(.10, .035, .06, P1, .003, (s * .71, .55, Z1 - .02))); LO and car.add('body', at(plate(rrect(.055, .035, .006), .008, 'lens', .003), (s * .925, .60, -.28), rot('y', s * 90)), k='lens_amber')
    LO and number_plate(car, 'body', 'plate_farm', -.42, .47, Z1 + .03, 1); LO and B(box(.32, .02, .02, P1, .002, (-.42, .54, Z1 + .02)))
    if H:  # what is left lying in it
        B(at(box(1.10, .018, .60, 'board', .002), (-.05, .636, -.72), rot('y', 5) @ rot('z', 1.4)), at(box(.09, .04, 1.9, 'wood', .003), (.46, .640, .10), rot('y', -3)), at(sq(.40, .11, .30, .55, m='canvas'), (-.36, .68, .85), rot('y', 25)), *[tube([(.30 + (.10 + .008 * (j % 2)) * math.cos(t), .632 + .012 * j, .86 + (.10 + .008 * (j % 2)) * math.sin(t)) for t in np.arange(22) * 2 * pi / 22], .007, 'orange', 6, closed=True) for j in range(4)])
    return car
def bolts_(P, n, r=.009, m='steel'): return [at(lathe([(0, .007), (r * .85, .007), (r, .005), (r, 0)], m, 6), p, frame(n)) for p in P]
def wheel(lod): Cfg.lod = lod; c = Car(); c.node('wheel'); c.add('wheel', *tyre(R0, .19, .19, 'street', .007, 40, bulge=1.05), *steel_rim(.19, .15, 5, 5, 'white2', 'iron', .035)); return c
SHOTS = dict(front=((-2.7, 1.6, -3.4), (0, .6, -.4), 40), back=((2.4, 1.7, 3.3), (0, .65, .1), 38), side=((-4.4, .9, -.4), (0, .6, -.45), 38), tongue=((-.7, 1.1, -2.9), (0, .5, -1.9), 45))
PAINT = [(.020, .035, .030), (.45, .44, .41), (.05, .05, .05)]
def full(lod=0):
    c = build(lod); w0 = join([m for L in wheel(lod).nodes['wheel']['m'].values() for m in L if m.k != 'decal']); Cfg.lod = lod
    for s in (-1, 1): w = w0.copy(); w = w if s > 0 else w.turn(rot('y', 180)); c.add('w', w.move(s * TX, R0, AZ))
    return c
if __name__ == '__main__': export('trailer', build, wheel, [(s * TX, AZ) for s in (-1, 1)], R0, clear=.3) if 'export' in sys.argv else main('trailer', full, SHOTS, PAINT)
