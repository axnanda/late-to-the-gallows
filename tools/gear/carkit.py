# Shared by the van, the pickup and the SUV: worn paint and trim, a body skin made from curves, panel cuts, and the parts of one truck family.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
import kit
from kit import *
from mathutils.bvhtree import BVHTree
import random
AX = 1.60; WZ = .375; WR = .375   # half the wheelbase, wheel centre height, tyre radius
def drop(o): bpy.data.objects.remove(o, do_unlink=True)
def move(objs, d): [o.data.transform(Matrix.Translation(d)) for o in objs]; return objs
# ---------- paint and interior materials ----------
def paint(n):
    x, y, z = n.xyz(); up = n.ramp(n.nz(), .35, .9)
    band = n.mul(n.ramp(z, .598, .600), n.ramp(z, 1.022, 1.020)); cream = n.mix(n.noise(1.7, 6, .6), (.47, .435, .345), (.565, .53, .44)); green = n.mix(n.noise(1.9, 6, .6, off=4), (.028, .060, .044), (.046, .082, .060))
    c = n.mix(band, cream, green); r = n.add(.34, n.mul(n.noise(2.2, 7, .65, off=8), .16)); r = n.add(r, n.mul(up, .16)); c = n.mix(n.mul(up, n.mul(n.noise(3, 7, .7, off=3), .5)), c, (.53, .51, .455))       # chalky, sun-bleached roof
    stripe = n.mul(n.ramp(z, 1.024, 1.026), n.ramp(z, 1.044, 1.042)); c = n.mix(n.mul(stripe, n.ramp(n.noise(9, 6, .7), .25, .45)), c, (.30, .135, .05))
    # rust: arch lips, rocker, drip rail, seams, and where the paint has chipped through
    ay = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', y), AX)); d = n.math('SQRT', n.add(n.mul(ay, ay), n.math('POWER', n.math('SUBTRACT', z, WZ), 2)))
    arch = n.mul(n.ramp(d, .64, .45), n.ramp(z, .30, .45)); rock = n.ramp(z, .56, .42); rail = n.mul(n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', z, 1.86)), .05, .0), .5); seam = n.mul(n.ramp(n.ao(.02, spp=6), .85, .45), .75); front = n.mul(n.ramp(y, 1.9, 2.36), .42)
    risk = n.mx(n.mx(arch, n.mul(rock, .85)), n.mx(n.mx(rail, seam), front)); q = n.noise(9, 9, .74, off=11); q2 = n.noise(38, 6, .7, off=2)
    lvl = n.add(q, n.mul(risk, .30)); lvl = n.add(lvl, n.mul(n.math('SUBTRACT', q2, .5), .16)); lvl = n.add(lvl, n.mul(n.edge(.004), .16)); rust = n.ramp(lvl, .80, .835); halo = n.ramp(lvl, .72, .82)
    c = n.mix(n.mul(halo, .55), c, (.33, .20, .11)); rc = n.mix(n.noise(70, 7, .75), (.045, .018, .010), (.235, .095, .033)); c = n.mix(rust, c, rc); r = n.fmix(rust, r, .93)
    prim = n.mul(n.mul(n.ramp(n.noise(26, 4, .6, off=21), .70, .725), n.ramp(n.noise(2.3, 4, .5, off=6), .5, .62)), n.inv(rust)); c = n.mix(prim, c, (.20, .19, .18)); r = n.fmix(prim, r, .8)
    sc = n.mul(n.scratches(26, .6), .35); c = n.mix(sc, c, (.50, .47, .41))
    streak = n.mul(n.ramp(n.noise(7, 5, .65, (1, 1, .06), off=31), .50, .74), n.mul(n.inv(up), n.ramp(z, .9, 1.9, .18, .42))); c = n.mix(streak, c, (.17, .135, .095)); r = n.fmix(streak, r, .72)
    # road dust: thick below, thrown up behind the wheels, settled on top, wiped off the door by a sleeve
    bw = n.mul(n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', n.add(y, .42)), AX)), .85, .1), n.ramp(z, 1.25, .5))
    low = n.add(n.mul(n.ramp(z, 1.15, .40), 1.0), n.mul(bw, .45)); dn = n.add(n.mul(n.noise(3.1, 9, .72, off=14), .8), n.mul(n.noise(16, 6, .7, (1, 1, .3), off=1), .5)); ds = n.math('MULTIPLY', n.math('MULTIPLY', low, n.ramp(dn, .32, .92)), 1.12, clamp=True)
    ds = n.mx(ds, n.mul(up, n.mul(n.ramp(n.noise(5, 8, .7, off=17), .38, .75), .50))); ds = n.mx(ds, n.mul(n.ramp(n.ao(.04, spp=8), .8, .35), .55)); ds = n.math('MAXIMUM', ds, .045)
    c = n.mix(n.mul(ds, .92), c, n.mix(n.noise(120, 4, .7), (.27, .205, .135), (.36, .285, .20))); r = n.fmix(ds, r, .94)
    n.bake(c, r, 0, n.add(n.mul(n.ramp(n.noise(9, 9, .74, off=11), .74, .80), n.add(-.8, n.mul(n.noise(90, 5, .8), 1.4))), n.mul(n.noise(420, 2, .5), .06)), .0012, bevel=.004, ao=.35)
def chrome(n):
    g = n.noise(6, 7, .7); pit = n.ramp(n.noise(130, 5, .8, off=3), .66, .74); area = n.ramp(n.noise(7, 6, .7, off=9), .48, .66); p_ = n.mul(pit, area); c = n.mix(g, (.60, .60, .60), (.74, .74, .73)); r = n.add(.09, n.mul(g, .16)); c = n.mix(p_, c, (.16, .075, .03)); r = n.fmix(p_, r, .85)
    z = n.xyz()[2]; ds = n.mul(n.ramp(n.add(n.noise(5, 8, .72, off=5), n.mul(n.ramp(z, .75, .42), .22)), .46, .86), .75); ds = n.mx(ds, n.mul(n.ramp(n.ao(.03), .8, .3), .7)); c = n.mix(ds, c, (.30, .235, .16)); r = n.fmix(ds, r, .9); n.bake(c, r, n.mul(n.inv(p_), n.inv(ds)), None, bevel=.003)
def inwall(n):
    c = n.mix(n.noise(3, 6, .6), (.30, .285, .235), (.40, .38, .32)); ch = n.ramp(n.add(n.noise(14, 8, .74, off=4), n.mul(n.edge(.004), .2)), .70, .73); c = n.mix(ch, c, (.12, .075, .05)); sc = n.mul(n.scratches(20, .53), .5); c = n.mix(sc, c, (.15, .14, .12)); g = n.mul(n.ramp(n.ao(.10), .9, .25), .75); c = n.mix(g, c, (.10, .08, .055)); n.bake(c, n.add(.55, n.mul(n.noise(7, 6, .7), .25)), 0, n.noise(300, 3, .6), .0003, bevel=.004)
def ply(base=(.44, .29, .155), stain=.5):
    def f(n):
        x, y, z = n.xyz(); w = n.noise(3.0, 4, .55, (1, .10, 1), dist=1.3); rings = n.math('FRACT', n.mul(w, 9)); fine = n.noise(210, 4, .7, (1, .025, 1)); c = n.mix(n.ramp(rings, .0, .9), [b * .74 for b in base], [min(1, b * 1.16) for b in base]); c = n.mix(n.mul(n.ramp(fine, .55, .75), .5), c, [b * .42 for b in base])
        kn = n.ramp(n.voro(2.1, stretch=(1, .45, 1)), .055, .02); c = n.mix(kn, c, [b * .24 for b in base]); d = n.ramp(n.noise(5, 9, .72, off=6), .46, .78); c = n.mix(n.mul(d, stain), c, (.085, .058, .036)); sp = n.ramp(n.noise(31, 3, .5, off=13), .74, .77); c = n.mix(n.mul(sp, .8), c, (.035, .026, .02))
        sc = n.mul(n.scratches(22, .5), .55); c = n.mix(sc, c, [min(1, b * 1.45) for b in base]); c = n.mix(n.mul(n.edge(.003), .6), c, [min(1, b * 1.35) for b in base]); c = n.mix(n.mul(n.ramp(n.ao(.05), .85, .3), .6), c, (.05, .034, .02)); n.bake(c, n.add(.62, n.mul(n.noise(12, 6, .7), .25)), 0, n.add(n.mul(fine, .9), n.mul(sc, -1.2)), .0006, bevel=.002)
    return f
def peg(n):
    x, y, z = n.xyz(); f = lambda v: n.math('SUBTRACT', n.math('FRACT', n.mul(v, 1 / .0254)), .5); a, b = f(y), f(z); d = n.math('SQRT', n.add(n.mul(a, a), n.mul(b, b))); h = n.ramp(d, .15, .11); c = n.mix(n.noise(4, 7, .65), (.215, .125, .062), (.30, .185, .10)); c = n.mix(n.mul(n.ramp(n.noise(8, 8, .72, off=4), .5, .78), .6), c, (.09, .055, .032)); c = n.mix(n.mul(n.scratches(24, .55), .4), c, (.42, .29, .18)); c = n.mix(h, c, (.006, .005, .004)); n.bake(c, .74, 0, n.mul(h, -1), .003, bevel=.002)
def foam(n): c = n.mix(n.noise(9, 6, .6), (.030, .031, .033), (.052, .053, .056)); c = n.mix(n.mul(n.edge(.003), .3), c, (.12, .12, .12)); c, r, d = dusty(n, c, .95, .35); n.bake(c, r, 0, n.voro(420), .0012, bevel=.002)
def fabric(base, sc=300):
    def f(n):
        x, y, z = n.xyz(); w = n.mul(n.math('SINE', n.mul(x, sc * 6)), n.math('SINE', n.mul(n.add(y, z), sc * 6))); m = n.noise(3, 7, .65); c = n.mix(m, [b * .68 for b in base], [min(1, b * 1.25) for b in base]); c = n.mix(n.mul(n.ramp(n.noise(5, 8, .7, off=3), .52, .8), .6), c, [b * .32 for b in base]); c = n.mix(n.mul(n.edge(.008), .5), c, [min(1, b * 1.7) for b in base]); c = n.mix(n.mul(n.ramp(n.ao(.04), .8, .25), .6), c, [b * .2 for b in base]); n.bake(c, .92, 0, n.add(w, n.mul(n.noise(80, 5, .7), 1.6)), .0009, bevel=.004)
    return f
def under(n): c = n.mix(n.noise(5, 7, .7), (.022, .018, .015), (.085, .058, .038)); c, r, d = dusty(n, c, .9, .8); n.bake(c, r, 0, n.noise(40, 6, .7), .002, bevel=0)
def grimeglass(n): n.bake((.5, .5, .5), .1, 0, None)
LIB.update(paint=paint, chrome=chrome, inwall=inwall, ply=ply(), plydark=ply((.30, .19, .10), .6), peg=peg, foam=foam, seat=fabric((.155, .105, .068)), carpet=fabric((.052, .044, .038), 120), under=under, vinyl=plastic((.105, .072, .048), .55, .45, 500), dash=plastic((.062, .046, .036), .60, .5, 420, 1.9, .0005), trim=plastic((.022, .022, .022), .5, .45), seal=rubber((.016, .016, .016), .75, .55), olivebox=metal_coat((.058, .066, .036), rough=.6, amt=.8, dust=.4), red=metal_coat((.30, .035, .022), wear=(.28, .26, .24), rough=.45, dust=.35), plate=flat((.62, .61, .56), .45), plateink=flat((.03, .12, .06), .5), ink=flat((.55, .54, .50), .6), orange=flat((.55, .16, .03), .5), needle=flat((.55, .10, .02), .5), cork=ply((.36, .22, .12), .3), paper=flat((.60, .57, .48), .9), tarp=fabric((.075, .085, .055), 160), rope=fabric((.33, .25, .15), 500), cable=plastic((.014, .014, .014), .55, .3), bed=metal_coat((.10, .105, .11), rough=.7, dust=.6))
def lampmats():
    simple('headlamp', (.95, .95, .92), .06, 0, emit=(.02, .02, .02)); simple('lampglass', (.75, .77, .76), .05, 0, .28); simple('amber', (.75, .22, .02), .12); simple('taillamp', (.42, .012, .010), .12); simple('reverse', (.75, .75, .72), .15); simple('glass', (.02, .03, .025), .03, 0, .22); simple('glass_tint', (.01, .012, .012), .03, 0, .55); simple('ledstrip', (.9, .95, 1), .3, 0, emit=(1, .93, .82)); simple('reflector', (.8, .8, .8), .12, 1); simple('mirror', (.85, .87, .88), .02, 1); simple('screen_on', (.01, .015, .012), .15, 0, emit=(.10, .30, .22))
    m = bpy.data.materials.get('map') or bpy.data.materials.new('map'); MATS['map'] = m; m.use_nodes = True; t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(SCR + 'out/map.png'); t.links.new(i.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .85
lampmats()

# ---------- body surface ----------
def lerp(t, k):
    for (a, u), (b, v) in zip(k, k[1:]):
        if t <= b: f = max(0, (t - a) / (b - a)); return u + (v - u) * f
    return k[-1][1]
def smooth_curve(k):
    'monotone cubic through points'
    xs = [a for a, _ in k]; ys = [b for _, b in k]; n = len(k); dl = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]; m = [dl[0]] + [0 if dl[i - 1] * dl[i] <= 0 else 2 * dl[i - 1] * dl[i] / (dl[i - 1] + dl[i]) for i in range(1, n - 1)] + [dl[-1]]
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = next(i for i in range(n - 1) if x <= xs[i + 1]); h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h; return (2 * t ** 3 - 3 * t * t + 1) * ys[i] + (t ** 3 - 2 * t * t + t) * h * m[i] + (-2 * t ** 3 + 3 * t * t) * ys[i + 1] + (t ** 3 - t * t) * h * m[i + 1]
    return f
TOP = WID = PLAN = None; Y0, Y1 = 0, 0; HOOD = (1.40, 1.62); RCOR = (.165, .055); CREASE = (1.033, .600); YS = None; RB = CN = ref = None
RTAIL, RNOSE = .075, .085
def inset(y):
    a = 0; r0, r1 = RTAIL, RNOSE
    if y < Y0 + r0: a = r0 - math.sqrt(max(0, r0 * r0 - (Y0 + r0 - y) ** 2))
    if y > Y1 - r1: a = r1 - math.sqrt(max(0, r1 * r1 - (y - Y1 + r1) ** 2))
    return a
def crease(z): # two pressed swage lines
    return -.0065 * sum(math.exp(-((z - c) / .010) ** 2) for c in CREASE) 
def half(y, off=0, zb=.40, y_in=None):
    'right half outline of the section at y, floor middle to roof middle; off moves it inward'
    i = inset(y) + off; T = TOP(y) - i * .9; hood = lerp(y, [(HOOD[0], 0), (HOOD[1], 1)]); rc = RCOR[0] * (1 - hood) + RCOR[1] * hood; cr = (.035 * (1 - hood) + .022 * hood); z1 = T - rc - cr; pl = PLAN(y)
    zs = [.40, .43, .47, .52, .57, .585, .592, .60, .608, .615, .63, .68, .74, .80, .86, .92, .97, 1.005, 1.018, 1.026, 1.033, 1.040, 1.048, 1.06]
    zl = z1 - .02; zk = min(.95, zl - .08)
    if zl < 1.06: zs = [z if z < zk else zk + (z - zk) * (zl - zk) / (1.06 - zk) for z in zs]
    zs = [max(z, zb + k * .0008) for k, z in enumerate(zs)]
    zs += [zs[-1] + (z1 - zs[-1]) * (k + 1) / 14 for k in range(14)]
    W_ = lambda z: WID(z) * pl + (crease(z) if off == 0 else 0) - i; p = [(0, zb), (W_(zb) * .5, zb), (W_(zb) - .02, zb)] + [(W_(z), z) for z in zs]; x1 = W_(z1); xr = x1 - rc * 1.05
    for k in range(1, 10): a = math.pi / 2 * k / 9; q = 2.25; p.append((xr + (x1 - xr) * math.cos(a) ** (2 / q), z1 + rc * math.sin(a) ** (2 / q)))
    for k in range(1, 9): f = 1 - k / 8; p.append((xr * f, z1 + rc + cr * (1 - f * f)))
    return p
def shell(off=0, ys=None, zb=.40, name='shell', mat=None):
    ys = ys or YS
    ys = sorted(set(round(y, 4) for y in ys)); R_ = []
    for y in ys: h = half(y, off, zb); R_.append([V((x, y, z)) for x, z in h] + [V((-x, y, z)) for x, z in h[-2:0:-1]])
    n = len(R_[0]); v = [q for r in R_ for q in r]; f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(R_) - 1) for i in range(n)] + [tuple(range(n)), tuple(range((len(R_) - 1) * n, len(R_) * n))]
    return mesh(name, v, f, mat)
