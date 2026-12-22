# Gunsmith's bench: solids with real bevels (Blender as a module), one spec per material instead of painted textures,
# occlusion / hollows / corners baked to one small map per gun, and a compact glb.
# Axes while building: +Y to the muzzle, +X right, +Z up, metres, origin in the web of the firing hand. three.js gets muzzle -Z.
#   NH=.../nh  $NH/rig/heavy.sh $NH/v/bin/python tools/guns/<name>.py [look] [out=dir]
import sys, os, math, json, struct, time, zlib
NH = os.environ.get('NH', 'work'); sys.path.insert(1, NH + '/guns/py')
import numpy as np, bpy, bmesh
from mathutils import Vector as V, Matrix, Euler
R = math.radians; T0 = time.time(); OUT = NH + '/guns/out/'; SHOTS = NH + '/guns/shots/'

# ---------- materials: colour (linear), layer of the shared detail array, roughness, metalness, wear, dirt ----------
L = dict(steel=0, park=1, anod=2, poly=3, wood=4, rubber=5, web=6, tape=7, leather=8, check=9, stipple=10, cast=11, hull=12, plain=13)
MAT = {}
def mat(n, c, layer, rough, metal=0., wear=.6, dirt=.5): MAT[n] = (tuple(c), L[layer], rough, metal, wear, dirt)
mat('blued', (.155, .160, .180), 'steel', .42, 1., .75, .45); mat('bluedflat', (.120, .124, .135), 'steel', .52, 1., .7, .5); mat('bright', (.46, .45, .43), 'steel', .26, 1, .2, .55); mat('stainless', (.40, .395, .38), 'steel', .33, 1, .25, .4)
mat('dksteel', (.190, .186, .180), 'steel', .48, 1., .8, .5); mat('park', (.058, .061, .058), 'park', .66, 0., .7, .55); mat('parkdark', (.038, .040, .041), 'park', .62, 0., .7, .5); mat('phos', (.082, .087, .081), 'park', .68, 0., .6, .6)
mat('anod', (.034, .035, .037), 'anod', .52, 0., .8, .45); mat('anodgrey', (.110, .113, .115), 'anod', .52, 0., .7, .45); mat('tan', (.235, .180, .115), 'anod', .58, .1, .75, .5); mat('olive', (.082, .088, .052), 'anod', .62, .1, .75, .55); mat('sage', (.115, .13, .10), 'anod', .60, .1, .7, .5)
mat('poly', (.030, .030, .031), 'poly', .62, 0, .5, .6); mat('polytan', (.205, .155, .098), 'poly', .64, 0, .5, .6); mat('polygrey', (.105, .108, .11), 'poly', .6, 0, .5, .5); mat('polyol', (.066, .070, .044), 'poly', .64, 0, .5, .6); mat('stip', (.026, .026, .027), 'stipple', .74, 0, .45, .7); mat('stiptan', (.185, .140, .09), 'stipple', .76, 0, .45, .7)
mat('walnut', (.155, .072, .034), 'wood', .42, 0, .55, .6); mat('birch', (.30, .175, .085), 'wood', .46, 0, .55, .6); mat('checkw', (.082, .037, .018), 'check', .60, 0, .5, .8); mat('checkp', (.028, .028, .029), 'check', .66, 0, .4, .7)
mat('rubber', (.020, .020, .020), 'rubber', .84, 0, .3, .9); mat('rubbrown', (.075, .034, .022), 'rubber', .82, 0, .3, .8); mat('web', (.048, .048, .040), 'web', .92, 0, .35, .9); mat('webtan', (.20, .155, .10), 'web', .92, 0, .35, .8); mat('tape', (.045, .042, .038), 'tape', .88, 0, .45, .9); mat('tapewhite', (.42, .40, .35), 'tape', .9, 0, .4, 1.); mat('leather', (.14, .062, .030), 'leather', .55, 0, .6, .7)
mat('brass', (.62, .40, .145), 'steel', .28, 1, .15, .5); mat('copper', (.55, .235, .115), 'steel', .30, 1, .15, .4); mat('red', (.42, .028, .018), 'plain', .45, 0, .5, .4); mat('orange', (.75, .16, .020), 'plain', .5, 0, .5, .4); mat('white', (.70, .69, .65), 'plain', .55, 0, .4, .5); mat('green', (.035, .13, .055), 'plain', .5, 0, .5, .4); mat('blue', (.03, .075, .20), 'plain', .5, 0, .4, .4); mat('yellow', (.62, .40, .03), 'plain', .5, 0, .5, .4)
mat('hullred', (.40, .030, .022), 'hull', .42, 0, .3, .4); mat('hullgreen', (.028, .10, .040), 'hull', .42, 0, .3, .4); mat('hullblack', (.02, .02, .022), 'hull', .42, 0, .3, .4); mat('hullgrey', (.20, .21, .22), 'hull', .42, 0, .3, .4)
mat('black', (.006, .006, .006), 'plain', .85, 0, 0, .2); mat('cast', (.095, .095, .092), 'cast', .64, 0., .7, .7); mat('paint', (.10, .115, .075), 'cast', .55, .0, .85, .7); mat('screenglass', (.012, .014, .016), 'plain', .08, 0, 0, .3); mat('foam', (.05, .05, .052), 'rubber', .95, 0, .2, .8); mat('cloth', (.085, .082, .06), 'tape', .95, 0, .3, .9); mat('wire', (.03, .03, .03), 'plain', .5, 0, .1, .4)
EDGE = '~'      # a face of a bevel: same material, but a corner that rubs
def M(n):
    if n not in bpy.data.materials: assert n.lstrip(EDGE) in MAT, n; bpy.data.materials.new(n)
    return bpy.data.materials[n]
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene

# ---------- mesh helpers ----------
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name, verts, faces, mt=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update(); o = link(bpy.data.objects.new(name, me))
    if mt: me.materials.append(M(mt))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return o
def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); o.modifiers.clear(); old = o.data; o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o
def smooth_angle(o, deg=40):
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < R(deg)
    bm.to_mesh(o.data); bm.free(); return o
