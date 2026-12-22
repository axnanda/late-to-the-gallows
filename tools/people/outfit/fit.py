"""Tailor's tools: pockets, straps, collars, buckles and buttons laid on a finished cloth surface."""
from handlib import *
from mathutils.bvhtree import BVHTree
class Surf:
    def __init__(s, V, F, uv, w):
        s.V, s.F, s.uv, s.w = V, F, uv, w; s.N = weldn(V, F); s.t3 = BVHTree.FromPolygons([tuple(x) for x in V], [tuple(int(i) for i in f) for f in F]); u = uv.reshape(-1, 2); s.t2 = BVHTree.FromPolygons([(x, y, 0.) for x, y in u], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(F))]); a = V[F]; e1, e2 = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]; d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; det = np.where(np.abs(det) < 1e-14, 1e-14, det); s.dU = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None]; s.dV = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]
    def bary(s, j, p2):
        a, b_, c = s.uv[j]; d1, d2, q = b_ - a, c - a, p2 - a; de = d1[0] * d2[1] - d1[1] * d2[0]; de = de if abs(de) > 1e-16 else 1e-16; u = (q[0] * d2[1] - q[1] * d2[0]) / de; v = (d1[0] * q[1] - d1[1] * q[0]) / de; return np.clip([1 - u - v, u, v], -.2, 1.2)
    def at(s, P2):
        """points of the pattern -> place, normal, weights on the cloth"""
        P2 = np.asarray(P2, float); o = np.zeros((len(P2), 3)); n = np.zeros((len(P2), 3)); w = np.zeros((len(P2), 57))
        for i, p in enumerate(P2): c, _, j, _ = s.t2.find_nearest((p[0], p[1], 0.)); b_ = s.bary(j, np.array(c)[:2]); f = s.F[j]; o[i] = b_ @ s.V[f]; n[i] = b_ @ s.N[f]; w[i] = np.clip(b_, 0, 1) @ s.w[f]
        return o, n / np.linalg.norm(n, axis=1, keepdims=True), w / w.sum(1, keepdims=True)
    def near(s, P):
        P = np.asarray(P, float); o = np.zeros_like(P); n = np.zeros_like(P); w = np.zeros((len(P), 57))
        for i, p in enumerate(P):
            c, _, j, _ = s.t3.find_nearest(p); f = s.F[j]; a, b_, d = s.V[f]; v0, v1, v2 = b_ - a, d - a, np.array(c) - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; dn = d00 * d11 - d01 * d01 or 1e-16; y = (d11 * d20 - d01 * d21) / dn; z = (d00 * d21 - d01 * d20) / dn; bc = np.clip([1 - y - z, y, z], 0, 1); bc /= bc.sum(); o[i] = c; n[i] = bc @ s.N[f]; w[i] = bc @ s.w[f]
        return o, n / np.linalg.norm(n, axis=1, keepdims=True), w / w.sum(1, keepdims=True)
    def frame(s, p, up=(0, 0, 1)):
        """pattern point and pattern axes (right, up) at the spot of the cloth nearest to p"""
        c, _, j, _ = s.t3.find_nearest(Vector(p)); f = s.F[j]; a, b_, d = s.V[f]; m = np.stack([b_ - a, d - a], 1); x = np.linalg.lstsq(m, np.array(c) - a, rcond=None)[0]; uv0 = s.uv[j][0] + x[0] * (s.uv[j][1] - s.uv[j][0]) + x[1] * (s.uv[j][2] - s.uv[j][0]); up = np.asarray(up, float); g = np.linalg.lstsq(np.stack([s.dU[j], s.dV[j]], 1), up, rcond=None)[0]; e2 = g / np.linalg.norm(g); n = np.cross(s.V[f[1]] - s.V[f[0]], s.V[f[2]] - s.V[f[0]]); e1 = np.array([e2[1], -e2[0]]); r3 = s.dU[j] * e1[0] + s.dV[j] * e1[1]
        if np.dot(np.cross(r3, up), n) < 0: e1 = -e1
        return uv0, e1, e2