def setup(**k):
    'give this module the shape of one vehicle, then build the uncut reference skin everything is measured from'
    G = globals(); G.update(k); r = shell(); r.name = 'ref'; smooth_angle(r, 180); G['ref'] = r; G['RB'] = BVHTree.FromObject(r, bpy.context.evaluated_depsgraph_get()); G['CN'] = [l.vector.copy() for l in r.data.corner_normals]
def side(y, z, sx): h = RB.ray_cast(V((sx * 3, y, z)), V((-sx, 0, 0))); return h[0], h[1]
def frontal(x, z, sy=1): h = RB.ray_cast(V((x, sy * 5, z)), V((0, -sy, 0))); return h[0], h[1]
def topd(x, y): h = RB.ray_cast(V((x, y, 4)), V((0, 0, -1))); return h[0], h[1]
def ref_normal(co):
    loc, nr, i, d = RB.find_nearest(co)
    if loc is None: return None, None, 9
    p = ref.data.polygons[i]; vs = [ref.data.vertices[k].co for k in p.vertices]
    if len(vs) > 4: return nr, i, d
    from mathutils.interpolate import poly_3d_calc
    w = poly_3d_calc(vs, loc); q = V((0, 0, 0))
    for a, li in zip(w, p.loop_indices): q += CN[li] * a
    return q.normalized(), i, d
