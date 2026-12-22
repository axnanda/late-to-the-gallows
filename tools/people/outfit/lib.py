"""Shared helpers for building the hero in Blender. Blender axes: X = his right, Y = ahead, Z = up, metres."""
import bpy, bmesh, numpy as np, json, struct, os, math, time
from mathutils import Vector, Matrix, Quaternion
ROOT = os.environ['WORK']; W = ROOT + '/hero/work'; OUTD = ROOT + '/hero/out'; DL = ROOT + '/hero/dl'
RB = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0', 'MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop']
for s in 'LR':
    for f in range(5):
        for k in range(3): RB.append(f'{s}_Finger{f}{k or ""}')
JAW = ['MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom']; BI = {n: i for i, n in enumerate(RB)}
def load_raw(name):
    b = open(f'{ROOT}/people/raw/{name}.raw', 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n
    T = dict(Float32Array=np.float32, Uint16Array=np.uint16, Uint8Array=np.uint8)
    return h, {k: np.frombuffer(b, T[t], c, o + s).copy() for k, (t, s, c) in h['arrays'].items()}
def base(name='Delivery_Male_01'):
    """-> dict: v (n,3) welded verts, f (t,3), uv (t,3,2), mat (t,), w (n,57) weights, bones {name: pos}"""
    h, a = load_raw(name); P = a['pos'].reshape(-1, 3) / 100; P = np.stack([-P[:, 0], P[:, 2], P[:, 1]], 1).astype(np.float64)   # game (-x, y, -z) -> blender (x, -z, y)
    key = np.round(P * 2e4).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); V = P[idx]; F = inv.reshape(-1, 3)
    mp = np.array([BI.get(b['name'].replace('Bip01_', ''), 22 if b['name'].replace('Bip01_', '') in JAW else 5) for b in h['bones']])
    Wt = np.zeros((len(V), 57)); si = a['si'].reshape(-1, 4); sw = a['sw'].reshape(-1, 4)
    for k in range(4): np.add.at(Wt, (inv, mp[si[:, k]]), sw[:, k])
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9); bn = {b['name'].replace('Bip01_', ''): np.array([-b['node'][0], b['node'][2], b['node'][1]]) / 100 for b in h['bones']}
    return dict(v=V, f=F, uv=a['uv'].reshape(-1, 3, 2).astype(np.float64), mat=a['mat'].reshape(-1, 3)[:, 0], w=Wt, bones=bn, mats=h['materials'])
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name, V, F, uv=None, w=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in np.asarray(V, float)], [], [tuple(int(i) for i in f) for f in F]); m.update()
    if uv is not None: l = m.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    if smooth: m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    if w is not None: set_weights(o, w)
    return o
def set_weights(o, w):
    for b in range(w.shape[1]):
        i = np.where(w[:, b] > 1e-4)[0]
        if len(i):
            g = o.vertex_groups.get(RB[b]) or o.vertex_groups.new(name=RB[b])
            for j in i: g.add([int(j)], float(w[j, b]), 'REPLACE')
def verts(o, ev=False):
    m = evmesh(o) if ev else o.data; a = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(np.float64)
def evmesh(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); return o.evaluated_get(dg).data
def put(o, V): o.data.vertices.foreach_set('co', np.asarray(V, np.float32).ravel()); o.data.update()
def faces(o):
    return [tuple(p.vertices) for p in o.data.polygons]
def tris(o):
    m = o.data; m.calc_loop_triangles(); a = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', a); return a.reshape(-1, 3)
def vnormals(V, F):
    F = np.asarray(F); n = np.zeros_like(V); 
    e = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3): np.add.at(n, F[:, k], e)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply_mods(o):
    m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); old = o.data; o.data = m; bpy.data.meshes.remove(old); return o
def mat(name, col=(.5, .5, .5), rough=.8, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
def studio(sun=3.2, sky=.55):
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .68, .76, 1); w.node_tree.nodes['Background'].inputs[1].default_value = sky
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = .06; l.color = (1, .92, .8); o = bpy.data.objects.new('sun', l); o.rotation_euler = (math.radians(52), 0, math.radians(-128)); s.collection.objects.link(o)
    l = bpy.data.lights.new('rim', 'SUN'); l.energy = sun * .35; l.angle = .3; l.color = (.75, .85, 1); o = bpy.data.objects.new('rim', l); o.rotation_euler = (math.radians(60), 0, math.radians(40)); s.collection.objects.link(o)
def shot(path, eye, at, fov=35, size=(700, 700), spp=20):
    s = bpy.context.scene; c = bpy.data.objects.get('cam')
    if not c: c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera = c
    c.data.sensor_fit = 'VERTICAL'; c.data.angle = math.radians(fov); c.data.clip_start = .01; c.location = eye; d = Vector(at) - Vector(eye); c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = 3; s.render.resolution_x, s.render.resolution_y = size; s.render.image_settings.file_format = 'PNG'; s.render.filepath = path; s.view_settings.view_transform = 'AgX' ; s.render.threads_mode = 'FIXED'; s.render.threads = 4
    bpy.ops.render.render(write_still=True)
