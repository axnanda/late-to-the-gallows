# M4 family: nisu's CC0 rifle re-surfaced with worn anodising and paint, plus a suppressor, red dot and smart scope.
import os
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
reset(); K = .84
src = import_glb(os.environ.get('NH', '.') + '/src/get/m4b.glb')
nm = next(i for i in bpy.data.images if 'Normal' in i.name)
def withn(f): # keep the maker's normal map (screws, markings) under our wear
    def g(n):
        t = n.new('ShaderNodeTexImage'); t.image = nm; u = n.new('ShaderNodeUVMap'); u.uv_map = 'src'; n.t.links.new(u.outputs[0], t.inputs[0]); k = n.new('ShaderNodeNormalMap'); k.uv_map = 'src'; k.inputs[0].default_value = .5; n.t.links.new(t.outputs[0], k.inputs[1])
        f(n)
        for b in [b for b in n.t.nodes if b.type == 'BEVEL']: 
            if b.outputs[0].links and b.outputs[0].links[0].to_node.type in ('BUMP', 'BSDF_PRINCIPLED'): n.t.links.new(k.outputs[0], b.inputs[1])
    return g
LIB['anod'] = withn(metal_coat((.030, .030, .032), wear=(.40, .39, .38), rough=.44, metal=.35, edge=.0012, amt=.8, dust=.28)); LIB['anod2'] = metal_coat((.030, .030, .032), wear=(.40, .39, .38), rough=.44, metal=.35, edge=.0012, amt=.8, dust=.25)
LIB['fde'] = withn(metal_coat((.255, .195, .125), wear=(.06, .055, .05), rough=.6, edge=.0014, amt=.85, dust=.22)); LIB['fde2'] = metal_coat((.255, .195, .125), wear=(.06, .055, .05), rough=.6, edge=.0014, amt=.85, dust=.22)
LIB['polyn'] = withn(plastic((.032, .031, .030), .6, .32)); LIB['steeln'] = withn(bare((.32, .315, .31), .33, .15)); LIB['parkn'] = withn(metal_coat((.034, .034, .035), rough=.42, metal=.6, dust=.2))
LIB['scope'] = metal_coat((.060, .062, .060), wear=(.30, .30, .29), rough=.55, metal=.0, edge=.0011, amt=.7, dust=.22)
base = {}
mp = dict(Magazine='fde', Base='anod', Pistol_Grip='polyn', Charging_Handle='anod', Trigger='steeln', Firemode_Selector='parkn', Ejector_Lid='anod', Ejector_2='steeln', Barrel='parkn', Handguard='fde', Front_Sight='parkn', Muzzle_Exterior='parkn', Stock='fde')
ORG = V((0.001, -.232, -.020))
for o in src:
    if o.name not in mp: bpy.data.objects.remove(o); continue
    o.data.transform(Matrix.Scale(K, 4) @ Matrix.Translation(-ORG)); o.data.uv_layers[0].name = 'src'; u = o.data.uv_layers.new(name='uv'); o.data.uv_layers.active = u; u.active_render = True
    solid(o, M(mp[o.name])); active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.uv.smart_project(angle_limit=R(62), island_margin=0); bpy.ops.object.mode_set(mode='OBJECT')
    smooth_angle(o, 38); base[o.name] = o
def at(x, y, z): return V(((x - ORG.x) * K, (y - ORG.y) * K, (z - ORG.z) * K))
bore = at(0, 0, .077); BZ = bore.z; muz = at(0, .5, .077).y; rail = at(0, 0, .112).z; fsy = at(0, .26, 0).y; print('bore', BZ, 'muz', muz, 'rail', rail, 'front sight', at(0, .28, .155))
def clamp_mount(y, l, w=.030, mat='anod2'):
    r = [box((w, l, .007), (0, y, rail + .002), mat, .0012), prism([(-w / 2 - .002, -.006), (-w / 2 + .005, -.006), (-w / 2 + .006, .003), (-w / 2 - .002, .003)], l * .92, 'Y', (0, y, rail), mat, .0008), prism([(w / 2 + .003, -.006), (w / 2 - .005, -.006), (w / 2 - .006, .003), (w / 2 + .003, .003)], l * .92, 'Y', (0, y, rail), mat, .0008)]
    for q in (-1, 1): r.append(cyl(.0048, .007, (w / 2 + .006, y + q * l * .28, rail - .001), 'X', 'dksteel', .0008, 6)); r.append(cyl(.0026, w, (0, y + q * l * .28, rail - .001), 'X', 'dksteel', 0, 10))
    return r