def fix_normals(o, tol=.0022):
    'give every corner that lies on the body surface the smooth normal of the uncut body'
    me = o.data; out = [None] * len(me.loops); smooth_angle(o, 32); cur = [l.vector.copy() for l in me.corner_normals]; cache = {}
    for p in me.polygons:
        for li, vi in zip(p.loop_indices, p.vertices):
            if vi not in cache: cache[vi] = ref_normal(me.vertices[vi].co)
            rn, i, d = cache[vi]; out[li] = rn if d < tol and rn.dot(p.normal) > .93 else cur[li]
    me.normals_split_custom_set(out); return o
def resample(p, step=.03, closed=True):
    P = [V((*q, 0)) for q in p]; out = []; m = len(P)
    for i in range(m if closed else m - 1):
        a, b = P[i], P[(i + 1) % m]; k = max(1, int(math.ceil((b - a).length / step))); out += [(a + (b - a) * j / k)[:2] for j in range(k)]
    if not closed: out.append(tuple(P[-1][:2]))
    return out
def roundpoly(p, r, n=5):
    'fillet every corner of an outline'
    out = []; m = len(p)
    for i in range(m):
        a, b, c = V((*p[i - 1], 0)), V((*p[i], 0)), V((*p[(i + 1) % m], 0)); u = (a - b); v = (c - b); k = min(r[i] if isinstance(r, (list, tuple)) else r, u.length * .48, v.length * .48); A = b + u.normalized() * k; C = b + v.normalized() * k
        for j in range(n + 1): t = j / n; q = A * (1 - t) ** 2 + b * 2 * t * (1 - t) + C * t * t; out.append((q.x, q.y))
    return out
