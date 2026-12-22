# The van: a late-80s American full-size panel van, lived in. Front +Y, origin on the ground between the axles.
# python van.py shape        quick look, no bake
# python van.py              bake three atlases and export
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
import carkit
from carkit import *
s = reset(); rnd = random.Random(5); lampmats()
TOP = smooth_curve([(-2.72, 2.005), (-2.0, 2.035), (-.6, 2.045), (.45, 2.03), (.74, 1.995), (.86, 1.93), (1.02, 1.785), (1.24, 1.565), (1.44, 1.372), (1.52, 1.318), (1.62, 1.296), (1.95, 1.232), (2.22, 1.166), (2.33, 1.125), (2.37, 1.09)])
WID = smooth_curve([(.36, .925), (.46, .955), (.60, .985), (.80, 1.0), (1.04, 1.004), (1.22, .990), (1.45, .935), (1.70, .865), (1.84, .822), (2.05, .75)])
PLAN = smooth_curve([(-2.72, .985), (-2.2, 1), (.9, 1), (1.6, .985), (2.1, .955), (2.37, .925)])
Y0, Y1 = -2.70, 2.36
YS = [Y0 + v for v in (0, .003, .010, .022, .040, .060, .080)] + [Y0 + .13 + i * .10 for i in range(32)] + [.66 + i * .035 for i in range(29)] + [1.70 + i * .08 for i in range(7)] + [Y1 - v for v in (.092, .065, .042, .022, .010, .003, 0)]
setup(TOP=TOP, WID=WID, PLAN=PLAN, Y0=Y0, Y1=Y1, YS=YS); ref = carkit.ref

# ---------- cut the shell ----------
EX = []; ex = EX.append; IN = []; inn = IN.append; KT = []; kt = KT.append
body = shell(mat='paint'); body.name = 'body'
inner = shell(.036, [-2.664 + v for v in (0, .004, .015, .035)] + [-2.55 + i * .15 for i in range(22)] + [.75 + i * .04 for i in range(17)] + [1.42], .615, 'inner', 'inwall')
for sx in (-1, 1): # wheel arches
    for y in (AX, -AX): cut(body, prism([(y + .475 * math.cos(R(a)), WZ + .02 + .475 * math.sin(R(a)) * (1 if a <= 180 else .8)) for a in range(0, 360, 6)], .42, 'X', (sx * .83, 0, 0), None, 0))
cut(body, inner)
WS = roundpoly([(-.795, 1.385), (.795, 1.385), (.690, 1.905), (-.690, 1.905)], [.05, .05, .09, .09]); cut(body, prism(WS, .9, 'Y', (0, 1.12, 0), 'seal', 0))
FDW = roundpoly([(.155, 1.205), (1.235, 1.205), (1.235, 1.40), (.835, 1.800), (.155, 1.800)], [.05, .04, .05, .10, .06])
for sx in (-1, 1): cut(body, prism(FDW, .5, 'X', (sx * .95, 0, 0), 'seal', 0))
DR = [(.10, .455), (1.03, .455), (1.105, .66), (1.225, .80), (1.310, .92), (1.310, 1.415), (.875, 1.862), (.10, 1.862)]; DR = roundpoly(DR, [.05, .05, .12, .14, .10, .06, .12, .09])
for sx in (-1, 1): groove(body, DR, side, sx)
SD = roundpoly([(-1.105, .455), (.055, .455), (.055, 1.862), (-1.105, 1.862)], .07); groove(body, SD, side, 1); groove(body, [(-2.52, 1.128), (-1.105, 1.128)], side, 1, .020, .016, False)      # slider and its rail
groove(body, roundpoly([(-2.33, .80), (-2.13, .80), (-2.13, .97), (-2.33, .97)], .02), side, -1, .004)                                                                                              # fuel door
HD = [(-.86, 1.555), (.86, 1.555)]; hd = resample([(-.875, 2.30), (-.905, 1.95), (-.915, 1.57), (0, 1.60), (.915, 1.57), (.905, 1.95), (.875, 2.30)], .05, False); groove(body, hd, lambda x, y: topd(x, y), closed=False)
for y in (-1.95, -1.32, -.69, -.06): # roof ribs, pressed in
    for q in (0,): groove(body, [(-.62, y), (.62, y)], lambda x, y: topd(x, y), 1, .05, .006, False, .08)
cut(body, box((1.86, .13, .405), (0, 2.345, .915), 'trim', 0)); cut(body, prism(rrect(.052, .30, .02, cy=.965), .1, 'Y', (.915, Y0 + .02, 0), 'trim', 0)); cut(body, prism(rrect(.052, .30, .02, cy=.965), .1, 'Y', (-.915, Y0 + .02, 0), 'trim', 0))
# twin rear doors come out of the shell as their own parts
doors = []
for sx in (-1, 1):
    vol = raw_box((.80 - .005, .145, 1.40), (sx * .4005, Y0 - .0325, 1.165)); d = body.copy(); d.data = body.data.copy(); link(d); cut(d, vol, 'INTERSECT', True); 
    win = prism(roundpoly([(sx * .105, 1.265), (sx * .690, 1.265), (sx * .655, 1.745), (sx * .105, 1.745)], .055), .3, 'Y', (0, Y0, 0), 'seal', 0); cut(d, win); d.name = 'doorR' if sx > 0 else 'doorL'; doors.append(d); bpy.data.objects.remove(vol)