def finish(o, bevel=0, seg=2, angle=30):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1.2e-5); bmesh.ops.dissolve_degenerate(bm, dist=1.2e-5, edges=bm.edges)
    bmesh.ops.dissolve_limit(bm, angle_limit=R(.6), verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bm.to_mesh(o.data); bm.free()
    if bevel:
        ms = o.data.materials
        if len(ms) and ms[0]: 
            if len(ms) < 2: ms.append(M(EDGE + ms[0].name.lstrip(EDGE)))
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = R(angle); m.use_clamp_overlap = True; m.miter_outer = 'MITER_ARC' if seg > 1 else 'MITER_SHARP'
        if len(ms) == 2 and ms[0]: m.material = 1
        for p in o.data.polygons: p.use_smooth = True
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60; apply_mods(o)
    else: smooth_angle(o, 40)
    return o
def place(o, loc=(0, 0, 0), rot=(0, 0, 0)):
    m = Matrix.Translation(loc) @ Euler([R(a) for a in rot], 'XYZ').to_matrix().to_4x4(); o.data.transform(m); o.data.update(); return o
def uvdir(o, d):    # grain and brushing run along d (default: the bore, +Y)
    a = o.data.attributes.new('grain', 'FLOAT_VECTOR', 'FACE'); a.data.foreach_set('vector', list(d) * len(o.data.polygons)); return o
def box(size, loc=(0, 0, 0), mt=None, bevel=.002, seg=2, rot=(0, 0, 0), taper=None):
    sx, sy, sz = [a / 2 for a in size]; v = []
    for z in (-1, 1):
        for y in (-1, 1):
            for x in (-1, 1):
                k = V((x * sx, y * sy, z * sz))
                if taper and z > 0: k.x *= taper[0]; k.y *= taper[1]
                v.append(k)
    o = mesh('box', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mt); finish(o, min(bevel, min(size) * .49), seg); return place(o, loc, rot)
def raw(size, loc=(0, 0, 0), rot=(0, 0, 0)): return box(size, loc, None, 0, rot=rot)
def outline(p, d, axis, center=True, off=0):
    n = len(p); a, b = (-d / 2 - off, d / 2 + off) if center else (-off, d + off); at = lambda q, w: {'X': (w, q[0], q[1]), 'Y': (q[0], w, q[1]), 'Z': (q[0], q[1], w)}[axis]
    return [at(q, a) for q in p] + [at(q, b) for q in p], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
def prism(pts, depth, axis='X', loc=(0, 0, 0), mt=None, bevel=.002, seg=2, holes=(), rot=(0, 0, 0), center=True, angle=30):
    'Extrude an outline. axis X: (y,z), Y: (x,z), Z: (x,y). bevel 0 = leave it sharp for cuts, then call finish'
    o = mesh('prism', *outline(pts, depth, axis, center), mt)
    for h in holes: cut(o, mesh('h', *outline(h, depth, axis, center, .01)))
    if bevel or holes: finish(o, bevel, seg, angle)
    return place(o, loc, rot)
def cut(o, c, op='DIFFERENCE', keep=False):
    if not len(c.data.materials) and len(o.data.materials): c.data.materials.append(o.data.materials[0])
    old = o.data.copy(); n = len(old.polygons)
    for k in range(4):
        m = o.modifiers.new('c', 'BOOLEAN'); m.material_mode = 'TRANSFER'; m.object = c; m.operation = op; m.solver = 'EXACT'; apply_mods(o)
        if op != 'DIFFERENCE' or (len(o.data.polygons) > max(5, n * .55) and len(o.data.polygons)): break
        print('cut retry', k, len(o.data.polygons), 'of', n, flush=True); o.data = old.copy(); c.location += V((.0007, .0005, .0006)) * (k + 1); bpy.context.view_layer.update()
    if not keep: bpy.data.objects.remove(c, do_unlink=True)
    return o
def cuts(o, cs):
    for c in cs: cut(o, c)
    return o
def lathe(prof, loc=(0, 0, 0), axis='Y', mt=None, n=40, rot=(0, 0, 0), angle=33, sweep=360, start=0, edge=True):
    'prof: (radius, height) pairs, turned about the axis. Short steep steps between two walls count as corners that rub.'
    full = abs(sweep) >= 360; v = []; f = []; m = n if full else n + 1
    for r_, h in prof:
        for i in range(m): a = R(start) + R(sweep) * i / n; v.append((r_ * math.cos(a), r_ * math.sin(a), h))
    for j in range(len(prof) - 1):
        for i in range(n): k = (i + 1) % m; f.append((j * m + i, j * m + k, (j + 1) * m + k, (j + 1) * m + i))
    me = bpy.data.meshes.new('lathe'); me.from_pydata(v, [], f); me.update(); o = link(bpy.data.objects.new('lathe', me))
    if mt: me.materials.append(M(mt)); me.materials.append(M(EDGE + mt))
    rm = max(p[0] for p in prof) or 1; uvl = me.uv_layers.new(name='uv')
    for j in range(len(prof) - 1):
        (r0, h0), (r1, h1) = prof[j], prof[j + 1]; ln = math.hypot(r1 - r0, h1 - h0); eg = edge and mt and 0 < ln < .0024 and abs(r1 - r0) > ln * .28 and abs(h1 - h0) > ln * .28; cap = abs(h1 - h0) < abs(r1 - r0) * .25
        for i in range(n):
            p = me.polygons[j * n + i]
            if eg: p.material_index = 1
            for li, (rr, hh, q) in zip(p.loop_indices, ((r0, h0, i), (r0, h0, i + 1), (r1, h1, i + 1), (r1, h1, i))):
                a = R(start) + R(sweep) * q / n; uvl.data[li].uv = (rr * math.cos(a), rr * math.sin(a)) if cap else (q / n * R(abs(sweep)) * rm, hh)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); keepuv(o); smooth_angle(o, angle)
    place(o, rot={'Z': (0, 0, 0), 'Y': (-90, 0, 0), 'X': (0, 90, 0)}[axis]); return place(o, loc, rot)