def on(p2, how, sx=1): return [how(*q, sx) if how is side else how(*q) for q in p2]
def strip(P, Nn, w, d0, d1, mat=None, closed=True, bev=0, density=1):
    'a bar following a path on the body: width w across the path, from d0 to d1 along the surface normal'
    m = len(P); v = []; 
    for i in range(m):
        t = ((P[(i + 1) % m] - P[i - 1]) if closed else (P[min(i + 1, m - 1)] - P[max(i - 1, 0)])).normalized(); b = Nn[i].cross(t).normalized() * w / 2; v += [P[i] - b + Nn[i] * d0, P[i] + b + Nn[i] * d0, P[i] + b + Nn[i] * d1, P[i] - b + Nn[i] * d1]
    f = [(i * 4 + k, i * 4 + (k + 1) % 4, ((i + 1) % m) * 4 + (k + 1) % 4, ((i + 1) % m) * 4 + k) for i in range(m if closed else m - 1) for k in range(4)]
    if not closed: f += [(0, 1, 2, 3), tuple(4 * (m - 1) + k for k in range(4))]
    o = mesh('strip', v, f, mat); finish(o, bev, 2, 50, density=density) if mat else None; return o
def groove(body, p2, how, sx=1, w=.0055, depth=.011, closed=True, step=.035):
    q = on(resample(p2, step, closed), how, sx); q = [h for h in q if h[0] is not None]; old = body.data.copy(); n = len(old.polygons)
    for k in range(4): # the exact solver sometimes trips on a coincidence: nudge and try again
        cut(body, strip([a + V((.0004, .0003, .0002)) * k for a, _ in q], [b for _, b in q], w * (1 + .02 * k), .012, -depth, None, closed))
        if len(body.data.polygons) > n * .8: return
        print('groove retry', k, p2[0]); body.data = old.copy()
def onsurf(p2, how, sx, r, mat, step=.03, closed=True, lift=0, n=8, density=1): q = on(resample(p2, step, closed), how, sx); return tube([a + b * lift for a, b in q], r, mat, n, density, closed=closed, res=1)

def split_inner(o):
    names = [m.name for m in o.data.materials]
    if 'inwall' not in names: return None
    c = o.copy(); c.data = o.data.copy(); link(c)
    for ob, keep in ((o, False), (c, True)):
        k = [m.name for m in ob.data.materials].index('inwall'); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index == k) != keep], context='FACES'); bm.to_mesh(ob.data); bm.free()
    return c