cut(body, raw_box((1.605, .20, 1.410), (0, Y0 + .01, 1.165)))
print('shell cut', len(body.data.polygons), flush=True)

# split the shell into outside (exterior atlas) and inside (interior atlas)
bin_ = split_inner(body); shell_uv(body); fix_normals(body)
bin_['density'] = 1; uv(bin_, 50); smooth_angle(bin_, 32); inn(bin_)
dl = []
for d, sx in zip(doors, (-1, 1)):
    di = split_inner(d); shell_uv(d); fix_normals(d); P = [d]; hx = sx * .80
    if di: uv(di, 50); smooth_angle(di, 32)
    I = [di] if di else []
    # inside of the door: a pressed frame, a ply panel, latch gear
    I.append(prism([(sx * .035, .52), (sx * .755, .52), (sx * .755, 1.19), (sx * .035, 1.19)], .010, 'Y', (0, Y0 + .043, 0), 'ply', .002, 1)); I.append(box((.70, .022, .035), (sx * .395, Y0 + .052, 1.215), 'inwall', .006)); I.append(box((.026, .024, 1.36), (sx * .028, Y0 + .046, 1.165), 'inwall', .005)); I.append(box((.030, .024, 1.36), (sx * .772, Y0 + .046, 1.165), 'inwall', .005))
    for z in (.56, 1.15):
        for x in (.09, .40, .70): I.append(bolt((sx * x, Y0 + .0495, z), 'Y', .0065, .003, 'steel', 'sock'))
    P.append(onsurf(roundpoly([(sx * .105, 1.265), (sx * .690, 1.265), (sx * .655, 1.745), (sx * .105, 1.745)], .055), lambda x, z: frontal(x, z, -1), 1, .0085, 'seal'))
    for z in (.70, 1.62): P.append(cyl(.012, .085, (sx * .802, Y0 - .012, z), 'Z', 'trim', .002, 18)); P.append(box((.075, .010, .060), (sx * .755, Y0 - .004, z), 'paint', .003))
    if sx > 0: P += [box((.045, .012, .13), (.075, Y0 - .005, 1.10), 'trim', .004), box((.026, .030, .105), (.075, Y0 - .022, 1.10), 'chrome', .008, 3), cyl(.009, .006, (.075, Y0 - .012, 1.175), 'Y', 'steel', .001, 16)]
    else: # plate
        P += [prism(rrect(.305, .155, .012), .003, 'Y', (-.40, Y0 - .012, 1.09), 'plate', .0006, 1, density=2), text('NEW HAMPSHIRE', .021, (-.40, Y0 - .0142, 1.146), (90, 0, 0), 'plateink', density=2), text('304  ZQT', .072, (-.40, Y0 - .0142, 1.088), (90, 0, 0), 'plateink', density=2), text('LIVE FREE OR DIE', .018, (-.40, Y0 - .0142, 1.030), (90, 0, 0), 'plateink', density=2), box((.32, .010, .17), (-.40, Y0 - .004, 1.09), 'trim', .004)]
        for x in (-.52, -.28): P.append(bolt((x, Y0 - .015, 1.148), 'Y', .005, .003, 'steel', 'sock'))
    g = mesh('g', [(sx * .10, Y0 + .016, 1.25), (sx * .70, Y0 + .016, 1.25), (sx * .70, Y0 + .016, 1.76), (sx * .10, Y0 + .016, 1.76)], [(0, 1, 2, 3)]); g.modifiers.new('s', 'SOLIDIFY').thickness = .004; apply_mods(g); finish(g, 0); solid(g, MATS['glass_tint'])
    dl.append((d.name, hx, P, I, g))