# ---------- m4: suppressor, red dot, stubby grip, magazine tape ----------
E = []; e = E.append; L = .178
p = [(.0072, 0), (.0165, 0), (.0190, .0025)]
for y in (.012, .017, .022): p += [(.0190, y), (.0182, y + .0008), (.0182, y + .0025), (.0190, y + .0033)]
p += [(.0190, .150), (.0183, .1515), (.0183, .1545), (.0190, .156), (.0190, L - .003), (.0175, L), (.0068, L), (.0060, L - .002), (.0042, L - .012), (0, L - .013)]
e(lathe(p, (0, muz - .030, BZ), 'Y', 'parkdark', 56, angle=28))
for i in range(6): t = 2 * math.pi * i / 6; e(cyl(.0014, .002, (.0125 * math.cos(t), muz - .030 + L, BZ + .0125 * math.sin(t)), 'Y', 'black', .0002, 10))
wr = []
for i in range(47): # heat wrap: two turns of webbing with a rough edge
    t = i / 46; wr.append((.0205 + .0006 * math.sin(i * 1.7) + (.0004 if i % 6 < 3 else 0) - (.0012 if i in (0, 46) else 0), .036 + .094 * t))
e(lathe([(.0190, .036)] + wr + [(.0190, .130)], (0, muz - .030, BZ), 'Y', 'webbing', 48, angle=70))
for y in (.050, .083, .116): e(lathe([(.0208, -.0016), (.0217, -.0010), (.0217, .0010), (.0208, .0016)], (0, muz - .030 + y, BZ), 'Y', 'blackweb', 40)); e(box((.006, .005, .0045), (.0215, muz - .030 + y, BZ + .002), 'blackweb', .001))
DY = at(0, -.055, 0).y; DZ = .1455 # red dot
E += clamp_mount(DY, .040); e(prism([(-.015, rail + .004), (.015, rail + .004), (.0105, DZ - .012), (-.0105, DZ - .012)], .036, 'Y', (0, DY, 0), 'anod2', .0018))
for q in (-1, 1): e(prism([(q * .0125, rail + .008), (q * .0155, rail + .008), (q * .013, DZ - .016), (q * .010, DZ - .016)], .018, 'Y', (0, DY, 0), 'anod2', .0008))
e(lathe([(.0118, -.030), (.0150, -.030), (.0158, -.029), (.0158, -.022), (.0147, -.021), (.0147, .021), (.0158, .022), (.0158, .031), (.0150, .032), (.0125, .032), (.0125, .026), (.0118, .025), (.0118, -.030)], (0, DY, DZ), 'Y', 'scope', 48, angle=30))
e(cyl(.0088, .010, (0, DY + .004, DZ + .0185), 'Z', 'scope', .001, 28)); e(cyl(.0092, .008, (0, DY + .004, DZ + .0245), 'Z', 'scope', .0014, 24)); e(cyl(.0088, .010, (.0185, DY + .004, DZ), 'X', 'scope', .001, 28)); e(cyl(.0110, .012, (.0255, DY + .004, DZ), 'X', 'scope', .0012, 30)); e(box((.0012, .012, .0016), (.0318, DY + .004, DZ), 'black', .0002))
for i in range(18): t = 2 * math.pi * i / 18; e(box((.0095, .0014, .0014), (.0255, DY + .004 + .0111 * math.cos(t), DZ + .0111 * math.sin(t)), 'scope', .0004, 1))
GY = at(0, .30 - .06, 0).y - .02
grip = []
for i, (z, r) in enumerate([(.012, .0115), (.0, .0135), (-.02, .0142), (-.045, .0138), (-.062, .0150), (-.068, .0140)]): grip.append([V((r * .92 * math.cos(t), GY + r * math.sin(t) * 1.12 - z * .10, at(0, 0, .040).z - .012 + z)) for t in [2 * math.pi * k / 24 for k in range(24)]])
e(loft(grip, 'poly', angle=50)); e(box((.026, .044, .012), (0, GY, at(0, 0, .040).z - .004), 'poly', .003))
mg = base['Magazine'];
m4x = join(E, 'm4_kit')
dot = solid(join([lathe([(0, -.0015), (.0118, -.0002)], (0, DY - .026, DZ), 'Y', None, 32, rot=(180, 0, 0)), lathe([(0, 0), (.0125, 0)], (0, DY + .027, DZ), 'Y', None, 32)], 'm4_lens'), simple('dotlens', (.05, .02, .015), .03, 0, .25))