def shell_uv(o):
    'big flat charts: sides, top, front, back'
    u = o.data.uv_layers[0] if o.data.uv_layers else o.data.uv_layers.new(name='uv')
    for p in o.data.polygons:
        rn, i, d = ref_normal(p.center); k = rn if rn is not None and d < .05 else p.normal
        if abs(p.normal.dot(k)) < .5: k = k
        a = 'X' if abs(k.x) > .62 else 'Z' if k.z > .55 else 'B' if k.z < -.6 else 'Y'
        for li, vi in zip(p.loop_indices, p.vertices):
            c = o.data.vertices[vi].co
            if a == 'X': q = (c.y * (1 if k.x > 0 else -1) + (0 if k.x > 0 else 0), c.z + (0 if k.x > 0 else 4))
            elif a == 'Z': q = (c.x + 10, c.y)
            elif a == 'B': q = (c.x + 14, c.y * .2)
            else: q = (c.x + 18, c.z + (0 if k.y > 0 else 4))
            u.data[li].uv = q
    o['density'] = 1
def pane(p2, axis, loc, d, matn, off=.013):
    a = shell(off, name='a'); b = shell(off + .0045, name='b'); cut(a, b); c = prism(p2, d, axis, loc, None, 0); cut(a, c, 'INTERSECT'); a.data.materials.clear(); a.data.materials.append(MATS[matn]); u = a.data.uv_layers[0] if a.data.uv_layers else a.data.uv_layers.new(name='uv')
    for l in a.data.loops: c = a.data.vertices[l.vertex_index].co; u.data[l.index].uv = ((c.x / 1.7 + .5, (c.z - 1.36) / .58) if axis == 'Y' else ((c.y - .1) / 1.2, (c.z - 1.18) / .65))
    smooth_angle(a, 60); return a
def bumper(y, z, h, mat, wrap=.34, r=.13, hw=.985, sg=1, th=.004, stepw=0):
    path = []
    path += [(-hw, y - sg * wrap)]; path += [(-hw + r - r * math.cos(a), y - sg * r + sg * r * math.sin(a)) for a in [math.pi / 2 * i / 8 for i in range(9)]]; path = path + [(-x, yy) for x, yy in path[::-1]]; path = resample(path, .12, False)
    pr = [(-.012, h / 2), (.018, h / 2 - .004), (.034, h * .30), (.036, h * .08), (.030, 0), (.036, -h * .08), (.034, -h * .30), (.012, -h / 2 + .004), (-.012, -h / 2)]; R_ = []
    for i, p in enumerate(path):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]; t = V((b[0] - a[0], b[1] - a[1], 0)).normalized(); o_ = V((-t.y, t.x, 0)) * (1 if sg > 0 else -1)
        R_.append([V((p[0], p[1], z)) + o_ * u + V((0, 0, w)) for u, w in pr] + [V((p[0], p[1], z)) + o_ * (u - th) + V((0, 0, w * .96)) for u, w in pr[::-1]])
    return loft(R_, mat, angle=42)
def face(plate='304  ZQT'):
    'grille, stacked lamps, bumper and plate, for a nose at y = 2.36'
    EX = []; ex = EX.append
    # ---------- the face ----------
    fy = 2.300
    ex(box((1.84, .02, .39), (0, fy - .01, .915), 'trim', .002, density=.6))
    def bar(p, r=.007, m='chrome', **k): return tube(p, r, m, 10, res=1, **k)
    gx, gz0, gz1 = .575, .745, 1.085
    o = prism(rrect(2 * gx + .03, gz1 - gz0 + .03, .02, cy=(gz0 + gz1) / 2), .055, 'Y', (0, fy + .030, 0), 'chrome', 0); cut(o, prism(rrect(2 * gx - .012, gz1 - gz0 - .012, .012, cy=(gz0 + gz1) / 2), .2, 'Y', (0, fy, 0), None, 0)); finish(o, .004, 3, 30); ex(o)
    for i in range(1, 4): z = gz0 + (gz1 - gz0) * i / 4; ex(box((2 * gx, .036, .016), (0, fy + .030, z), 'chrome', .005, 3))
    for i in range(1, 11): x = -gx + 2 * gx * i / 11; ex(box((.011, .028, gz1 - gz0), (x, fy + .026, (gz0 + gz1) / 2), 'chrome', .0035, 2, density=.8))
    for i in range(12):
        z = gz0 + .02 + i * (gz1 - gz0 - .03) / 11; ex(box((2 * gx, .012, .005), (0, fy + .004, z), 'trim', .001, 1, rot=(25, 0, 0), density=.5))
    for sx in (-1, 1): # stacked sealed beams
        cx = sx * .745; o = prism(rrect(.285, .37, .022, cx=cx, cy=.915), .05, 'Y', (0, fy + .032, 0), 'chrome', 0)
        for z in (1.003, .827): cut(o, prism(rrect(.215, .150, .018, cx=cx, cy=z), .2, 'Y', (0, fy, 0), None, 0))
        finish(o, .0045, 3, 30); ex(o)
        for z in (1.003, .827):
            gv = [(cx + .1065 * (i / 10 - 1), fy + .031 - .040 * max(0, 1 - ((i / 10 - 1) ** 2 * .9 + (j / 7 - 1) ** 2 * .55)) ** .6, z + .074 * (j / 7 - 1)) for j in range(15) for i in range(21)]
            o = mesh('refl', gv, [(j * 21 + i, j * 21 + i + 1, j * 21 + i + 22, j * 21 + i + 21) for j in range(14) for i in range(20)]); finish(o, 0); smooth_angle(o, 80); o.data.flip_normals() if o.data.polygons[150].normal.y < 0 else None; ex(solid(o, MATS['reflector']))
            ex(solid(lathe([(0, .02), (.006, .018), (.009, .008), (.009, 0)], (cx, fy - .004, z), 'Y', None, 14), MATS['headlamp']))
            g = prism(rrect(.206, .141, .018, cx=cx, cy=z), .006, 'Y', (0, fy + .038, 0), 'trim', .002, 2); ex(solid(g, MATS['lampglass']))
            for i in range(15): ex(solid(cyl(.0030, .130, (cx - .084 + i * .012, fy + .0405, z), 'Z', None, 0, 8), MATS['lampglass']))
            ex(bar([V((*q, 0)).xzy + V((0, fy + .036, 0)) for q in rrect(.214, .149, .02, cx=cx, cy=z)], .0045, 'steel', closed=True))
        c = side(2.26, .92, sx)[0]; o = box((.06, .10, .34), (sx * .895, 2.31, .915), 'trim', .012, 3); ex(solid(o, MATS['amber'])); ex(box((.010, .012, .36), (sx * .866, 2.352, .915), 'chrome', .003))
    # bumper: a pressed channel bent round the corners
    ex(bumper(2.425, .575, .175, 'chrome')); ex(box((1.30, .16, .03), (0, 2.36, .56), 'under', .004, density=.4)); ex(strip([V((x, 2.4615, .575)) for x in (-.80, -.4, 0, .4, .80)], [V((0, 1, 0))] * 5, .034, 0, .009, 'seal', False, .003))
    for x in (-.36, .36): ex(prism([(2.44, .455), (2.475, .47), (2.495, .53), (2.495, .68), (2.480, .70), (2.44, .70)], .052, 'X', (x, 0, 0), 'chrome', .008, 3)); ex(box((.040, .012, .16), (x, 2.4985, .60), 'seal', .005))
    for sx in (-1, 1): ex(solid(box((.13, .014, .052), (sx * .60, 2.460, .575), 'trim', .006, 3), MATS['amber']))
    P_ = [prism(rrect(.305, .155, .012), .003, 'Y', (0, 2.503, .60), 'plate', .0006, 1, density=2), text('NEW HAMPSHIRE', .021, (0, 2.5052, .656), (90, 0, 180), 'plateink', density=2), text(plate, .072, (0, 2.5052, .598), (90, 0, 180), 'plateink', density=2), text('LIVE FREE OR DIE', .018, (0, 2.5052, .540), (90, 0, 180), 'plateink', density=2), box((.31, .03, .15), (0, 2.485, .60), 'trim', .004)]; EX += P_
    ex(box((1.70, .02, .13), (0, 2.33, .665), 'trim', .006, density=.5)); ex(prism([(2.05, .40), (2.36, .46), (2.36, .485), (2.05, .43)], 1.6, 'X', (0, 0, 0), 'under', .004, density=.4))
    return EX