# ---------- outside: lips, trim, glass ----------
for sx in (-1, 1):
    for y0 in (AX, -AX):
        P = []; Nn = []
        for a in range(-14, 195, 6):
            q = side(y0 + .478 * math.cos(R(a)), max(.405, WZ + .02 + .478 * math.sin(R(a))), sx)
            if q[0]: P.append(q[0]); Nn.append(q[1])
        ex(strip(P, Nn, .020, -.012, .006, 'paint', False, .004))
        ex(lathe([(.468, 0), (.490, 0), (.490, .36), (0, .36), (0, .352), (.470, .352), (.470, .004)], (sx * .965, y0, WZ + .02), 'X', 'under', 30, rot=(0, 0, 180 if sx > 0 else 0), density=.35, sweep=190, start=85))
    ex(onsurf(FDW, side, sx, .0085, 'seal'))
    # drip rail
    y = [-2.60 + i * .08 for i in range(41)] + [.68, .76, .84]; q = [side(k, 1.872 if k < .6 else 1.872 - max(0, k - .6) * .1, sx) for k in y]; q = [h for h in q if h[0]]; ex(strip([a for a, b in q], [V((sx * .8, 0, .25)).normalized() for a, b in q], .013, -.012, .014, 'paint', False, .004))
    # handles, mirrors, marker lights
    h = side(.24, 1.105, sx)[0]; ex(box((.010, .155, .052), (h.x, .235, 1.10), 'trim', .008, 3)); ex(box((.022, .128, .024), (h.x + sx * .012, .235, 1.108), 'chrome', .008, 3)); ex(cyl(.011, .010, (h.x + sx * .004, .33, 1.10), 'X', 'chrome', .002, 20))
    b = side(1.12, 1.235, sx)[0]; mx_ = b.x + sx * .155; ex(tube([(b.x - sx * .004, 1.13, 1.16), (b.x + sx * .08, 1.10, 1.17), (mx_, 1.075, 1.215)], .0085, 'trim', 12)); ex(tube([(b.x - sx * .03, 1.05, 1.44), (b.x + sx * .06, 1.06, 1.455), (mx_, 1.075, 1.445)], .0085, 'trim', 12)); ex(box((.195, .062, .285), (mx_, 1.082, 1.33), 'trim', .022, 4))
    for z in (1.155,): ex(prism(rrect(.05, .07, .01, cx=1.13, cy=z), .010, 'X', (b.x - sx * .002, 0, 0), 'trim', .003))
    mg = mesh('m', [(mx_ - .083, 1.050, 1.25), (mx_ + .083, 1.050, 1.25), (mx_ + .083, 1.050, 1.455), (mx_ - .083, 1.050, 1.455)], [(0, 1, 2, 3)]); finish(mg, 0); mg.data.flip_normals() if mg.data.polygons[0].normal.y > 0 else None; solid(mg, MATS['mirror']); ex(mg); ex(box((.176, .006, .216), (mx_, 1.0535, 1.3525), 'chrome', .002))
    for y0, m in ((2.13, 'amber'), (-2.55, 'taillamp')): q = side(y0, .74 if y0 > 0 else .72, sx); ex(box((.012, .100, .042), (q[0].x, y0, .73), 'trim', .004)); ex(solid(box((.014, .086, .030), (q[0].x + sx * .003, y0, .73), 'trim', .004, 3), MATS[m]))
    ex(box((.05, 1.12 if sx else 1, .03), (sx * .955, -.52, .405), 'under', .008, density=.5))
q = [side(-2.52 + i * .10, 1.128, 1) for i in range(15)]; ex(strip([a for a, b in q], [b for a, b in q], .030, -.001, .0035, 'chrome', False, .001)); ex(strip([a for a, b in q], [b for a, b in q], .012, .002, .0045, 'trim', False, .001)); ex(box((.05, .06, .04), (side(-1.02, 1.128, 1)[0].x + .012, -1.05, 1.128), 'trim', .01, 3)); h = side(-.98, 1.0, 1)[0]
h = side(-.08, 1.105, 1)[0]; ex(box((.010, .155, .052), (h.x, -.085, 1.10), 'trim', .008, 3)); ex(box((.022, .128, .024), (h.x + .012, -.085, 1.108), 'chrome', .008, 3)); ex(cyl(.011, .010, (h.x + .004, -.18, 1.10), 'X', 'chrome', .002, 20))
ex(cyl(.013, .006, (side(-2.17, .885, -1)[0].x - .002, -2.17, .885), 'X', 'chrome', .002, 18))
ex(onsurf(WS, frontal, 1, .011, 'seal', lift=.002))
EX += cowl()
# glass: thin slices of the body surface under each window
gl = [pane(roundpoly([(-.81, 1.37), (.81, 1.37), (.70, 1.92), (-.70, 1.92)], .06), 'Y', (0, 1.12, 0), .9, 'glass')]
FG = [(q[0] + (q[0] - .7) * .012, q[1] + (q[1] - 1.5) * .025) for q in FDW]
for sx in (-1, 1): gl.append(pane(FG, 'X', (sx * .95, 0, 0), .5, 'glass'))
glass = join(gl, 'glass')

EX += face()
# tail: step bumper, lamps
ex(bumper(-2.745, .515, .15, 'chrome', .22, .08, .955, -1)); ex(box((1.72, .17, .012), (0, -2.765, .597), 'steel', .003)); [ex(box((1.50, .006, .004), (0, -2.70 - i * .022, .605), 'trim', .001, 1, density=.6)) for i in range(6)]
for sx in (-1, 1):
    q = rrect(.066, .325, .016, cx=sx * .915, cy=.965); ex(prism(q, .022, 'Y', (0, Y0 + .004, 0), 'chrome', .004, 2))
    for z, h, m in ((1.045, .135, 'taillamp'), (.945, .055, 'reverse'), (.860, .100, 'taillamp')): ex(solid(prism(rrect(.050, h, .009, cx=sx * .915, cy=z), .018, 'Y', (0, Y0 - .010, 0), 'trim', .004, 3), MATS[m]))
    ex(prism([(-2.055, .455), (-2.045, .455), (-2.050, .17), (-2.060, .17)], .28, 'X', (sx * .82, 0, 0), 'seal', .003, density=.5))