def slab(surf, p, size, thick=.003, r=.008, off=.0004, bulge=0., up=(0, 0, 1), res=.006, shape=None, wrinkle=0., seed=0, anchor=(.5, .5), wmode='soft', rot=0., rigid=None):
    """a flat sewn-on piece (pocket, flap, patch). shape(a, b) -> new a, b for other outlines. returns V, F, uv, w"""
    uv0, e1, e2 = surf.frame(p, up); 
    if rot: c_, s_ = np.cos(rot), np.sin(rot); e1, e2 = e1 * c_ + e2 * s_, e2 * c_ - e1 * s_
    wd, ht = size; nx, ny = max(4, int(np.ceil(wd / res))), max(4, int(np.ceil(ht / res))); r = min(r, wd * .49, ht * .49); t_ = lambda n: np.linspace(0, 1, n + 1); A, B_ = np.meshgrid(t_(nx) * wd, t_(ny) * ht); q = np.stack([A, B_], -1); ins = min(thick * .55, wd * .2)
    def rr(q, k): # clamp to the rounded outline shrunk by k
        lo, hi = np.array([k, k]), np.array([wd - k, ht - k]); q = np.clip(q, lo, hi); rk = max(r - k, 1e-4); c = np.clip(q, lo + rk, hi - rk); d = q - c; l = np.linalg.norm(d, axis=-1, keepdims=True); return np.where(l > rk, c + d / np.maximum(l, 1e-9) * rk, q)
    top = rr(q, ins); per = [(0, i) for i in range(nx)] + [(j, nx) for j in range(ny)] + [(ny, i) for i in range(nx, 0, -1)] + [(j, 0) for j in range(ny, 0, -1)]; pid = [j * (nx + 1) + i for j, i in per]; bq = np.array([q[j, i] for j, i in per]); 
    b0 = rr(bq, 0); cn = np.array([wd / 2, ht / 2]); on = b0 - rr(bq, min(r, wd * .45, ht * .45) * .98 + 1e-5); on /= np.maximum(np.linalg.norm(on, axis=1, keepdims=True), 1e-9)
    P2 = [top.reshape(-1, 2)]; hh = [np.ones((nx + 1) * (ny + 1))]; U2 = [top.reshape(-1, 2)]
    for k, (o, z) in enumerate(((.12, .93), (0., .66), (0., .0), (0., -.35))): P2.append(b0 - on * ins * o * 2); hh.append(np.full(len(per), z)); U2.append(b0 - on * ins * o * 2 + on * thick * (1 - z) * .9 * (k > 1))
    P2, hh, U2 = np.concatenate(P2), np.concatenate(hh), np.concatenate(U2); a, b_ = P2[:, 0] / wd, P2[:, 1] / ht; bl = np.clip(1 - np.abs(2 * a - 1) ** 3.5, 0, 1) * np.clip(1 - np.abs(2 * b_ - 1) ** 3.5, 0, 1); S2 = P2 if shape is None else np.stack(shape(P2[:, 0], P2[:, 1]), 1)
    L = uv0 + (S2[:, :1] - wd * anchor[0]) * e1 + (S2[:, 1:] - ht * anchor[1]) * e2; O, N, w = surf.at(L); 
    if smooth_n := True: # calm the ground under it so folds do not print through completely
        pass
    z = off + thick * hh + bulge * bl * (hh > .5) + (wrinkle * bl * noise(np.c_[P2 * 38, np.zeros(len(P2))], 1, 3, seed) if wrinkle else 0); V = O + N * z[:, None]
    if rigid is not None: # flat, stiff things: fit a plane-ish patch instead of following every fold
        c = O.mean(0); n = N.mean(0); n /= np.linalg.norm(n); g = np.linalg.lstsq(np.c_[S2, np.ones(len(S2))], O, rcond=None)[0]; Vp = np.c_[S2, np.ones(len(S2))] @ g; V = Vp * rigid + O * (1 - rigid) + (n * rigid + N * (1 - rigid)) * z[:, None] + n * rigid * np.percentile((O - Vp) @ n, 90) 
    F = []; ix = lambda j, i: j * (nx + 1) + i
    for j in range(ny):
        for i in range(nx): F += [[ix(j, i), ix(j, i + 1), ix(j + 1, i + 1)], [ix(j, i), ix(j + 1, i + 1), ix(j + 1, i)]]
    m = len(per); rings = [pid] + [list(range((nx + 1) * (ny + 1) + k * m, (nx + 1) * (ny + 1) + (k + 1) * m)) for k in range(4)]
    for r0, r1 in zip(rings[:-1], rings[1:]):
        for i in range(m): k = (i + 1) % m; F += [[r0[i], r1[i], r1[k]], [r0[i], r1[k], r0[k]]]
    F = np.array(F); e = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); F = F[e > 1e-12]; nn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); 
    if (nn * N[F].mean(1)).sum() < 0: F = F[:, ::-1]
    if wmode == 'one': w = np.repeat(w.mean(0)[None], len(w), 0)
    return V, F, U2[F], w