def keepuv(o): a = o.data.attributes.new('huv', 'FLOAT', 'FACE'); a.data.foreach_set('value', [1.] * len(o.data.polygons)); return o
def cyl(r, h, loc=(0, 0, 0), axis='Y', mt=None, bevel=.0010, n=28, seg=2, r2=None, rot=(0, 0, 0)):
    r2 = r if r2 is None else r2; b = min(bevel, r * .45, h * .45); p = [(0, -h / 2)]
    if b > 0: p += [(r - b + b * math.sin(a * math.pi / 2 / seg), -h / 2 + b - b * math.cos(a * math.pi / 2 / seg)) for a in range(seg + 1)] + [(r2 - b + b * math.cos(a * math.pi / 2 / seg), h / 2 - b + b * math.sin(a * math.pi / 2 / seg)) for a in range(seg + 1)]
    else: p += [(r, -h / 2), (r2, h / 2)]
    return lathe(p + [(0, h / 2)], loc, axis, mt, n, rot=rot)
def catmull(P, res, closed=False):
    out = []; m = len(P); g = (lambda i: P[i % m]) if closed else (lambda i: P[min(max(i, 0), m - 1)])
    for i in range(m if closed else m - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for k in range(res): t = k / res; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return out
def strand(P, section, mt, closed=False, cap=True, angle=50, scale=None, twist=None):
    'Sweep a section [(a, b)..] along points; u runs round the section, v along the way'
    m, n = len(P), len(section); up = V((0, 0, 1)); pn = None; v = []; f = []; Ls = [0]; per = [0]
    for i in range(n): a, b = section[i], section[(i + 1) % n]; per.append(per[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    for i, p in enumerate(P):
        t = (P[(i + 1) % m] - P[i - 1]) if closed else (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]); t.normalize()
        if pn is None: pn = t.cross(up if abs(t.z) < .9 else V((1, 0, 0))).normalized()
        pn = (pn - t * pn.dot(t)).normalized(); b = t.cross(pn); s = scale(i / (m - 1)) if scale else 1; w = twist(i / (m - 1)) if twist else 0; c_, s_ = math.cos(w), math.sin(w)
        if i: Ls.append(Ls[-1] + (P[i] - P[i - 1]).length)
        for x, y in section: v.append(p + pn * (x * c_ - y * s_) * s + b * (x * s_ + y * c_) * s)
    for i in range(m if closed else m - 1):
        for k in range(n): f.append((i * n + k, i * n + (k + 1) % n, ((i + 1) % m) * n + (k + 1) % n, ((i + 1) % m) * n + k))
    nw = len(f)
    if not closed and cap: f += [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
    me = bpy.data.meshes.new('strand'); me.from_pydata([tuple(q) for q in v], [], f); me.update(); o = link(bpy.data.objects.new('strand', me)); me.materials.append(M(mt)) if mt else None; uvl = me.uv_layers.new(name='uv')
    for j, p in enumerate(me.polygons):
        if j >= nw:
            for li, vi in zip(p.loop_indices, p.vertices): uvl.data[li].uv = section[vi % n]
        else:
            i, k = divmod(j, n); l1 = Ls[i + 1] if i + 1 < m else Ls[-1] + .01
            for li, uv in zip(p.loop_indices, ((per[k], Ls[i]), (per[k + 1], Ls[i]), (per[k + 1], l1), (per[k], l1))): uvl.data[li].uv = uv
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); keepuv(o); return smooth_angle(o, angle)
def circle(r, n=12): return [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
def tube(pts, r, mt=None, n=12, closed=False, res=6, cap=True):
    P = [V(p) for p in pts]; P = catmull(P, res, closed) if res > 1 and len(P) > 2 else P; return strand(P, circle(1 if callable(r) else r, n), mt, closed, cap, scale=r if callable(r) else None)
def strap(pts, w, t, mt='web', res=8, twist=None): P = catmull([V(p) for p in pts], res); return strand(P, [(-t / 2, -w / 2), (t / 2, -w / 2), (t / 2, w / 2), (-t / 2, w / 2)], mt, angle=60, twist=twist)
def loft(rings, mt=None, cap=True, angle=40, bevel=0, grain=None):
    n = len(rings[0]); v = [p for r_ in rings for p in r_]; f = []
    for j in range(len(rings) - 1):
        for i in range(n): k = (i + 1) % n; f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    if cap: f += [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    o = mesh('loft', v, f, mt)
    if grain: uvdir(o, grain)
    return finish(o, bevel, 2) if bevel else smooth_angle(o, angle)
def sup(w, h, e=2.6, n=32, cx=0, cy=0, top=None):   # superellipse section: 2 = oval, 4 = boxy. top: exponent for the upper half
    out = []
    for k in range(n): t = 2 * math.pi * k / n; c, s = math.cos(t), math.sin(t); q = 2 / (top if top and s > 0 else e); out.append((cx + w / 2 * math.copysign(abs(c) ** q, c), cy + h / 2 * math.copysign(abs(s) ** q, s)))
    return out
def rrect(w, h, r, n=5, cx=0, cy=0):
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1): a = R(a0 + 90 * i / n); out.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return out
def curve(pts, res=6, closed=True): return [(p.x, p.y) for p in catmull([V((a, b, 0)) for a, b in pts], res, closed)]
def rounded(pts, r, n=4):
    'outline with its corners rounded; r a number or one per corner'
    out = []; m = len(pts)
    for i in range(m):
        p, a, b = V((*pts[i], 0)), V((*pts[i - 1], 0)), V((*pts[(i + 1) % m], 0)); rr = r[i] if hasattr(r, '__len__') else r; u, w = a - p, b - p; ang = u.angle(w, math.pi)
        if rr <= 0 or ang > R(176): out.append((p.x, p.y)); continue
        d = min(rr / math.tan(ang / 2), u.length * .48, w.length * .48); s, e = p + u.normalized() * d, p + w.normalized() * d
        for k in range(n + 1): t = k / n; q = s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t; out.append((q.x, q.y))
    return out
def text(s, size, loc, rot, mt='white', depth=.00006, align='CENTER'):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 2; o = link(bpy.data.objects.new('t', c)); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    o = link(bpy.data.objects.new('text', me)); me.materials.clear(); me.materials.append(M(mt)); return place(o, loc, rot)
def screw(loc, axis='X', r=.0035, h=.0022, mt='dksteel', kind='slot', rot=0, side=1):
    'fasteners with a real slot, socket or hexagon. side: which way the head looks along the axis'
    if kind == 'hex': o = cyl(r, h, (0, 0, 0), 'Z', mt, .0004, 6, 1)
    elif kind == 'sock': o = lathe([(0, -h / 2), (r, -h / 2), (r, h / 2 - r * .15), (r * .86, h / 2), (r * .52, h / 2), (r * .52, -h * .1), (0, -h * .1)], (0, 0, 0), 'Z', mt, 18)
    elif kind == 'pin': o = lathe([(0, -h / 2), (r, -h / 2), (r, h / 2 - r * .3), (r * .7, h / 2), (r * .25, h / 2 - .0002), (0, h / 2 - .0002)], (0, 0, 0), 'Z', mt, 18)
    else:
        o = lathe([(0, -h / 2), (r, -h / 2), (r, h / 2 - r * .25), (r * .75, h / 2), (0, h / 2 + r * .05)], (0, 0, 0), 'Z', mt, 20); cut(o, raw((r * 3, r * .24, h * .9), (0, 0, h / 2)));  smooth_angle(o, 33)
    place(o, rot=(0, 0, rot))
    if side < 0: place(o, rot=(180, 0, 0))
    return place(place(o, rot={'Z': (0, 0, 0), 'Y': (-90, 0, 0), 'X': (0, 90, 0)}[axis]), loc)
def screws(pts, **k): return [screw((sx * x, y, z), 'X', side=sx, **k) for x, y, z in pts for sx in (-1, 1)]
def rail(length, loc, mt='anod', slots=True, w=1., rot=(0, 0, 0)):
    'cross-slotted accessory rail, seat at z = 0, 9.4 mm high'
    p = [(-.0085, 0), (.0085, 0), (.0085, .0028), (.0078, .0036), (.0106, .0064), (.0106, .0074), (.0084, .0094), (-.0084, .0094), (-.0106, .0074), (-.0106, .0064), (-.0078, .0036), (-.0085, .0028)]
    o = prism([(x * w, z) for x, z in p], length, 'Y', (0, 0, 0), mt, 0)
    if slots:
        n = int((length - .004) / .01000); y0 = -(n - 1) * .0100 / 2; cut(o, join([raw((.04, .0052, .0062), (0, y0 + i * .0100, .0088)) for i in range(n)]))
    finish(o, .00035, 1); return place(o, loc, rot)
def knurl(r, h, loc, axis='Z', mt='anod', n=30, depth=.0008, cap=.0012):
    'a knob with straight teeth'
    pts = []
    for i in range(n): a = 2 * math.pi * i / n; w = math.pi / n; pts += [(math.cos(a - w * .55) * r, math.sin(a - w * .55) * r), (math.cos(a + w * .25) * r, math.sin(a + w * .25) * r), (math.cos(a + w * .6) * (r - depth), math.sin(a + w * .6) * (r - depth)), (math.cos(a + w * 1.1) * (r - depth), math.sin(a + w * 1.1) * (r - depth))]
    o = mesh('knurl', *outline(pts, h, 'Z'), mt); finish(o, .00025, 1, 25); place(o, rot={'Z': (0, 0, 0), 'Y': (-90, 0, 0), 'X': (0, 90, 0)}[axis]); return place(o, loc)
def join(objs, name='mesh'):
    objs = [o for o in objs if o]; 
    for o in objs:
        for k, t, d in (('huv', 'FLOAT', 0.), ('grain', 'FLOAT_VECTOR', (0., 1., 0.))):
            if k not in o.data.attributes: a = o.data.attributes.new(k, t, 'FACE'); a.data.foreach_set('value' if t == 'FLOAT' else 'vector', [d] * len(o.data.polygons) if t == 'FLOAT' else list(d) * len(o.data.polygons))
        if not o.data.uv_layers: o.data.uv_layers.new(name='uv')
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_editable_objects=objs, selected_objects=objs): bpy.ops.object.join()
    objs[0].name = name; return objs[0]
def mirror(objs, axis=0):
    out = []
    for o in objs: c = o.copy(); c.data = o.data.copy(); link(c); m = Matrix.Identity(4); m[axis][axis] = -1; c.data.transform(m); c.data.flip_normals(); out.append(c)
    return out
def dup(o, loc=(0, 0, 0), rot=(0, 0, 0)): c = o.copy(); c.data = o.data.copy(); link(c); return place(c, loc, rot)
def pivot(o, name, p): o.data.transform(Matrix.Translation(-V(p))); o.location = p; o.name = name; return o

def hull(secs, mt, axis='Y', res=5, n=40, angle=50, grain=(0, 1, 0), cap=True):
    '''Smooth body through sections. axis Y: (y, top z, bottom z, width, exponent[, exponent of the upper half, x offset]); axis Z: (z, front y, back y, width, exponent[, upper = front half])'''
    S = [list(s) + [s[4]] * (6 - len(s)) + [0] * (7 - max(6, len(s))) for s in secs]; Q = []
    for i in range(len(S) - 1):
        a, b, c, d = S[max(i - 1, 0)], S[i], S[i + 1], S[min(i + 2, len(S) - 1)]
        for k in range(res):
            t = k / res; Q.append([b[0] + (c[0] - b[0]) * t] + [.5 * ((2 * q1) + (q2 - q0) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t * t + (3 * q1 - q0 - 3 * q2 + q3) * t ** 3) for q0, q1, q2, q3 in zip(a[1:], b[1:], c[1:], d[1:])])
    Q.append(S[-1]); rings = []
    for y, hi, lo, w, e, e2, xo in Q:
        sec = sup(max(w, 1e-4), abs(hi - lo), e, n, xo, (hi + lo) / 2, e2); rings.append([V((x, y, z)) for x, z in sec] if axis == 'Y' else [V((x, z, y)) for x, z in sec])
    o = loft(rings, mt, cap, angle, 0, grain); return o
def patch(o, fn, mt):
    'give the faces for which fn(centre, normal) holds another material'
    o.data.materials.append(M(mt)); k = len(o.data.materials) - 1
    for p in o.data.polygons:
        if fn(p.center, p.normal): p.material_index = k
    return o
def move(o, d): o.data.transform(Matrix.Translation(d)); return o

# ---------- out: numpy meshes, baked map, glb ----------
def arrays(o):
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); lt = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', lt); fp = np.empty(nt, np.int32); me.loop_triangles.foreach_get('polygon_index', fp)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); np_ = len(me.polygons); mi = np.empty(np_, np.int32); me.polygons.foreach_get('material_index', mi); fn = np.empty(np_ * 3, np.float32); me.polygons.foreach_get('normal', fn); fn = fn.reshape(-1, 3)
    huv = np.zeros(np_, np.float32); me.attributes['huv'].data.foreach_get('value', huv); gr = np.zeros(np_ * 3, np.float32); me.attributes['grain'].data.foreach_get('vector', gr); gr = gr.reshape(-1, 3)
    P = co[lv[lt]].reshape(-1, 3, 3); N = cn[lt].reshape(-1, 3, 3); U = uv[lt].reshape(-1, 3, 2); fN = fn[fp]; G = gr[fp]; own = huv[fp] > .5
    # box mapping, metres; v along the grain. Bevel faces take the axis of their steepest side, so the pattern does not swim
    A = np.abs(fN); g = G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9); ax = np.argmax(A, 1); e = np.eye(3)[ax]; g2 = g - e * np.sum(g * e, 1, keepdims=True); bad = np.linalg.norm(g2, axis=1) < .3; g2[bad] = np.eye(3)[(ax[bad] + 1) % 3]; g2 /= np.linalg.norm(g2, axis=1, keepdims=True); s = np.cross(g2, e); BU = np.stack([np.einsum('ijk,ik->ij', P, s), np.einsum('ijk,ik->ij', P, g2)], 2); U = np.where(own[:, None, None], U, BU)
    names = [m.name if m else 'park' for m in me.materials] or ['park']; mats = [MAT[n.lstrip(EDGE)] for n in names]; eg = np.array([n.startswith(EDGE) for n in names], np.float32)[mi[fp]]
    C = np.array([m[0] for m in mats], np.float32)[mi[fp]]; X = np.array([m[1:] for m in mats], np.float32)[mi[fp]]; ok = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-12
    mw = np.array(o.matrix_basis); return dict(name=o.name.split('.')[0], loc=mw[:3, 3].copy(), P=P[ok], N=N[ok], U=U[ok], C=C[ok], X=X[ok], E=eg[ok])
