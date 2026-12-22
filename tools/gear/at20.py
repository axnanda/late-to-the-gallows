# 20 mm anti-tank rifle, about two metres long. Bore along +Y, origin at the web of the firing hand.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
s = reset(); A = []; a = A.append; BZ = .078  # bore height
fast = 'fast' in sys.argv

# receiver: slab-sided with chamfers, milled pockets, ejection port on the right
prof = [(-.036, -.052), (.036, -.052), (.040, -.044), (.040, .020), (.031, .040), (.019, .046), (-.019, .046), (-.031, .040), (-.040, .020), (-.040, -.044)]
rec = prism([(x, z + BZ) for x, z in prof], .66, 'Y', (0, .03, 0), 'park', 0)
for y, w in ((-.22, .07), (-.12, .07)):
    for sx in (-1, 1): cut(rec, prism([(q[0] + y, q[1] + .062) for q in rrect(w, .034, .008)], .012, 'X', (sx * .042, 0, 0), None, 0))
cut(rec, prism([(q[0] + .165, q[1] + BZ + .008) for q in rrect(.185, .040, .010)], .05, 'X', (.045, 0, 0), None, 0))     # port
cut(rec, prism([(q[0] - .10, q[1] + BZ + .012) for q in rrect(.40, .013, .006)], .05, 'X', (.045, 0, 0), None, 0))      # bolt handle track
cut(rec, raw_box((.052, .19, .06), (0, .175, .02)))                                                                     # magazine well
finish(rec, .0016, 2, 30); a(rec)
for x in (-.0415, .0415): a(prism([(q[0] + .30, q[1] + .055) for q in rrect(.09, .045, .010)], .004, 'X', (x, 0, 0), 'park', .001))
a(cyl(.0225, .40, (0, .03, BZ + .008), 'Y', 'steel', .001, 32))                                                         # bolt body seen in the port
for i in range(5): a(cyl(.0236, .004, (0, .115 + i * .024, BZ + .008), 'Y', 'dksteel', .001, 28))
a(cyl(.0075, .062, (.058, -.075, BZ + .008), 'X', 'steel', .001, 18, rot=(0, 18, 0)))                                    # handle
a(lathe([(0, -.022), (.011, -.020), (.0155, -.008), (.0155, .008), (.011, .020), (0, .022)], (.094, -.075, BZ - .004), 'X', 'poly', 24, rot=(0, 18, 0)))
# pins, screws, lever
for y, z in ((-.245, .10), (-.17, .10), (-.07, .038), (.02, .034), (.30, .036), (.335, .036), (.335, .10)):
    for sx in (-1, 1): a(bolt((sx * .0405, y, z), 'X', .0055, .003, 'dksteel', 'sock' if y < 0 else 'hex', rot=(20 * y * 9, 0, 0)))
a(cyl(.010, .008, (-.043, .005, .066), 'X', 'dksteel', .001, 24)); a(box((.006, .034, .009), (-.049, .018, .070), 'dksteel', .0018, rot=(-22, 0, 0)))

# top rail with real slots
rail = prism([(-.0106, 0), (.0106, 0), (.0106, .003), (.0079, .0045), (.0106, .0072), (.0083, .0098), (-.0083, .0098), (-.0106, .0072), (-.0079, .0045), (-.0106, .003)], .42, 'Y', (0, .045, BZ + .045), 'park', 0)
cs = [raw_box((.03, .0054, .005), (0, -.155 + i * .0100, BZ + .0535)) for i in range(41)]; cut(rail, join(cs)); finish(rail, .0004, 1); a(rail)