def cowl(dy=0):
    'air slots, wipers and whip aerial below the windscreen'
    EX = []; ex = EX.append
    # cowl louvres and wipers
    for i in range(17): x = -.64 + i * .08; q = topd(x, 1.545); ex(box((.055, .008, .006), (x, 1.545, q[0].z + .001), 'trim', .002, 1, rot=(-20, 0, 0), density=.6))
    for x0, x1_ in ((-.60, -.06), (.02, .56)):
        a = topd(x0, 1.512)[0]; w0 = V((x0 + .04, 1.50, 1.36)); pts = []; ex(cyl(.016, .03, a + V((0, .01, .01)), 'Z', 'trim', .004, 18))
        for t in [i / 8 for i in range(9)]: x = x0 + (x1_ - x0) * t; q = frontal(x, 1.418 + .02 * t); pts.append(q[0] + q[1] * (.012 if t > .1 else .02))
        ex(tube([a + V((0, .01, .022)), a + V((.10, .0, .055))] + pts[4:6], .0045, 'trim', 8, res=3)); ex(strip(pts, [frontal(x0 + (x1_ - x0) * i / 8, 1.418)[1] for i in range(9)], .010, -.010, .004, 'seal', False, .002))
    ex(tube([(.86, 1.60, 1.27), (.865, 1.585, 1.60), (.875, 1.56, 2.02)], lambda t: .0024 - .0012 * t, 'steel', 8, res=6)); ex(cyl(.014, .022, (.86, 1.60, 1.272), 'Z', 'trim', .005, 18))

    return EX
