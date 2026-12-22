#!/usr/bin/env python3
"""shapes.py <dl dir> <out file> [name ...]: every stone, ledge, wall, root plate, snag and beaver work as triangles in three grades -> assets/models/land.bin
Needs bpy, numpy, embreex. Scans (CC0, Poly Haven): rock_moss_set_01, rock_moss_set_02, namaqualand_boulder_04. The rest is made here.
File: u32 length, JSON {name: {lod: [{v, i, at, scale, off}], size}}, then per grade: int16 xyz+0 | int8 normal+0 | int16 uv/4096 | uint8 layer, ao, tone, kind | uint16 index
kind: 0 stone, 1 earth, 2 bark (no moss on it), 3 colour in uv (grass), 4 cut or peeled wood"""
import sys, json, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
import scans
DL, OUT, ONLY = sys.argv[1].rstrip('/') + '/', sys.argv[2], sys.argv[3:]
R = np.random.default_rng(20311)
norm = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
# ---- noise ----
def _h(i, s): i = i.astype(np.int64); n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 1274126177 + s * 1103515245) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.
def vn(P, s=0):
    i = np.floor(P); f = P - i; f = f * f * (3 - 2 * f); o = 0
    for c in range(8): d = np.array([c & 1, c >> 1 & 1, c >> 2]); w = np.prod(np.where(d, f, 1 - f), -1); o = o + _h(i + d, s) * w
    return o * 2 - 1

def fbm(P, s=0, o=4, g=.5):
    r, a = 0., 1.
    for k in range(o): r = r + a * vn(P * 2 ** k + 17.3 * k, s + k); a *= g
    return r
def rot(yaw=0, pitch=0, roll=0):
    a, b, c = yaw, pitch, roll; Y = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); X = np.array([[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]]); Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]]); return Y @ X @ Z
# ---- a mesh: P points, F triangles, U uv per corner (n,3,2), L layer, T tone, K kind per triangle ----
class Me:
    def __init__(s, P, F, U=None, L=5, T=128, K=0, N=None):
        s.P = np.asarray(P, float); s.F = np.asarray(F, np.int64).reshape(-1, 3); n = len(s.F); s.U = U if U is not None else np.zeros((n, 3, 2)); f = lambda a: np.full(n, a, np.int64) if np.isscalar(a) else np.asarray(a, np.int64); s.L, s.T, s.K = f(L), f(T), f(K); s.N = N
    def copy(s): return Me(s.P.copy(), s.F, s.U, s.L, s.T, s.K, None if s.N is None else s.N.copy())
    def move(s, M=None, t=(0, 0, 0), k=1.): o = s.copy(); k = np.broadcast_to(np.asarray(k, float), (3,)); M = np.eye(3) if M is None else M; o.P = (o.P * k) @ M.T + np.asarray(t); o.N = None if s.N is None else norm((s.N / k) @ M.T); return o
    def tone(s, t): s.T = np.full(len(s.F), int(t)); return s
def join(ms):
    ms = [m for m in ms if len(m.F)]; o = np.cumsum([0] + [len(m.P) for m in ms]); N = None if any(m.N is None for m in ms) else np.vstack([m.N for m in ms]); return Me(np.vstack([m.P for m in ms]), np.vstack([m.F + a for m, a in zip(ms, o)]), np.vstack([m.U for m in ms]), np.concatenate([m.L for m in ms]), np.concatenate([m.T for m in ms]), np.concatenate([m.K for m in ms]), N)
def smooth(P, F): n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P); [np.add.at(N, F[:, k], n) for k in range(3)]; return norm(N)
def weld(P, F, U, eps=1e-5): q, i = np.unique(np.round(P / eps).astype(np.int64), axis=0, return_inverse=True); W = np.zeros((len(q), 3)); W[i.ravel()] = P; F = i.ravel()[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return W, F[ok], U[ok]
# ---- Blender's modifiers on plain arrays ----
def bl(P, F, U, mods):
    me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], F.tolist())
    if U is not None: me.uv_layers.new(name='u').data.foreach_set('uv', U.reshape(-1).astype(np.float32))
    ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob)
    for t, a in mods:
        m = ob.modifiers.new(t, t)
        for k, v in a.items(): setattr(m, k, v)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); n = len(q.vertices); p = np.empty(n * 3, np.float32); q.vertices.foreach_get('co', p); t = np.empty(len(q.loop_triangles) * 3, np.int32); q.loop_triangles.foreach_get('vertices', t); l = np.empty_like(t); q.loop_triangles.foreach_get('loops', l); u = None
    if U is not None: u = np.empty(len(q.loops) * 2, np.float32); q.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2)[l].reshape(-1, 3, 2).astype(float)
    e.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return p.reshape(-1, 3).astype(float), t.reshape(-1, 3).astype(np.int64), u