# barrel: chamber block, a stack of cooling fins, fluted taper, long tube
y0 = .36; p = [(0, 0), (.041, 0), (.041, .05), (.037, .055)]
for i in range(22): y = .062 + i * .0145; p += [(.0265, y), (.0265, y + .0055), (.0365 - i * .0002, y + .0065), (.0365 - i * .0002, y + .0120), (.0265, y + .0135)]
p += [(.0285, .40), (.0285, .42), (.0262, .43), (.0215, 1.02), (.0215, 1.06), (0, 1.06)]
a(lathe(p, (0, y0, BZ), 'Y', 'park', 48, angle=30))
fl = [cyl(.0062, .50, (.0305 * math.cos(R(q)), y0 + .72, BZ + .0305 * math.sin(R(q))), 'Y', None, 0, 12) for q in range(0, 360, 45)]
bar2 = lathe([(.0205, .44), (.0268, .445), (.0262, .47), (.0232, .96), (.0205, .97)], (0, y0, BZ), 'Y', 'park', 64); cut(bar2, join(fl)); finish(bar2, .0006, 1, 30, uvangle=70); a(bar2)
a(cyl(.034, .05, (0, y0 + .43, BZ), 'Y', 'parkdark', .003, 40)); a(cyl(.0275, .016, (0, y0 + 1.045, BZ), 'Y', 'dksteel', .002, 6))

# muzzle brake: three swept chambers through a rounded block
yb = y0 + 1.055
br = prism([(-.030, -.030), (.030, -.030), (.052, -.016), (.052, .016), (.030, .030), (-.030, .030), (-.052, .016), (-.052, -.016)], .215, 'Y', (0, yb + .1075, BZ), 'park', 0)
cut(br, cyl(.0125, .3, (0, yb + .11, BZ), 'Y', None, 0, 28)); cut(br, cyl(.019, .03, (0, yb + .21, BZ), 'Y', None, 0, 28))
for i in range(3):
    y = yb + .052 + i * .054
    for sx in (-1, 1): cut(br, prism([(sx * .011, y - .016), (sx * .070, y - .046), (sx * .070, y - .010), (sx * .011, y + .017)], .040, 'Z', (0, 0, BZ), None, 0))
for i in range(3): cut(br, cyl(.0042, .05, (0, yb + .052 + i * .054, BZ + .03), 'Z', None, 0, 14))
finish(br, .0018, 2, 28); a(br); a(cyl(.0285, .03, (0, yb - .008, BZ), 'Y', 'dksteel', .002, 40))

# cradle under the barrel, slotted, carrying the bipod
crp = [(-.030, -.012), (-.024, -.030), (.024, -.030), (.030, -.012), (.030, .012), (.026, .012), (.026, -.010), (.021, -.025), (-.021, -.025), (-.026, -.010), (-.026, .012), (-.030, .012)]
cr = prism([(x, z + BZ - .024) for x, z in crp], .40, 'Y', (0, .555, 0), 'tan', 0)
for i in range(5): cut(cr, prism([(q[0] + .415 + i * .068, q[1] + BZ - .030) for q in rrect(.050, .013, .0062)], .1, 'X', (0, 0, 0), None, 0)); cut(cr, prism([(q[0], q[1] + .415 + i * .068) for q in rrect(.018, .050, .0085)], .02, 'Z', (0, 0, BZ - .052), None, 0))
finish(cr, .0010, 2, 30); a(cr); a(box((.066, .035, .045), (0, .368, BZ - .030), 'tan', .003)); a(box((.066, .045, .040), (0, .745, BZ - .034), 'tan', .003))
for sx in (-1, 1):
    for y in (.360, .376, .735, .755): a(bolt((sx * .034, y, BZ - .032), 'X', .0045, .003, 'dksteel', 'sock'))

# lower: trigger housing, guard, grip
a(prism([(-.285, .028), (-.02, .012), (.075, .012), (.085, .030)], .052, 'X', (0, 0, 0), 'tan', .003))
g = []
for i, (z, y, l, w) in enumerate([(.018, .002, .056, .031), (.0, -.004, .049, .032), (-.025, -.014, .045, .034), (-.055, -.027, .047, .035), (-.085, -.040, .051, .034), (-.102, -.047, .054, .033), (-.108, -.049, .050, .029)]):
    g.append([V((w / 2 * math.copysign(abs(math.cos(t)) ** .62, math.cos(t)), y + l / 2 * math.copysign(abs(math.sin(t)) ** .72, math.sin(t)) + (.0028 * math.sin(i * 2.4) if math.sin(t) > .6 else 0), z)) for t in [2 * math.pi * k / 28 for k in range(28)]])
