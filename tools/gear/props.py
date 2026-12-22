# Loadout gear for the van and the hands, one atlas. Each item is its own node, base at the origin, front +Y, up +Z.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
import random
reset(); rnd = random.Random(11); ITEMS = {}
def zinc(n): c = n.mix(n.ramp(n.noise(40, 7, .7), .35, .7), (.42, .42, .41), (.27, .265, .25)); k = n.ramp(n.noise(30, 7, .75, off=5), .62, .70); c = n.mix(k, c, (.16, .075, .03)); n.bake(c, n.fmix(k, .42, .9), n.inv(k), n.noise(200, 3, .6), .0002)
def mud(n): w = n.noise(28, 8, .7); c = n.mix(w, (.040, .026, .016), (.115, .080, .052)); g = n.ramp(n.noise(160, 3, .5, off=4), .66, .72); c = n.mix(g, c, (.22, .19, .16)); n.bake(c, n.add(.55, n.mul(w, .3)), 0, n.add(w, n.mul(g, .3)), .006)
def jute(base): 
    def f(n): m = n.noise(14, 6, .7); s = n.noise(400, 3, .7, (1, 1, .06)); n.bake(n.mix(n.mul(m, s), [b * .35 for b in base], [min(1, b * 1.7) for b in base]), .96, 0, None, bevel=0)
    return f
def tapeit(n): c = n.mix(n.noise(60, 5, .7), (.56, .50, .36), (.70, .64, .48)); c, r, d = dusty(n, c, .8, .3); n.bake(c, r, 0, n.noise(500, 2, .5, (1, .1, 1)), .0002)
def paperred(n): c = n.mix(n.noise(30, 6, .7), (.36, .030, .022), (.50, .060, .040)); c = n.mix(n.mul(n.edge(.002), .7), c, (.62, .42, .34)); c, r, d = dusty(n, c, .72, .35); n.bake(c, r, 0, n.noise(300, 3, .6), .0002)
def nylon(base):
    def f(n): x, y, z = n.xyz(); g = n.mx(n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', n.mul(n.add(x, z), 160)), .5)), .42, .49), n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', n.mul(n.add(y, n.mul(z, .7)), 160)), .5)), .42, .49)); m = n.noise(7, 6, .6); c = n.mix(m, [b * .75 for b in base], [b * 1.25 for b in base]); c = n.mix(n.mul(g, .35), c, [b * 1.7 for b in base]); c, r, d = dusty(n, c, .62, .2); n.bake(c, r, 0, n.add(n.mul(g, .5), n.mul(n.noise(30, 6, .7), 3)), .0010)
    return f
LIB.update(zinc=zinc, mud=mud, jute1=jute((.30, .235, .125)), jute2=jute((.16, .15, .075)), jute3=jute((.21, .115, .055)), jute4=jute((.085, .070, .045)), leaf=jute((.36, .15, .045)), tapeit=tapeit, paperred=paperred, nylon=nylon((.10, .11, .115)), nylon2=nylon((.17, .155, .115)), ink=flat((.03, .035, .05), .8), hose=plastic((.055, .10, .13), .35, .1), shellg=metal_coat((.165, .165, .150), wear=(.05, .05, .05), rough=.55, edge=.0009, amt=.5, dust=.15), magn=metal_coat((.05, .052, .055), wear=(.42, .41, .40), rough=.5, metal=.3, edge=.0010, dust=.2), oliveb=metal_coat((.090, .096, .055), rough=.62, amt=.8, dust=.35), redl=flat((.5, .03, .02), .3), grn=flat((.05, .35, .08), .3))
def item(id, parts, extra=()): o = join(parts, id); ITEMS[id] = [o] + list(extra); return o
def scan(name, keep=None, scale=1, tris=9000, rot=(0, 0, 0)):
    ms = import_glb(SCR + 'dl/%s/%s.gltf' % (name, name), keep); lo, hi = bounds(ms); c = V(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); tot = sum(len(p.vertices) - 2 for m in ms for p in m.data.polygons)
    for m in ms:
        m.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-c))
        if tot > tris * 1.15: d = m.modifiers.new('d', 'DECIMATE'); d.ratio = tris / tot; apply_mods(m)
        adopt(m); place(m, (0, 0, 0), rot)
    return ms