def swz(a): return np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
def weld(cols):
    'corners -> shared vertices'
    K = np.concatenate([np.round(c.reshape(len(c), -1) * q).astype(np.int64) for c, q in cols], 1); _, i, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); return i, inv.reshape(-1)
def bake(parts, res=1024, seed=1, rays=96):
    'R sky seen from here (90 mm reach), G hollow (7 mm), B corner (3.5 mm), into one map; returns uv per corner'
    import xatlas
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    import hashlib
    key = hashlib.sha1(b''.join(np.round((p['P'] + p['loc']) * 1e5).astype(np.int32).tobytes() for p in parts) + f'{res},{rays},3'.encode()).hexdigest()[:16]; cf = NH + '/guns/cache/' + key + '.npz'; os.makedirs(NH + '/guns/cache', exist_ok=True)
    if os.path.exists(cf): z = np.load(cf); print('map from the cache', flush=True); return z['uv'], z['img'].astype(np.float32) / 255
    W = [p['P'] + p['loc'] for p in parts]; P = np.concatenate(W); N = np.concatenate([p['N'] for p in parts]); n = len(P); i, inv = weld([(P.reshape(-1, 3), 1e6), (N.reshape(-1, 3), 60)]); vp = P.reshape(-1, 3)[i].astype(np.float32); t = inv.reshape(-1, 3).astype(np.uint32)
    at = xatlas.Atlas(); at.add_mesh(vp, t); co = xatlas.ChartOptions(); co.max_iterations = 1; co.max_cost = 4.; po = xatlas.PackOptions(); po.resolution = res; po.padding = 2; po.bilinear = True; po.create_image = False; po.bruteForce = False
    at.generate(co, po, False); vm, idx, uv = at[0]; assert len(idx) == n; UV = uv[idx].astype(np.float32); print('charts', at.chart_count, 'fill', round(at.utilization, 2) if not hasattr(at.utilization, '__len__') else at.utilization, 'pages', at.atlas_count, round(time.time() - T0), 's', flush=True)
    if at.width != res or at.height != res: UV = UV * np.array([at.width, at.height]) / max(at.width, at.height) if uv.max() <= 1.001 else UV / max(at.width, at.height)
    px = UV * res; img = np.zeros((res, res, 3), np.float32); hit = np.zeros((res, res), bool); pos = np.zeros((res, res, 3), np.float32); nor = np.zeros((res, res, 3), np.float32)
    for k in range(n):   # rasterise positions, a little fat
        a, b, c = px[k]; x0, y0 = np.maximum(np.floor(px[k].min(0) - 1), 0).astype(int); x1, y1 = np.minimum(np.ceil(px[k].max(0) + 1), res - 1).astype(int); X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2; sl = 1.0 / max(1., math.sqrt(abs(d))); tol = min(.8, 1.2 * sl + .02); inn = (w0 > -tol) & (w1 > -tol) & (w2 > -tol)
        if not inn.any(): continue
        strict = (w0 > -.002) & (w1 > -.002) & (w2 > -.002); yy, xx = Y.astype(int), X.astype(int); use = inn & (strict | ~hit[yy, xx]); w = np.clip(np.stack([w0, w1, w2], -1), 0, 1); w /= w.sum(-1, keepdims=True); y_, x_ = yy[use], xx[use]; pos[y_, x_] = w[use] @ P[k]; q = w[use] @ N[k]; nor[y_, x_] = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6); hit[y_, x_] = True
    sc = rs.EmbreeScene(); TriangleMesh(sc, P.astype(np.float32)); p = pos[hit]; nn = nor[hit]; m = len(p); rng = np.random.default_rng(seed); up = np.where(np.abs(nn[:, 2:3]) < .9, [[0, 0, 1.]], [[1., 0, 0]]); tx = np.cross(up, nn); tx /= np.linalg.norm(tx, axis=1, keepdims=True); ty = np.cross(nn, tx); res3 = np.zeros((m, 3), np.float32)
    print('texels', m, 'of', res * res, round(time.time() - T0), 's', flush=True); jit = rng.random((m, 2))
    for k in range(rays):
        a = ((k + .5) / rays + jit[:, 0]) % 1; b = ((k * .61803399) + jit[:, 1]) % 1 * 2 * math.pi; r = np.sqrt(a); d = (tx * (r * np.cos(b))[:, None] + ty * (r * np.sin(b))[:, None] + nn * np.sqrt(1 - a)[:, None]).astype(np.float32)
        t_ = sc.run((p + nn * 2e-4).astype(np.float32), d, query='DISTANCE'); t_ = np.where(t_ > 1e3, 9, t_); res3[:, 0] += np.clip(t_ / .09, 0, 1) ** .6; res3[:, 1] += np.clip(t_ / .007, 0, 1)
        if k % 2 == 0: t_ = sc.run((p - nn * 1e-4).astype(np.float32), -d, query='DISTANCE'); res3[:, 2] += 2 * np.clip(t_ / .0035, 0, 1)
    res3 /= rays; img[hit] = np.stack([res3[:, 0], 1 - res3[:, 1], 1 - res3[:, 2]], 1); print('baked', round(time.time() - T0), 's', flush=True)
    import cv2
    w = hit.astype(np.float32); s1 = cv2.GaussianBlur(img * w[..., None], (0, 0), .8); w1 = cv2.GaussianBlur(w, (0, 0), .8); img = np.where(hit[..., None], s1 / np.maximum(w1, 1e-4)[..., None], 0)
    for _ in range(7): # grow over the gaps
        s1 = cv2.blur(img * w[..., None], (3, 3)); w1 = cv2.blur(w, (3, 3)); f = (w < .5) & (w1 > 0); img[f] = s1[f] / w1[f][:, None]; w[f] = 1
    np.savez(cf, uv=UV, img=(np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)); return UV, img