ex(tube([(.55, -1.0, .33), (.60, -1.9, .33), (.66, -2.3, .36), (.72, -2.74, .37)], .027, 'rusty', 16, .6))

# ---------- roof: rack, vent, load ----------
rz = lambda x, y: topd(x, y)[0].z
for sx in (-1, 1):
    x = sx * .70; ex(tube([(x, -2.35, 2.115), (x, -2.30, 2.135), (x, -1.2, 2.145), (x, -.05, 2.145), (x, .15, 2.13), (x, .20, 2.10)], .013, 'trim', 12))
    for y in (-2.2, -1.35, -.5, .05): ex(box((.03, .05, 2.13 - rz(x, y)), (x, y, (2.13 + rz(x, y)) / 2), 'trim', .005)); ex(box((.055, .075, .010), (x, y, rz(x, y) + .004), 'trim', .003))
for y in (-2.25, -1.75, -1.25, -.75, -.25, .10): ex(cyl(.0105, 1.40, (0, y, 2.142), 'X', 'trim', .001, 12))
ex(cyl(.17, .05, (-.05, -.98 + .49, 2.055), 'Z', 'trim', .012, 40)); ex(lathe([(0, .05), (.12, .046), (.19, .030), (.205, .010), (.205, 0), (.19, .002), (0, .004)], (-.05, -.49, 2.088), 'Z', 'steel', 44, angle=30)) if False else None
v0 = V((.28, -.50, rz(.28, -.50))); ex(box((.40, .40, .030), v0 + V((0, 0, .012)), 'steel', .006)); ex(prism([(-.17, 0), (.17, 0), (.17, .055), (.13, .085), (-.13, .085), (-.17, .055)], .34, 'X', v0 + V((0, 0, .025)), 'inwall', .012, 3))
ex(box((.30, .30, .035), (-.32, .28 - .02, rz(-.32, .28) + .030), 'plate', .014, 4)); ex(tube([(-.45, .24, 2.06), (-.60, .10, 2.05), (-.66, -.3, 2.05)], .005, 'cable', 8)); ex(tube([(-.66, .14, 2.10), (-.665, .13, 2.6), (-.68, .08, 3.15)], lambda t: .005 - .0032 * t, 'trim', 8, res=6)); ex(cyl(.017, .09, (-.66, .14, 2.13), 'Z', 'trim', .004, 18)) # flat antenna and whip
# rolled tarp, planks, lashings
tp = []
for i in range(34):
    t = i / 33; y = -2.28 + 1.62 * t; r = .105 + .012 * math.sin(i * 1.3) + .009 * math.sin(i * 2.9 + 1); r *= .72 + .28 * min(1, 7 * min(t, 1 - t)); r *= .80 if i in (7, 8, 17, 18, 26, 27) else 1
    tp.append([V((-.42 + r * 1.2 * math.cos(a) + .008 * math.sin(3 * a + i), y, 2.150 + r * .80 + r * .82 * math.sin(a) + .006 * math.sin(5 * a + i * .8))) for a in [2 * math.pi * k / 26 for k in range(26)]])
ex(loft(tp, 'tarp', angle=70))
for i in (7.5, 17.5, 26.5): y = -2.28 + 1.62 * i / 33; ex(tube([V((-.42 + .112 * math.cos(a), y + .004 * math.sin(a * 2), 2.150 + .083 + .080 * math.sin(a))) for a in [2 * math.pi * k / 16 for k in range(16)]], .0065, 'rope', 8, closed=True, res=2))
for i, (x, z, l) in enumerate(((-.06, 2.17, 2.3), (.10, 2.172, 2.1), (.02, 2.208, 2.2))): ex(box((.14, l, .035), (x, -1.12 + i * .04, z), 'plydark', .003, rot=(0, 0, .5 - i * .6)))
for y in (-2.0, -.4): ex(tube([(-.16, y, 2.15), (-.14, y, 2.21), (.02, y, 2.232), (.17, y, 2.21), (.18, y, 2.15)], .006, 'rope', 8))

# ---------- chassis ----------
for sx in (-1, 1): ex(box((.075, 4.4, .13), (sx * .43, -.15, .47), 'under', .006, density=.3)); ex(box((.05, .9, .03), (sx * .50, -AX, .335), 'under', .004, density=.3)); ex(cyl(.03, .28, (sx * .40, -AX - .10, .40), 'Z', 'under', .004, 14, rot=(15, 0, 0), density=.4)); ex(tube([(sx * .20, AX, .30), (sx * .50, AX, .36), (sx * .72, AX, .36)], .028, 'under', 10, .3))
ex(cyl(.045, 1.40, (0, -AX, WZ), 'X', 'under', .004, 20, density=.3)); ex(lathe([(0, -.13), (.09, -.10), (.14, -.02), (.14, .02), (.09, .10), (0, .13)], (.05, -AX, WZ), 'Y', 'under', 24, density=.4)); ex(cyl(.035, 2.6, (.05, -.25, .42), 'Y', 'under', .004, 14, density=.3)); ex(box((.62, .8, .22), (0, 1.55, .43), 'under', .05, density=.3)); ex(box((1.86, 4.55, .012), (0, -.35, .545), 'under', .002, density=.25)); ex(box((.5, .9, .20), (-.62, -.55, .41), 'under', .03, density=.35))

