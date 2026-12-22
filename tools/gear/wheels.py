# Two wheels on one small atlas: a rusty steel wheel with an all-terrain tyre (van, pickup) and a dark alloy (SUV). Axle along X, outside toward +X.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
reset()
def tyre(n):
    c = n.mix(n.noise(9, 7, .7), (.017, .0165, .016), (.040, .038, .036)); x, y, z = n.xyz(); d = n.math('SQRT', n.add(n.mul(y, y), n.mul(z, z))); wear = n.mul(n.edge(.003), .5); c = n.mix(wear, c, (.075, .07, .065))
    ds = n.math('MULTIPLY', n.add(n.mul(n.ramp(n.ao(.02), .95, .35), .9), n.ramp(n.noise(11, 8, .7, off=4), .42, .8)), .72, clamp=True); c = n.mix(ds, c, n.mix(n.noise(60, 5, .7), (.20, .15, .10), (.31, .245, .17))); n.bake(c, n.fmix(ds, .78, .95), 0, n.noise(220, 3, .6), .0006, bevel=.0015)
def rim(base, metal, rust):
    def f(n):
        c = n.mix(n.noise(8, 6, .7), [b * .8 for b in base], base); lv = n.add(n.noise(26, 8, .75, off=3), n.add(n.mul(n.ramp(n.ao(.02), .9, .3), .16), n.mul(n.edge(.003), .12))); r_ = n.ramp(lv, .78 - rust * .16, .84 - rust * .16); c = n.mix(r_, c, n.mix(n.noise(80, 6, .7), (.05, .02, .01), (.22, .09, .03))); m = n.mul(metal, n.inv(r_)); r = n.fmix(r_, .42, .92)
        ds = n.math('MULTIPLY', n.add(n.mul(n.ramp(n.ao(.02), .95, .4), .7), n.ramp(n.noise(9, 8, .72, off=9), .44, .82)), .75, clamp=True); c = n.mix(ds, c, (.27, .205, .14)); n.bake(c, n.fmix(ds, r, .94), n.mul(m, n.inv(ds)), n.mul(n.noise(120, 4, .6), .3), .0003, bevel=.002)
    return f
LIB.update(tyre=tyre, rimA=rim((.42, .41, .39), .0, .55), rimB=rim((.075, .077, .080), .75, .0), cap=rim((.62, .62, .61), 1, .25), hub=rim((.10, .09, .08), .4, .8))
def make_tyre(Rt, W, rr, style, words):
    P = []; w = W / 2; sh = .028; pr = [(rr - .004, -w * .72), (rr + .012, -w * .86), (rr + .03, -w * .93), ((Rt + rr) / 2 - .004, -w * 1.0), ((Rt + rr) / 2 + .02, -w * .985), (Rt - sh, -w * .90), (Rt - .013, -w * .80), (Rt - .009, -w * .5), (Rt - .008, 0)]; pr = pr + [(r, -h) for r, h in pr[:-1][::-1]]
    P.append(lathe(pr, (0, 0, 0), 'X', 'tyre', 56, angle=60, density=1)); n = 46 if style == 'at' else 60
    for r_, x_ in ((rr + .036, .945), (Rt - .040, .948)): P.append(lathe([(r_, w * x_ - .001), (r_ + .003, w * x_ + .0022), (r_ + .006, w * x_ - .001)], (0, 0, 0), 'X', 'tyre', 56, density=.5))
    tw = 2 * math.pi * Rt / n
    def lug(a, x, sx, sy, sk=0, lift=.0, tilt=0): o = box((sx, sy, .017), (0, 0, 0), 'tyre', .0022, 1, density=.8); o.data.transform(Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((x, 0, Rt - .0095 + lift)) @ Matrix.Rotation(R(tilt), 4, 'Y') @ Matrix.Rotation(R(sk), 4, 'Z')); P.append(o)
    for i in range(n):
        a = 2 * math.pi * i / n; g = 2 * math.pi / n
        if style == 'at':
            for s_ in (-1, 1): lug(a + (g * .5 if s_ > 0 else 0), s_ * w * .755, w * .37, tw * (.70 if i % 2 else .58), 8 * s_, -.0022, 9 * s_); lug(a + (g * .25 if s_ > 0 else g * .75), s_ * w * .315, w * .33, tw * .66, -24 * s_)
            if i % 2 == 0: lug(a, 0, w * .20, tw * 1.55, 14)
        else:
            for s_ in (-1, 1): lug(a, s_ * w * .77, w * .35, tw * .80, 0, -.0022, 9 * s_); lug(a + g * .5, s_ * w * .36, w * .28, tw * .86, 10 * s_)
            lug(a, 0, w * .24, tw * .92, 0)
    for k, (word, a0, sz) in enumerate(words): # raised lettering on the outside wall
        rm = (Rt + rr) / 2 + .003; st = sz * .78 / rm
        for i, ch in enumerate(word):
            if ch == ' ': continue
            a = R(a0) - (i - (len(word) - 1) / 2) * st; o = text(ch, sz, (0, 0, 0), (90, 0, 90), 'tyre', .0012, density=.7); o.data.transform(Matrix.Rotation(a - math.pi / 2, 4, 'X') @ Matrix.Translation((w * 1.0 + .0004, 0, rm))); P.append(o)
    return P