def corner_ao(img, uv): r = img.shape[0]; q = np.clip((uv.reshape(-1, 2) * r).astype(int), 0, r - 1); return img[q[:, 1], q[:, 0]].reshape(-1, 3, 3)
def glb(path, parts, sockets, img=None, wq=84):
    'attributes: POSITION NORMAL TEXCOORD_0 (metres / 2 + .5) TEXCOORD_1 (map) _C (sqrt colour, corner) _M (layer/16, rough, metal, wear) ; dirt sits in the low half of wear'
    buf = bytearray(); views = []; acc = []; meshes = []; nodes = []
    def put(a, t, target, ct, norm=False, mm=False):
        while len(buf) % 4: buf.append(0)
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target, **({'byteStride': a.strides[0]} if target == 34962 else {}))); buf.extend(a.tobytes()); d = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=t)
        if norm: d['normalized'] = True
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    tris = 0
    for p in parts:
        n = len(p['P']); C = np.sqrt(np.clip(p['C'], 0, 1)); col = np.concatenate([np.repeat(C[:, None], 3, 1), np.repeat(p['E'][:, None, None], 3, 1)], 2).reshape(-1, 4); X = p['X']; m4 = np.stack([X[:, 0] / 16, X[:, 1], X[:, 2], np.floor(X[:, 3] * 15 + .5) / 16 + np.clip(X[:, 4], 0, .99) / 16 * .94], 1); m4 = np.repeat(m4[:, None], 3, 1).reshape(-1, 4)
        P, N, U, W = swz(p['P']).reshape(-1, 3), swz(p['N']).reshape(-1, 3), p['U'].reshape(-1, 2) * .5 + .5, p['UV'].reshape(-1, 2); i, inv = weld([(P, 2e5), (N, 100), (U, 5e4), (W, 8192), (col, 255), (m4, 255)])
        A = dict(POSITION=put((np.round(P[i] * 32768) / 32768).astype(np.float32), 'VEC3', 34962, 5126, mm=True), NORMAL=put(N[i].astype(np.float32), 'VEC3', 34962, 5126), TEXCOORD_0=put(U[i].astype(np.float32), 'VEC2', 34962, 5126), TEXCOORD_1=put(W[i].astype(np.float32), 'VEC2', 34962, 5126), _C=put((col[i] * 255 + .5).astype(np.uint8), 'VEC4', 34962, 5121, True), _M=put((m4[i] * 255 + .5).astype(np.uint8), 'VEC4', 34962, 5121, True))
        idx = put(inv.astype(np.uint32), 'SCALAR', 34963, 5125); meshes.append(dict(name=p['name'], primitives=[dict(attributes=A, indices=idx, material=0)])); nodes.append(dict(name=p['name'], mesh=len(meshes) - 1, translation=[float(x) for x in swz(p['loc'])])); tris += n; p['verts'] = len(i)
    for k, s in sockets.items(): q = s if len(s) == 3 else s[:3]; nodes.append(dict(name=k, translation=[float(x) for x in swz(np.array(q, float))]))
    vw = None
    if img is not None:
        import cv2
        while len(buf) % 4: buf.append(0)
        b = cv2.imencode('.webp', img[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, wq])[1].tobytes(); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b))); vw = len(views) - 1; buf.extend(b)
    g = dict(asset=dict(version='2.0', generator='tools/guns'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))]); 
    g['materials'] = [dict(name='gun', pbrMetallicRoughness=dict(metallicFactor=0))]
    if vw is not None: g['images'] = [dict(bufferView=vw, mimeType='image/webp')]; g['textures'] = [dict(extensions=dict(EXT_texture_webp=dict(source=0)))]; g['extensionsUsed'] = g['extensionsRequired'] = ['EXT_texture_webp']; g['materials'][0]['pbrMetallicRoughness']['baseColorTexture'] = dict(index=0, texCoord=1)
    j = json.dumps(g).encode(); j += b' ' * (-len(j) % 4)
    while len(buf) % 4: buf.append(0)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf)); return tris