a(loft(g, 'poly', angle=60)); a(tube([(0, .030, .014), (0, .030, -.012), (0, .040, -.030), (0, .062, -.033), (0, .082, -.024), (0, .086, .012)], .0042, 'park', 10))
a(prism([(.046, .012), (.056, .012), (.055, -.004), (.050, -.018), (.0455, -.019), (.048, -.006)], .009, 'X', (0, 0, 0), 'dksteel', .0018))

# box magazine: folded steel with ribs, slightly raked
mg = [prism([(.092, .035), (.258, .035), (.262, -.125), (.104, -.140)], .050, 'X', (0, 0, 0), 'olive', .006, 3)]
for i in range(3): mg.append(prism([(.122 + i * .042, .010), (.134 + i * .042, .010), (.140 + i * .042, -.112), (.128 + i * .042, -.114)], .0555, 'X', (0, 0, 0), 'olive', .0028, 2))
mg += [prism([(.098, -.134), (.268, -.119), (.268, -.129), (.098, -.145)], .058, 'X', (0, 0, 0), 'dksteel', .0025), box((.018, .012, .040), (0, .268, .004), 'dksteel', .003, rot=(8, 0, 0))]
mg.append(cyl(.0105, .085, (0, .155, .046), 'Y', 'brass', .001, 24)); mg.append(lathe([(.0100, 0), (.0100, .018), (.0075, .045), (.003, .063), (0, .066)], (0, .197, .046), 'Y', 'copper', 24))
mag = join(mg, 'mag')

# stock: two rails, cheek pad, ribbed recoil pad, rear monopod
for sx in (-1, 1): a(cyl(.0105, .235, (sx * .022, -.395, BZ + .010), 'Y', 'dksteel', .001, 24))
a(box((.074, .040, .086), (0, -.305, .072), 'tan', .005, 3)); a(prism([(-.505, .115), (-.478, .115), (-.470, .02), (-.478, -.095), (-.497, -.100), (-.512, .0)], .046, 'X', (0, 0, 0), 'tan', .005, 3))
a(prism([(-.480, -.020), (-.330, .030), (-.325, .044), (-.345, .046), (-.480, .006)], .024, 'X', (0, 0, 0), 'tan', .004, 3))
pad = prism([(-.507, .120), (-.502, .0), (-.492, -.106), (-.512, -.110), (-.534, -.080), (-.540, .0), (-.536, .095), (-.522, .122)], .056, 'X', (0, 0, 0), 'rubber', 0)
for i in range(9): cut(pad, raw_box((.08, .016, .005), (0, -.535, -.075 + i * .021)))
finish(pad, .002, 2); a(pad)
ch = []
for i in range(9):
    y = -.450 + i * .0165; q = .004 * math.sin(i * 1.1) ; e = .006 if i in (0, 8) else 0
    ch.append([V(((.036 - e * .6 + .0012 * math.sin(i * 2.7 + k)) * math.cos(t), y, BZ + .024 + (.026 - e + .001 * math.sin(i * 1.9)) * math.sin(t) + .002)) for k, t in enumerate([math.pi * 2 * k / 24 for k in range(24)])])
a(loft(ch, 'blackweb', angle=80))
for y in (-.43, -.345): a(lathe([(.0365, -.009), (.0385, -.008), (.0385, .008), (.0365, .009)], (0, y, BZ + .024), 'Y', 'webbing', 32)); a(box((.004, .026, .024), (.039, y, BZ + .02), 'dksteel', .001))
a(cyl(.0085, .10, (0, -.488, -.135), 'Z', 'dksteel', .001, 20)); a(cyl(.0135, .035, (0, -.488, -.110), 'Z', 'park', .002, 24)); a(cyl(.019, .010, (0, -.488, -.188), 'Z', 'rubber', .002, 24))