c_, SW, wc, wn = cab(); IN += c_

# ---------- cargo bay: floor, linings, bench, gun wall, shelves ----------
FZ = .632
inn(box((1.24, 2.60, .016), (0, -1.36, FZ - .008), 'plydark', .002)); [inn(box((.27, 1.02, .016), (sx * .755, y, FZ - .008), 'plydark', .002, density=.7)) for sx in (-1, 1) for y in (-.57,)]; [inn(box((.27, .52, .016), (sx * .755, -2.40, FZ - .008), 'plydark', .002)) for sx in (-1, 1)]
inn(box((1.60, .05, .006), (0, -2.645, FZ + .002), 'alu', .002))
for sx in (-1, 1): inn(prism([(-AX - .52, .615), (-AX + .52, .615), (-AX + .50, .86), (-AX + .40, .925), (-AX - .40, .925), (-AX - .50, .86)], .34, 'X', (sx * .78, 0, 0), 'inwall', .03, 4)) # wheel boxes
for y in (-2.45, -1.92, -1.30, -.68, -.10): # pressed roof bows and wall ribs
    P = [V((x, y, z)) for x, z in half(y, .050, .615) if z > 1.02]; P = P + [V((-p.x, p.y, p.z)) for p in P[::-1][1:]]; P = P[::2]; c_ = V((0, y, 1.2)); inn(strip(P, [(c_ - p).normalized() * 1 for p in P], .070, -.010, .012, 'inwall', False, .005))
inn(box((1.10, 2.35, .006), (0, -1.33, 1.972), 'inwall', .002, density=.7))
# left: ply bench with drawers, pegboard above
bx = -.70; BZ_ = 1.02
inn(box((.46, 2.48, .022), (bx + .01, -1.36, BZ_), 'ply', .0025, density=1.4)); inn(box((.018, 2.46, .10), (bx + .215, -1.36, BZ_ - .062), 'ply', .002))
for y in (-2.585, -1.80, -.95, -.14): inn(box((.42, .020, BZ_ - FZ - .01), (bx, y, (BZ_ + FZ) / 2 - .008), 'ply', .002))
for y, w in ((-2.19, .74), (-1.375, .80), (-.545, .76)):
    for k, (z, h) in enumerate(((.865, .115), (.735, .125))):
        inn(box((.018, w, h), (bx + .222, y, z), 'plydark' if (k + int(y * 10)) % 2 else 'ply', .003, density=1.2)); inn(prism(rrect(.10, .026, .012, cx=y, cy=z + .02), .008, 'X', (bx + .229, 0, 0), 'black', .001))
        inn(box((.003, .075, .030), (bx + .2325, y, z - .028), 'paper', .0005, 1, density=2))
PGX = -.888; tilt = 11
pg = box((.007, 2.42, .66), (0, 0, 0), 'peg', .001, 1, density=1.6); inn(place(pg, (PGX + .035, -1.36, 1.405), (0, 11, 0)))
for z, dx in ((1.070, -.052), (1.735, .078)): inn(box((.022, 2.44, .038), (PGX + .035 + dx, -1.36, z), 'ply', .003))
for y in (-2.56, -1.36, -.16): inn(box((.024, .036, .66), (PGX + .040, y, 1.405), 'ply', .003, rot=(0, 11, 0)))
# rear slide-out tray with cut foam: the loadout lies here
TZ = .985; TY = -2.33; inn(box((1.02, .66, .020), (.16, TY, TZ - .055), 'ply', .003, density=1.6)); [inn(box((1.02, .016, .075), (.16, TY + q * .322, TZ - .028), 'ply', .003, density=1.6)) for q in (-1, 1)]; [inn(box((.016, .66, .075), (.16 + q * .502, TY, TZ - .028), 'ply', .003, density=1.6)) for q in (-1, 1)]
fo = box((.985, .625, .046), (.16, TY, TZ - .022), 'foam', .0, density=1.8)
cuts = [(-.30, -.155, .13, .20), (-.145, -.155, .13, .20), (.01, -.155, .13, .20), (.17, -.155, .13, .20), (.325, -.155, .13, .20), (.45, -.155, .10, .20)]
fo = place(fo); 
for x, y, w, h in cuts: cut(fo, prism(rrect(w, h, .015, cx=.16 + x - .035 + (.0), cy=TY + y + .0), .05, 'Z', (0, 0, TZ + .0), None, 0)) if False else None
finish(fo, .004, 2); inn(fo)
for sx in (-1, 1): inn(box((.020, .60, .035), (.16 + sx * .44, TY, TZ - .085), 'steel', .003)); 
for x in (-.30, .62): inn(box((.045, .045, TZ - .09 - FZ), (x, TY + .27, (TZ - .09 + FZ) / 2), 'ply', .003)); inn(box((.045, .045, TZ - .09 - FZ), (x, TY - .27, (TZ - .09 + FZ) / 2), 'ply', .003))
# right: open shelves over the wheel box, behind the tray
sxr = .735
for z in (1.30, 1.62): inn(box((.30, .95, .018), (sxr + .02 - (z - 1.3) * .14, -1.80 - .02, z), 'ply', .0025, density=1.2)); inn(box((.014, .95, .045), (sxr - .125 - (z - 1.3) * .14, -1.82, z + .02), 'ply', .002))
for y in (-2.27, -1.37):
    inn(box((.034, .034, .92), (.80, y, 1.36), 'ply', .003, rot=(0, -9, 0)))
    for z in (1.30, 1.62): inn(prism([(.80, z - .010), (.62, z - .010), (.62, z - .022), (.76, z - .11), (.80, z - .11)], .016, 'Y', (0, y, 0), 'steel', .002))