def lite(parts, img, target=3400, small=.011):
    'the whole gun in one piece for other hands: small things left out, corners collapsed, colour from the nearest face, occlusion per corner'
    from mathutils.bvhtree import BVHTree
    P = np.concatenate([p['P'] + p['loc'] for p in parts]).astype(np.float64); C = np.concatenate([p['C'] for p in parts]); X = np.concatenate([p['X'] for p in parts]); UV = np.concatenate([p['UV'] for p in parts]); AO = corner_ao(img, UV)[:, :, 0].mean(1)
    i, inv = weld([(P.reshape(-1, 3), 2e4)]); vp = P.reshape(-1, 3)[i]; t = inv.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; bvh = BVHTree.FromPolygons([tuple(v) for v in vp], [tuple(int(k) for k in f) for f in t]); keep = np.nonzero((inv.reshape(-1, 3)[:, 0] != inv.reshape(-1, 3)[:, 1]) & (inv.reshape(-1, 3)[:, 1] != inv.reshape(-1, 3)[:, 2]) & (inv.reshape(-1, 3)[:, 0] != inv.reshape(-1, 3)[:, 2]))[0]
    me = bpy.data.meshes.new('lite'); me.from_pydata([tuple(v) for v in vp], [], [tuple(int(k) for k in f) for f in t]); me.update(); o = link(bpy.data.objects.new('lite', me)); bm = bmesh.new(); bm.from_mesh(me); seen = set(); dead = []
    for v in bm.verts:
        if v.index in seen: continue
        st = [v]; seen.add(v.index); isl = []
        while st:
            q = st.pop(); isl.append(q)
            for e in q.link_edges:
                w = e.other_vert(q)
                if w.index not in seen: seen.add(w.index); st.append(w)
        c = np.array([q.co for q in isl]); 
        if np.linalg.norm(np.ptp(c, axis=0)) < small: dead += isl
    bmesh.ops.delete(bm, geom=dead, context='VERTS'); bmesh.ops.dissolve_limit(bm, angle_limit=R(4), verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); n0 = len(me.polygons)
    if n0 > target: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / n0; apply_mods(o)
    smooth_angle(o, 38); join([o], 'lite'); a = arrays(o); n = len(a['P']); cen = a['P'].mean(1); k = [bvh.find_nearest(tuple(c))[2] for c in cen]; k = keep[np.array(k)]; a['C'] = C[k]; a['X'] = X[k]; a['E'] = AO[k]; a['UV'] = np.zeros((n, 3, 2), np.float32); a['name'] = 'lite'; a['loc'] = np.zeros(3); bpy.data.objects.remove(o); return a