# ---------- smart: fire-control optic ----------
E = []; e = E.append; SY = at(0, -.085, 0).y; SZ = .166
E += clamp_mount(SY - .045, .032, .031, 'scope') + clamp_mount(SY + .055, .032, .031, 'scope')
for y in (SY - .045, SY + .055): # risers from the clamps up into the housing
    e(prism([(-.0135, rail + .003), (.0135, rail + .003), (.0105, rail + .013), (.0125, SZ - .024), (-.0125, SZ - .024), (-.0105, rail + .013)], .024, 'Y', (0, y, 0), 'scope', .0014, 2))
    for sx in (-1, 1): e(bolt((sx * .0118, y, SZ - .033), 'X', .0024, .0016, 'dksteel', 'sock'))
hs = lambda w, h, c, z: [(-w, -h + c), (-w + c, -h), (w - c, -h), (w, -h + c), (w, h - c * 1.4), (w - c * 1.4, h), (-w + c * 1.4, h), (-w, h - c * 1.4)]
hous = prism([(x, y + SZ) for x, y in hs(.0275, .0290, .009, 0)], .165, 'Y', (0, SY + .005, 0), 'scope', 0)
for sx in (-1, 1): cut(hous, prism([(q[0] + SY + .012, q[1] + SZ - .002) for q in rrect(.082, .026, .005)], .006, 'X', (sx * .0285, 0, 0), None, 0))
finish(hous, .0022, 3, 28); e(hous)
e(prism([(x, y + SZ + .031) for x, y in [(-.0215, 0), (.0215, 0), (.0215, .010), (.0175, .0155), (-.0175, .0155), (-.0215, .010)]], .118, 'Y', (0, SY + .030, 0), 'scope', .0022, 3)) # ranging module
for x in (-.0105, .0105): e(lathe([(.0070, 0), (.0085, 0), (.0085, .004), (.0072, .004), (.0065, .0015), (0, .0015)], (x, SY + .088, SZ + .0385), 'Y', 'parkdark', 28))
for sx in (-1, 1): # finned heat sinks and side plates
    for i in range(9): e(box((.0035, .0032, .020), (sx * .0268, SY - .022 + i * .0086, SZ - .002), 'scope', .0006, 1))
e(lathe([(.0165, 0), (.0245, 0), (.0262, .003), (.0262, .036), (.0275, .038), (.0275, .046), (.0262, .048), (.0240, .048), (.0225, .046), (.0225, .020), (0, .020)], (0, SY + .083, SZ - .003), 'Y', 'scope', 52, angle=30))   # objective
e(lathe([(0, .012), (.0175, .012), (.0178, -.002), (.0205, -.003), (.0218, .0), (.0218, .010), (.0200, .013), (.0200, .024), (.0225, .027), (.0225, .042), (.0205, .045), (0, .045)], (0, SY - .121, SZ), 'Y', 'rubber', 52, angle=30)) # eyepiece cup
for i in range(26): t = 2 * math.pi * i / 26; e(box((.0014, .011, .0016), (.0227 * math.cos(t), SY - .086, SZ + .0227 * math.sin(t)), 'scope', .0004, 1, rot=(0, -math.degrees(t), 0)))
for i, (y, z) in enumerate([(-.052, .012), (-.040, .012), (-.052, .0), (-.040, .0), (-.046, -.012)]): e(cyl(.0042, .004, (-.0282, SY + y, SZ + z), 'X', 'rubber', .001, 18))
e(cyl(.0092, .026, (.0325, SY - .046, SZ + .002), 'X', 'scope', .0014, 30)); e(cyl(.0100, .006, (.047, SY - .046, SZ + .002), 'X', 'parkdark', .001, 6)); e(cyl(.0095, .020, (.012, SY - .044, SZ + .037), 'Z', 'scope', .0015, 28)); e(cyl(.0060, .016, (-.012, SY - .030, SZ + .034), 'Z', 'parkdark', .0012, 20))
for y, z in ((-.07, -.022), (-.07, .020), (.078, -.022), (.078, .018)):
    for sx in (-1, 1): e(bolt((sx * .0280, SY + y, SZ + z), 'X', .0024, .0018, 'dksteel', 'sock'))