def rings(R, closed_path=False, cap=True, flat=None):
    """skins a stack of closed rings (n, m, 3). uv: around x along, metres"""
    R = np.asarray(R, float); n, m = R.shape[:2]; V = R.reshape(-1, 3); al = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=2).mean(1))]; ar = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.roll(R, -1, 1) - R, axis=2), axis=1)], 1).mean(0); F = []; U = []; 
    for j in range(n - (0 if closed_path else 1)):
        k = (j + 1) % n; ak = al[k] if k else al[-1] + np.linalg.norm(R[0] - R[-1], axis=1).mean()
        for i in range(m): q = (i + 1) % m; a, b_, c, d = j * m + i, j * m + q, k * m + q, k * m + i; F += [[a, b_, c], [a, c, d]]; U += [[(ar[i], al[j]), (ar[i + 1], al[j]), (ar[i + 1], ak)], [(ar[i], al[j]), (ar[i + 1], ak), (ar[i], ak)]]
    if cap and not closed_path:
        for j, s in ((0, -1), (n - 1, 1)):
            c = R[j].mean(0); q = R[j] - c; _, _, vt = np.linalg.svd(q, full_matrices=False); p2 = q @ vt[:2].T + [ar[-1] + .05 + (j > 0) * .1, 0]; o = len(V); V = np.r_[V, R[j], c[None]]
            for i in range(m): k = (i + 1) % m; f = [o + i, o + k, o + m] if s > 0 else [o + k, o + i, o + m]; F.append(f); U.append([p2[f[0] - o], p2[f[1] - o], p2.mean(0)])
    F, U = np.array(F), np.array(U, float); a = V[F]; vol = np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum()
    if vol < 0 and flat is None: F, U = F[:, ::-1], U[:, ::-1]
    return V, F, U
def strap(path, nrm, width, thick, w=None, seg=.008, taper=None, closed=False, edge=5, resample=True):
    """webbing or leather along a path; nrm: which way its face looks. w (n,57) along the path"""
    path, nrm = np.asarray(path, float), np.asarray(nrm, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    if resample:
        n = max(3, int(d[-1] / seg) + 1); t = np.linspace(0, d[-1], n); path, nrm = (np.stack([np.interp(t, d, a[:, k]) for k in range(3)], 1) for a in (path, nrm)); w = None if w is None else np.stack([np.interp(t, d, w[:, k]) for k in range(w.shape[1])], 1); d = t
    n = len(path); T = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True); nrm = nrm - T * (nrm * T).sum(1, keepdims=True); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True); S_ = np.cross(T, nrm); wd = np.full(n, width) if taper is None else width * np.interp(d / d[-1], *zip(*taper)); h = thick / 2; prof = []
    for sx, a0 in ((1, -90), (1, 0), (-1, 90), (-1, 180)):
        pass
    cs = [(-1, -1)]; e = np.linspace(0, np.pi, edge + 1); P = [(1, np.cos(np.pi - x) * -1 if 0 else 0, 0) for x in e]
    # rounded edges: half circles squashed to the thickness
    prof = [(1, h * .9 * np.sin(x), -h * np.cos(x)) for x in e] + [(-1, -h * .9 * np.sin(x), h * np.cos(x)) for x in e]; mid = [(.33, 0, h), (-.33, 0, h)]; mid2 = [(-.33, 0, -h), (.33, 0, -h)]
    prof = mid2[1:] + prof[:edge + 1] + mid + prof[edge + 1:] + mid2[:1]
    R = np.stack([path + S_ * (((wd / 2 - h * .9) * a + b_)[:, None]) + nrm * (c + h) for a, b_, c in prof], 1); V, F, U = rings(R, closed, not closed); m = len(prof); W_ = None
    if w is not None: W_ = np.repeat(w, m, 0); W_ = np.r_[W_, np.repeat(w[:1], m + 1, 0), np.repeat(w[-1:], m + 1, 0)] if not closed else W_
    return V, F, U, W_