def cab():
    'front seats, dash, controls. Returns (parts, wheel parts, wheel centre, wheel axis)'
    IN = []; inn = IN.append
    # ---------- cab ----------
    def seat(x):
        Q = []; Q.append(box((.48, .47, .15), (x, .36, .985), 'seat', .055, 5)); 
        for i in (-1, 0, 1): Q.append(box((.115, .40, .05), (x + i * .125, .37, 1.052), 'seat', .024, 4))
        b = [box((.47, .14, .62), (0, 0, .31), 'seat', .055, 5)] + [box((.115, .05, .50), (i * .125, .068, .31), 'seat', .023, 4) for i in (-1, 0, 1)] + [box((.27, .09, .17), (0, 0, .71), 'seat', .038, 5), cyl(.007, .12, (-.07, 0, .62), 'Z', 'steel', .001, 10), cyl(.007, .12, (.07, 0, .62), 'Z', 'steel', .001, 10)]
        Q += [place(q, (x, .115, 1.03), (13, 0, 0)) for q in b]; Q.append(box((.42, .40, .29), (x, .35, .765), 'vinyl', .02)); Q.append(box((.05, .30, .05), (x + (.27 if x < 0 else -.27), .27, 1.20), 'vinyl', .018, 4)); return Q
    IN += seat(-.46) + seat(.46)
    dp = [(1.44, 1.318), (1.30, 1.332), (1.12, 1.322), (1.055, 1.300), (1.035, 1.265), (1.060, 1.225), (1.095, 1.08), (1.075, 1.045), (1.085, 1.005), (1.16, .96), (1.44, .92)]
    dsh = prism(dp, 1.79, 'X', (0, 0, 0), 'dash', .012, 3); inn(dsh)
    # instrument hood, dials, radio, heater, vents, glovebox
    SXW = -.46; inn(prism([(1.17, 1.325), (1.10, 1.375), (1.02, 1.378), (1.000, 1.360), (1.04, 1.342), (1.09, 1.30)], .46, 'X', (SXW, 0, 0), 'dash', .010, 3)); cl = R(-72); face = V((SXW, 1.040, 1.262)); fr = (72 + 0, 0, 0)
    inn(box((.44, .020, .135), (SXW, 1.048, 1.270), 'trim', .006, rot=(-14, 0, 0))); 
    def dial(x, z, r, lab, a0=215, a1=-35, nd=.4):
        y = 1.036 + (z - 1.27) * .25; Q = [lathe([(r, 0), (r + .004, 0), (r + .004, .006), (r, .008)], (x, y, z), 'Y', 'chrome', 32, rot=(-14 + 180, 0, 0)), cyl(r, .002, (x, y - .001, z), 'Y', 'black', 0, 32, rot=(-14, 0, 0))]
        for i, l in enumerate(lab):
            if not l: continue
            a = R(a0 + (a1 - a0) * i / (len(lab) - 1)); q = (x + r * .72 * math.cos(a), y - .0035 + r * .72 * math.sin(a) * .24, z + r * .72 * math.sin(a)); Q.append(text(l, r * .26, q, (90 - 14, 0, 0), 'ink', .0002, density=3))
        for i in range(41): a = R(a0 + (a1 - a0) * i / 40); Q.append(box((.0009, .0004, r * (.12 if i % 5 == 0 else .07)), (x + r * .92 * math.cos(a), y - .0032 + r * .92 * math.sin(a) * .24, z + r * .92 * math.sin(a)), 'ink', 0, rot=(0, 90 - math.degrees(a), 0), density=2))
        a = R(a0 + (a1 - a0) * nd); Q.append(tube([(x, y - .006, z), (x + r * .8 * math.cos(a), y - .006 + r * .8 * math.sin(a) * .24, z + r * .8 * math.sin(a))], .0010, 'needle', 6, res=1)); Q.append(cyl(.006, .004, (x, y - .006, z), 'Y', 'trim', .001, 16)); return Q
    IN += dial(SXW - .02, 1.272, .056, ['0', '10', '20', '30', '40', '50', '60', '70', '80'], nd=.0) + dial(SXW - .145, 1.272, .036, ['E', '', '1/2', '', 'F'], 200, -20, .62) + dial(SXW + .115, 1.272, .036, ['C', '', '', '', 'H'], 200, -20, .45)
    inn(box((.20, .014, .062), (.04, 1.060, 1.225), 'trim', .004, rot=(-10, 0, 0))); [inn(cyl(.012, .022, (.04 + q * .082, 1.044, 1.225), 'Y', 'chrome', .002, 20)) for q in (-1, 1)]; inn(box((.105, .004, .022), (.04, 1.050, 1.236), 'black', .001, rot=(-10, 0, 0))); inn(text('88  92  96  100  104  108', .0062, (.04, 1.0465, 1.236), (80, 0, 0), 'orange', density=3)); [inn(box((.015, .008, .010), (-.0 + i * .02, 1.050, 1.208), 'trim', .002)) for i in range(5)]
    inn(box((.20, .012, .048), (.04, 1.082, 1.145), 'trim', .004, rot=(-10, 0, 0))); [inn(box((.012, .018, .010), (x, 1.070, z), 'chrome', .002)) for x, z in ((-.01, 1.155), (.06, 1.145), (.02, 1.135))]
    for x in (-.78, .22, .78):
        inn(box((.13, .016, .070), (x, 1.050, 1.262), 'trim', .006, rot=(-12, 0, 0))); [inn(box((.115, .012, .003), (x, 1.043, 1.240 + i * .011), 'dash', .001, 1, rot=(20, 0, 0))) for i in range(5)]
    gb = strip([V((x, 1.075 + (z - 1.14) * -.18, z)) for x, z in resample(rrect(.40, .125, .015, cx=.52, cy=1.150), .05)], [V((0, -1, -.15)).normalized()] * len(resample(rrect(.40, .125, .015, cx=.52, cy=1.150), .05)), .004, -.002, .0015, 'black'); inn(gb); inn(cyl(.011, .010, (.52, 1.068, 1.195), 'Y', 'chrome', .002, 18))
    # doghouse, floor mat, pedals, column
    inn(prism([(.62, .615), (1.44, .615), (1.44, 1.06), (1.06, 1.06), (.72, .97), (.62, .92)], .54, 'X', (0, 0, 0), 'dash', .035, 5)); inn(box((.36, .30, .006), (0, .92, 1.022), 'seal', .003, rot=(13, 0, 0))); inn(box((1.78, 1.45, .012), (0, .72, .622), 'carpet', .004))
    for x, z in ((-.36, .80), (-.50, .80)): inn(box((.075, .012, .06), (x, 1.24, z), 'seal', .005, rot=(-35, 0, 0))); inn(tube([(x, 1.25, z), (x, 1.32, z + .12), (x, 1.40, z + .15)], .008, 'dksteel', 8))
    wc = V((SXW, .835, 1.205)); wn = V((0, -.62, .78)).normalized(); inn(tube([wc - wn * .045, wc - wn * .20, wc - wn * .55], .030, 'dash', 18, res=1)); inn(tube([wc - wn * .07, wc - wn * .07 + V((.10, .0, .02)), wc - wn * .07 + V((.20, -.01, .035))], .005, 'steel', 10)); inn(cyl(.011, .03, wc - wn * .07 + V((.21, -.01, .036)), 'X', 'trim', .005, 16)); inn(tube([wc - wn * .06, wc - wn * .06 + V((-.09, 0, .01)), wc - wn * .06 + V((-.15, -.005, .012))], .004, 'trim', 10))
    # steering wheel in its own node, built flat (axis +Z) then tilted by the node
    SW = [tube([(.195 * math.cos(a), .195 * math.sin(a), 0) for a in [2 * math.pi * k / 40 for k in range(40)]], .0115, 'trim', 14, closed=True, res=1), lathe([(0, -.03), (.040, -.028), (.058, -.010), (.060, .002), (.050, .010), (0, .013)], (0, 0, -.018), 'Z', 'trim', 32)]
    for a in (0, 180, 270): SW.append(box((.150, .030, .008), (.115 * math.cos(R(a)), .115 * math.sin(R(a)), -.012), 'trim', .003, 2, rot=(0, 8, a))); 
    for i in range(48): a = 2 * math.pi * i / 48; SW.append(cyl(.0122, .0014, (.195 * math.cos(a), .195 * math.sin(a), 0), 'Y', 'trim', 0, 12, rot=(0, 0, math.degrees(a)), density=.4)) if i % 2 == 0 else None
    SW = [q for q in SW if q]
    # mirror, visors, door cards
    inn(box((.25, .030, .065), (0, .985, 1.795), 'trim', .012, 4)); inn(tube([(0, 1.0, 1.80), (0, .97, 1.87), (0, .94, 1.905)], .006, 'chrome', 10)); m_ = mesh('m', [(-.115, .968, 1.768), (.115, .968, 1.768), (.115, .968, 1.822), (-.115, .968, 1.822)], [(0, 1, 2, 3)]); finish(m_, 0); m_.data.flip_normals() if m_.data.polygons[0].normal.y > 0 else None; inn(solid(m_, MATS['mirror']))
    for sx in (-1, 1):
        inn(box((.44, .17, .018), (sx * .40, .80, 1.930), 'vinyl', .008, 3, rot=(-14, 0, 0)))
        cx = sx * .935; inn(prism(roundpoly([(.14, .64), (1.06, .64), (1.10, .80), (1.10, 1.17), (.14, 1.17)], .04), .022, 'X', (cx - sx * .005, 0, 0), 'vinyl', .006)); inn(box((.075, .34, .05), (cx - sx * .055, .50, .985), 'vinyl', .018, 4)); inn(box((.012, .70, .10), (cx - sx * .018, .60, .82), 'carpet', .005)); inn(cyl(.022, .014, (cx - sx * .020, .88, .93), 'X', 'chrome', .003, 20)); inn(tube([(cx - sx * .027, .88, .93), (cx - sx * .040, .92, .98), (cx - sx * .040, .95, 1.01)], .005, 'chrome', 10)); inn(cyl(.010, .035, (cx - sx * .055, .95, 1.012), 'X', 'trim', .004, 16)); inn(box((.014, .095, .024), (cx - sx * .020, .26, 1.09), 'chrome', .005, 3))
    inn(cyl(.036, .095, (.10, .82, 1.055), 'Z', 'plate', .003, 28, r2=.043)); inn(cyl(.044, .010, (.10, .82, 1.107), 'Z', 'trim', .003, 28)); inn(cyl(.045, .045, (.10, .82, 1.050), 'Z', 'cork', .001, 28)) # coffee
    inn(box((.21, .28, .004), (.42, 1.20, 1.334), 'paper', .001, 1, rot=(0, 0, 14))); inn(box((.21, .28, .003), (.45, 1.19, 1.338), 'paper', .001, 1, rot=(0, 1, -7)))

    return IN, SW, wc, wn