# bulkhead behind the seats: ply with a pass-through, map pinned on cork, LED bars
inn(prism([(-.90, FZ), (-.24, FZ), (-.24, 1.80), (-.74, 1.90), (-.84, 1.75), (-.915, 1.35)], .018, 'Y', (0, -.075, 0), 'ply', .003, density=1.1)); inn(prism([(.36, FZ), (.90, FZ), (.915, 1.25), (.36, 1.25)], .018, 'Y', (0, -.075, 0), 'ply', .003))
inn(box((.60, .012, .60), (-.545, -.092, 1.475), 'cork', .002, density=1.2))
mp = mesh('m', [(x, y, z) for x, y, z in [(-.27 + -.55 * i / 8, -.1000 - .004 * math.sin(i * math.pi / 2) ** 2 - .003 * math.sin(j * math.pi / 2) ** 2, 1.205 + .55 * j / 8) for j in range(9) for i in range(9)]], [(j * 9 + i, j * 9 + i + 1, j * 9 + i + 10, j * 9 + i + 9) for j in range(8) for i in range(8)]); u = mp.data.uv_layers.new(name='uv')
for l in mp.data.loops: c = mp.data.vertices[l.vertex_index].co; u.data[l.index].uv = ((c.x + .82) / .55, (c.z - 1.205) / .55)
if mp.data.polygons[0].normal.y > 0: mp.data.flip_normals()
smooth_angle(mp, 60); solid(mp, MATS['map']); mapo = mp; mapo.name = 'wallmap'
for x, z in ((-.28, 1.745), (-.81, 1.745), (-.28, 1.215), (-.81, 1.215), (-.43, 1.52)): inn(lathe([(0, 0), (.0055, .001), (.004, .007), (.006, .010), (0, .011)], (x, -.104, z), 'Y', 'needle', 12, rot=(180, 0, 0)))
for (x, z, r) in ((-.62, 1.15, 4), (-.35, 1.13, -6)): inn(box((.13, .0015, .09), (x, -.0995, z), 'paper', 0, rot=(0, r, 0), density=1.5))
for x, y0, l in ((-.34, -1.5, 1.5), (.42, -1.5, 1.5)): inn(box((.045, l, .022), (x, y0, 1.956), 'alu', .004)); g = box((.030, l - .04, .010), (x, y0, 1.9425), 'trim', .003); inn(solid(g, MATS['ledstrip']))
inn(tube([(-.34, -.76, 1.955), (-.30, -.5, 1.958), (-.20, -.20, 1.95), (-.10, -.09, 1.90), (-.06, -.09, 1.2), (-.05, -.09, .75)], .004, 'cable', 8)); inn(box((.14, .05, .20), (.55, -.115, .95), 'olivebox', .008)); [inn(cyl(.006, .01, (.51 + i * .025, -.145, 1.0), 'Y', 'needle' if i == 0 else 'trim', .001, 12)) for i in range(4)]
# small things built here: drill battery, thermos, coiled rope, cable loops, rags, boxes of shells, tape
inn(lathe([(0, 0), (.042, 0), (.044, .003), (.044, .22), (.036, .235), (.034, .275), (.030, .28), (0, .28)], (-.72, -.30, BZ_ + .011), 'Z', 'olivebox', 32)); 
co = []
for k in range(7): co += [V((.165 * math.cos(a) + .008 * math.sin(k * 5 + a * 3), .165 * math.sin(a), .010 + k * .013 + .005 * math.sin(a * 2 + k))) for a in [2 * math.pi * i / 20 for i in range(20)]]
o = tube(co, .0085, 'rope', 7, res=1); inn(place(o, (-.755, -.70, BZ_ + .012), (0, 0, 0)))
for k in range(4): o = tube([V((.075 * math.cos(a), .012 * k + .004 * math.sin(3 * a), .10 * math.sin(a) * (1 + .1 * k))) for a in [2 * math.pi * i / 14 for i in range(14)]], .005, 'cable' if k % 2 else 'orange', 7, closed=True, res=2); inn(place(o, (PGX + .075, -.22 - k * .02, 1.60), (0, 11, 90)))
for i, (x, y, z, r) in enumerate(((.75, -2.18, 1.31, 5), (.74, -2.02, 1.31, -9), (.745, -2.10, 1.365, 14))): inn(box((.13, .15, .055), (x, y, z + .027), 'red' if i != 1 else 'olivebox', .002, rot=(0, 0, r), density=1.3))
for (y, z) in ((-2.40, 1.62), (-1.90, 1.62), (-1.42, 1.62), (-.95, 1.62)): pass
print('built', flush=True)