def scene(P, F): s = rs.EmbreeScene(); TriangleMesh(s, P[F.ravel()].reshape(-1, 3, 3).astype(np.float32)); return s
def carry(P, N, m): # normals of the full shape at the points of a coarser one
    from scipy.spatial import cKDTree
    d, i = cKDTree(P).query(m, k=4); w = 1 / (d + 1e-4); return norm((N[i] * w[..., None]).sum(1))
def reduce(m, n):
    if len(m.F) <= n: return m
    P, F, U = bl(m.P, m.F, m.U, [('DECIMATE', dict(ratio=n / len(m.F)))]); N = m.N if m.N is not None else smooth(m.P, m.F); o = Me(P, F, U, m.L[0], m.T[0], m.K[0]); s = smooth(P, F); c = carry(m.P, N, P); o.N = norm(np.where((c * s).sum(1, keepdims=True) > .2, c * .7 + s * .3, s)); return reuv(m, o) if m.L[0] < 2 else o
def charts(m): # which island of the picture each triangle belongs to
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    k = np.column_stack([m.F.ravel(), np.round(m.U.reshape(-1, 2) * 8192).astype(np.int64)]); _, c = np.unique(k, axis=0, return_inverse=True); c = c.ravel().reshape(-1, 3); n = c.max() + 1; g = coo_matrix((np.ones(len(c) * 2), (np.r_[c[:, 0], c[:, 1]], np.r_[c[:, 1], c[:, 2]])), (n, n)); return connected_components(g, directed=False)[1][c[:, 0]]
def reuv(src, o): # read the place in the picture again from the full shape, corner by corner, inside one island: cutting down must not smear across the seams
    from scipy.spatial import cKDTree
    if getattr(src, 'C', None) is None: src.C = charts(src); src.M3 = src.P[src.F]; src.G = src.M3.mean(1); src.tree = cKDTree(src.G); src.fn = norm(np.cross(src.M3[:, 1] - src.M3[:, 0], src.M3[:, 2] - src.M3[:, 0])); src.by = {}
    q = o.P[o.F]; mid = q.mean(1); fn = norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])); d, i = src.tree.query(mid, k=8); fit = d - .25 * d[:, -1:] * (src.fn[i] * fn[:, None]).sum(2); isl = src.C[i[np.arange(len(i)), fit.argmin(1)]]; U = np.zeros((len(o.F), 3, 2))
    for c in np.unique(isl):
        f = np.where(isl == c)[0]
        if c not in src.by: t = np.where(src.C == c)[0]; src.by[c] = (t, cKDTree(src.G[t]))
        t, tr = src.by[c]; p = q[f].reshape(-1, 3); k = min(6, len(t)); _, j = tr.query(p, k=k); j = np.asarray(j).reshape(len(p), k); T = src.M3[t[j]]; a, b, e = T[..., 0, :], T[..., 1, :] - T[..., 0, :], T[..., 2, :] - T[..., 0, :]; w = p[:, None] - a; d00, d01, d11, d20, d21 = (b * b).sum(-1), (b * e).sum(-1), (e * e).sum(-1), (w * b).sum(-1), (w * e).sum(-1); den = d00 * d11 - d01 ** 2 + 1e-18; v, u = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den; out = np.maximum(np.maximum(-v, -u), np.maximum(u + v - 1, 0)); best = out.argmin(1); r = np.arange(len(p)); v, u = np.clip(v[r, best], -.6, 1.6), np.clip(u[r, best], -.6, 1.6); W = src.U[t[j[r, best]]]; U[f] = (W[:, 0] + (W[:, 1] - W[:, 0]) * v[:, None] + (W[:, 2] - W[:, 0]) * u[:, None]).reshape(-1, 3, 2)
    o.U = np.clip(U, 0, 1); return o
def boxuv(m): # flat projection along the main direction of each triangle, in metres
    n = np.cross(m.P[m.F[:, 1]] - m.P[m.F[:, 0]], m.P[m.F[:, 2]] - m.P[m.F[:, 0]]); a = np.abs(n).argmax(1); s = np.sign(n[np.arange(len(n)), a]); c = m.P[m.F]; u = np.where(a[:, None] == 0, -c[..., 2] * s[:, None], c[..., 0] * np.where(a[:, None] == 2, s[:, None], 1)); v = np.where(a[:, None] == 1, -c[..., 2] * s[:, None], c[..., 1]); m.U = np.stack([u, v], -1); return m
