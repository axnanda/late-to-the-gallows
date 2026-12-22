# WARDEN's SUV: a big dark body-on-frame wagon of the late 2020s with a sensor pod on the roof. No maker's badge. Front +Y.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
import carkit
from carkit import *
reset(); lampmats(); AX = 1.45; WZ = .395
simple('tint', (.006, .007, .008), .035, 0); simple('drl', (.9, .92, .95), .1, 0, emit=(.9, .93, 1)); simple('beacon', (.6, .25, .02), .15, 0)
def blackpaint(n):
    x, y, z = n.xyz(); up = n.ramp(n.nz(), .3, .9); c = n.mix(n.noise(2, 6, .6), (.0105, .0115, .0125), (.016, .017, .018)); r = n.add(.20, n.mul(n.noise(3, 7, .7), .12)); sc = n.mul(n.scratches(30, .62), .25); c = n.mix(sc, c, (.10, .10, .10))
    bw = n.mul(n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', n.add(y, .42)), 1.45)), .80, .1), n.ramp(z, 1.10, .5)); low = n.add(n.ramp(z, 1.05, .42), n.mul(bw, .5)); dn = n.add(n.mul(n.noise(3.3, 9, .72, off=14), .8), n.mul(n.noise(18, 6, .7, (1, 1, .3)), .5)); ds = n.math('MULTIPLY', n.mul(low, n.ramp(dn, .32, .92)), 1.05, clamp=True); ds = n.mx(ds, n.mul(up, n.mul(n.ramp(n.noise(6, 8, .7, off=17), .40, .8), .38))); ds = n.mx(ds, n.mul(n.ramp(n.ao(.04), .85, .35), .45)); ds = n.math('MAXIMUM', ds, .035)
    c = n.mix(n.mul(ds, .9), c, n.mix(n.noise(120, 4, .7), (.25, .19, .125), (.34, .27, .19))); n.bake(c, n.fmix(ds, r, .93), 0, n.mul(n.noise(420, 2, .5), .05), .0008, bevel=.005)
LIB.update(paint=blackpaint, clad=plastic((.028, .028, .029), .68, .75, 500), decal=flat((.30, .31, .32), .6), gun=metal_coat((.05, .052, .055), wear=(.35, .35, .35), rough=.42, metal=.5, amt=.5, dust=.5))
Y0, Y1 = -2.56, 2.33
setup(Y0=Y0, Y1=Y1, RNOSE=.15, HOOD=(1.05, 1.42), RCOR=(.115, .050), CREASE=(.72, .985), PLAN=smooth_curve([(-2.58, .925), (-2.2, .985), (-1.4, 1), (1.0, 1), (1.7, .985), (2.1, .955), (2.33, .905)]),
    WID=smooth_curve([(.36, .90), (.46, .945), (.60, .975), (.72, .985), (.90, .992), (1.03, .985), (1.10, .955), (1.35, .885), (1.62, .800), (1.80, .725), (2.05, .60)]),
    TOP=smooth_curve([(-2.58, 1.10), (-2.555, 1.17), (-2.50, 1.27), (-2.42, 1.42), (-2.33, 1.60), (-2.24, 1.715), (-2.10, 1.775), (-1.5, 1.825), (-.6, 1.850), (.10, 1.835), (.40, 1.795), (.56, 1.735), (.80, 1.585), (1.10, 1.375), (1.30, 1.235), (1.40, 1.196), (1.60, 1.178), (1.95, 1.148), (2.18, 1.108), (2.28, 1.07), (2.34, 1.03)]),
    YS=[Y0 + v for v in (0, .003, .010, .022, .040, .060, .080)] + [Y0 + .10 + i * .035 for i in range(14)] + [-1.92 + i * .10 for i in range(23)] + [.36 + i * .035 for i in range(32)] + [1.52 + i * .08 for i in range(9)] + [Y1 - v for v in (.16, .13, .10, .075, .05, .03, .015, .005, 0)])
EX = []; ex = EX.append; body = shell(mat='paint', zb=.44)
for sx in (-1, 1):
    for y in (AX, -AX): cut(body, prism([(y + .485 * math.copysign(abs(math.cos(R(a))) ** .86, math.cos(R(a))), WZ + .03 + .475 * math.sin(R(a))) for a in range(0, 360, 6)], .44, 'X', (sx * .83, 0, 0), 'under', 0))
# flush dark glass: shallow recesses with a pane in each
def inset_glass(p2, axis, loc, d, depth=.006):
    a = prism(p2, d, axis, loc, 'trim', 0); cut(a, shell(depth, zb=.44)); cut(body, a); print('  recess', len(body.data.polygons), flush=True)
    g = shell(depth * .55, zb=.44); h = shell(depth * .55 + .003, zb=.44); cut(g, h); c = 1 - .008; mx_ = sum(q[0] for q in p2) / len(p2); my = sum(q[1] for q in p2) / len(p2); w_ = max(q[0] for q in p2) - min(q[0] for q in p2); hh = max(q[1] for q in p2) - min(q[1] for q in p2)
    cut(g, prism([(mx_ + (q[0] - mx_) * (1 - .005 / w_), my + (q[1] - my) * (1 - .005 / hh)) for q in p2], d, axis, loc, None, 0), 'INTERSECT'); g.data.materials.clear(); g.data.materials.append(MATS['tint']); fix_normals(g, .01); GL.append(g)
GL = []
inset_glass(roundpoly([(-.80, 1.215), (.80, 1.215), (.665, 1.715), (-.665, 1.715)], .06), 'Y', (0, .98, 0), 1.0)
inset_glass(roundpoly([(-.70, 1.24), (.70, 1.24), (.625, 1.665), (-.625, 1.665)], .06), 'Y', (0, -2.5, 0), .8)
W1 = roundpoly([(.02, 1.135), (.98, 1.135), (.98, 1.20), (.56, 1.600), (.02, 1.655)], [.03, .03, .04, .12, .03]); W2 = roundpoly([(-.93, 1.135), (-.035, 1.135), (-.035, 1.657), (-.93, 1.665)], .035); W3 = roundpoly([(-1.90, 1.165), (-.985, 1.135), (-.985, 1.665), (-1.62, 1.650), (-1.86, 1.50)], [.10, .03, .03, .15, .12])
for sx in (-1, 1): [inset_glass(w, 'X', (sx * .9, 0, 0), .5) for w in (W1, W2, W3)]
print('glass', flush=True)
D1 = roundpoly([(-.008, .52), (.93, .52), (.99, .72), (1.10, .90), (1.14, 1.09), (1.10, 1.17), (.60, 1.690), (-.008, 1.720)], [.04, .06, .12, .12, .10, .05, .12, .05]); D2 = [(.004, 1.722)] + roundpoly([(.0, 1.722), (-1.0, 1.725), (-1.0, .98), (-.86, .78), (-.74, .52), (.0, .52)], [0, .05, .10, .14, .10, 0])[6:-6] + [(.004, .52)]
for sx in (-1, 1): groove(body, D1, side, sx, .0045, .010); groove(body, D2, side, sx, .0045, .010, False)
groove(body, roundpoly([(-2.02, .80), (-1.86, .80), (-1.86, .95), (-2.02, .95)], .025), side, 1, .0035)
groove(body, resample([(-.80, 2.20), (-.875, 1.9), (-.90, 1.45), (-.80, 1.36), (.80, 1.36), (.90, 1.45), (.875, 1.9), (.80, 2.20)], .05, False), lambda x, y: topd(x, y), 1, .0045, .010, False)
TG = roundpoly([(-.80, .70), (.80, .70), (.80, 1.20), (.64, 1.70), (-.64, 1.70), (-.80, 1.20)], .05); groove(body, TG, lambda x, z: frontal(x, z, -1), 1, .005, .012)
for x in (-.42, .42): groove(body, [(x * .96, 1.50), (x, 1.85), (x * .98, 2.14)], lambda x, y: topd(x, y), 1, .028, .004, False)
print('grooved', len(body.data.polygons), flush=True)
# nose: grille cavity, lamp pockets, lower intake
def fcut(p, d=.05, m='trim'): print('  f', len(body.data.polygons)); cut(body, prism(p, .30, 'Y', (0, Y1 + .15 - d, 0), m, 0))
GRL = roundpoly([(-.565, 1.000), (.565, 1.000), (.605, .95), (.53, .705), (-.53, .705), (-.605, .95)], .03); fcut(GRL, .085)
for sx in (-1, 1): p = roundpoly([(sx * .625, .995), (sx * .90, .975), (sx * .90, .860), (sx * .600, .880)], .015); fcut(p, .13); q = roundpoly([(sx * .66, .64), (sx * .86, .66), (sx * .86, .56), (sx * .68, .55)], .02); fcut(q, .10)
fcut(roundpoly([(-.55, .655), (.55, .655), (.48, .545), (-.48, .545)], .025), .07)
for sx in (-1, 1): cut(body, prism(roundpoly([(sx * .70, 1.165), (sx * 1.0, 1.165), (sx * 1.0, .84), (sx * .82, .86), (sx * .80, 1.09), (sx * .70, 1.12)], .02), .14, 'Y', (0, Y0 + .03, 0), 'trim', 0))
shell_uv(body); fix_normals(body); print('cut', len(body.data.polygons), flush=True); ex(body)
def bar(p, r=.007, m='gun', **k): return tube(p, r, m, 10, res=1, **k)
fy = Y1 - .03
for i in range(7): z = .732 + i * .040; w = .520 + (z - .705) * .30; ex(prism([(fy - .028, z - .007), (fy + .012, z - .009), (fy + .016, z), (fy + .010, z + .008), (fy - .028, z + .006)], 2 * w, 'X', (0, 0, 0), 'clad', .002, 2))
ex(onsurf(GRL, lambda x, z: (V((x, Y1 - .004 - .10 * max(0, abs(x) - .45), z)), V((0, 1, 0))), 1, .010, 'gun', .03)); ex(box((1.10, .01, .28), (0, Y1 - .082, .86), 'black', 0)); ex(box((.13, .02, .055), (0, fy + .006, .86), 'black', .006)); ex(solid(cyl(.012, .006, (0, fy + .018, .86), 'Y', None, .001, 20), MATS['tint']))
for i in range(3): ex(box((.98, .03, .010), (0, Y1 - .050, .575 + i * .027), 'clad', .002))
ex(prism([(Y1 - .16, .43), (Y1 + .010, .475), (Y1 + .030, .515), (Y1 + .004, .535), (Y1 - .16, .50)], 1.30, 'X', (0, 0, 0), 'gun', .006, 3)); [ex(tube([(sx * .30, Y1 + .02, .50), (sx * .30, Y1 + .055, .525), (sx * .30, Y1 + .04, .565), (sx * .30, Y1 - .02, .575)], .010, 'redhook' if 0 else 'gun', 10, res=4)) for sx in (-1, 1)]
for sx in (-1, 1): # lamp clusters
    for i in range(3):
        x = sx * (.665 + i * .078); y = Y1 - .078 - i * .016; ex(solid(lathe([(0, -.018), (.014, -.014), (.026, .0), (.029, .010)], (x, y, .929 - i * .003), 'Y', None, 26), MATS['reflector'])); ex(solid(lathe([(0, .012), (.012, .009), (.019, .002), (.020, -.004)], (x, y, .929 - i * .003), 'Y', None, 26), MATS['headlamp'])); ex(lathe([(.029, .010), (.032, .012), (.034, .004)], (x, y, .929 - i * .003), 'Y', 'gun', 28))
    d_ = [V((sx * (.612 + .285 * t), Y1 - .035 - .055 * t * t, .972 - .012 * t)) for t in [i / 8 for i in range(9)]]; ex(solid(strip(d_, [V((0, 1, .1)).normalized()] * 9, .009, 0, .006, 'trim', False, .001), MATS['drl'])); 
    lp = roundpoly([(sx * .627, .993), (sx * .905, .973), (sx * .905, .862), (sx * .602, .882)], .015); g = mesh('lg', [frontal(x, z)[0] + V((0, .0005, 0)) if frontal(x, z)[0] else V((x, Y1 - .05, z)) for x, z in lp], [tuple(range(len(lp)))]); g.data.transform(Matrix.Translation((0, .002, 0))); finish(g, 0); g.data.flip_normals() if g.data.polygons[0].normal.y < 0 else None; ex(solid(g, MATS['lampglass']))
    ex(solid(cyl(.026, .012, (sx * .77, Y1 - .055, .603), 'Y', None, .003, 26), MATS['headlamp'])); ex(lathe([(.027, .0), (.034, .006), (.038, .0)], (sx * .77, Y1 - .050, .603), 'Y', 'gun', 28))
    # tail lamps, bumper reflectors
    q = []; zz = [.862 + i * .0365 for i in range(9)]
    for z in zz: h = side(-2.40, z, sx)[0]; q.append(V((h.x - sx * .012, Y0 + .058, z)))
    ex(solid(strip(q, [V((sx * .62, -.78, 0)).normalized()] * 9, .15, -.03, .022, 'trim', False, .012), MATS['taillamp'])); ex(strip([a + V((sx * .008, -.012, 0)) for a in q[1:-1]], [V((sx * .62, -.78, 0)).normalized()] * 7, .010, .018, .024, 'gun', False, .001)); ex(solid(box((.16, .014, .030), (sx * .62, Y0 - .030, .60), 'trim', .004), MATS['taillamp']))
# black lower bumper wrapped round the nose
h_ = [side(1.98 + i * .06, .50, 1) for i in range(5)]; h_ = [q for q in h_ if q[0]]; m_ = [frontal(.80 - i * .10, .50) for i in range(17)]; P = [a for a, b in h_] + [a for a, b in m_] + [V((-a.x, a.y, a.z)) for a, b in h_[::-1]]; Nn = [b for a, b in h_] + [b for a, b in m_] + [V((-b.x, b.y, b.z)) for a, b in h_[::-1]]; ex(strip(P, Nn, .115, -.02, .012, 'clad', False, .010))
# cladding round the arches and along the sill
for sx in (-1, 1):
    for y0 in (AX, -AX):
        P = []; Nn = []
        for a in range(-8, 189, 5):
            q = side(y0 + .508 * math.copysign(abs(math.cos(R(a))) ** .86, math.cos(R(a))), max(.445, WZ + .03 + .498 * math.sin(R(a))), sx)
            if q[0]: P.append(q[0]); Nn.append(q[1])
        ex(strip(P, Nn, .062, -.012, .013, 'clad', False, .007)); ex(lathe([(.478, 0), (.500, 0), (.500, .38), (0, .38), (0, .372), (.480, .372), (.480, .004)], (sx * .965, y0, WZ + .03), 'X', 'under', 30, rot=(0, 0, 180 if sx > 0 else 0), density=.35, sweep=190, start=85))
    q = [side(-.93 + i * .11, .52, sx) for i in range(18)]; ex(strip([a for a, b in q], [b for a, b in q], .11, -.01, .014, 'clad', False, .008)); ex(box((.17, 1.86, .035), (sx * .985, .0, .392), 'clad', .012, 3)); [ex(box((.12, .05, .06), (sx * .90, y, .42), 'under', .008, density=.4)) for y in (-.7, 0, .7)]
    for y, z in ((.115, 1.045), (-.86, 1.050)): h = side(y, z, sx)[0]; ex(box((.012, .19, .040), (h.x, y, z), 'trim', .008, 3)); ex(box((.018, .185, .022), (h.x + sx * .012, y, z + .003), 'paint', .007, 3))
    b = side(.90, 1.17, sx)[0]; mx_ = b.x + sx * .135; ex(prism([(.86, 1.155), (.96, 1.155), (.95, 1.185), (.88, 1.19)], abs(mx_ - b.x) + .06, 'X', ((mx_ + b.x) / 2 - sx * .02, 0, 0), 'trim', .008)); ex(loft([[V((mx_ + (.105 * k) * math.copysign(abs(math.cos(t)) ** .6, math.cos(t)), y, 1.265 + (.078 * k) * math.copysign(abs(math.sin(t)) ** .6, math.sin(t)))) for t in [2 * math.pi * i / 28 for i in range(28)]] for y, k in ((.865, .93), (.875, 1), (.92, .98), (.955, .82), (.972, .5))], 'paint', angle=50)); g = mesh('m', [(mx_ - .085, .863, 1.205), (mx_ + .085, .863, 1.205), (mx_ + .085, .863, 1.325), (mx_ - .085, .863, 1.325)], [(0, 1, 2, 3)]); finish(g, 0); g.data.flip_normals() if g.data.polygons[0].normal.y > 0 else None; ex(solid(g, MATS['mirror'])); ex(solid(box((.10, .006, .012), (mx_ + sx * .01, .966, 1.262), 'trim', .002), MATS['amber']))
    # roof rails, belt trim, pillar covers, decals
    rx = .615; zt = lambda y, x=rx: topd(sx * x, y)[0].z; ys = [-1.95 + i * .15 for i in range(15)]; ex(tube([(sx * rx, -2.02, zt(-2.02) + .003)] + [(sx * rx, y, zt(y) + .052) for y in ys] + [(sx * rx, .24, zt(.24) + .003)], .014, 'clad', 12, res=2)); [ex(box((.03, .10, .05), (sx * rx, y, zt(y) + .022), 'clad', .008)) for y in (-1.90, -.95, .05)]
    q = [side(-1.88 + i * .15, 1.122 if i > 1 else 1.145, sx) for i in range(20)]; ex(strip([a for a, b in q], [b for a, b in q], .013, -.002, .004, 'gun', False, .002))
    h = side(-1.40, .90, sx); ex(text('WARDEN', .085, (side(-1.55, 1.045, sx)[0].x + sx * .0006, -1.52, 1.045), (90, 0, 90 * sx), 'decal', .0002)) if 0 else None
    h = side(.50, .84, sx)[0]; ex(text('WARDEN', .072, (h.x + sx * .0010, .47, .845), (90, 0, 90 * sx), 'decal', .0006, density=1.5)); ex(text('UNIT 12', .026, (h.x + sx * .0010, .47, .790), (90, 0, 90 * sx), 'decal', .0006, density=1.5))
# roof: cross bars, sensor pod, aerials, amber bar
rz = lambda x, y: topd(x, y)[0].z
for y in (-1.15, -.35): ex(box((1.22, .055, .024), (0, y, rz(.60, y) + .050), 'clad', .009, 3))
Z = rz(0, -.75) + .045; ex(box((.62, .66, .030), (0, -.75, Z + .030), 'gun', .010, 3)); ex(box((.40, .34, .085), (.0, -.86, Z + .085), 'gun', .022, 4)); ex(lathe([(0, 0), (.078, 0), (.080, .004), (.080, .022), (.074, .026), (.074, .070), (.080, .074), (.078, .090), (.060, .100), (0, .102)], (0, -.56, Z + .045), 'Z', 'gun', 44)); ex(solid(lathe([(.0745, .027), (.0752, .030), (.0752, .066), (.0745, .069)], (0, -.56, Z + .045), 'Z', None, 44), MATS['tint']))
for sx in (-1, 1): ex(solid(box((.10, .012, .035), (sx * .11, -.687, Z + .090), 'trim', .004), MATS['tint'])); ex(solid(box((.20, .055, .040), (sx * .20, -1.045, Z + .075), 'trim', .012, 3), MATS['beacon'])); ex(tube([(sx * .27, -.98, Z + .04), (sx * .275, -1.02, Z + .40), (sx * .285, -1.10, Z + .85)], lambda t: .006 - .0035 * t, 'rubber', 8, res=5)); ex(cyl(.014, .05, (sx * .27, -.98, Z + .065), 'Z', 'gun', .003, 18))
for i in range(9): ex(box((.36, .006, .016), (0, -.99 + i * .032, Z + .135), 'gun', .001, 1))
# back: spoiler, wiper, step bumper, plate, hitch
ex(loft([[V((x, y, z)) for y, z in ((-2.14, zz_ - .012), (-2.36, zz_ - .052), (-2.375, zz_ - .035), (-2.26, zz_ - .004), (-2.14, zz_ + .004))] for x, zz_ in [(x, 1.795 - .10 * abs(x / .70) ** 3.2) for x in [-.70 + i * .10 for i in range(15)]]], 'paint', angle=40)); ex(solid(box((.30, .012, .014), (0, -2.372, 1.752), 'trim', .003), MATS['taillamp']))
h = frontal(0, 1.29, -1)[0]; ex(cyl(.020, .03, h, 'Y', 'trim', .006, 20)); pts = [frontal(.05 + i * .09, 1.305 + i * .006, -1) for i in range(5)]; ex(strip([a + b * .010 for a, b in pts], [b for a, b in pts], .013, -.008, .006, 'trim', False, .003)); ex(prism(roundpoly([(-.80, .465), (.80, .465), (.84, .56), (.84, .665), (-.84, .665), (-.84, .56)], .03), .11, 'Y', (0, Y0 + .005, 0), 'clad', .018, 4)); ex(prism(rrect(.40, .15, .02, cy=.90), .02, 'Y', (0, Y0 + .001, 0), 'trim', .005)); ex(prism(rrect(.305, .155, .012, cy=.90), .003, 'Y', (0, Y0 - .013, 0), 'plate', .0006, 1)); ex(text('WD  0412', .070, (0, Y0 - .0155, .895), (90, 0, 0), 'black', .0003)); ex(text('STATE CONTRACT', .015, (0, Y0 - .0155, .950), (90, 0, 0), 'black', .0003)); ex(box((.075, .12, .075), (0, Y0 + .0, .43), 'under', .006)); ex(box((.62, .020, .045), (0, Y0 - .004, 1.03), 'gun', .008, 3)); ex(tube([(.60, -2.0, .40), (.62, -2.3, .41), (.64, -2.56, .425)], .030, 'gun', 16))
ex(prism(rrect(.305, .11, .012, cy=.60), .003, 'Y', (0, Y1 + .002, 0), 'plate', .0006, 1)); ex(text('WD 0412', .060, (0, Y1 + .0045, .597), (90, 0, 180), 'black', .0003))
# wipers and chassis
for x0, x1_ in ((-.62, -.02), (.04, .62)):
    a = topd(x0 + .1, 1.36)[0]; pts = [frontal(x0 + (x1_ - x0) * t, 1.235 + .015 * t) for t in [i / 8 for i in range(9)]]; ex(strip([p + n_ * .008 for p, n_ in pts], [n_ for p, n_ in pts], .013, -.006, .005, 'trim', False, .003)); ex(tube([a + V((0, 0, .0)), a + V((.09, -.03, .030)), pts[4][0] + pts[4][1] * .016], .005, 'trim', 8, res=3))
for sx in (-1, 1): ex(box((.085, 4.3, .15), (sx * .46, -.1, .44), 'under', .008, density=.3)); ex(tube([(sx * .18, AX, .34), (sx * .50, AX, .38), (sx * .72, AX, .39)], .032, 'under', 10, .3))
ex(cyl(.050, 1.42, (0, -AX, WZ), 'X', 'under', .004, 18, density=.3)); ex(lathe([(0, -.14), (.10, -.10), (.15, -.02), (.15, .02), (.10, .10), (0, .14)], (0, -AX, WZ), 'Y', 'under', 22, density=.4)); ex(box((1.80, 4.5, .012), (0, -.1, .52), 'under', .002, density=.25)); ex(box((.7, 1.0, .20), (0, 1.35, .45), 'under', .05, density=.3)); ex(box((.6, 1.2, .18), (-.05, -.4, .43), 'under', .04, density=.3))
ex(box((1.7, .16, .25), (0, 2.18, .60), 'under', .01, density=.2))
drop(ref if 0 else carkit.ref); out = join(EX + GL, 'body'); print('tris', sum(len(p.vertices) - 2 for p in out.data.polygons), flush=True)
if 'shape' in sys.argv: shot(SCR + 'shots/suv_s_front.png', (.8, 1, .28), (0, .1, .95), 7.4, 50, (1280, 720), 12); shot(SCR + 'shots/suv_s_rear.png', (-.7, -1, .30), (0, -.2, .95), 7.4, 50, (1280, 720), 12); sys.exit()
packall([out]); bake([out], 'vehicle_suv', 2048, spp=(16, 3, 3, 5), edge=.004, cav=.04, far=.35); export(SCR + 'out/suv_raw.glb', 90, 'JPEG')
shot(SCR + 'shots/suv_front.png', (.8, 1, .28), (0, .1, .95), 7.4, 50, (1280, 720), 24); shot(SCR + 'shots/suv_rear.png', (-.7, -1, .30), (0, -.2, .95), 7.4, 50, (1280, 720), 24)