def sheet(name, shots, size=(600, 700), spp=16, cols=None):
    from PIL import Image
    ims = []
    for i, a in enumerate(shots): p = f'{OUTD}/_t{i}.png'; shot(p, *a, size=size, spp=spp); ims.append(Image.open(p).convert('RGB'))
    cols = cols or len(ims); r = -(-len(ims) // cols); S = Image.new('RGB', (size[0] * cols, size[1] * r))
    for i, im in enumerate(ims): S.paste(im, (i % cols * size[0], i // cols * size[1]))
    S.save(f'{OUTD}/{name}.jpg', quality=90); print('sheet', f'{OUTD}/{name}.jpg')
POSES = json.load(open(W + '/poses.json')) if os.path.exists(W + '/poses.json') else {}
_C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])           # game -> blender
def posemats(name):
    m = np.array(POSES[name]).reshape(57, 4, 4).transpose(0, 2, 1); return _C @ m @ np.linalg.inv(_C)
def skin(V, w, mats, inverse=False):
    M = np.einsum('vb,bij->vij', w, mats); 
    if inverse: M = np.linalg.inv(M)
    return np.einsum('vij,vj->vi', M[:, :3, :3], V) + M[:, :3, 3]
from scipy.spatial import cKDTree
import scipy.sparse as sp
def surf_weights(V, B, fsel=None, k=12, smooth_it=0, F=None):
    """skin weights for points V from the body surface: closest point on triangle, barycentric"""
    from mathutils.bvhtree import BVHTree
    f = B['f'] if fsel is None else B['f'][fsel]; t = BVHTree.FromPolygons([tuple(x) for x in B['v']], [tuple(int(j) for j in q) for q in f]); out = np.zeros((len(V), 57))
    for i, p in enumerate(V):
        c, n, j, d = t.find_nearest(p); a, b, e = (Vector(B['v'][x]) for x in f[j]); v0, v1, v2 = b - a, e - a, c - a; d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1); dn = d00 * d11 - d01 * d01 or 1e-12
        v = (d11 * d20 - d01 * d21) / dn; w = (d00 * d21 - d01 * d20) / dn; u = 1 - v - w; out[i] = max(u, 0) * B['w'][f[j][0]] + max(v, 0) * B['w'][f[j][1]] + max(w, 0) * B['w'][f[j][2]]
    out /= out.sum(1, keepdims=True)
    if smooth_it: out = lap(out, F, smooth_it); out /= out.sum(1, keepdims=True)
    return out
def adj(F, n):
    F = [list(f) for f in F]; a = []; b = []
    for f in F:
        for i in range(len(f)): a.append(f[i]); b.append(f[(i + 1) % len(f)])
    A = sp.coo_matrix((np.ones(len(a) * 2), (a + b, b + a)), shape=(n, n)).tocsr(); A.data[:] = 1; return A
def lap(X, F, it, lam=.5, mask=None):
    A = adj(F, len(X)); D = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; X = X.copy()
    for _ in range(it): Y = X + lam * (D @ X - X); X = Y if mask is None else np.where(mask[:, None], Y, X)
    return X
def remesh(o, size, smooth=0):
    active(o); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = size; apply_mods(o)
    if smooth: s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smooth; apply_mods(o)
    return o
def quadriflow(o, n, sharp=False, seed=0):
    active(o); r = bpy.ops.object.quadriflow_remesh(target_faces=n, use_mesh_symmetry=False, use_preserve_sharp=sharp, use_preserve_boundary=True, smooth_normals=False, mode='FACES', seed=seed); print('quadriflow', r, len(o.data.polygons)); return o
def cut(o, co, no, where=None):
    """throw away what is on the side the normal points to; where(x)->bool limits it to some vertices"""
    bm = bmesh.new(); bm.from_mesh(o.data); vs = set(v for v in bm.verts if where is None or where(v.co)); g = [f for f in bm.faces if all(v in vs for v in f.verts)]; g = g + list({e for f in g for e in f.edges}) + list({v for f in g for v in f.verts})
    bmesh.ops.bisect_plane(bm, geom=g, plane_co=co, plane_no=no, clear_outer=True, dist=1e-5); bm.to_mesh(o.data); bm.free(); o.data.update(); return o
def biggest(o):
    bm = bmesh.new(); bm.from_mesh(o.data); seen = set(); best = []
    for v in bm.verts:
        if v in seen: continue
        st = [v]; comp = []; seen.add(v)
        while st:
            x = st.pop(); comp.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        if len(comp) > len(best): best = comp
    k = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in k], context='VERTS'); bm.to_mesh(o.data); bm.free(); o.data.update(); return o