def tube(path, r, m=10, w=None, closed=False, up=(0, 0, 1)):
    path = np.asarray(path, float); T = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); N = np.zeros_like(T); u = np.array(up, float); u = u if abs(u @ T[0]) < .9 else np.array([1., 0, 0])
    for i in range(len(T)): u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); N[i] = u
    B_ = np.cross(T, N); r = np.broadcast_to(r, len(path)); a = np.arange(m) / m * 2 * np.pi; R = path[:, None] + (N[:, None] * np.cos(a)[None, :, None] + B_[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]; V, F, U = rings(R, closed, not closed); W_ = None
    if w is not None: W_ = np.repeat(w, m, 0); W_ = np.r_[W_, np.repeat(w[:1], m + 1, 0), np.repeat(w[-1:], m + 1, 0)] if not closed else W_
    return V, F, U, W_
def lathe(prof, m=20):
    """prof [(radius, height)] turned round z"""
    a = np.arange(m) / m * 2 * np.pi; R = np.array([[(r * np.cos(x), r * np.sin(x), z) for x in a] for r, z in prof]); return rings(R, False, True)
def rbox(size, bevel, seg=3, res=None):
    """box with round edges"""
    o = bpy.data.meshes.new('b'); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
    for v in bm.verts: v.co = Vector([v.co[i] * size[i] for i in range(3)])
    if res: 
        for ax in range(3):
            lo = size[ax] / 2 - bevel * 1.04; m_ = max(1, int(2 * lo / res)); [bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=[(-lo + 2 * lo * k / m_) if i == ax else 0 for i in range(3)], plane_no=[float(i == ax) for i in range(3)]) for k in range(m_ + 1) if lo > .001]
    ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]; bmesh.ops.bevel(bm, geom=ed, offset=bevel, segments=seg, profile=.5, affect='EDGES'); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o); bm.free(); V = np.empty(len(o.vertices) * 3, np.float32); o.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float); F = np.array([tuple(p.vertices) for p in o.polygons]); bpy.data.meshes.remove(o); return V, F, boxuv(V, F)
def boxuv(V, F):
    """each triangle flattened along its main axis; good enough for hard little things"""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ax = np.abs(n).argmax(1); sg = np.sign(n[np.arange(len(n)), ax]); U = np.zeros((len(F), 3, 2)); P = V[F]; o = np.ptp(V, axis=0).max() * 1.3 + .01
    for a, (i, j) in enumerate(((1, 2), (0, 2), (0, 1))): m = ax == a; U[m, :, 0] = P[m][:, :, i] * np.where(sg[m] > 0, 1, -1)[:, None] + (a * 2 + (sg[m] > 0))[:, None] * o; U[m, :, 1] = P[m][:, :, j]
    return U
def place(m, V): return V @ np.asarray(m)[:3, :3].T + np.asarray(m)[:3, 3]
def basis(p, z, up=(0, 0, 1)):
    """matrix that puts local z along z and local y as near to up as it goes"""
    z = np.asarray(z, float); z = z / np.linalg.norm(z); y = np.asarray(up, float); y = y - z * (y @ z); y = y / np.linalg.norm(y); x = np.cross(y, z); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x, y, z, p; return M
def join(*parts):
    V, F, U, W_ = [], [], [], []; o = 0; k = 0.
    for v, f, u, w in parts: V.append(v); F.append(f + o); U.append(u + [k, 0]); k += np.ptp(u.reshape(-1, 2)[:, 0]) + .01; W_.append(w); o += len(v)
    return np.concatenate(V), np.concatenate(F), np.concatenate(U), np.concatenate(W_)
def onebone(n, **k): w = np.zeros((n, 57)); [w.__setitem__((slice(None), BI[a]), v) for a, v in k.items()]; return w
def sdbox(u, v, w, h, r): 
    """signed distance to a rounded box from 0..w, 0..h; negative inside"""
    x, y = np.abs(u - w / 2) - w / 2 + r, np.abs(v - h / 2) - h / 2 + r; return np.hypot(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - r
def button(r=.0085, t=.0032, holes=True): return lathe([(r * .2, t * .62), (r * .55, t * .62), (r * .72, t * .95), (r * .92, t), (r, t * .7), (r * .97, t * .2), (r * .6, 0)], 22)
def buckle(w, h, r=.0016, prong=True, m=10):
    """roller buckle in the xy plane, z up"""
    c = min(w, h) * .22; q = []; 
    for cx, cy, a0 in ((w / 2 - c, h / 2 - c, 0), (-w / 2 + c, h / 2 - c, 90), (-w / 2 + c, -h / 2 + c, 180), (w / 2 - c, -h / 2 + c, 270)):
        for a in np.linspace(a0, a0 + 90, 5): q.append((cx + c * np.cos(np.radians(a)), cy + c * np.sin(np.radians(a)), r))
    P = [tube(np.array(q), r, m, closed=True, up=(0, 0, 1))[:3]]
    if prong: P.append(tube(np.array([(0, -h / 2, r * 1.2), (0, -h * .2, r * 2.6), (0, h * .25, r * 2.4), (0, h / 2, r * 2.0)]), r * .75, 8)[:3])
    return P
