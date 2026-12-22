# The farm pickup: same maker, same years and same face as the van, with a long bed. Front +Y.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
import carkit
from carkit import *
reset(); lampmats(); AX = 1.68; WZ = .375; DY, DZ = .14, -.03; Y0, Y1 = -.64, 2.50   # nose moves with the van's front end
simple('tint', (.010, .012, .012), .035, 0)
def farm(n): # two-tone tan and brown, more sun, more rust than the van
    x, y, z = n.xyz(); up = n.ramp(n.nz(), .35, .9); low_ = n.ramp(z, .600, .598); tan = n.mix(n.noise(1.7, 6, .6), (.40, .27, .135), (.50, .36, .195)); brown = n.mix(n.noise(2, 6, .6, off=4), (.085, .042, .022), (.125, .066, .036)); c = n.mix(low_, tan, brown); c = n.mix(n.mul(up, n.mul(n.noise(3, 7, .7, off=3), .75)), c, (.56, .47, .34)); r = n.add(n.add(.36, n.mul(n.noise(2.2, 7, .65, off=8), .18)), n.mul(up, .2))
    st = n.mul(n.ramp(z, .598, .600), n.ramp(z, .624, .622)); c = n.mix(st, c, (.45, .44, .42)); ay = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', y), AX)); d = n.math('SQRT', n.add(n.mul(ay, ay), n.math('POWER', n.math('SUBTRACT', z, WZ), 2))); arch = n.mul(n.ramp(d, .70, .45), n.ramp(z, .30, .45)); rock = n.ramp(z, .58, .42); seam = n.mul(n.ramp(n.ao(.02), .85, .45), .8); bed = n.mul(n.mul(n.ramp(y, -.70, -.74), up), .9)
    risk = n.mx(n.mx(arch, n.mul(rock, .9)), n.mx(seam, bed)); q = n.noise(8, 9, .74, off=23); lvl = n.add(n.add(q, n.mul(risk, .33)), n.add(n.mul(n.math('SUBTRACT', n.noise(38, 6, .7, off=2), .5), .16), n.mul(n.edge(.004), .18))); rust = n.ramp(lvl, .79, .825); c = n.mix(n.mul(n.ramp(lvl, .70, .81), .6), c, (.30, .17, .09)); c = n.mix(rust, c, n.mix(n.noise(70, 7, .75), (.045, .018, .010), (.235, .095, .033))); r = n.fmix(rust, r, .93); sc = n.mul(n.scratches(24, .56), .4); c = n.mix(sc, c, (.42, .38, .31))
    bw = n.mul(n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', n.add(y, .42)), AX)), .85, .1), n.ramp(z, 1.15, .5)); lo = n.add(n.ramp(z, 1.10, .40), n.mul(bw, .5)); dn = n.add(n.mul(n.noise(3.1, 9, .72, off=14), .8), n.mul(n.noise(16, 6, .7, (1, 1, .3), off=1), .5)); ds = n.math('MULTIPLY', n.mul(lo, n.ramp(dn, .32, .92)), 1.1, clamp=True); ds = n.mx(ds, n.mul(up, n.mul(n.ramp(n.noise(5, 8, .7, off=17), .38, .75), .55))); ds = n.mx(ds, n.mul(n.ramp(n.ao(.04), .8, .35), .6))
    c = n.mix(n.mul(ds, .92), c, n.mix(n.noise(120, 4, .7), (.27, .205, .135), (.36, .285, .20))); n.bake(c, n.fmix(ds, r, .94), 0, n.add(n.mul(n.ramp(n.noise(8, 9, .74, off=23), .74, .80), n.add(-.8, n.mul(n.noise(90, 5, .8), 1.4))), n.mul(n.noise(420, 2, .5), .06)), .0012, bevel=.004)
LIB['paint'] = farm; LIB['bedliner'] = metal_coat((.13, .075, .040), wear=(.30, .28, .26), rough=.7, amt=.9, dust=.8, scr=2)
wid = smooth_curve([(.36, .93), (.46, .955), (.60, .975), (.80, .985), (.96, .980), (1.06, .955), (1.20, .925), (1.45, .855), (1.66, .785), (1.90, .70)])
setup(Y0=Y0, Y1=Y1, HOOD=(1.20, 1.42), RCOR=(.12, .050), CREASE=(1.005, .612), WID=wid, PLAN=smooth_curve([(-3, 1), (1.6, 1), (2.1, .98), (2.52, .945)]),
    TOP=smooth_curve([(-.66, 1.655), (-.50, 1.725), (-.2, 1.755), (.30, 1.745), (.50, 1.715), (.62, 1.645), (.80, 1.485), (1.02, 1.290), (1.18, 1.165), (1.30, 1.135), (1.60, 1.118), (2.1, 1.092), (2.36, 1.074), (2.51, 1.055)]),
    YS=[Y0 + v for v in (0, .003, .010, .022, .040, .060, .080)] + [Y0 + .13 + i * .08 for i in range(10)] + [.36 + i * .033 for i in range(32)] + [1.46 + i * .10 for i in range(9)] + [Y1 - v for v in (.115, .092, .065, .042, .022, .010, .003, 0)])
EX = []; ex = EX.append; IN = []; body = shell(mat='paint'); body.name = 'body'
inner = shell(.040, [-.600, -.596, -.585, -.565] + [-.5 + i * .1 for i in range(9)] + [.42 + i * .04 for i in range(18)] + [1.13], .52, 'inner', 'inwall')
for sx in (-1, 1): cut(body, prism([(AX + .485 * math.cos(R(a)), WZ + .02 + .475 * math.sin(R(a))) for a in range(0, 360, 6)], .42, 'X', (sx * .83, 0, 0), 'under', 0))
cut(body, box((1.95, .16, .42), (0, 2.360 + DY, .922 + DZ), 'trim', 0)); print('nose', len(body.data.polygons), flush=True); cut(body, inner); print('hollow', len(body.data.polygons), flush=True)
WS = roundpoly([(-.755, 1.185), (.755, 1.185), (.625, 1.655), (-.625, 1.655)], [.05, .05, .08, .08]); cut(body, prism(WS, 1.1, 'Y', (0, .95, 0), 'seal', 0))
RW = roundpoly([(-.66, 1.205), (.66, 1.205), (.575, 1.60), (-.575, 1.60)], .07); cut(body, prism(RW, .3, 'Y', (0, Y0, 0), 'seal', 0))
SW_ = roundpoly([(-.40, 1.075), (.94, 1.075), (.94, 1.14), (.56, 1.555), (-.40, 1.59)], [.05, .03, .04, .10, .06])
for sx in (-1, 1): cut(body, prism(SW_, .5, 'X', (sx * .95, 0, 0), 'seal', 0))
D1 = roundpoly([(-.47, .455), (.95, .455), (.99, .64), (1.06, .80), (1.06, 1.09), (1.02, 1.16), (.60, 1.640), (-.47, 1.655)], [.05, .06, .10, .10, .06, .05, .12, .08])
for sx in (-1, 1): groove(body, D1, side, sx)
groove(body, resample([(-.84, 2.40), (-.875, 2.0), (-.875, 1.32), (-.80, 1.245), (.80, 1.245), (.875, 1.32), (.875, 2.0), (.84, 2.40)], .05, False), lambda x, y: topd(x, y), 1, .0055, .011, False)
print('cab cut', len(body.data.polygons), flush=True)
bin_ = split_inner(body); shell_uv(body); fix_normals(body); ex(body)
if bin_: uv(bin_, 50); smooth_angle(bin_, 32); IN.append(bin_)
for sx in (-1, 1): # window rubber, handles, mirrors, arch, side lamps
    ex(onsurf(SW_, side, sx, .008, 'seal')); h = side(-.33, 1.0, sx)[0]; ex(box((.010, .150, .046), (h.x, -.33, .965), 'trim', .008, 3)); ex(box((.022, .125, .022), (h.x + sx * .012, -.33, .972), 'chrome', .008, 3)); ex(cyl(.011, .010, (h.x + sx * .004, -.235, .968), 'X', 'chrome', .002, 18))
    b = side(.90, 1.10, sx)[0]; mx_ = b.x + sx * .15; ex(tube([(b.x - sx * .004, .92, 1.03), (b.x + sx * .06, .90, 1.07), (mx_, .88, 1.13)], .008, 'chrome', 12)); ex(box((.175, .045, .125), (mx_, .885, 1.19), 'chrome', .020, 4)); g = mesh('m', [(mx_ - .076, .861, 1.140), (mx_ + .076, .861, 1.140), (mx_ + .076, .861, 1.240), (mx_ - .076, .861, 1.240)], [(0, 1, 2, 3)]); finish(g, 0); g.data.flip_normals() if g.data.polygons[0].normal.y > 0 else None; ex(solid(g, MATS['mirror']))
    P = []; Nn = []
    for a in range(-10, 191, 6):
        q = side(AX + .488 * math.cos(R(a)), max(.405, WZ + .02 + .478 * math.sin(R(a))), sx)
        if q[0]: P.append(q[0]); Nn.append(q[1])
    ex(strip(P, Nn, .020, -.012, .006, 'paint', False, .004)); q = side(2.27, .74, sx); ex(solid(box((.014, .086, .030), (q[0].x + sx * .003, 2.27, .71), 'trim', .004, 3), MATS['amber']))
    for y0 in (AX, -AX): ex(lathe([(.478, 0), (.495, 0), (.495, .36), (0, .36), (0, .352), (.480, .352), (.480, .004)], (sx * .960, y0, WZ + .02), 'X', 'under', 30, rot=(0, 0, 180 if sx > 0 else 0), density=.35, sweep=190, start=85))
    q = [side(-.55 + i * .1, 1.688 - max(0, (-.55 + i * .1) - .45) * .25, sx) for i in range(12)]; q = [k for k in q if k[0]]; ex(strip([a for a, b in q], [V((sx * .8, 0, .3)).normalized()] * len(q), .011, -.012, .011, 'paint', False, .004))
ex(onsurf(WS, frontal, 1, .010, 'seal', lift=.002)); ex(onsurf(RW, lambda x, z: frontal(x, z, -1), 1, .009, 'seal'))
EX += move(face('118  FRM'), (0, DY, DZ))
for x0, x1_ in ((-.58, -.04), (.02, .56)):
    a = topd(x0, 1.235)[0]; pts = [frontal(x0 + (x1_ - x0) * t, 1.215 + .02 * t) for t in [i / 8 for i in range(9)]]; ex(cyl(.015, .03, a + V((0, .01, .008)), 'Z', 'trim', .004, 16)); ex(strip([p + n_ * .010 for p, n_ in pts], [n_ for p, n_ in pts], .010, -.008, .004, 'seal', False, .002)); ex(tube([a + V((0, .01, .02)), a + V((.10, 0, .045)), pts[4][0] + pts[4][1] * .016], .0045, 'trim', 8, res=3))
for i in range(15): x = -.56 + i * .08; q = topd(x, 1.262); ex(box((.055, .008, .006), (x, 1.262, q[0].z + .001), 'trim', .002, 1, rot=(-20, 0, 0), density=.6))
ex(tube([(.84, 1.45, 1.10), (.845, 1.43, 1.5), (.855, 1.40, 1.95)], lambda t: .0024 - .0012 * t, 'steel', 8, res=6)); ex(prism(rrect(.05, .16, .01, cx=0, cy=0), .01, 'Z', (0, 1.1, 5), 'trim', 0)) if 0 else None
# ---------- bed: its own box, with the van's lower curves ----------
B0, B1 = -2.86, -.675; carkit.TOP = lambda y: 1.128; carkit.Y0, carkit.Y1 = B0, B1; carkit.RTAIL, carkit.RNOSE = .035, .02; carkit.RCOR = (.030, .030); carkit.HOOD = (9, 10)
carkit.PLAN = smooth_curve([(-2.9, .985), (-2.2, 1), (3, 1)]); setup(YS=[B0 + v for v in (0, .004, .012, .024, .036)] + [B0 + .12 + i * .1 for i in range(20)] + [B1 - v for v in (.021, .012, .004, 0)]); bed = shell(mat='paint')
cut(bed, raw_box((1.62, B1 - B0 - .10, 1), (0, (B0 + B1) / 2, 1.195)))
for sx in (-1, 1): cut(bed, prism([(-AX + .485 * math.cos(R(a)), WZ + .02 + .475 * math.sin(R(a))) for a in range(0, 360, 6)], .30, 'X', (sx * .90, 0, 0), 'under', 0))
groove(bed, roundpoly([(-.80, .56), (.80, .56), (.80, 1.085), (-.80, 1.085)], .02), lambda x, z: frontal(x, z, -1), 1, .008, .02); groove(bed, roundpoly([(-1.0, .80), (-1.18, .80), (-1.18, .95), (-1.0, .95)], .02), side, -1, .004)
for sx in (-1, 1): cut(bed, prism(rrect(.10, .235, .012, cx=sx * .925, cy=.845), .12, 'Y', (0, B0 + .02, 0), 'trim', 0))
shell_uv(bed); fix_normals(bed); ex(bed); print('bed', len(bed.data.polygons), flush=True)
for i in range(11): ex(box((.075, B1 - B0 - .12, .014), (-.70 + i * .14, (B0 + B1) / 2, .700), 'bedliner', .005, 2, density=.7))
ex(box((1.62, B1 - B0 - .10, .01), (0, (B0 + B1) / 2, .695), 'bedliner', 0, density=.7))
for sx in (-1, 1):
    ex(prism([(-AX - .46, .69), (-AX + .46, .69), (-AX + .42, .86), (-AX + .33, .925), (-AX - .33, .925), (-AX - .42, .86)], .20, 'X', (sx * .73, 0, 0), 'bedliner', .03, 4)); ex(box((.052, B1 - B0 - .05, .012), (sx * .855, (B0 + B1) / 2, 1.133), 'paint', .004, 2)); P = []; Nn = []
    for a in range(-10, 191, 6):
        q = side(-AX + .488 * math.cos(R(a)), max(.405, WZ + .02 + .478 * math.sin(R(a))), sx)
        if q[0]: P.append(q[0]); Nn.append(q[1])
    ex(strip(P, Nn, .020, -.012, .006, 'paint', False, .004)); x = sx * .925
    for z, h, m in ((.905, .095, 'taillamp'), (.835, .036, 'reverse'), (.775, .070, 'taillamp')): ex(solid(prism(rrect(.080, h, .009, cx=x, cy=z), .05, 'Y', (0, B0 + .012, 0), 'trim', .006, 3), MATS[m]))
    ex(cyl(.010, .30, (sx * .805, B0 + .14, .99), 'Y', 'steel', .001, 10, rot=(-38, 0, 0)))
ex(box((.17, .016, .055), (0, B0 - .004, .985), 'trim', .006)); ex(box((.12, .020, .025), (0, B0 - .014, .985), 'chrome', .007, 3)); ex(bumper(B0 - .055, .505, .14, 'chrome', .20, .08, .955, -1)); ex(box((1.70, .14, .012), (0, B0 - .07, .580), 'steel', .003))
ex(prism(rrect(.305, .155, .012), .003, 'Y', (0, B0 - .098, .505), 'plate', .0006, 1, density=2)); [ex(text(t, h, (0, B0 - .1002, .505 + z), (90, 0, 0), 'plateink', density=2)) for t, h, z in (('NEW HAMPSHIRE', .021, .056), ('118  FRM', .072, -.002), ('LIVE FREE OR DIE', .018, -.060))]
# load: a toolbox, hay twine, feed sacks
ex(box((1.60, .46, .34), (0, B1 - .30, .90), 'alu', .012, 3)); ex(box((1.66, .50, .03), (0, B1 - .30, 1.115), 'alu', .008, 3)); [ex(box((.03, .015, .07), (x, B1 - .555, 1.06), 'dksteel', .004)) for x in (-.5, .5)]
for i, (x, y, r) in enumerate(((-.30, -2.2, 10), (.05, -2.28, -14))): 
    o = box((.52, .78, .15), (0, 0, 0), 'canvas', .06, 5); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1; m.subdivision_type = 'SIMPLE'; apply_mods(o)
    for v in o.data.vertices: c = v.co; k = min(1, (abs(c.y) / .39) ** 3); c.z *= 1 - .55 * k; c.z += .010 * math.sin(c.x * 17 + i) * math.sin(c.y * 13) ; c.x *= 1 + .05 * math.sin(c.y * 9)
    smooth_angle(o, 70); ex(place(o, (x, y, .785 + i * .10), (0, 4 * i, r)))
for sx in (-1, 1): ex(box((.075, 5.0, .14), (sx * .43, -.25, .47), 'under', .006, density=.3)); ex(box((.05, 1.0, .03), (sx * .50, -AX, .335), 'under', .004, density=.3)); ex(tube([(sx * .20, AX, .30), (sx * .50, AX, .36), (sx * .72, AX, .36)], .028, 'under', 10, .3))
ex(cyl(.045, 1.40, (0, -AX, WZ), 'X', 'under', .004, 18, density=.3)); ex(lathe([(0, -.13), (.09, -.10), (.14, -.02), (.14, .02), (.09, .10), (0, .13)], (.05, -AX, WZ), 'Y', 'under', 22, density=.4)); ex(cyl(.035, 2.8, (.05, -.25, .42), 'Y', 'under', .004, 14, density=.3)); ex(box((.62, .8, .22), (0, 1.6, .43), 'under', .05, density=.3)); ex(box((1.76, 4.9, .012), (0, -.15, .535), 'under', .002, density=.25)); ex(tube([(.5, -1.0, .36), (.6, -2.0, .37), (.62, -2.95, .36)], .027, 'rusty', 14, .6)); ex(box((1.5, .06, .30), (0, B1 + .015, .60), 'under', .002, density=.2))
# ---------- glass and cab ----------
setup(Y0=-.64, Y1=2.50, RTAIL=.075, RNOSE=.085, HOOD=(1.20, 1.42), RCOR=(.12, .050), PLAN=smooth_curve([(-3, 1), (1.6, 1), (2.1, .98), (2.52, .945)]), TOP=smooth_curve([(-.66, 1.655), (-.50, 1.725), (-.2, 1.755), (.30, 1.745), (.50, 1.715), (.62, 1.645), (.80, 1.485), (1.02, 1.290), (1.18, 1.165), (1.30, 1.135), (1.60, 1.118), (2.1, 1.092), (2.36, 1.074), (2.51, 1.055)]), YS=[-.64 + v for v in (0, .003, .010, .022, .040, .060, .080)] + [-.51 + i * .08 for i in range(10)] + [.36 + i * .033 for i in range(32)] + [1.46 + i * .10 for i in range(9)] + [2.50 - v for v in (.115, .092, .065, .042, .022, .010, .003, 0)])
gl = [pane(roundpoly([(-.77, 1.17), (.77, 1.17), (.635, 1.668), (-.635, 1.668)], .06), 'Y', (0, .95, 0), 1.1, 'glass'), pane(roundpoly([(-.67, 1.195), (.67, 1.195), (.585, 1.61), (-.585, 1.61)], .06), 'Y', (0, -.64, 0), .3, 'glass')]
for sx in (-1, 1): gl.append(pane([(q[0] + (q[0] - .3) * .014, q[1] + (q[1] - 1.33) * .03) for q in SW_], 'X', (sx * .95, 0, 0), .5, 'glass'))
glass = join(gl, 'glass'); c_, SW, wc, wn = cab(); D_ = V((0, -.235, -.155)); move(c_, D_); wc = wc + D_
for o in c_: # squeeze the van's cab parts inside this narrower, lower cab
    zs = [v.co.z for v in o.data.vertices]
    if min(zs) > 1.60 and len(o.data.vertices): drop(o); continue
    for v in o.data.vertices:
        c = v.co; sx = 1 if c.x > 0 else -1; h = side(min(2.3, max(-.5, c.y)), min(1.6, max(.5, c.z)), sx)[0]
        if h and abs(c.x) > abs(h.x) - .05: c.x = sx * (abs(h.x) - .05)
        t = topd(c.x, c.y)[0]
        if t and c.z > t.z - .05: c.z = t.z - .05
    IN.append(o)
IN.append(box((1.60, .05, .55), (0, -.565, .95), 'vinyl', .01)); IN.append(box((1.7, 1.75, .02), (0, .30, .525), 'carpet', .004))
drop(carkit.ref); [drop(o) for o in list(bpy.data.objects) if o.name == 'ref' or o.name.startswith('ref.')]

def alive(o):
    try: o.name; return True
    except ReferenceError: return False
print('dead', [i for i, o in enumerate(EX) if not alive(o)], len(EX), flush=True); EX = [o for o in EX if alive(o)]
out = join(EX, 'body'); ino = join(IN, 'body_in'); sw = join(SW, 'steering'); q = wn.to_track_quat('Z', 'Y'); objs = [out, ino, sw]; print('tris', [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs], flush=True)
def nodes(): sw.location = wc; sw.rotation_mode = 'QUATERNION'; sw.rotation_quaternion = q
if 'shape' in sys.argv: nodes(); shot(SCR + 'shots/pu_s_front.png', (.8, 1, .28), (0, -.1, .85), 7.6, 50, (1280, 720), 12); shot(SCR + 'shots/pu_s_rear.png', (-.7, -1, .36), (0, -.3, .85), 7.6, 50, (1280, 720), 12); sys.exit()
for f in ino.data.attributes['dens'].data: f.value *= .75
packall(objs); bake(objs, 'vehicle_pickup', 2048, spp=(16, 3, 3, 5), edge=.0045, cav=.05, far=.35); nodes(); export(SCR + 'out/pickup_raw.glb', 90, 'JPEG')
shot(SCR + 'shots/pu_front.png', (.8, 1, .28), (0, -.1, .85), 7.6, 50, (1280, 720), 24); shot(SCR + 'shots/pu_rear.png', (-.7, -1, .36), (0, -.3, .85), 7.6, 50, (1280, 720), 24)