def ship(name, objs, sockets, res=1024, rays=44, views=None, small=.011, target=3400):
    'objs: finished parts, the first is the body; others moving, with their pivots. Writes out/<name>.glb (+ .lite.glb) and preview pictures'
    parts = [arrays(o if 'huv' in o.data.attributes and 'grain' in o.data.attributes else join([o], o.name)) for o in objs]; n = [len(p['P']) for p in parts]; print(name, 'triangles', sum(n), dict(zip([p['name'] for p in parts], n)), round(time.time() - T0), 's', flush=True)
    A = np.concatenate([(p['P'] + p['loc']).reshape(-1, 3) for p in parts]); print('box', np.round(A.min(0), 3), np.round(A.max(0), 3), 'length', round(float(np.ptp(A[:, 1])), 3), flush=True)
    if 'look' in sys.argv: look(name, parts, views, None); return
    if 'quick' in sys.argv: # shapes and moving parts only, a flat map: seconds instead of minutes, for poses
        Q = OUT.rstrip('/') + '-quick/'; os.makedirs(Q, exist_ok=True); im = np.zeros((16, 16, 3), np.float32); im[..., 0], im[..., 1], im[..., 2] = .82, .30, .25
        for p in parts: p['UV'] = np.full((len(p['P']), 3, 2), .5, np.float32)
        glb(Q + name + '.glb', parts, sockets, (im * 255).astype(np.uint8)); l = lite(parts, im, target, small); glb(Q + name + '.lite.glb', [l], sockets); print('quick', name, flush=True); return
    UV, img = bake(parts, res, rays=rays); k = 0
    for p, c in zip(parts, n): p['UV'] = UV[k:k + c]; k += c
    o8 = (np.clip(img, 0, 1) * 255 + .5).astype(np.uint8); t = glb(OUT + name + '.glb', parts, sockets, o8); print('wrote', name, t, 'tris', sum(p['verts'] for p in parts), 'verts', os.path.getsize(OUT + name + '.glb') // 1024, 'kB raw', flush=True)
    l = lite(parts, img, target, small); print('lite', glb(OUT + name + '.lite.glb', [l], sockets), 'tris', l['verts'], 'verts', flush=True)
    if 'nolook' not in sys.argv: look(name, parts, views, img)
def shipkit(name, items, sockets, res=2048, rays=36, views=None):
    'items {id: [objects]}: every item stands at its own origin; they share one map. Nodes are called id and id.part'
    parts = []; far = 0
    for id, objs in items.items():
        for j, o in enumerate(objs): a = arrays(o if 'huv' in o.data.attributes and 'grain' in o.data.attributes else join([o], o.name)); a['name'] = id if j == 0 else id + '.' + o.name.split('.')[0]; a['true'] = a['loc'].copy(); a['loc'] = a['loc'] + np.array([far, 0, 0]); parts.append(a)
        print(id, sum(len(arrays(o)['P']) for o in objs), 'tris'); far += 3
    if 'look' in sys.argv: return parts
    if 'quick' in sys.argv:
        Q = OUT.rstrip('/') + '-quick/'; os.makedirs(Q, exist_ok=True); im = np.zeros((16, 16, 3), np.float32); im[..., 0], im[..., 1], im[..., 2] = .82, .30, .25
        for p in parts: p['UV'] = np.full((len(p['P']), 3, 2), .5, np.float32); p['loc'] = p['true']
        glb(Q + name + '.glb', parts, {f'{i}:{k}': v for i, s_ in sockets.items() for k, v in s_.items()}, (im * 255).astype(np.uint8)); print('quick', name, sum(len(p['P']) for p in parts), 'triangles', flush=True); return parts
    UV, img = bake(parts, res, rays=rays); k = 0
    for p in parts: c = len(p['P']); p['UV'] = UV[k:k + c]; k += c; p['loc'] = p['true']
    o8 = (np.clip(img, 0, 1) * 255 + .5).astype(np.uint8); t = glb(OUT + name + '.glb', parts, {f'{i}:{k}': v for i, s_ in sockets.items() for k, v in s_.items()}, o8); print('wrote', name, t, 'tris', os.path.getsize(OUT + name + '.glb') // 1024, 'kB raw', flush=True); return parts
def look(name, parts, views=None, img=None, W=1000, H=470):
    'quick pictures without a browser: one sun, a sky, no textures; for shapes'
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    import cv2
    P = np.concatenate([p['P'] + p['loc'] for p in parts]).astype(np.float32); N = np.concatenate([p['N'] for p in parts]); C = np.concatenate([p['C'] for p in parts]); X = np.concatenate([p['X'] for p in parts]); E = np.concatenate([p['E'] for p in parts]); sc = rs.EmbreeScene(); TriangleMesh(sc, P); lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); mid = (lo + hi) / 2; size = float(np.linalg.norm(hi - lo))
    for vi, vw in enumerate(views or [((1, .35, .25), None, None), ((-1, -.45, .35), None, None)]):
        d, tgt, wide = vw; d = np.array(d, float); d /= np.linalg.norm(d); tgt = mid if tgt is None else np.array(tgt); wide = wide or size * 1.04; r = np.cross([0, 0, 1.], d); r /= np.linalg.norm(r); u = np.cross(d, r); cam = tgt + d * wide * 2.2; f = 2.2; SS = 2; w, h = W * SS, H * SS; x, y = np.meshgrid((np.arange(w) + .5) / w - .5, (.5 - (np.arange(h) + .5) / h) * h / w); D = (-d * f + r * x[..., None] + u * y[..., None]).reshape(-1, 3); D /= np.linalg.norm(D, axis=1, keepdims=True); O = np.repeat(cam[None], len(D), 0)
        q = sc.run(O.astype(np.float32), D.astype(np.float32), output=1); id = q['primID']; ok = id >= 0; k = id[ok]; b1, b2 = q['u'][ok], q['v'][ok]; hp = O[ok] + D[ok] * q['tfar'][ok][:, None]; n = N[k, 0] * (1 - b1 - b2)[:, None] + N[k, 1] * b1[:, None] + N[k, 2] * b2[:, None]; n /= np.linalg.norm(n, axis=1, keepdims=True); v = -D[ok]; n = np.where(np.sum(n * v, 1, keepdims=True) < 0, -n, n)
        sun = np.array([.55, .35, .75]); sun = sun[0] * r + sun[1] * u * 1.2 + sun[2] * d; sun /= np.linalg.norm(sun); sh = np.asarray(sc.run((hp + n * 3e-4).astype(np.float32), np.repeat(sun[None].astype(np.float32), len(hp), 0))) < 0
        col = np.minimum(C[k] * (1 + .0 * E[k][:, None]), 1); col = np.where(E[k][:, None] > 0, col * 1.6 + .05 * X[k][:, 3:4], col); ro, me = X[k][:, 1:2], X[k][:, 2:3]; hv = v + sun; hv /= np.linalg.norm(hv, axis=1, keepdims=True); nl = np.clip(n @ sun, 0, 1)[:, None] * sh[:, None]; nh = np.clip(np.sum(n * hv, 1), 0, 1)[:, None]; a = np.maximum(ro, .15) ** 2; dd = a * a / (np.pi * (nh * nh * (a * a - 1) + 1) ** 2); F0 = .04 * (1 - me) + col * me; F0 = np.maximum(F0, .04); vz = np.clip(np.sum(n * v, 1), 0, 1)[:, None]; F = F0 + (1 - F0) * (1 - vz) ** 5; rf = 2 * np.sum(n * v, 1, keepdims=True) * n - v
        sky = lambda q: np.clip(.35 + .65 * q[:, 2:3], 0.08, 1) * np.array([[.85, .95, 1.1]]) + .5 * np.exp(-((q @ r)[:, None] - .5) ** 2 * 14) * (q[:, 2:3] > 0); L_ = col * (1 - me) * (nl * 2.6 + .8 * sky(n)) + F * (nl * dd * .9 + sky(rf) * (.45 + .4 * (1 - ro)))
        im = np.full((h * w, 3), .30); im[ok] = L_; im = im.reshape(h, w, 3); im = 1 - np.exp(-im * 1.5); im = cv2.resize(im.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA); im = np.clip(im, 0, 1) ** (1 / 2.2); cv2.imwrite(SHOTS + f'{name}_{vi}.jpg', (im * 255).astype(np.uint8)[..., ::-1], [1, 90])
    print('looked', round(time.time() - T0), 's', flush=True)