def adopt(o):
    for sl in o.material_slots:
        m = sl.material
        if m is None or m.get('kit'): continue
        t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); src = lambda k: (p.inputs[k].links[0].from_socket if p.inputs[k].links else None)
        for n in list(t.nodes):
            if n.type == 'NORMAL_MAP': n.uv_map = 'src'
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = 'src'; t.links.new(q.outputs[0], n.inputs[0])
        c = t.nodes.new('ShaderNodeEmission'); c.name = 'E_col'; bc = src('Base Color'); t.links.new(bc, c.inputs[0]) if bc else setattr(c.inputs[0], 'default_value', p.inputs['Base Color'].default_value)
        k = t.nodes.new('ShaderNodeCombineColor'); a = t.nodes.new('ShaderNodeTexImage'); a['mask'] = 1; q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = 'uv'; t.links.new(q.outputs[0], a.inputs[0]); q = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs[0], q.inputs[0]); t.links.new(q.outputs[0], k.inputs[0])
        for i, nm in ((1, 'Roughness'), (2, 'Metallic')): v = src(nm); t.links.new(v, k.inputs[i]) if v else setattr(k.inputs[i], 'default_value', p.inputs[nm].default_value)
        e = t.nodes.new('ShaderNodeEmission'); e.name = 'E_orm'; t.links.new(k.outputs[0], e.inputs[0]); p.name = 'P'; out.name = 'O'; m['kit'] = 1
    o.data.uv_layers[0].name = 'src'; u = o.data.uv_layers.new(name='uv'); n = len(o.data.uv_layers['src'].data) * 2; buf = [0] * n; o.data.uv_layers['src'].data.foreach_get('uv', buf); o.data.uv_layers['uv'].data.foreach_set('uv', buf)
def nup(o, r=1.0): # not used in the atlas: own material, no pack
    return o

# ---------- paper map, half unfolded, with the compass on it ----------
gx_, gy_ = 24, 32; W_, H_ = .30, .40; pts = []
for j in range(gy_ + 1):
    for i in range(gx_ + 1):
        x = (i / gx_ - .5) * W_; y = (j / gy_ - .5) * H_; z = .010 * abs(((i / gx_ * 3) % 2) - 1) + .016 * abs(((j / gy_ * 2) % 2) - 1) + .003 * math.sin(i * .6 + j * .3); pts.append((x * .97, y * .97, z + .003))