# --- steel wheel ---
A = make_tyre(.375, .235, .192, 'at', [('ALL TERRAIN', 90, .030), ('LT235/75R15', 270, .024)])
bar_ = lathe([(.192, .108), (.197, .112), (.1985, .108), (.190, .100), (.181, .094), (.180, .070), (.166, .055), (.166, -.050), (.182, -.075), (.183, -.100), (.196, -.112), (.193, -.116), (.178, -.100), (.160, -.052), (.160, .048)], (0, 0, 0), 'X', 'rimA', 48, angle=30); A.append(bar_)
dsc = lathe([(.168, .040), (.166, .050), (.150, .058), (.128, .072), (.112, .078), (.092, .070), (.078, .066), (.048, .066), (.046, .062), (.078, .061), (.092, .064), (.112, .072), (.128, .066), (.150, .052), (.164, .040), (.168, .040)], (0, 0, 0), 'X', 'rimA', 48, angle=30)
hs = [cyl(.0145, .06, (.066, .133 * math.cos(2 * math.pi * i / 12), .133 * math.sin(2 * math.pi * i / 12)), 'X', None, 0, 16) for i in range(12)]; cut(dsc, join(hs)); finish(dsc, .0014, 2, 32); A.append(dsc)
A.append(lathe([(0, .108), (.020, .107), (.040, .101), (.052, .090), (.058, .072), (.060, .064), (.055, .064)], (0, 0, 0), 'X', 'cap', 40, angle=40)); A.append(lathe([(.030, .1045), (.032, .1075), (.034, .1035)], (0, 0, 0), 'X', 'cap', 40))
for i in range(5): t = 2 * math.pi * i / 5 + .3; A.append(cyl(.0095, .018, (.073, .070 * math.cos(t), .070 * math.sin(t)), 'X', 'hub', .002, 6))
A += [cyl(.135, .05, (-.03, 0, 0), 'X', 'hub', .005, 36, density=.4), cyl(.07, .13, (-.02, 0, 0), 'X', 'hub', .005, 24, density=.4), cyl(.0035, .028, (.092, .163, .02), 'X', 'tyre', .001, 10, rot=(0, 0, 20))]
wa = join(A, 'wheelA')
# --- alloy ---
B = make_tyre(.395, .265, .235, 'hwy', [('ROADHOLD  S/T', 90, .024), ('265/60R18', 270, .021)])
B.append(lathe([(.235, .122), (.2405, .126), (.242, .121), (.232, .112), (.222, .104), (.220, .075), (.206, .040), (.206, -.060), (.224, -.090), (.225, -.112), (.239, -.126), (.235, -.13), (.218, -.108), (.199, -.060), (.199, .050), (.214, .085), (.224, .118)], (0, 0, 0), 'X', 'rimB', 56, angle=30))
for i in range(6):
    t = 2 * math.pi * i / 6
    for q in (-1, 1):
        sp = prism([(.030, -.010 + q * .015), (.030, .014 + q * .015), (.12, .012 + q * .020), (.222, .015 + q * .034), (.222, -.008 + q * .034), (.12, -.007 + q * .020)], .024, 'X', (0, 0, 0), 'rimB', .0035, 2); 
        for v in sp.data.vertices: r_ = math.hypot(v.co.y, v.co.z); v.co.x += .102 - .030 * (1 - min(1, r_ / .215)) ** 2 * 1.6
        sp.data.update(); sp.data.transform(Matrix.Rotation(t, 4, 'X')); B.append(sp)
    B.append(cyl(.0095, .022, (.070, .058 * math.cos(t + .5), .058 * math.sin(t + .5)), 'X', 'hub', .002, 6))
B += [lathe([(0, .096), (.030, .095), (.036, .090), (.040, .070), (.075, .062), (.078, .040), (0, .040)], (0, 0, 0), 'X', 'rimB', 40), cyl(.165, .022, (.012, 0, 0), 'X', 'hub', .002, 48, density=.6), box((.05, .07, .13), (.012, -.14, .03), 'hub', .012, density=.6), cyl(.07, .16, (-.04, 0, 0), 'X', 'hub', .005, 24, density=.4)]
wb = join(B, 'wheelB'); objs = [wa, wb]
print('tris', [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs], flush=True)
if 'shape' in sys.argv: wb.location.y = -.85; shot(SCR + 'shots/wheels_shape.png', (1, .35, .2), lens=60, spp=12, res=(1200, 640)); sys.exit()
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = wa; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0015, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
wb.location.y = -2; bake(objs, 'vehicle_wheels', 1024, spp=(24, 6, 6, 10), edge=.003, cav=.02, far=.12); wb.location.y = 0
export(REPO + 'assets/models/vehicle_wheels.glb', 82); wb.location.y = -.85; shot(SCR + 'shots/wheels.png', (1, .35, .2), lens=60, spp=24, res=(1400, 760))