# ---------- scanned props (Poly Haven, CC0), baked into one atlas with everything else inside ----------
def prop(name, loc, rot=(0, 0, 0), keep=None, scale=1, tris=6000, base='z', density=1.3, copies=(), rot2=None):
    ms = import_glb(SCR + 'dl/%s/%s.gltf' % (name, name), keep); lo, hi = bounds(ms); c = V(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); tot = sum(len(p.vertices) - 2 for m in ms for p in m.data.polygons); out = []
    for m in ms:
        m.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-c))
        if tot > tris * 1.15: d = m.modifiers.new('d', 'DECIMATE'); d.ratio = tris / tot; apply_mods(m)
        adopt(m); m['density'] = density
        for l, r in copies: kt(dup(m, l, r))
        kt(place(m, loc, rot) if not rot2 else place(place(m, (0, 0, 0), rot), loc, rot2))
on_ = lambda *k: (lambda n: any(q in n for q in k)); no_ = lambda *k: (lambda n: not any(q in n for q in k))
prop('wooden_military_crate', (.62, -.62, FZ), (0, 0, 90), tris=5500, density=1.1)
prop('old_military_crate', (.64, -.60, FZ + .467), (0, 0, 93), on_('crate_a', '_lid_a', '_latch_a', '_loop_a'), tris=5000, density=1.1)
prop('ammo_box', (-.70, -2.42, BZ_ + .011), (0, 0, 82), tris=2600, density=1.6, copies=(((-.71, -2.29, BZ_ + .011), (0, 0, 95)), ((.40, -.45, FZ), (0, 0, 20)), ((.74, -1.62, 1.31), (0, 0, 88)), ((.74, -1.50, 1.31), (0, 0, 96))))
prop('metal_toolbox', (-.70, -1.55, BZ_ + .011), (0, 0, 78), no_('tray'), tris=5000, density=1.3)
prop('vintage_radio_transceiver', (-.70, -1.98, BZ_ + .011), (0, 0, 84), lambda n: n in ('vintage_radio_transceiver', 'vintage_radio_transceiver_dial'), .80, 8500, density=1.7)
prop('metal_jerrycan_green', (.25, -.32, FZ), (0, 0, 100), tris=3500, density=1.0, copies=(((.45, -2.10, 2.155), (0, 0, 92)), ((.46, -1.90, 2.155), (0, 0, 88))))
prop('medical_box', (.58, -1.80, 1.632), (0, 0, 92), tris=2600, scale=.62, density=1.4)
prop('classic_laptop', (-.68, -1.16, BZ_ + .011), (0, 0, 84), lambda n: n in ('classic_laptop', 'classic_laptop_screen'), .85, 7500, density=1.5)
prop('vintage_flashlight', (-.60, -1.75, BZ_ + .011), (0, 0, 30), tris=2500)
prop('binder_notebook', (-.62, -.98, BZ_ + .011), (0, 0, 60), lambda n: n == 'binder_notebook_closed', tris=2500, density=1.5)
prop('spray_paint_bottles', (.66, -1.98, 1.632), (0, 0, 60), tris=2600)
prop('lubricant_spray', (-.80, -1.76, BZ_ + .011), (0, 0, 200), tris=1600)
prop('long_life_food', (.66, -2.16, 1.632), (0, 0, 90), no_('milk'), tris=2600)
prop('garden_gloves_01', (-.60, -1.32, BZ_ + .011), (0, 0, 40), tris=3000, copies=())
PG = lambda z: PGX + .046 + (z - 1.405) * .195 # face of the pegboard at height z
def hang(name, y, z, rot, tris=1800, keep=None, scale=1): prop(name, (PG(z) + .014, y, z), (rot[0], 0, rot[2]), keep, scale, tris, density=1.4, rot2=(0, 11, 0))
hang('hatchet', -.30, 1.36, (0, 11, 180)); hang('machete', -.40, 1.12, (0, 11, 180), 1500); hang('cross_pein_hammer', -.50, 1.36, (0, 11, 90)); hang('bolt_cutters_01', -.62, 1.10, (0, 11, 90), 2600, None, .72); hang('adjustable_wrench', -.29, 1.13, (0, 11, 90)); hang('combination_wrench', -.505, 1.12, (90, 0, 90)) ; hang('crowbar_01', -.74, 1.14, (0, 11, 180)); hang('pliers', -.50, 1.23, (0, 11, 90), 1500)
for y, z in ((-.30, 1.62), (-.40, 1.72), (-.50, 1.65), (-.62, 1.66), (-.74, 1.67)): inn(tube([(PG(z) - .005, y, z), (PG(z) + .035, y, z - .002), (PG(z) + .043, y, z + .018)], .0025, 'steel', 7, res=3))
# gun-wall hooks: pairs of padded pegs for four long guns
WALL = dict(bolt=(1.655, -1.62), m4=(1.500, -1.95), smart=(1.500, -1.28), at20=(1.195, -1.62))
for k, ys in ((1.600, (-2.02, -1.22)), (1.440, (-2.18, -1.78, -1.48, -1.10)), (1.165, (-2.25, -1.30, -.95))):
    for y in ys: x = PG(k); inn(tube([(x - .004, y, k), (x + .075, y, k - .004), (x + .088, y, k + .022)], .0055, 'rubber', 10, res=3)); inn(box((.006, .045, .06), (x + .001, y, k), 'steel', .002))