def light(m, rays=96, reach=1.2, ground=None): # how open the air is over each point
    N = m.N if m.N is not None else smooth(m.P, m.F); s = scene(m.P, m.F) ; o = np.zeros(len(m.P)); r = np.random.default_rng(3); p = (m.P + N * .006).astype(np.float32)
    for k in range(rays):
        d = norm(norm(r.normal(size=N.shape)) + N * 1.02).astype(np.float32); t = np.minimum(s.run(p, d, query='DISTANCE'), 1e6)
        if ground is not None: h = np.where(d[:, 1] < -1e-3, (ground - p[:, 1]) / np.minimum(d[:, 1], -1e-3), 1e9); t = np.minimum(t, np.where(h > 0, h, 1e9))
        o += np.clip(t / reach, 0, 1)
    return o / rays
# ---- file ----
out = {}; blob = []; pos = 0
def put(name, lods, ao=(1.2, None), aos=None):
    global pos
    L = []
    for g, m in enumerate(lods):
        if m.N is None: m.N = smooth(m.P, m.F)
        a = aos[g] if aos else light(m, 96 if g == 0 else 64, ao[0], ao[1]); C = np.concatenate([np.repeat(np.arange(len(m.F)), 3)[:, None], m.F.reshape(-1, 1)], 1); v = m.F.ravel(); t = C[:, 0]
        key = np.column_stack([v, np.round(m.U.reshape(-1, 2) * 4096).astype(np.int64), m.L[t], m.T[t], m.K[t]]); q, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); assert len(q) < 65536, (name, len(q))
        # order the points as the triangles meet them: kinder to the chip's memory
        first = np.full(len(q), 1 << 40); np.minimum.at(first, inv, np.arange(len(inv))); o = np.argsort(first); rank = np.empty_like(o); rank[o] = np.arange(len(o)); q = q[o]; idx = rank[inv]
        P = m.P[q[:, 0]]; c = (P.max(0) + P.min(0)) / 2; s = max(np.abs(P - c).max(), 1e-6) / 32000; n = len(q); U = q[:, 1:3]; assert np.abs(U).max() < 32768, (name, np.abs(U).max())
        b = b''.join([np.column_stack([np.round((P - c) / s), np.zeros(n)]).astype('<i2').tobytes(), np.column_stack([np.round(m.N[q[:, 0]] * 127), np.zeros(n)]).astype('i1').tobytes(), U.astype('<i2').tobytes(), np.column_stack([q[:, 3], np.clip(a[q[:, 0]] * 255, 0, 255), np.clip(q[:, 4], 0, 255), q[:, 5]]).astype('u1').tobytes(), idx.astype('<u2').tobytes()]); b += b'\0' * (-len(b) % 4)
        L.append(dict(v=n, i=len(idx), at=pos, scale=s, off=[round(float(x), 5) for x in c])); blob.append(b); pos += len(b)
    P = lods[0].P; out[name] = dict(lod=L, lo=P.min(0).round(4).tolist(), hi=P.max(0).round(4).tolist()); print(name, [len(m.F) for m in lods], 'v', [l['v'] for l in L], np.ptp(P, 0).round(2), flush=True)
want = lambda n: not ONLY or any(n.startswith(o) for o in ONLY)
SRC = scans.stones(DL)       # list of (P, F, U corner, layer), welded, y up, longest side about 1, standing on y = 0
for q in SRC: q['m'] = Me(q['P'], q['F'], q['U'], q['L']); q['m'].N = smooth(q['P'], q['F'])
import re, traceback
def save(): h = json.dumps(out, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(OUT, 'wb').write(np.uint32(len(h)).tobytes() + h + b''.join(blob))
KIT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit.py')).read(); parts = re.split(r'(?m)^(?=if want\()', KIT)   # one group at a time: a mistake in one does not lose the others
for q in parts:
    if q.startswith('if want('): # definitions that follow a group belong to the file, not to the group
        m = re.search(r'(?m)^(?!if want|\s|$)', q); run, rest = (q, '') if not m else (q[:m.start()], q[m.start():])
        try: exec(run); save()
        except Exception: traceback.print_exc(); sys.stderr.flush()
        exec(rest)
    else: exec(q)
print('file', os.path.getsize(OUT))