mp = mesh('mapsheet', pts, [(j * (gx_ + 1) + i, j * (gx_ + 1) + i + 1, (j + 1) * (gx_ + 1) + i + 1, (j + 1) * (gx_ + 1) + i) for j in range(gy_) for i in range(gx_)]); u = mp.data.uv_layers.new(name='uv')
for l in mp.data.loops: k = l.vertex_index; u.data[l.index].uv = ((k % (gx_ + 1)) / gx_ * .75 + .12, (k // (gx_ + 1)) / gy_)
if mp.data.polygons[0].normal.z < 0: mp.data.flip_normals()
smooth_angle(mp, 60); mm = simple('map', (.8, .78, .7), .85); mm.use_backface_culling = False; solid(mp, mm)
cp = scan('seadogs_compass', tris=7000, scale=.86)
for m in cp: place(m, (.055, -.085, .017), (0, 0, 25))
item('map', cp, [mp])
# ---------- binoculars ----------
b = scan('binoculars', lambda n: 'strap' not in n, tris=12000); item('binos', b)
# ---------- jar of mud and ash ----------
jar = lathe([(0, .004), (.028, .004), (.030, .010), (.030, .066), (.026, .076), (.026, .086)], (0, 0, 0), 'Z', 'mud', 40); P = [jar, lathe([(0, .064), (.030, .064)], (0, 0, 0), 'Z', 'mud', 40)] ; lid = lathe([(.0325, .080), (.0345, .081), (.0345, .096), (.0330, .098), (.029, .0985), (.0285, .0975), (0, .0975)], (0, 0, 0), 'Z', 'zinc', 48, angle=30); P.append(lid)
for i in range(40): t = 2 * math.pi * i / 40; P.append(box((.0012, .0016, .011), (.0345 * math.cos(t), .0345 * math.sin(t), .0885), 'zinc', .0003, 1, rot=(0, 0, math.degrees(t)), density=.6))
P.append(lathe([(.0372, .026), (.0375, .0265), (.0375, .0495), (.0372, .050)], (0, 0, 0), 'Z', 'tapeit', 30, sweep=130, start=205)); P.append(text('MUD + ASH', .0095, (0, -.0385, .038), (90, 0, 0), 'ink', .0002))
for i in range(9): a = i * .9; P.append(lathe([(0, .002), (.004, .0015), (.006, 0), (0, 0)], (.0372 * math.cos(a), .0372 * math.sin(a), .02 + .012 * (i % 4)), 'Z', 'mud', 10, rot=(0, 90, math.degrees(a)), density=.8))
gls = lathe([(0, 0), (.032, 0), (.0355, .004), (.0365, .010), (.0365, .066), (.034, .072), (.0300, .078), (.0300, .095)], (0, 0, 0), 'Z', None, 44); solid(gls, simple('jar', (.35, .42, .40), .05, 0, .20)); item('mud', P, [gls])
# ---------- road flares ----------
def fl(x, z, r=0, L=.245): return [lathe([(0, -L / 2), (.0120, -L / 2), (.0125, -L / 2 + .002), (.0125, L / 2 - .045), (.0125, L / 2 - .044)], (x, 0, z), 'Y', 'paperred', 30, rot=(0, r, 0)), lathe([(.0125, L / 2 - .046), (.0142, L / 2 - .045), (.0142, L / 2 - .003), (.0130, L / 2), (0, L / 2)], (x, 0, z), 'Y', 'redl', 30), cyl(.0132, .004, (x, L / 2 - .052, z), 'Y', 'black', .0005, 26), text('ROAD FLARE 15 MIN', .0085, (x, -.045, z + .0128), (0, 0, 90), 'black', .0001), lathe([(.0126, -.012), (.0129, -.011), (.0129, .011), (.0126, .012)], (x, -.085, z), 'Y', 'tapeit', 26)]
P = fl(-.0133, .0128) + fl(.0133, .0128) + fl(0, .0358)
for y in (-.06, .035): P.append(tube([V((.0265 * math.cos(a) * (1.02 if math.sin(a) < .3 else .62), y + .002 * math.sin(a * 2), .0205 + .0290 * math.sin(a) * (.78 if math.sin(a) < 0 else 1.0))) for a in [2 * math.pi * k / 20 for k in range(20)]], .0018, 'rubber', 8, closed=True, res=2))
item('flare', P); item('flare1', [place(q, (0, 0, -.0128)) for q in fl(0, .0128)])
# ---------- wind-up noisemaker: tape player, crank, tin horn ----------
P = scan('portable_cassette_player', lambda n: n != 'portable_cassette_player_casette', tris=6500, scale=.95); P = [place(p, (0, 0, .002), (0, 0, 0)) for p in P]
P += [cyl(.019, .012, (.048, .026, .062), 'Y', 'dksteel', .002, 30), tube([(.048, .034, .062), (.048, .048, .062), (.075, .050, .078), (.088, .050, .086)], .0028, 'steel', 10, res=4), lathe([(0, -.016), (.005, -.015), (.0075, 0), (.005, .015), (0, .016)], (.090, .062, .087), 'Y', 'redl', 20)]
P += [lathe([(.010, 0), (.012, .004), (.017, .020), (.032, .040), (.034, .041), (.0315, .040), (.016, .020), (.010, .004)], (-.035, .012, .124), 'Z', 'zinc', 36, rot=(28, -14, 0)), tube([(-.035, .015, .10), (-.035, .02, .115), (-.035, .012, .128)], .006, 'dksteel', 12)]
for i, c in enumerate(('redl', 'poly', 'hose')): P.append(tube([(-.035 + i * .004, .018, .12), (-.012 + i * .012, .045, .112 + i * .006), (.02 + i * .007, .042, .09), (.044, .034, .070)], .0011, c, 7, res=6))
P += [lathe([(.0665, -.010), (.0672, -.0095), (.0672, .0095), (.0665, .010)], (0, 0, 0), 'X', 'tapeit', 4)] if 0 else []; P.append(box((.158, .046, .017), (0, 0, .045), 'tapeit', .002)) if 0 else None
item('radio_scrap', P)
# ---------- smart glasses ----------
P = []; front = []
def fr(s): return V((.072 * math.sin(s), -.052 * (1 - math.cos(s)) * 1.05, 0))
top = [fr(-1.15 + 2.3 * i / 30) for i in range(31)]
R_ = []
for i, p in enumerate(top): t = -1.15 + 2.3 * i / 30; o_ = V((math.sin(t), math.cos(t), 0)); h = .0105 if abs(t) < .16 else .0068; R_.append([p + o_ * a + V((0, 0, .044 + b)) for a, b in ((-.0030, 0), (.0034, 0), (.0040, h * .5), (.0030, h), (-.0024, h))])
P.append(loft(R_, 'poly', angle=40))
gl_ = []
for sx in (-1, 1):
    pr = []
    for i in range(17): s_ = sx * (.085 + (1.10 - .085) * i / 16); p = fr(s_); k = i / 16; bot = .044 - .041 * (1 - (2 * abs(k - .46)) ** 3.2 * .92) if 1 else 0; pr.append([p + V((0, 0, .046)), p + V((0, 0, .046 * .5 + bot * .5)), p + V((0, 0, bot))])
    v = [q for r in pr for q in r]; f = [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for i in range(16) for j in range(2)]; g = mesh('lens', v, f); m_ = g.modifiers.new('s', 'SOLIDIFY'); m_.thickness = .0019; apply_mods(g); finish(g, 0); smooth_angle(g, 50); gl_.append(solid(g, simple('visorlens', (.06, .045, .03), .04, 0, .55)))
    e = fr(sx * 1.13); hx = e.x; P.append(box((.0070, .020, .016), (hx, e.y - .008, .046), 'poly', .0025, 3)); P.append(prism([(e.y - .012, .0385), (e.y - .012, .0555), (e.y - .062, .056), (e.y - .100, .051), (e.y - .128, .036), (e.y - .140, .018), (e.y - .134, .017), (e.y - .118, .032), (e.y - .092, .041), (e.y - .060, .040)], .0075 , 'X', (hx + sx * .001, 0, 0), 'poly', .002, 2)); P.append(box((.0095, .034, .012), (hx + sx * .0032, e.y - .040, .048), 'magn', .003, 3)); P.append(tube([(sx * .008, -.002, .040), (sx * .0095, -.010, .032), (sx * .011, -.012, .024)], .0032, 'rubber', 10, res=4))
P += [box((.017, .010, .0115), (.058, -.0165, .0545), 'magn', .002, 2, rot=(0, 0, -46)), lathe([(0, 0), (.0032, 0), (.0040, .001), (.0040, .004), (.0032, .0045), (0, .003)], (.0625, -.0125, .0545), 'Y', 'black', 20, rot=(0, 0, -46)), tube([(-.0775, -.150, .02), (-.05, -.215, -.0 + .012), (0, -.232, .006), (.05, -.215, .012), (.0775, -.150, .02)], .0017, 'blackweb', 8, res=8)]
item('visor', P, [join(gl_, 'visor_glass')])
# ---------- recon quad ----------
P = []; secs = [(-.082, .012, .012, .034), (-.078, .023, .018, .034), (-.050, .030, .024, .035), (.0, .034, .027, .036), (.045, .031, .024, .036), (.075, .021, .017, .034), (.086, .010, .009, .032)]
P.append(loft([[V((w * math.copysign(abs(math.cos(t)) ** .55, math.cos(t)), y, z + h * math.copysign(abs(math.sin(t)) ** .62, math.sin(t)))) for t in [2 * math.pi * k / 32 for k in range(32)]] for y, w, h, z in secs], 'shellg', angle=50, uvangle=70))
P += [box((.040, .078, .016), (0, -.018, .061), 'magn', .004, 3), box((.030, .010, .006), (0, -.060, .063), 'poly', .002), box((.012, .003, .003), (0, .024, .0645), 'grn', .0005)]; [P.append(box((.030, .0018, .004), (0, -.044 + i * .006, .0695), 'magn', .0004, 1)) for i in range(8)]
rot_ = []
for sx in (-1, 1):
    for sy in (-1, 1):
        a = V((sx * .028, sy * .050, .040 + .004 * sy)); b_ = V((sx * .118, sy * .102, .046 + .006 * sy)); P.append(tube([a, a.lerp(b_, .5) + V((0, 0, .004)), b_], lambda t: .0082 - .0022 * t, 'shellg', 14, res=5)); P.append(cyl(.0105, .016, a, 'Z', 'magn', .002, 24)); P.append(cyl(.0125, .018, b_ + V((0, 0, .003)), 'Z', 'magn', .0018, 28)); P.append(cyl(.0133, .006, b_ + V((0, 0, .010)), 'Z', 'dksteel', .001, 28)); P.append(tube([b_ + V((0, 0, -.004)), b_ + V((sx * .004, sy * .004, -.034)), b_ + V((sx * .006, sy * .006, -.046))], .0036, 'shellg', 10, res=3)); 
        for i in range(6): t = 2 * math.pi * i / 6; P.append(cyl(.0012, .001, b_ + V((.009 * math.cos(t), .009 * math.sin(t), .0135)), 'Z', 'black', 0, 8))
        P.append(solid(box((.004, .008, .003), b_ + V((sx * .010, 0, -.005)), None, .001), simple('led', (.8, .1, .05), .3, 0, emit=(.6, .05, .02))) if sy > 0 else box((.004, .008, .003), b_ + V((sx * .010, 0, -.005)), 'grn', .001))
        bl = [cyl(.0052, .006, (0, 0, 0), 'Z', 'poly', .001, 16)]
        for q in (0, 1):
            R_ = []
            for i in range(9): t = i / 8; r = .005 + .072 * t; c = .0085 * (1 - .55 * t) * (.55 + 1.6 * min(t, .28)); tw = R(26 - 18 * t); d = V((0, 1, 0)); R_.append([V((r, c * s_ * math.cos(tw) + .001, c * s_ * math.sin(tw) * (1 if (sx * sy) > 0 else -1) + h_ + .001)) for s_, h_ in ((-1, 0), (0, .0010), (1, 0), (0, -.0006))])
            o = loft(R_, 'poly', angle=70); bl.append(place(o, (0, 0, 0), (0, 0, 180 * q + 35 * sx)))
        p_ = join(bl, 'rotor%d' % len(rot_)); p_.location = b_ + V((0, 0, .0175)); rot_.append(p_)
gm = [box((.030, .010, .008), (0, .092, .040), 'magn', .002), tube([(-.019, .092, .040), (-.021, .094, .028), (-.0165, .098, .0215)], .0026, 'magn', 10, res=4), lathe([(0, -.014), (.0135, -.012), (.0155, -.004), (.0155, .008), (.0135, .011), (.0125, .0115), (.0115, .0090), (0, .0095)], (0, .098, .0215), 'Y', 'shellg', 36, angle=35), cyl(.004, .034, (0, .098, .0215), 'X', 'magn', .001, 16)]; P += gm
ln = solid(lathe([(0, .002), (.0085, .0008), (.0115, 0)][::-1], (0, .1068, .0215), 'Y', None, 28), simple('lens', (.02, .012, .03), .03)); P += [text('RQ-4', .009, (.0325, .002, .040), (90, 0, 90), 'black', .0002), tube([(-.012, -.080, .040), (-.012, -.094, .055), (-.012, -.098, .085)], .0016, 'rubber', 8, res=4)]
item('drone', P, rot_ + [ln])
# ---------- hacking deck: a rugged slate standing on its kick ----------
P = []; dk = []; A = dk.append
A(box((.232, .152, .016), (0, 0, 0), 'magn', .006, 3)); sc = prism(rrect(.180, .112, .003, cx=-.012, cy=.006), .004, 'Z', (0, 0, .0085), 'black', .0008); A(sc)
for sx in (-1, 1):
    for sy in (-1, 1): A(box((.040, .040, .024), (sx * .102, sy * .062, 0), 'rubber', .008, 4))
A(box((.18, .012, .021), (0, .074, 0), 'rubber', .005, 3)); A(box((.18, .012, .021), (0, -.074, 0), 'rubber', .005, 3))
for i in range(5): A(box((.011, .013, .004), (.100, .034 - i * .0155, .0095), 'rubber', .002, 3))
for i in range(6): A(box((.018, .006, .003), (-.080 + i * .025, -.0615, .0092), 'poly', .0012))
A(cyl(.0085, .005, (.100, -.047, .0095), 'Z', 'dksteel', .001, 24)); [A(bolt((sx * .096, sy * .066, .0125), 'Z', .003, .002, 'dksteel', 'sock')) for sx in (-1, 1) for sy in (-1, 1)]
for i, x in enumerate((-.085, -.062)): A(cyl(.0052, .018, (x, .086, 0), 'Y', 'brass' if i else 'dksteel', .001, 18)); A(cyl(.0046, .105, (x, .146, 0), 'Y', 'rubber', .002, 16, r2=.0038))
A(box((.060, .030, .012), (.055, .088, -.001), 'poly', .003)); A(tube([(.055, .104, 0), (.062, .125, -.004), (.090, .128, -.010), (.128, .10, -.012), (.130, .05, -.010), (.118, .02, -.004)], .0024, 'rubber', 10, res=6)); A(prism([(-.045, -.010), (.045, -.010), (.050, -.003), (-.050, -.003)], .11, 'X', (0, 0, -.006), 'blackweb', .002)); A(text('KEEP DRY', .006, (-.012, -.0530, .0108), (0, 0, 0), 'white', .0001)); A(box((.036, .014, .0012), (.030, .0705, .0112), 'tapeit', .0003)); 
sg = mesh('screen', [(-.099, -.047, .0109), (.075, -.047, .0109), (.075, .059, .0109), (-.099, .059, .0109)], [(0, 1, 2, 3)]); u = sg.data.uv_layers.new(name='uv')
for l, q in zip(sg.data.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): u.data[l.index].uv = q
solid(sg, simple('deckscreen', (.01, .012, .012), .12, 0, emit=(.08, .22, .16))); place(sg, (0, 0, .034), (32, 0, 0)); ds = [place(o, (0, 0, .034), (32, 0, 0)) for o in dk]
ds += [tube([(-.05, .045, .062), (-.052, .098, .003), (.052, .098, .003), (.05, .045, .062)], .0025, 'dksteel', 10, res=1)]; item('deck', ds, [sg])
# ---------- jammer: a hard box of transmitters ----------
P = [box((.225, .150, .070), (0, 0, .037), 'oliveb', .010, 4), box((.232, .157, .010), (0, 0, .070), 'oliveb', .004, 2), box((.225, .150, .030), (0, 0, .088), 'oliveb', .010, 4)]
for i in range(15): P.append(box((.006, .150 * .86, .016), (-.0945 + i * .0135, 0, .108), 'magn', .001, 1))
P += [box((.205, .135, .006), (0, 0, .102), 'magn', .002)]
for i, (x, l) in enumerate(((-.085, .19), (-.030, .15), (.030, .22), (.085, .17))): P += [cyl(.0085, .012, (x, .060, .108), 'Z', 'brass', .001, 6), cyl(.0070, .012, (x, .060, .118), 'Z', 'dksteel', .001, 22), cyl(.0066, l, (x, .060, .122 + l / 2), 'Z', 'rubber', .003, 20, r2=.0050)]
P += [box((.110, .004, .045), (-.045, -.0765, .040), 'magn', .001), text('RF  HAZARD', .0095, (-.045, -.0787, .055), (90, 0, 0), 'white', .0002), box((.055, .004, .040), (.070, -.0765, .040), 'black', .002)]
for i in range(4): x = -.085 + i * .026; P += [cyl(.0042, .004, (x, -.079, .036), 'Y', 'steel', .0006, 6), tube([(x, -.080, .036), (x, -.092, .041 if i != 1 else .031)], .0018, 'steel', 8, res=1), cyl(.0024, .003, (x, -.079, .047), 'Y', 'redl' if i in (0, 2) else 'grn', .0006, 12)]
for sx in (-1, 1): P += [box((.018, .010, .030), (sx * .098, -.077, .070), 'dksteel', .003), box((.010, .020, .026), (sx * .1165, 0, .062), 'dksteel', .003)]
P.append(tube([(-.119, 0, .062), (-.128, .01, .13), (-.09, .02, .21), (0, .03, .232), (.09, .02, .21), (.128, .01, .13), (.119, 0, .062)], .0050, 'webbing', 10, res=6)); P.append(box((.050, .0015, .030), (.069, -.0792, .040), 'tapeit', 0)); P.append(text('ch 2 sticks', .0075, (.069, -.0803, .040), (90, 4, 0), 'ink', .0001)); item('jammer', P)
# ---------- ghillie, rolled and strapped ----------
P = [lathe([(0, -.17), (.060, -.168), (.078, -.15), (.083, -.05), (.080, .06), (.083, .14), (.066, .168), (0, .17)], (0, 0, .085), 'X', 'jute4', 30, density=.5)]
jm = ['jute1', 'jute2', 'jute3', 'jute4', 'jute1', 'jute2']; vs = {k: ([], []) for k in set(jm) | {'leaf'}}
for i in range(2300):
    x = rnd.uniform(-.175, .175); a = rnd.uniform(0, 2 * math.pi); rr = .080 * (1 - .22 * (abs(x) / .17) ** 6); p = V((x, rr * math.cos(a), .085 + rr * math.sin(a))); o_ = V((0, math.cos(a), math.sin(a))); d = (V((rnd.gauss(0, .55), -math.sin(a), math.cos(a))) * rnd.choice((-1, 1)) + o_ * .02 + V((0, 0, -.35))).normalized(); L = rnd.uniform(.035, .095); v, f = vs[rnd.choice(jm)]; w = rnd.uniform(.0016, .0036); s0 = len(v); side_ = d.cross(o_).normalized()
    for k in range(5):
        t = k / 4; q = p + d * L * t + o_ * (.011 * math.sin(t * 2.6) + rnd.uniform(-.0015, .003)) + V((0, 0, -.030 * t * t)); q.z = max(q.z, .002); ww = w * (1.1 - .7 * t); v += [q - side_ * ww, q + o_ * ww * .8, q + side_ * ww]
        if k: b0 = s0 + k * 3; f += [(b0 - 3, b0 - 2, b0 + 1, b0), (b0 - 2, b0 - 1, b0 + 2, b0 + 1)]
for i in range(46):
    x = rnd.uniform(-.16, .16); a = rnd.uniform(-.4, math.pi + .4); c = V((x, .096 * math.cos(a), .085 + .096 * math.sin(a))); o_ = V((rnd.gauss(0, .4), math.cos(a), math.sin(a))).normalized(); t1 = o_.cross(V((rnd.random(), rnd.random(), .3))).normalized(); t2 = o_.cross(t1); v, f = vs['leaf']; s0 = len(v); S_ = rnd.uniform(.011, .021); sh = [(0, -1), (.35, -.75), (.75, -.25), (.45, .1), (.55, .55), (.15, .6), (0, 1.05), (-.15, .6), (-.55, .55), (-.45, .1), (-.75, -.25), (-.35, -.75)]; v += [c + t1 * S_ * x_ + t2 * S_ * y_ + o_ * S_ * .35 * x_ * x_ for x_, y_ in sh]; f.append(tuple(s0 + k for k in range(12)))
for k, (v, f) in vs.items():
    o = mesh('st', v, f, k); u = o.data.uv_layers.new(name='uv')
    for l in o.data.loops: c = o.data.vertices[l.vertex_index].co; u.data[l.index].uv = (c.x * 1.0, (c.z + c.y) * 1.0)
    # strands share a small patch of colour: overlapping islands are fine, they are all thread
    for pl in o.data.polygons:
        cx = (pl.index * 37 % 97) / 97; cy = (pl.index * 53 % 89) / 89
        for j, li in enumerate(pl.loop_indices): u.data[li].uv = (cx * .05 + (.004 if j in (1, 2) else 0), cy * .05 + (.004 if j > 1 else 0))
    uvk = None; o['density'] = 1; o['strand'] = 1; smooth_angle(o, 80); P.append(o)
for x in (-.085, .085): P.append(tube([V((x, .092 * math.cos(a), .086 + .090 * math.sin(a))) for a in [2 * math.pi * k / 24 for k in range(24)]], .004, 'webbing', 8, closed=True, res=1)); P.append(box((.030, .010, .026), (x, -.094, .095), 'poly', .003))
item('ghillie', P)
# ---------- cooling suit: folded garment, tube net, pump ----------
P = []
for k, (w, d, h, z, r) in enumerate(((.30, .225, .036, .020, 0), (.292, .215, .032, .050, 1.5), (.285, .218, .030, .077, -1.2))):
    pts = []; nX, nY = 26, 18
    o = box((w, d, h), (0, 0, z), 'nylon', .013, 5, rot=(0, 0, r)); sub = o.modifiers.new('s', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1; sub.subdivision_type = 'SIMPLE'; apply_mods(o)
    for v in o.data.vertices: c = v.co; v.co += V((.0025 * math.sin(c.y * 60 + k), .003 * math.sin(c.x * 45 + k * 2), .0035 * math.sin(c.x * 31 + c.y * 47 + k * 3) + .002 * math.sin(c.x * 90)))
    smooth_angle(o, 60); P.append(o)
for i in range(6): y = -.085 + i * .034; P.append(tube([(-.150, y, .040), (-.147, y, .085), (-.13, y, .0955)] + [(-.10 + j * .04, y + .004 * math.sin(j * 1.7 + i), .0955 + .001 * math.sin(j)) for j in range(6)] + [(.13, y, .0955), (.146, y, .085), (.149, y, .045)], .0030, 'hose', 9, res=4))
P += [box((.098, .072, .046), (.055, -.020, .119), 'magn', .007, 3), box((.070, .050, .004), (.055, -.020, .143), 'poly', .002), cyl(.017, .006, (.040, -.020, .146), 'Z', 'poly', .001, 30), box((.018, .010, .004), (.076, -.010, .146), 'black', .001), cyl(.0024, .003, (.076, -.032, .146), 'Z', 'grn', .0005, 12), text('CORE COOL  2L', .0065, (.055, -.0565, .120), (90, 0, 0), 'white', .0001)]
for i, (dx, c) in enumerate(((-.012, 'hose'), (.012, 'redl'))): P += [cyl(.0062, .016, (.055 + dx, .022, .122), 'Y', 'steel', .001, 18), tube([(.055 + dx, .026, .122), (.052 + dx, .060, .124), (-.02 + dx, .085, .104 + i * .008), (-.09, .060 + dx, .102 + i * .004), (-.105, .0 + dx, .101), (-.10, -.06, .099)], .0042, c, 10, res=8)]
P += [prism([(-.115, 0), (.115, 0), (.115, .0015), (-.115, .0015)], .026, 'X', (-.085, 0, .0975), 'blackweb', .0003), box((.034, .024, .008), (-.085, -.055, .1005), 'poly', .003)]
item('suit', P)
# ---------- belt of 20 mm and a stripper of .30 ----------
def round20(x, y, z, k=1): return [lathe([(0, 0), (.0118, 0), (.0118, .003), (.0104, .0045), (.0104, .006), (.0122, .0075), (.0119, .098), (.0102, .108), (.0102, .112), (.0100, .150), (.0075, .168), (.003, .180), (0, .181)][:9], (x, y, z), 'Z', 'brass', 28), lathe([(.0100, .110), (.0100, .144), (.0072, .164), (.0025, .180), (0, .181)], (x, y, z), 'Z', 'park', 28), lathe([(.01005, .128), (.0103, .1285), (.0103, .134), (.01005, .1345)], (x, y, z), 'Z', 'redl', 28)]
item('ammo20', sum([round20(-.042 + i * .028, .0, 0) for i in range(4)], []) + [box((.125, .030, .012), (0, 0, .040), 'webbing', .003)])

objs = [o for L in ITEMS.values() for o in L]; atl = [o for o in objs if any(m and m.get('kit') for m in o.data.materials)]
for o in objs:
    for m in list(o.data.materials): pass
print('tris', {k: sum(len(p.vertices) - 2 for o in L for p in o.data.polygons) for k, L in ITEMS.items()}, flush=True)
def spread():
    x = 0; out = {}
    for i, (k, L) in enumerate(ITEMS.items()):
        for o in L: out[o] = o.location.copy(); o.location = o.location + V(((i % 5) * .40, -(i // 5) * .42, 0))
    bpy.context.view_layer.update(); return out
if 'shape' in sys.argv: spread(); shot(SCR + 'shots/props_shape.png', (.15, -1, .9), lens=60, spp=12, res=(1400, 900), dist=2.4); sys.exit()
for o in atl:
    if not o.data.uv_layers.get('uv'): print('NO UV', o.name)
    for l in [l for l in o.data.uv_layers if l.name not in ('uv', 'src')]: o.data.uv_layers.remove(l)
    o.data.uv_layers.active = o.data.uv_layers['uv']; o.data.uv_layers['uv'].active_render = True
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in atl]; bpy.context.view_layer.objects.active = atl[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
gh = ITEMS['ghillie'][0]; u = gh.data.uv_layers['uv'].data; at = gh.data.attributes['dens']
strand = {i for i, m in enumerate(gh.data.materials) if m.name.startswith(('jute', 'leaf'))}
# threads all share a narrow strip at the right edge; everything else is packed into the rest
thr = {p.index for p in gh.data.polygons if p.material_index in strand and len(p.vertices) in (4, 12) and at.data[p.index].value == 1}; print('threads', len(thr), flush=True)
bpy.ops.object.mode_set(mode='OBJECT')
for o in atl:
    for p in o.data.polygons: p.hide = o is gh and p.index in thr
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0010, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); print('packed', flush=True)
for o in atl:
    for p in o.data.polygons: p.hide = False
    for x in list(o.data.vertices) + list(o.data.edges): x.hide = False
    uvs = o.data.uv_layers['uv'].data
    for p in o.data.polygons:
        t = o is gh and p.index in thr; cx = (p.index * 37 % 7) / 7; cy = (p.index * 53 % 997) / 997
        for j, li in enumerate(p.loop_indices):
            q = uvs[li].uv; uvs[li].uv = (.972 + cx * .024 + (.0016 if j in (1, 2) else 0), .004 + cy * .985 + (.0016 if j > 1 else 0)) if t else (q[0] * .966, q[1] * .966)
back = spread()
bake(atl, 'gear_kit', 2048, edge=.0013, cav=.012, far=.10)
for o, l in back.items(): o.location = l
for o in atl:
    if o.data.uv_layers.get('src'): o.data.uv_layers.remove(o.data.uv_layers['src'])
for k, L in ITEMS.items():
    for o in L[1:]: o.parent = L[0]
export(REPO + 'assets/models/gear_kit.glb', 80)
for i, (k, L) in enumerate(ITEMS.items()): L[0].location = L[0].location + V(((i % 5) * .40, -(i // 5) * .42, 0))
shot(SCR + 'shots/props.png', (.15, -1, .9), lens=60, spp=24, res=(1600, 1000), dist=2.4)