e(tube([(-.026, SY + .06, SZ - .022), (-.033, SY + .075, SZ - .030), (-.032, SY + .110, rail + .010), (-.024, SY + .16, rail - .004), (-.023, SY + .22, rail - .006)], .0021, 'rubber', 10, res=8)); e(box((.012, .030, .018), (-.026, SY + .235, rail - .010), 'scope', .003)) # pressure pad lead
e(text('FCO-31', .0062, (-.0286, SY + .012, SZ + .0175), (90, 0, -90), 'white', .0001)); e(text('CLASS 1 LASER', .0032, (0, SY + .02, SZ + .0466), (0, 0, 0), 'white', .0001)); e(text('SN 7F-20931', .0032, (.0286, SY + .02, SZ - .0185), (90, 0, 90), 'white', .0001))
smx = join(E, 'smart_kit')
n = 40; scr = mesh('smart_screen', [(0, 0, 0)] + [(.0176 * math.cos(2 * math.pi * i / n), 0, .0176 * math.sin(2 * math.pi * i / n)) for i in range(n)], [(0, i + 1, (i + 1) % n + 1) for i in range(n)]); u = scr.data.uv_layers.new(name='uv')
for q in scr.data.loops: c = scr.data.vertices[q.vertex_index].co; u.data[q.index].uv = (.5 + c.x / .0352, .5 + c.z / .0352)
scr.data.transform(Matrix.Translation((0, SY - .1105, SZ)))
if scr.data.polygons[0].normal.y > 0: scr.data.flip_normals()
solid(scr, simple('screen', (.01, .01, .012), .08, 0, emit=(.02, .02, .02)))
obj = solid(join([lathe([(.0225, 0), (.012, .004), (0, .0055)][::-1], (0, SY + .083 + .034, SZ - .003), 'Y', None, 40), lathe([(0, 0), (.0066, 0)], (-.0105, SY + .0905, SZ + .0385), 'Y', None, 20), lathe([(0, 0), (.0066, 0)], (.0105, SY + .0905, SZ + .0385), 'Y', None, 20)], 'smart_lens'), simple('lens', (.02, .012, .03), .03, 0))

# group: shared rifle body, moving parts
fixed = [base[k] for k in mp if k not in ('Magazine', 'Charging_Handle', 'Trigger', 'Ejector_2')]
for o in fixed + [base['Magazine'], base['Charging_Handle'], base['Trigger'], base['Ejector_2'], m4x, smx]:
    if not o.data.uv_layers.get('uv'): print('no uv', o.name)
body = join(fixed, 'rifle'); mag = base['Magazine']; mag.name = 'mag'; chh = base['Charging_Handle']; chh.name = 'charge'; trg = base['Trigger']; trg.name = 'trigger'; blt = base['Ejector_2']; blt.name = 'boltc'
for n_, p_ in dict(grip=(0, -.012, -.030), fore=(0, at(0, .10, 0).y, at(0, 0, .040).z), eject=at(.014, -.075, .08), mag_s=at(0, -.055, -.06), butt=at(0, -.5, .02), muzzle_m4=(0, muz - .030 + L, BZ), muzzle_smart=(0, muz, BZ), sight_m4=(0, DY - .030, DZ), sight_smart=(0, SY - .121, SZ)).items(): empty(n_, p_)
objs = [body, mag, chh, trg, blt, m4x, smx]
for o in objs:
    for l in [l for l in o.data.uv_layers if l.name not in ('uv', 'src')]: o.data.uv_layers.remove(l)
    if not o.data.uv_layers.get('src'): o.data.uv_layers.new(name='src')
    o.data.uv_layers.active = o.data.uv_layers['uv']; o.data.uv_layers['uv'].active_render = True
print('tris', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons))
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = body; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0012, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
smx.location.z = .25 if 0 else 0
bake(objs, 'gear_m4', 512 if 'fast' in sys.argv else 2048)
for o in objs:
    if o.data.uv_layers.get('src'): o.data.uv_layers.remove(o.data.uv_layers['src'])
export((SCR + 'out/' if 'fast' in sys.argv else REPO + 'assets/models/') + 'gear_m4.glb', 80)
def only(h):
    for o in bpy.data.objects: o.hide_render = any(o.name.startswith(k) for k in h)
only(['smart']); shot(SCR + 'shots/m4_a.png', (1, .7, .35), lens=80, spp=20, res=(1400, 700)); shot(SCR + 'shots/m4_b.png', (-.6, -1, .5), (0, .05, .09), .5, lens=50, spp=20, res=(1200, 700))
only(['m4_']); shot(SCR + 'shots/smart_a.png', (-1, .6, .35), lens=80, spp=20, res=(1400, 700)); shot(SCR + 'shots/smart_b.png', (-.6, -1, .5), (0, .05, .1), .5, lens=50, spp=20, res=(1200, 700))