# ---------- assemble ----------
EXO = join(EX + [body], 'body_out') if True else None
objs_ex = [EXO]; objs_in = []; objs_kt = []
dn = []
for name, hx, P, I, g in dl:
    a = join(P, name); b = join(I, name + '_in'); gg = g; gg.name = name + '_glass'
    e = empty(name + '_hinge', (hx, Y0 + .006, 0))
    for o in (a, b, gg): o.data.transform(Matrix.Translation(-V((hx, Y0 + .006, 0)))); o.location = e.location
    objs_ex.append(a); objs_in.append(b); dn.append((e, [a, b, gg]))
INO = join(IN, 'body_in'); objs_in.append(INO); KTO = join(KT, 'decor'); objs_kt.append(KTO)
sw = join(SW, 'steering'); q = wn.to_track_quat('Z', 'Y'); 
objs_in.append(sw)
bpy.data.objects.remove(ref)
tri = lambda os_: sum(len(p.vertices) - 2 for o in os_ for p in o.data.polygons); print('TRIS out', tri(objs_ex), 'in', tri(objs_in), 'decor', tri(objs_kt), flush=True)
def finish_nodes():
    sw.location = wc; sw.rotation_mode = 'QUATERNION'; sw.rotation_quaternion = q; bpy.context.view_layer.update()
    for e, os_ in dn:
        for o in os_: o.location = (0, 0, 0); o.parent = e
VIEWS = dict(front=((.75, 1.15, .28), (0, .2, 1.05), 7.6, 50), side=((-1, .12, .12), (0, -.1, 1.05), 8.5, 50), rear=((-.55, -1, .30), (0, -.5, 1.05), 7.2, 45), face=((.35, 1, .12), (0, 2.2, .9), 2.6, 45), arm=((.03, -1, .22), (-.05, -1.7, 1.22), 2.35, 26), drive=((0, -1, .03), (-.46, .9, 1.46), .50, 18))
def look(names, tag, spp=16, open_=True):
    for i, (e, os_) in enumerate(dn): e.rotation_euler = (0, 0, R((-1 if i else 1) * (112 if open_ else 0)) * -1)
    for k in names:
        d, t, dist, lens = VIEWS[k]; shot(SCR + 'shots/van_%s%s.png' % (tag, k), d, t, dist, lens, (1280, 720), spp)
bpy.ops.wm.save_as_mainfile(filepath=SCR + 'out/van_geo.blend')
want = [a[2:] for a in sys.argv if a.startswith('v=')]; want = want[0].split(',') if want else list(VIEWS)
if 'shape' in sys.argv: finish_nodes(); look(want, 's_', 10); sys.exit()
low = 'low' in sys.argv; res = 512 if low else 2048
for o in objs_ex + objs_in + objs_kt: # every object needs both uv sets for the shared kit nodes
    if not o.data.uv_layers.get('uv'): o.data.uv_layers.new(name='uv')
for objs, nm in ((objs_ex, 'vehicle_van_out'), (objs_in, 'vehicle_van_in'), (objs_kt, 'vehicle_van_kit')): t = time.time(); packall(objs); print('packed', nm, round(time.time() - t), flush=True); bake(objs, nm, res, spp=(20, 3, 3, 6) if not low else (6, 1, 1, 2), edge=.0045, cav=.05, far=.40)
for o in objs_kt:
    if o.data.uv_layers.get('src'): o.data.uv_layers.remove(o.data.uv_layers['src'])
finish_nodes()
export(SCR + 'out/van_raw.glb', 90, 'PNG' if 0 else 'JPEG')
bpy.ops.wm.save_as_mainfile(filepath=SCR + 'out/van.blend')
look(want, 'b_', 20)