def adopt(o, tint=1):
    'turn an imported glTF material into one that can be baked like ours'
    for sl in o.material_slots:
        m = sl.material
        if m is None or m.get('kit'): continue
        t = m.node_tree; p = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None); out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); src = lambda k: (p.inputs[k].links[0].from_socket if p.inputs[k].links else None)
        for n in t.nodes:
            if n.type == 'NORMAL_MAP': n.uv_map = 'src'
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = 'src'; t.links.new(q.outputs[0], n.inputs[0])
        c = t.nodes.new('ShaderNodeEmission'); c.name = 'E_col'; bc = src('Base Color'); t.links.new(bc, c.inputs[0]) if bc else setattr(c.inputs[0], 'default_value', p.inputs['Base Color'].default_value)
        k = t.nodes.new('ShaderNodeCombineColor'); a = t.nodes.new('ShaderNodeTexImage'); a['mask'] = 1; q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = 'uv'; t.links.new(q.outputs[0], a.inputs[0]); q = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs[0], q.inputs[0]); t.links.new(q.outputs[0], k.inputs[0])
        for i, nm in ((1, 'Roughness'), (2, 'Metallic')):
            v = src(nm); t.links.new(v, k.inputs[i]) if v else setattr(k.inputs[i], 'default_value', p.inputs[nm].default_value)
        e = t.nodes.new('ShaderNodeEmission'); e.name = 'E_orm'; t.links.new(k.outputs[0], e.inputs[0]); p.name = 'P'; out.name = 'O'; m['kit'] = 1
    o.data.uv_layers[0].name = 'src'; u = o.data.uv_layers.new(name='uv'); u2 = o.data.uv_layers['src']; n = len(u2.data) * 2; buf = [0] * n; u2.data.foreach_get('uv', buf); u.data.foreach_set('uv', buf); return o
def packall(objs, margin=.0010):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        for l in [l for l in o.data.uv_layers if l.name not in ('uv', 'src')]: o.data.uv_layers.remove(l)
        o.data.uv_layers.active = o.data.uv_layers['uv']; o.data.uv_layers['uv'].active_render = True; o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs: # per-part texel density
        at = o.data.attributes.get('dens'); u = o.data.uv_layers['uv'].data
        for p in o.data.polygons:
            k = at.data[p.index].value if at else 1
            if k != 1:
                for li in p.loop_indices: u[li].uv = u[li].uv * k
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')