# carry handle, sling loops and a webbing sling slack along the left side
hx = R(35); hv = lambda y, r: (-math.sin(hx) * r, y, BZ + math.cos(hx) * r)
a(tube([hv(.41, .035), hv(.415, .072), hv(.44, .094), hv(.50, .097), hv(.56, .094), hv(.585, .072), hv(.59, .035)], .0055, 'dksteel', 12)); k = [hv(.455 + .09 * i / 6, .0965) for i in range(7)]; a(tube(k, lambda t: .0125 + .0012 * math.sin(t * 40), 'rubber', 18, res=4))
for y in (.41, .59): a(lathe([(.0385, -.010), (.042, -.009), (.042, .009), (.0385, .010)], (0, y, BZ), 'Y', 'park', 40))
a(tube([(-.040, -.30, .05), (-.052, -.30, .046), (-.052, -.30, .022), (-.040, -.30, .018)], .003, 'dksteel', 8)); a(tube([(-.034, .72, .06), (-.048, .72, .056), (-.048, .72, .034), (-.034, .72, .030)], .003, 'dksteel', 8))
sl = []
for i in range(41):
    t = i / 40; y = -.30 + 1.02 * t; z = .024 - .16 * math.sin(math.pi * t) ** 1.2 * (1 + .12 * math.sin(t * 7)); x = -.052 - .018 * math.sin(math.pi * t) - .004 * math.sin(t * 19); tw = .25 * math.sin(t * 5)
    d = V((math.sin(tw), 0, math.cos(tw))) * .0165; n_ = V((math.cos(tw), 0, -math.sin(tw))) * .0011; c = V((x, y, z)); sl.append([c - d - n_, c + d - n_, c + d + n_, c - d + n_])
a(loft(sl, 'webbing', angle=60))

# long scope on two rings
SZ = BZ + .118; SY = .055; pr = [(0, -.185), (.0205, -.185), (.0225, -.180), (.0225, -.128), (.0212, -.126), (.0212, -.118), (.0225, -.116), (.0225, -.105), (.0175, -.088), (.0170, -.085), (.0170, .075), (.0180, .080), (.0325, .150), (.0342, .158), (.0342, .245), (.0352, .247), (.0352, .262), (.0342, .264), (.0342, .335), (.0325, .337), (.0315, .335), (.0315, .29), (0, .29)]
a(lathe(pr, (0, SY, SZ), 'Y', 'parkdark', 56, angle=30))
for x, ax, l in ((0, 'Z', .034), (.034, 'X', .030)):
    c = (0, SY + .012, SZ + .022) if ax == 'Z' else (.022, SY + .012, SZ); top = (0, SY + .012, SZ + .040) if ax == 'Z' else (.040, SY + .012, SZ)
    a(cyl(.0140, .02, c, ax, 'parkdark', .001, 32)); kn = cyl(.0165, .022, top, ax, 'parkdark', .0012, 40); a(kn)
    for i in range(24): t = 2 * math.pi * i / 24; q = (.0168 * math.cos(t), .0168 * math.sin(t)); a(box((.0016, .0016, .016) if ax == 'Z' else (.016, .0016, .0016), (q[0], SY + .012 + q[1], SZ + .040) if ax == 'Z' else (.040, SY + .012 + q[0], SZ + q[1]), 'parkdark', .0004, 1, density=.5))
a(box((.048, .052, .046), (0, SY + .012, SZ), 'parkdark', .012, 3)); a(cyl(.0245, .020, (0, SY - .150, SZ), 'Y', 'rubber', .003, 44))
for y in (-.055, .165 - .10):
    a(lathe([(.0168, -.012), (.0225, -.011), (.0225, .011), (.0168, .012)], (0, SY + y, SZ), 'Y', 'park', 40)); a(box((.028, .024, SZ - BZ - .062), (0, SY + y, (SZ + BZ + .036) / 2), 'park', .0025)); a(box((.045, .026, .012), (0, SY + y, BZ + .054), 'park', .002))
    for sx in (-1, 1):
        a(box((.010, .022, .012), (sx * .0245, SY + y, SZ), 'park', .0015))
        for q in (-.006, .006): a(bolt((sx * .0245, SY + y + q, SZ + .007), 'Z', .0032, .003, 'steel', 'sock'))
    a(cyl(.0062, .014, (.028, SY + y, BZ + .054), 'X', 'dksteel', .001, 6))