def save(name, **k): np.savez(f'{W}/{name}.npz', **k)
def load(name): return dict(np.load(f'{W}/{name}.npz', allow_pickle=True))
def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cloth(o, frames, rest=None, pin=None, colliders=(), mass=.12, tension=40, comp=40, shear=20, bend=4, quality=8, selfcol=False, dist=.004, pressure=None, gravity=1., damping=5, air=1., shrink=0., pin_stiff=1., cq=3, sew=False, friction=8):
    s = bpy.context.scene; s.gravity = (0, 0, -9.81 * gravity)
    for c, th in colliders:
        if not c.modifiers.get('col'): c.modifiers.new('col', 'COLLISION')
        c.collision.thickness_outer = th; c.collision.thickness_inner = .03; c.collision.cloth_friction = friction; c.collision.damping = .6; c.collision.use_normal = False
    if rest is not None:
        o.shape_key_add(name='Basis'); k = o.shape_key_add(name='rest'); k.data.foreach_set('co', np.asarray(rest, np.float32).ravel()); k.value = 0
    if pin is not None:
        g = o.vertex_groups.new(name='pin')
        for i, w in enumerate(pin):
            if w > .001: g.add([i], float(w), 'REPLACE')
    m = o.modifiers.new('cl', 'CLOTH'); c = m.settings; c.quality = quality; c.mass = mass; c.tension_stiffness = tension; c.compression_stiffness = comp; c.shear_stiffness = shear; c.bending_stiffness = bend; c.tension_damping = c.compression_damping = c.shear_damping = damping; c.bending_damping = .5; c.air_damping = air; c.shrink_min = shrink
    if rest is not None: c.rest_shape_key = o.data.shape_keys.key_blocks['rest']
    if pin is not None: c.vertex_group_mass = 'pin'; c.pin_stiffness = pin_stiff
    if pressure is not None: c.use_pressure = True; c.uniform_pressure_force = pressure
    if sew: c.use_sewing_springs = True; c.sewing_force_max = 0
    k = m.collision_settings; k.use_collision = bool(colliders); k.distance_min = dist; k.collision_quality = cq; k.use_self_collision = selfcol; k.self_distance_min = dist
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; s.frame_start = 1; s.frame_end = frames; t = time.time()
    for f in range(1, frames + 1): s.frame_set(f); (f % 10 == 0) and print('  frame', f, round(time.time() - t, 1), 's', flush=True)
    V = verts(o, True); o.modifiers.remove(m)
    if rest is not None: o.shape_key_clear()
    put(o, V); return V
def islands(B, mat=0):
    """uv island number of each triangle of one material (-1 elsewhere), numbered as in look1.py"""
    from scipy.sparse.csgraph import connected_components
    F = B['f']; sel = np.where(B['mat'] == mat)[0]; key = np.round(B['uv'][sel].reshape(-1, 2) * 1e5).astype(int); _, inv = np.unique(np.c_[key, F[sel].ravel()], axis=0, return_inverse=True); f = inv.ravel().reshape(-1, 3); q = connected_components(adj(f, f.max() + 1))[1][f[:, 0]]; r = np.full(len(F), -1); r[sel] = q; return r
def fill_holes(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.update(); return o
def qf(o): return np.array([list(p) + ([p[2]] if len(p) == 3 else []) for p in faces(o)])
def solid(o, zmin=None):
    """drop loose bits so quadriflow accepts it"""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES'); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.delete(bm, geom=[f for e in bm.edges if len(e.link_faces) > 2 for f in e.link_faces[2:]], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); print('nonmanifold', sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary), sum(1 for v in bm.verts if not v.is_manifold and not v.is_boundary)); bm.to_mesh(o.data); bm.free(); o.data.update(); return o
def trim(o, planes, it=12):
    """planes: [(co, normal, where)]. Removes faces past a plane, then slides the new border onto the plane and evens it out."""
    bm = bmesh.new(); bm.from_mesh(o.data); 
    for co, no, wh in planes:
        co = Vector(co); no = Vector(no).normalized(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median() - co).dot(no) > 0 and (wh is None or wh(f.calc_center_median()))], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for _ in range(4): bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(e.is_boundary for e in f.edges) >= 3], context='FACES'); 
    for _ in range(6): # no single-corner teeth
        bad = [v for v in bm.verts if v.is_boundary and len(v.link_faces) == 1]
        for v in bad: 
            pass
        break
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.verts.ensure_lookup_table(); near = {}
    for v in bm.verts:
        if not v.is_boundary: continue
        k = min(range(len(planes)), key=lambda i: abs((v.co - Vector(planes[i][0])).dot(Vector(planes[i][1]).normalized())) + (0 if planes[i][2] is None or planes[i][2](v.co) else 9)); near[v] = k
    for _ in range(it):
        new = {}
        for v, k in near.items(): 
            nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]; c = sum((x.co for x in nb), Vector()) / max(len(nb), 1); new[v] = v.co.lerp(c, .5)
        for v, p in new.items(): co, no, _w = planes[near[v]]; no = Vector(no).normalized(); v.co = p - no * (p - Vector(co)).dot(no)
        ring = {e.other_vert(v) for v in near for e in v.link_edges} - set(near); ring |= {e.other_vert(v) for v in ring for e in v.link_edges} - set(near); mv = {v: v.co.lerp(sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges), .4) for v in ring}
        for v, p in mv.items(): v.co = p
    bm.to_mesh(o.data); bm.free(); o.data.update(); return o
