# Hard-surface kit for Blender (bpy as a module): primitives with real bevels, layered worn materials,
# texture baking to one atlas, and glb export. Front is +Y, right is +X, up is +Z (three.js: front -Z).
import bpy, bmesh, math, os, sys, time
from mathutils import Vector as V, Matrix, Euler
SCR = os.environ.get('NH', '.') + '/gear/'
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')) + '/'
R = math.radians

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    s.cycles.use_denoising = False; s.view_settings.view_transform = 'Standard'
    MATS.clear(); return s
MATS = {}
FAST = 'shape' in sys.argv  # quick previews skip rounded edges, occlusion and bump

# ---------- mesh helpers ----------
def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o
def mesh(name, verts, faces, mat=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = link(bpy.data.objects.new(name, me))
    if mat: o.data.materials.append(M(mat))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply_mods(o):
    active(o)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear(); o.data = me; return o
def uv(o, angle=60):
    'Islands on the plain shape, before bevels, so bevels do not shatter them'
    if not o.data.uv_layers: o.data.uv_layers.new(name='uv')
    active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=R(angle), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
def finish(o, bevel=0, seg=2, angle=35, smooth=True, density=1, wn=True, uvangle=60):
    'uv, bevel, smooth with weighted normals'
    if bevel:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bm.to_mesh(o.data); bm.free()
    uv(o, uvangle)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = R(angle); m.use_clamp_overlap = True; m.harden_normals = False; m.miter_outer = 'MITER_ARC' if seg > 1 else 'MITER_SHARP'
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if wn and bevel:
        m = o.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 60
    apply_mods(o)
    if smooth and not bevel: smooth_angle(o, 40)
    o['density'] = density
    return o
def smooth_angle(o, deg=40):
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < R(deg)
    bm.to_mesh(o.data); bm.free()
def place(o, loc=(0, 0, 0), rot=(0, 0, 0)):
    o.rotation_mode = 'XYZ'; o.location = loc; o.rotation_euler = [R(a) for a in rot]; bpy.context.view_layer.update()
    o.data.transform(o.matrix_basis); o.matrix_basis = Matrix(); o.data.update(); return o

def box(size, loc=(0, 0, 0), mat=None, bevel=.002, seg=2, rot=(0, 0, 0), density=1, taper=None, name='box'):
    sx, sy, sz = [a / 2 for a in size]; v = []
    for z in (-1, 1):
        for y in (-1, 1):
            for x in (-1, 1):
                k = V((x * sx, y * sy, z * sz))
                if taper: # (sx,sy) scale of the top
                    if z > 0: k.x *= taper[0]; k.y *= taper[1]
                v.append(k)
    o = mesh(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    finish(o, min(bevel, min(size) * .49), seg, density=density); return place(o, loc, rot)
def raw_box(size, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = box(size, loc, None, 0, rot=rot); return o
def prism(pts, depth, axis='X', loc=(0, 0, 0), mat=None, bevel=.002, seg=2, holes=(), density=1, rot=(0, 0, 0), name='prism', center=True, angle=35):
    '''Extrude a 2D outline. axis X: pts are (y,z); axis Y: (x,z); axis Z: (x,y). holes: list of outlines cut right through.'''
    def mk(p, d, off=0):
        n = len(p); a, b = (-d / 2, d / 2) if center else (0, d)
        def at(q, w): return {'X': (w, q[0], q[1]), 'Y': (q[0], w, q[1]), 'Z': (q[0], q[1], w)}[axis]
        v = [at(q, a - off) for q in p] + [at(q, b + off) for q in p]
        return v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = mesh(name, *mk(pts, depth), mat)
    if holes:
        cs = [mesh('h', *mk(h, depth, .01)) for h in holes]
        for c in cs: cut(o, c)
    finish(o, bevel, seg, density=density, angle=angle); return place(o, loc, rot)
def cut(o, c, op='DIFFERENCE', keep=False):
    if not len(c.data.materials) and len(o.data.materials): c.data.materials.append(o.data.materials[0])
    old = o.data.copy(); n = len(old.polygons)
    for k in range(5): # the exact solver sometimes trips on a coincident face and returns scraps: nudge the cutter and try again
        m = o.modifiers.new('c', 'BOOLEAN'); m.material_mode = 'TRANSFER'; m.object = c; m.operation = op; m.solver = 'EXACT'; apply_mods(o)
        if op != 'DIFFERENCE' or n < 60 or len(o.data.polygons) > n * .7: break
        print('cut retry', k, len(o.data.polygons), 'of', n, flush=True); o.data = old.copy(); c.location += V((.0007, .0005, .0006)) * (k + 1); bpy.context.view_layer.update()
    if not keep: bpy.data.objects.remove(c, do_unlink=True)
    return o
def cyl(r, h, loc=(0, 0, 0), axis='Y', mat=None, bevel=.0015, n=32, seg=2, r2=None, rot=(0, 0, 0), density=1, name='cyl'):
    r2 = r if r2 is None else r2; b = min(bevel, r * .45, h * .45); p = [(0, -h / 2)]
    if b > 0: p += [(r - b + b * math.sin(a * math.pi / 2 / seg), -h / 2 + b - b * math.cos(a * math.pi / 2 / seg)) for a in range(seg + 1)] + [(r2 - b + b * math.cos(a * math.pi / 2 / seg), h / 2 - b + b * math.sin(a * math.pi / 2 / seg)) for a in range(seg + 1)]
    else: p += [(r, -h / 2), (r2, h / 2)]
    return lathe(p + [(0, h / 2)], loc, axis, mat, n, rot=rot, density=density, name=name)
def lathe(prof, loc=(0, 0, 0), axis='Y', mat=None, n=40, rot=(0, 0, 0), density=1, name='lathe', angle=38, sweep=360, start=0):
    'prof: (radius, height) pairs'
    full = abs(sweep) >= 360; v = []; f = []; m = n if full else n + 1
    for r_, h in prof:
        for i in range(m):
            a = R(start) + R(sweep) * i / n; v.append((r_ * math.cos(a), r_ * math.sin(a), h))
    for j in range(len(prof) - 1):
        for i in range(n):
            k = (i + 1) % m; q = (j * m + i, j * m + k, (j + 1) * m + k, (j + 1) * m + i)
            f.append(q)
    o = mesh(name, v, f, mat); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    lathe_uv(o, prof); smooth_angle(o, angle); o['density'] = density
    place(o, rot={'Z': (0, 0, 0), 'Y': (-90, 0, 0), 'X': (0, 90, 0)}[axis]); return place(o, loc, rot)
def lathe_uv(o, prof):
    'cylindrical strip for walls, discs for caps'
    uvl = o.data.uv_layers.new(name='uv') if not o.data.uv_layers else o.data.uv_layers[0]; rm = max(p[0] for p in prof) or 1; acc = {}
    # split by slope: caps (mostly radial) are flat discs, walls are strips
    for p in o.data.polygons:
        n = p.normal; cap = abs(n.z) > .8; cs = [o.data.vertices[i].co for i in p.vertices]
        aa = [math.atan2(c.y, c.x) for c in cs]; mid = math.atan2(p.center.y, p.center.x)
        for li, c, a in zip(p.loop_indices, cs, aa):
            if cap: uvl.data[li].uv = (c.x + (20 if n.z > 0 else -20), c.y + round(c.z, 3) * 40)
            else:
                if a - mid > math.pi: a -= 2 * math.pi
                if a - mid < -math.pi: a += 2 * math.pi
                if c.x == 0 and c.y == 0: a = mid
                uvl.data[li].uv = (a * rm, c.z)
def tube(pts, r, mat=None, n=12, density=1, name='tube', closed=False, res=6, cap=True):
    'A round bar along points, with smoothed corners'
    P = [V(p) for p in pts]
    if res > 1 and len(P) > 2: P = catmull(P, res, closed)
    v = []; f = []; up = V((0, 0, 1)); L = 0; ls = []; pn = None; m = len(P)
    for i, p in enumerate(P):
        t = (P[(i + 1) % m] - P[i - 1]) if closed else (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]); t.normalize()
        if pn is None: pn = t.cross(up if abs(t.z) < .9 else V((1, 0, 0))).normalized()
        pn = (pn - t * pn.dot(t)).normalized(); b = t.cross(pn)
        if i: L += (P[i] - P[i - 1]).length
        ls.append(L); rr = r(i / (m - 1)) if callable(r) else r
        for k in range(n):
            a = 2 * math.pi * k / n; v.append(p + pn * math.cos(a) * rr + b * math.sin(a) * rr)
    for i in range(m if closed else m - 1):
        for k in range(n): f.append((i * n + k, i * n + (k + 1) % n, ((i + 1) % m) * n + (k + 1) % n, ((i + 1) % m) * n + k))
    if not closed and cap: f += [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
    o = mesh(name, v, f, mat); r0 = r(0.5) if callable(r) else r
    uvl = o.data.uv_layers.new(name='uv'); q = 0
    for p in o.data.polygons:
        if len(p.vertices) > 4 and n > 4:
            for li, vi in zip(p.loop_indices, p.vertices): a = 2 * math.pi * (vi % n) / n; uvl.data[li].uv = (r0 * math.cos(a) - 5, r0 * math.sin(a) - (5 if vi < n else 9))
            continue
        ks = [vi % n for vi in p.vertices]; wrap = max(ks) == n - 1 and min(ks) == 0 and n > 3; iis = [vi // n for vi in p.vertices]; lw = closed and max(iis) == m - 1 and min(iis) == 0
        for li, k, i in zip(p.loop_indices, ks, iis): uvl.data[li].uv = ((k + (n if wrap and k == 0 else 0)) / n * 2 * math.pi * r0, L if lw and i == 0 else ls[i])
    smooth_angle(o, 50); o['density'] = density; return o
def catmull(P, res, closed=False):
    out = []; m = len(P); g = (lambda i: P[i % m]) if closed else (lambda i: P[min(max(i, 0), m - 1)])
    for i in range(m if closed else m - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for k in range(res):
            t = k / res; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return out
def loft(rings, mat=None, cap=True, density=1, name='loft', angle=40, closed=True, uvangle=60, bevel=0):
    'rings: lists of equal point counts, joined in order'
    n = len(rings[0]); v = [p for r_ in rings for p in r_]; f = []
    for j in range(len(rings) - 1):
        for i in range(n if closed else n - 1): k = (i + 1) % n; f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    if cap and closed: f += [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    o = mesh(name, v, f, mat); finish(o, bevel, 2, density=density, uvangle=uvangle)
    if not bevel: smooth_angle(o, angle)
    return o
def text(s, size, loc, rot, mat, depth=.0003, align='CENTER', density=1):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 2
    o = link(bpy.data.objects.new('t', c)); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    o = link(bpy.data.objects.new('text', me)); me.materials.clear(); me.materials.append(M(mat)); uv(o); o['density'] = density; return place(o, loc, rot)
def bolt(loc, axis='X', r=.004, h=.003, mat='steel', kind='hex', rot=(0, 0, 0)):
    'socket-cap or hex bolt head'
    if kind == 'hex': return cyl(r, h, loc, axis, mat, .0004, 6, 1, rot=rot, name='bolt')
    return lathe([(0, -h / 2), (r, -h / 2), (r, h / 2 - r * .15), (r * .85, h / 2), (r * .5, h / 2), (r * .5, h * .05), (0, h * .05)], loc, axis, mat, 14, rot=rot, name='bolt')
def join(objs, name='mesh', parent=None):
    objs = [o for o in objs if o]
    for o in objs:
        d = o.get('density', 1)
        at = o.data.attributes.get('dens') or o.data.attributes.new('dens', 'FLOAT', 'FACE'); at.data.foreach_set('value', [d] * len(o.data.polygons))
        if o.data.uv_layers: o.data.uv_layers[0].name = 'uv'
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    if parent: o.parent = parent
    return o
def mirror(objs, axis=0):
    out = []
    for o in objs:
        c = o.copy(); c.data = o.data.copy(); link(c); m = Matrix.Identity(4); m[axis][axis] = -1; c.data.transform(m); c.data.flip_normals(); out.append(c)
    return out
def dup(o, loc=(0, 0, 0), rot=(0, 0, 0)):
    c = o.copy(); c.data = o.data.copy(); link(c); return place(c, loc, rot)
def rrect(w, h, r, n=5, cx=0, cy=0):
    'rounded rectangle outline'
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1): a = R(a0 + 90 * i / n); out.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return out

# ---------- layered materials ----------
class N:
    'Terse node graph writer. Every method returns a socket.'
    def __init__(s, m): s.m = m; m.use_nodes = True; s.t = m.node_tree; s.t.nodes.clear(); s.pos = s.new('ShaderNodeNewGeometry'); s.tc = s.new('ShaderNodeTexCoord'); s.P = s.tc.outputs['Object']
    def new(s, k, **a):
        n = s.t.nodes.new(k)
        for q, v in a.items(): setattr(n, q, v)
        return n
    def set(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, sock)
        elif isinstance(v, (tuple, list)) and len(v) == 3 and len(sock.default_value) == 4: sock.default_value = (*v, 1)
        else: sock.default_value = v
    def math(s, op, a, b=0, c=0, clamp=False):
        n = s.new('ShaderNodeMath', operation=op, use_clamp=clamp); s.set(n.inputs[0], a); s.set(n.inputs[1], b); s.set(n.inputs[2], c); return n.outputs[0]
    def mul(s, a, b): return s.math('MULTIPLY', a, b)
    def add(s, a, b): return s.math('ADD', a, b)
    def mx(s, a, b): return s.math('MAXIMUM', a, b)
    def inv(s, a): return s.math('SUBTRACT', 1, a)
    def ramp(s, x, a, b, lo=0, hi=1):
        n = s.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.set(n.inputs[0], x)
        for i, v in enumerate((a, b, lo, hi)): s.set(n.inputs[i + 1], v)
        return n.outputs[0]
    def noise(s, scale, detail=5, rough=.55, stretch=(1, 1, 1), off=0, dist=0, vec=None):
        mp = s.new('ShaderNodeMapping'); s.set(mp.inputs[0], vec or s.P); mp.inputs[1].default_value = (off, off * 1.7, off * .3); mp.inputs[3].default_value = stretch
        n = s.new('ShaderNodeTexNoise'); s.set(n.inputs['Vector'], mp.outputs[0]); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist; return n.outputs[0]
    def voro(s, scale, feature='F1', stretch=(1, 1, 1), out='Distance', vec=None):
        mp = s.new('ShaderNodeMapping'); s.set(mp.inputs[0], vec or s.P); mp.inputs[3].default_value = stretch
        n = s.new('ShaderNodeTexVoronoi', feature=feature); s.set(n.inputs['Vector'], mp.outputs[0]); n.inputs['Scale'].default_value = scale; return n.outputs[out]
    def mix(s, f, a, b):
        n = s.new('ShaderNodeMix', data_type='RGBA'); s.set(n.inputs[0], f); s.set(n.inputs[6], a); s.set(n.inputs[7], b); return n.outputs[2]
    def fmix(s, f, a, b): return s.add(s.mul(s.inv(f), a), s.mul(f, b))
    def xyz(s, v=None): n = s.new('ShaderNodeSeparateXYZ'); s.set(n.inputs[0], v or s.P); return n.outputs
    def mask(s):
        'shared image of (occlusion, edges, cavities), baked once per atlas'
        if not hasattr(s, 'mk'): t = s.new('ShaderNodeTexImage'); t['mask'] = 1; u = s.new('ShaderNodeUVMap'); u.uv_map = 'uv'; s.t.links.new(u.outputs[0], t.inputs[0]); c = s.new('ShaderNodeSeparateColor'); s.t.links.new(t.outputs[0], c.inputs[0]); s.mk = c.outputs
        return s.mk
    def ao(s, d=.05, inside=False, spp=8):
        if FAST: return s.math('ADD', 1, 0)
        return s.mask()[0 if d >= .1 else 2]
    def edge(s, r=.002, spp=6):
        if FAST: return s.math('ADD', 0, 0)
        return s.mask()[1]
    def nz(s): return s.xyz(s.pos.outputs['Normal'])[2]
    def scratches(s, scale=60, amt=.55, off=0):
        'short straight scuffs in three directions, thicker in patches'
        out = None; bend = s.mul(s.noise(scale * .06, 2, .5, off=off + 7), 1.2 / scale * 4)
        for i, (r, f) in enumerate((((.3, .2, .1), 1), ((1.3, .8, 2.0), .7), ((2.2, 2.4, .7), 1.4))):
            mp = s.new('ShaderNodeMapping'); s.set(mp.inputs[0], s.P); mp.inputs[2].default_value = r; mp.inputs[1].default_value = (off + i, off, i); x, y, z = s.xyz(mp.outputs[0])
            v = s.mul(s.add(x, bend), scale * 3 * f); cell = s.math('FLOOR', v); w = s.new('ShaderNodeTexWhiteNoise', noise_dimensions='1D'); s.set(w.inputs['W'], cell); h = w.outputs[0]
            u = s.add(s.mul(y, scale * .28 * f), s.mul(h, 37)); cu = s.math('FLOOR', u); fu = s.math('FRACT', u); q = s.new('ShaderNodeCombineXYZ'); s.set(q.inputs[0], cell); s.set(q.inputs[1], cu); g = s.new('ShaderNodeTexWhiteNoise', noise_dimensions='2D'); s.set(g.inputs['Vector'], q.outputs[0]); pick = g.outputs[0]
            line = s.ramp(s.math('ABSOLUTE', s.math('SUBTRACT', s.math('FRACT', v), .5)), .16, .03); ends = s.mul(s.ramp(fu, .0, .25), s.ramp(fu, 1, .6)); patch = s.ramp(s.noise(scale * .1, 3, .6, off=3 + i + off), amt - .06, amt + .16)
            l = s.mul(s.mul(line, ends), s.mul(s.ramp(pick, .90, .97), patch)); out = l if out is None else s.mx(out, l)
        return out
    def bake(s, col, rough, metal=0, height=None, dist=.0004, bevel=.0015, ao=.12, aofloor=0):
        'remember outputs, and wire a normal Principled so Blender previews match'
        if FAST: bevel = 0; height = None
        p = s.new('ShaderNodeBsdfPrincipled'); s.set(p.inputs['Base Color'], col); s.set(p.inputs['Roughness'], rough); s.set(p.inputs['Metallic'], metal); nrm = None
        if bevel: b = s.new('ShaderNodeBevel', samples=3); b.inputs[0].default_value = bevel; nrm = b.outputs[0]
        if height is not None:
            u = s.new('ShaderNodeBump'); s.set(u.inputs['Height'], height); u.inputs['Distance'].default_value = dist; u.inputs['Strength'].default_value = 1
            if nrm: s.set(u.inputs['Normal'], nrm)
            nrm = u.outputs[0]
        if nrm: s.set(p.inputs['Normal'], nrm)
        out = s.new('ShaderNodeOutputMaterial'); s.t.links.new(p.outputs[0], out.inputs[0])
        c = s.new('ShaderNodeEmission', name='E_col'); s.set(c.inputs[0], col)
        k = s.new('ShaderNodeCombineColor'); s.set(k.inputs[0], s.ao(ao)); s.set(k.inputs[1], rough); s.set(k.inputs[2], metal); e = s.new('ShaderNodeEmission', name='E_orm'); s.set(e.inputs[0], k.outputs[0])
        s.m['kit'] = 1; p.name = 'P'; out.name = 'O'

DUST = (.30, .235, .165)
def M(name):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); MATS[name] = m
    if FAST: # flat stand-ins
        c, r, k = CLAY.get(name, ((.25, .24, .22), .6, 0)); m.use_nodes = True; q = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); q.inputs['Base Color'].default_value = (*c, 1); q.inputs['Roughness'].default_value = r; q.inputs['Metallic'].default_value = k; return m
    LIB[name](N(m)); return m
CLAY = dict(paint=((.5, .47, .38), .4, 0), chrome=((.7, .7, .7), .15, 1), inwall=((.35, .33, .28), .6, 0), ply=((.44, .29, .155), .7, 0), plydark=((.30, .19, .10), .7, 0), peg=((.25, .15, .08), .8, 0), foam=((.045, .045, .05), .95, 0), seat=((.155, .105, .068), .9, 0), under=((.04, .03, .02), .9, 0), vinyl=((.105, .072, .048), .6, 0), dash=((.062, .046, .036), .6, 0), trim=((.022, .022, .022), .5, 0), seal=((.016, .016, .016), .8, 0), rubber=((.02, .02, .02), .8, 0), black=((.008, .008, .008), .8, 0), steel=((.5, .5, .5), .3, 1), dksteel=((.16, .16, .15), .4, 1), alu=((.6, .6, .6), .4, 1), olivebox=((.058, .066, .036), .6, 0), tarp=((.075, .085, .055), .9, 0), rope=((.33, .25, .15), .9, 0), red=((.3, .035, .022), .5, 0), cork=((.36, .22, .12), .9, 0), paper=((.6, .57, .48), .9, 0), plate=((.6, .6, .56), .5, 0), plateink=((.03, .12, .06), .5, 0), rusty=((.2, .1, .05), .8, 0), carpet=((.05, .044, .038), .9, 0), poly=((.03, .03, .03), .6, 0), park=((.04, .04, .042), .45, .5), tan=((.23, .18, .12), .6, 0), needle=((.55, .1, .02), .5, 0), ink=((.55, .54, .5), .6, 0), orange=((.55, .16, .03), .5, 0))
def dusty(n, col, rough, amt=.5, scale=9, dust=DUST, rdust=.92):
    'settled dust on upward faces and in corners'
    up = n.ramp(n.nz(), .15, .95); cav = n.ramp(n.ao(.03), .75, .25); f = n.math('MULTIPLY', n.add(n.mul(up, .55), n.mul(cav, .8)), n.ramp(n.noise(scale, 6, .65), .3, .7, .15, 1), clamp=True); f = n.mul(f, amt)
    return n.mix(f, col, dust), n.fmix(f, rough, rdust), f
def metal_coat(base, wear=(.42, .40, .37), rough=.5, metal=.0, edge=.0016, amt=.75, dust=.35, grain=900, scr=1, mottled=.12):
    'parkerised, painted or anodised metal: coat, bright worn edges, scratches, oil and dust'
    def f(n):
        big = n.noise(14, 6, .6); c = n.mix(n.ramp(big, .3, .7), [x * (1 - mottled) for x in base], [min(1, x * (1 + mottled)) for x in base])
        e = n.math('MULTIPLY', n.edge(edge), n.ramp(n.noise(55, 6, .7, off=2), .36, .62), clamp=True); w = n.mul(e, amt)
        s = n.mul(n.scratches(70, .56), .5 * scr); w = n.mx(w, s)
        c = n.mix(w, c, wear); r = n.fmix(w, n.add(rough, n.ramp(n.noise(30, 5, .7, off=5), .3, .7, -.09, .10)), .34); mt = n.fmix(w, metal, .95)
        c, r, d = dusty(n, c, r, dust); mt = n.mul(mt, n.inv(d))
        h = n.mul(n.noise(grain, 2, .5), .25); n.bake(c, r, mt, h, .00025)
    return f
def plastic(base, rough=.62, dust=.4, grain=700, wear=1.7, depth=.0003):
    def f(n):
        e = n.mul(n.edge(.002), n.ramp(n.noise(40, 6, .7), .4, .62)); c = n.mix(n.mul(e, .55), n.mix(n.noise(18, 5, .6), [x * .88 for x in base], [x * 1.12 for x in base]), [min(1, x * wear + .02) for x in base])
        s = n.mul(n.scratches(60, .58), .35); c = n.mix(s, c, [min(1, x * wear + .05) for x in base]); r = n.add(rough, n.ramp(n.noise(24, 5, .7, off=7), .3, .7, -.1, .1)); c, r, d = dusty(n, c, r, dust)
        n.bake(c, r, 0, n.noise(grain, 3, .6), depth)
    return f
def rubber(base=(.022, .021, .02), rough=.82, dust=.6): return plastic(base, rough, dust, 380, 1.8, .0006)
def bare(base=(.55, .54, .52), rough=.3, dust=.2, rust=.0, stretch=(1, 1, 1)):
    def f(n):
        g = n.noise(240, 4, .6, stretch); st = n.ramp(n.noise(11, 6, .7), .4, .72); c = n.mix(n.mul(st, .5), base, [x * .5 for x in base]); r = n.add(rough, n.add(n.mul(st, .18), n.mul(g, .14))); mt = 1
        if rust:
            k = n.math('MULTIPLY', n.ramp(n.noise(17, 8, .72, off=9), .62 - rust * .3, .74 - rust * .3), 1); c = n.mix(k, c, n.mix(n.noise(60, 5, .7), (.10, .035, .012), (.27, .115, .04))); r = n.fmix(k, r, .9); mt = n.inv(k)
        c, r, d = dusty(n, c, r, dust); n.bake(c, r, n.mul(mt, n.inv(d)), g, .0001)
    return f
def cloth(base, scale=900, dust=.35, depth=.0006):
    def f(n):
        x = n.xyz(); wv = n.mul(n.add(n.math('SINE', n.mul(n.add(x[0], x[1]), scale * 2.2)), n.math('SINE', n.mul(n.add(x[2], n.mul(x[1], .4)), scale * 2.2))), .25); fuzz = n.noise(60, 6, .7)
        c = n.mix(fuzz, [a * .62 for a in base], [min(1, a * 1.3) for a in base]); c = n.mix(n.mul(n.ramp(n.ao(.02), .8, .2), .6), c, [a * .3 for a in base]); e = n.mul(n.edge(.003), .35); c = n.mix(e, c, [min(1, a * 1.8 + .04) for a in base])
        c, r, d = dusty(n, c, .93, dust); n.bake(c, r, 0, n.add(wv, n.mul(fuzz, 1.2)), depth, bevel=.002)
    return f
def flat(col, rough=.6, metal=0): 
    return lambda n: n.bake(n.mix(n.noise(30, 5, .7), [c * .85 for c in col], [min(1, c * 1.1) for c in col]), n.add(rough, n.mul(n.noise(40, 5, .6), .1)), metal, None)
LIB = dict(
    park=metal_coat((.040, .041, .042), rough=.46, metal=.55, dust=.3), parkdark=metal_coat((.022, .022, .023), rough=.5, metal=.45, dust=.25),
    steel=bare(), dksteel=bare((.16, .155, .15), .36, .3), brass=bare((.72, .50, .22), .28, .1), copper=bare((.70, .36, .22), .3, .1), alu=bare((.62, .62, .62), .42, .2), rusty=bare((.3, .27, .24), .5, .3, .9),
    poly=plastic((.030, .030, .031)), rubber=rubber(), black=flat((.008, .008, .008), .8), white=flat((.62, .60, .55), .6),
    tan=metal_coat((.235, .185, .125), wear=(.34, .33, .31), rough=.62, metal=0, amt=.8, dust=.3), olive=metal_coat((.075, .085, .048), rough=.62, amt=.7, dust=.35), grey=metal_coat((.14, .145, .15), rough=.5, amt=.6, dust=.35),
    webbing=cloth((.09, .082, .055)), blackweb=cloth((.03, .03, .032)), canvas=cloth((.17, .15, .10), 500))

# ---------- atlas, bake, export ----------
def pack(o, margin=.0025):
    'even texel density (times the per-part density), then pack'
    active(o); o.data.uv_layers.active_index = 0
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    at = o.data.attributes.get('dens')
    if at:
        ds = [a.value for a in at.data]; u = o.data.uv_layers[0].data
        for p in o.data.polygons:
            d = ds[p.index]
            if d != 1:
                for li in p.loop_indices: u[li].uv = (u[li].uv[0] * d, u[li].uv[1] * d)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
def used(objs): return {s.material for o in objs for s in o.material_slots if s.material}
def mask_material(edge, cav, far):
    m = bpy.data.materials.new('mask'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); new = t.nodes.new
    def ao(d): a = new('ShaderNodeAmbientOcclusion'); a.samples = 2; a.inputs['Distance'].default_value = d; return a.outputs['AO']
    def rng(x, a, b): r = new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; t.links.new(x, r.inputs[0]); r.inputs[1].default_value = a; r.inputs[2].default_value = b; return r.outputs[0]
    b = new('ShaderNodeBevel'); b.samples = 3; b.inputs[0].default_value = edge; g = new('ShaderNodeNewGeometry'); d = new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; t.links.new(b.outputs[0], d.inputs[0]); t.links.new(g.outputs['Normal'], d.inputs[1])
    c = ao(cav); mu = new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; t.links.new(rng(d.outputs['Value'], .988, .84), mu.inputs[0]); t.links.new(rng(c, .45, .85), mu.inputs[1])
    k = new('ShaderNodeCombineColor'); t.links.new(ao(far), k.inputs[0]); t.links.new(mu.outputs[0], k.inputs[1]); t.links.new(c, k.inputs[2]); e = new('ShaderNodeEmission'); t.links.new(k.outputs[0], e.inputs[0]); o = new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m
def bake(objs, name, res=1024, h=None, spp=(24, 3, 3, 6), keep=(), edge=.0018, cav=.03, far=.12):
    'Bake every kit material on these objects to <name>_{col,orm,nrm}.png, then give them one shared material.'
    s = bpy.context.scene; t0 = time.time(); imgs = {}; all_ = used(objs)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    s.cycles.use_adaptive_sampling = False; s.cycles.max_bounces = 0
    for kind, n in zip(('msk', 'col', 'orm', 'nrm'), spp):
        im = bpy.data.images.new(name + '_' + kind, res, h or res, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'col' else 'Non-Color'; imgs[kind] = im; old = []
        if kind == 'msk': # one override material for everything that will be baked
            mm = mask_material(edge, cav, far)
            for o in objs:
                for sl in o.material_slots:
                    if sl.material and sl.material.get('kit'): old.append((sl, sl.material)); sl.material = mm
        for m in used(objs):
            t = m.node_tree; b = t.nodes.get('BK') or t.nodes.new('ShaderNodeTexImage'); b.name = 'BK'; b.image = im; t.nodes.active = b; b.select = True
            for q in t.nodes:
                if q.get('mask'): q.image = imgs['msk']
            if m.get('kit'): t.links.new(t.nodes['P' if kind == 'nrm' else 'E_' + kind].outputs[0], t.nodes['O'].inputs[0])
        s.cycles.samples = n
        bpy.ops.object.bake(type='NORMAL' if kind == 'nrm' else 'EMIT', margin=6, margin_type='EXTEND', use_clear=True)
        for sl, m in old: sl.material = m
        im.filepath_raw = SCR + 'out/%s_%s.png' % (name, kind); im.file_format = 'PNG'; im.save(); print('BAKED', name, kind, round(time.time() - t0), 's', flush=True)
    m = atlas_material(name, imgs['col'], imgs['orm'], imgs['nrm'])
    for o in objs:
        for sl in o.material_slots:
            if sl.material and sl.material.get('kit'): sl.material = m
        merge_slots(o)
    return m
def merge_slots(o):
    ms = []; mp = {}
    for i, sl in enumerate(o.material_slots):
        if sl.material not in ms: ms.append(sl.material)
        mp[i] = ms.index(sl.material)
    idx = [mp.get(p.material_index, 0) for p in o.data.polygons]; o.data.materials.clear()
    for m in ms: o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', idx); o.data.update()
def gltf_out():
    g = bpy.data.node_groups.get('glTF Material Output')
    if not g:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); g.nodes.new('NodeGroupInput')
    return g
def atlas_material(name, col, orm, nrm, nscale=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    def img(i): n = t.nodes.new('ShaderNodeTexImage'); n.image = i; return n
    t.links.new(img(col).outputs[0], p.inputs['Base Color'])
    if orm:
        sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(img(orm).outputs[0], sp.inputs[0]); t.links.new(sp.outputs[1], p.inputs['Roughness']); t.links.new(sp.outputs[2], p.inputs['Metallic'])
        g = t.nodes.new('ShaderNodeGroup'); g.node_tree = gltf_out(); t.links.new(sp.outputs[0], g.inputs[0])
    if nrm: k = t.nodes.new('ShaderNodeNormalMap'); k.inputs[0].default_value = nscale; t.links.new(img(nrm).outputs[0], k.inputs[1]); t.links.new(k.outputs[0], p.inputs['Normal'])
    m.use_backface_culling = True; return m
def simple(name, col=(1, 1, 1), rough=.1, metal=0, alpha=1, emit=None):
    'plain material, not baked: glass, lamps, screens. The game replaces these by name.'
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); MATS[name] = m; m.use_nodes = True; p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if alpha < 1: p.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = 1
    m.use_backface_culling = True; return m
def solid(o, mat): o.data.materials.clear(); o.data.materials.append(mat); return o
def empty(name, loc, rot=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None); e.empty_display_size = .02; e.location = loc; e.rotation_euler = [R(a) for a in rot]; return link(e, parent)
def pivot(o, name, p):
    'make a node whose origin is p, holding object o'
    o.data.transform(Matrix.Translation(-V(p))); o.location = p; o.name = name; return o
def export(path, quality=82, fmt='WEBP', objs=None, tangents=False):
    if objs is not None:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
    for o in bpy.data.objects:
        if o.type == 'MESH':
            for a in ('dens', 'sharp_face_'): 
                if o.data.attributes.get(a): o.data.attributes.remove(o.data.attributes[a])
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format=fmt, export_image_quality=quality, export_yup=True, export_apply=True, export_animations=False, export_skins=False, export_morph=False, export_tangents=tangents, export_extras=False, use_selection=objs is not None, export_vertex_color='NONE')
    d = bpy.context.evaluated_depsgraph_get(); tri = sum(len(o.data.polygons) and sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
    print('EXPORT', path, os.path.getsize(path), 'bytes', tri, 'tris', flush=True)
def import_glb(path, keep=None):
    b = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in b]; bpy.context.view_layer.update()
    ms = []
    for o in new:
        if o.type == 'MESH' and (keep is None or keep(o.name)): o.data = o.data.copy(); mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_basis = Matrix(); ms.append(o)
    for o in new:
        if o not in ms: bpy.data.objects.remove(o, do_unlink=True)
    return ms
def bounds(ms): P = [v.co for o in ms for v in o.data.vertices]; return V([min(p[i] for p in P) for i in range(3)]), V([max(p[i] for p in P) for i in range(3)])
def shot(path, d=(-1, -1.3, .45), target=None, dist=None, lens=60, res=(960, 540), spp=20, sun=True, env=.6, ground=None):
    'golden-hour preview'
    s = bpy.context.scene; bpy.context.view_layer.update(); ms = [o for o in s.objects if o.type == 'MESH' and not o.hide_render]
    P = [o.matrix_world @ V(c) for o in ms for c in o.bound_box]; lo = V([min(p[i] for p in P) for i in range(3)]); hi = V([max(p[i] for p in P) for i in range(3)])
    t = V(target) if target else (lo + hi) / 2; dist = dist or (hi - lo).length * .5 * lens / 18
    if not s.world:
        w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.environ.get('NH', '.') + '/src/get/env.hdr'); nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = env
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.2; l.angle = R(.6); l.color = (1, .78, .52); lo_ = bpy.data.objects.new('sun', l); s.collection.objects.link(lo_); lo_.rotation_euler = V((-.75, -.55, .32)).to_track_quat('Z', 'Y').to_euler()
        c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera = c; c.data.clip_start = .01
        s.view_settings.view_transform = 'AgX'
    c = s.camera; d = V(d).normalized(); c.data.lens = lens; c.location = t + d * dist; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s.cycles.max_bounces = 4; s.cycles.samples = spp; s.render.resolution_x, s.render.resolution_y = res; s.render.filepath = path; bpy.ops.render.render(write_still=True)