a(text('AT-20   20 MM   CAL. 20x110', .0085, (-.0403, .15, .100), (90, 0, -90), 'white', .0001)); a(text('SN 0417', .007, (-.0403, .30, .098), (90, 0, -90), 'white', .0001)); a(text('TESSIE', .024, (-.0292, .06, .112), (90, 0, -90), 'white', .00015)) if False else None

body = join(A, 'body')
# bipod: two sprung legs, each on its own hinge
def leg(sx):
    L = []; top = V((0, 0, 0)); tilt = R(23) * sx
    L.append(cyl(.0135, .030, (0, 0, 0), 'Y', 'park', .002, 28)); L.append(cyl(.0095, .19, (0, 0, -.105), 'Z', 'dksteel', .001, 22)); L.append(cyl(.0130, .030, (0, 0, -.185), 'Z', 'park', .002, 26)); L.append(cyl(.0068, .15, (0, 0, -.265), 'Z', 'steel', .0008, 18))
    for i in range(6): L.append(cyl(.0074, .004, (0, 0, -.215 - i * .016), 'Z', 'dksteel', .0008, 18))
    L.append(cyl(.0045, .022, (0, .012, -.185), 'Y', 'dksteel', .001, 14)); L.append(prism([(-.030, -.352), (.034, -.352), (.040, -.344), (.012, -.330), (-.012, -.330), (-.030, -.344)], .030, 'X', (0, 0, 0), 'park', .002)); L.append(box((.034, .060, .007), (0, .002, -.354), 'rubber', .002))
    o = join(L, 'bipodL' if sx < 0 else 'bipodR'); o.data.transform(Matrix.Rotation(-tilt, 4, 'Y')); o.location = (sx * .030, .745, BZ - .048); return o
legs = [leg(-1), leg(1)]
glass = join([lathe([(0, .0), (.012, .0015), (.0315, .006)][::-1], (0, SY + .292, SZ), 'Y', None, 40), lathe([(0, 0), (.0198, .002)], (0, SY - .1855, SZ), 'Y', None, 40, rot=(180, 0, 0))], 'glass'); solid(glass, simple('lens', (.02, .012, .03), .03, 0))
for n, p in dict(grip=(0, -.004, -.02), fore=(-.0, .235, -.075), muzzle=(0, yb + .215, BZ), sight=(0, SY - .185, SZ), eject=(.045, .165, BZ + .008), mag=(0, .18, -.05), butt=(0, -.54, .02), bipod=(0, .745, BZ - .048)).items(): empty(n, p)
objs = [body, mag] + legs
print('tris', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons))
if 'shape' in sys.argv: shot(SCR + 'shots/at20_shape.png', (1, .7, .35), lens=80, spp=24, res=(1400, 700)); shot(SCR + 'shots/at20_shape2.png', (-1, -.9, .4), (0, 0, .06), .95, lens=50, spp=24, res=(1400, 800)); sys.exit()
P = join(objs, 'tmp') if False else None
# one shared atlas over the four parts
import bmesh as _b
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = body
for o in objs:
    at = o.data.attributes.get('dens'); 
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0012, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
bake(objs, 'gear_at20', 512 if fast else 2048)
export(REPO + 'assets/models/gear_at20.glb', 80)
shot(SCR + 'shots/at20_a.png', (1, .7, .35), lens=80, spp=24, res=(1400, 700)); shot(SCR + 'shots/at20_b.png', (-1, -.9, .4), (0, 0, .06), .95, lens=50, spp=24, res=(1400, 800))
