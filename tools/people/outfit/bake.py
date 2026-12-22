"""Turns the high models of one piece into a light mesh, an atlas picture, a normal picture and a .part file for the game."""
from lib import *
import numba as nb, cv2, subprocess
from scipy.ndimage import distance_transform_edt
from PIL import Image
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-8, None) ** (1 / 2.4) - .055)
S = lambda *c: lin(np.array(c, np.float32) / 255)
@nb.njit(cache=True)
def raster(uv, at, out, tid, fast=True):
    H, Wd = tid.shape; K = at.shape[2]
    for t in range(uv.shape[0]):
        x0, y0, x1, y1, x2, y2 = uv[t, 0, 0], uv[t, 0, 1], uv[t, 1, 0], uv[t, 1, 1], uv[t, 2, 0], uv[t, 2, 1]; ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(ar) < 1e-9: continue
        a = max(0, int(np.floor(min(x0, x1, x2) - .5))); b = min(Wd - 1, int(np.ceil(max(x0, x1, x2) - .5))); c = max(0, int(np.floor(min(y0, y1, y2) - .5))); d = min(H - 1, int(np.ceil(max(y0, y1, y2) - .5)))
        for y in range(c, d + 1):
            for x in range(a, b + 1):
                px, py = x + .5, y + .5; w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar; w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar; w0 = 1 - w1 - w2
                if w0 < -1e-4 or w1 < -1e-4 or w2 < -1e-4: continue
                tid[y, x] = t
                for k in range(K): out[y, x, k] = w0 * at[t, 0, k] + w1 * at[t, 1, k] + w2 * at[t, 2, k]
@nb.njit(cache=True)
def place(occ, m, stepx):
    H, Wd = occ.shape; h, w = m.shape; n = 0
    for i in range(h):
        for j in range(w): n += m[i, j]
    I = np.empty(n, np.int32); J = np.empty(n, np.int32); k = 0
    for i in range(h):
        for j in range(w):
            if m[i, j]: I[k] = i; J[k] = j; k += 1
    np.random.seed(1)
    for i in range(n - 1, 0, -1): q = np.random.randint(0, i + 1); I[i], I[q] = I[q], I[i]; J[i], J[q] = J[q], J[i]
    for x in range(0, Wd - w + 1, stepx):
        for y in range(0, H - h + 1, stepx):
            ok = True
            for k in range(n):
                if occ[y + I[k], x + J[k]]: ok = False; break
            if ok: return x, y
    return -1, -1
@nb.njit(cache=True)
def fillmask(uv, m):
    H, Wd = m.shape
    for t in range(uv.shape[0]):
        x0, y0, x1, y1, x2, y2 = uv[t, 0, 0], uv[t, 0, 1], uv[t, 1, 0], uv[t, 1, 1], uv[t, 2, 0], uv[t, 2, 1]; ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        for y in range(max(0, int(min(y0, y1, y2))), min(H - 1, int(max(y0, y1, y2)) + 1) + 1):
            for x in range(max(0, int(min(x0, x1, x2))), min(Wd - 1, int(max(x0, x1, x2)) + 1) + 1):
                if m[y, x]: continue
                if abs(ar) < 1e-9: m[y, x] = 1; continue
                px, py = x + .5, y + .5; e = .75 * (abs(x1 - x0) + abs(y1 - y0) + abs(x2 - x0) + abs(y2 - y0) + abs(x2 - x1) + abs(y2 - y1)) / abs(ar); w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar; w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar
                if 1 - w1 - w2 >= -e and w1 >= -e and w2 >= -e: m[y, x] = 1
def uv_islands(F, uv):
    """number of the uv island of each triangle"""
    from scipy.sparse.csgraph import connected_components
    key = np.round(uv.reshape(-1, 2) * 2e5).astype(np.int64); _, inv = np.unique(np.c_[key, F.ravel()], axis=0, return_inverse=True); f = inv.ravel().reshape(-1, 3); n = f.max() + 1
    A = sp.coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 0]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n)); return connected_components(A, directed=False)[1][f[:, 0]]
def pack(F, uv, size, pad=6, dens=None, grid=4, rot=True, log=True, upright=True):
    """uv in metres -> pixels inside size (w, h). dens: weight per triangle. Returns uv px and pixels per metre"""
    isl = uv_islands(F, uv); ids = np.unique(isl); L = []; 
    for k in ids:
        s = np.where(isl == k)[0]; u = uv[s].copy() * (1 if dens is None else dens[s[0]])
        # stand islands upright: smallest box over a few turns, keeping the grain square unless the box gets much smaller
        if upright and len(s) > 1:
            q = u.reshape(-1, 2); q = q[::max(1, len(q) // 4000)]; an = np.radians(np.arange(0, 90, 1.)); A = [np.ptp(q @ np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]), axis=0).prod() for t in an]; i = int(np.argmin(A)); t = an[i] if A[i] < .97 * A[0] else 0; u = u @ np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])
        u -= u.reshape(-1, 2).min(0); L.append((s, u, np.ptp(u.reshape(-1, 2), axis=0)))
    area = sum(np.abs((u[:, 1, 0] - u[:, 0, 0]) * (u[:, 2, 1] - u[:, 0, 1]) - (u[:, 1, 1] - u[:, 0, 1]) * (u[:, 2, 0] - u[:, 0, 0])).sum() / 2 for _, u, _ in L); L.sort(key=lambda x: -max(x[2]) * 1.0 - x[2].prod() ** .5)
    Wd, H = size; w, h = Wd // grid, H // grid
    def tryfit(sc):
        occ = np.zeros((h, w), np.uint8); out = []
        for s, u, bx in L:
            best = None; small = max(bx) * sc / grid < 10
            for r in ((0, 1) if rot else (0,)):
                v = (u if r == 0 else np.stack([bx[1] - u[..., 1], u[..., 0]], -1)) * sc / grid; bw = np.ptp(v.reshape(-1, 2), axis=0); p = pad / grid; mw, mh = int(np.ceil(bw[0] + p)) + 1, int(np.ceil(bw[1] + p)) + 1
                if mw > w or mh > h: continue
                m = np.zeros((mh, mw), np.uint8); fillmask(v + p / 2, m); m = cv2.dilate(m, np.ones((3, 3), np.uint8)) if pad > grid else m
                x, y = place(occ, m, 1 if small else 2)
                if x >= 0 and (best is None or x + mw < best[0]): best = (x + mw, x, y, m, v + p / 2)
            if best is None: return None
            _, x, y, m, v = best; occ[y:y + m.shape[0], x:x + m.shape[1]] |= m; out.append((s, (v + [x, y]) * grid))
        return out
    hi = np.sqrt(Wd * H * .95 / area); lo = hi * .45; best = None
    for _ in range(9):
        mid = (lo + hi) / 2 if best is not None else lo if best is None and _ == 0 else (lo + hi) / 2; r = tryfit(mid)
        if r: best = (mid, r); lo = mid
        else: hi = mid
        if r is None and _ == 0: lo *= .7
    sc, r = best; P = np.zeros_like(uv)
    for s, v in r: P[s] = v
    if log: print(f'pack: {len(L)} islands, {sc:.0f} px/m, fill {area * sc * sc / Wd / H:.2f}')
    return P, sc
def unwrap(o, margin=0, method='ANGLE_BASED'):
    active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method=method, margin=.0); bpy.ops.object.mode_set(mode='OBJECT')
def get_uv(o):
    m = o.data; a = np.empty(len(m.loops) * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', a); return a.reshape(-1, 2).astype(float)
def tri_uv(o):
    """triangles and per-corner uv"""
    m = o.data; m.calc_loop_triangles(); n = len(m.loop_triangles); v = np.empty(n * 3, np.int32); l = np.empty(n * 3, np.int32); m.loop_triangles.foreach_get('vertices', v); m.loop_triangles.foreach_get('loops', l); return v.reshape(-1, 3), get_uv(o)[l].reshape(-1, 3, 2)
def metric(V, F, uv):
    """scale every island so that one uv unit is one metre"""
    isl = uv_islands(F, uv); uv = uv.copy(); a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); e, g = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; b = np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]); 
    A = np.bincount(isl, a); Bb = np.bincount(isl, b); uv *= np.sqrt(A / np.maximum(Bb, 1e-14))[isl][:, None, None]; return uv
def ao_verts(V, N, V2, F2, rays=48, dist=.12, off=.0008, bias=1.):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc = rs.EmbreeScene(); TriangleMesh(sc, V2[F2].astype(np.float32)); rng = np.random.default_rng(1); acc = np.zeros(len(V)); t = np.where(np.abs(N[:, :1]) > .8, [[0, 1., 0]], [[1., 0, 0]]); t = np.cross(N, t); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); b = np.cross(N, t)
    for k in range(rays):
        r2 = (k + rng.random(len(V))) / rays; ph = 2 * np.pi * (k * .61803 + rng.random(len(V))); s, c = np.sqrt(r2), np.sqrt(1 - r2); d = t * (s * np.cos(ph))[:, None] + b * (s * np.sin(ph))[:, None] + N * c[:, None]
        tf = sc.run((V + N * off).astype(np.float32), d.astype(np.float32), query='DISTANCE'); acc += np.where((tf > 1e8) | (tf > dist), 1, (tf / dist) ** .6)
    return acc / rays
def weldn(V, F):
    """smooth normals over welded positions"""
    k = np.round(V * 1e5).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.ravel(); G = inv[F]; e = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n = np.zeros((inv.max() + 1, 3)); [np.add.at(n, G[:, k], e) for k in range(3)]; n = n[inv]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def unflip(F, V, N):
    """turns the shared edge of folded triangles in a light mesh"""
    F = F.copy(); q = lambda t: (lambda e: float(e @ N[t].sum(0)) / 3 / max(np.linalg.norm(e), 1e-14))(np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])); e = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); d = (e * N[F].mean(1)).sum(1) / np.maximum(np.linalg.norm(e, axis=1), 1e-14); bad = np.where(d < .25)[0]; E = {}
    for i, t in enumerate(F):
        for k in range(3): E.setdefault((min(t[k], t[(k + 1) % 3]), max(t[k], t[(k + 1) % 3])), []).append(i)
    fixed = 0
    for _ in range(3):
        for i in bad:
            t = F[i]; best = None; s0 = q(t)
            if s0 > .25: continue
            for k in range(3):
                a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; j = [x for x in E.get((min(a, b), max(a, b)), []) if x != i]
                if len(j) != 1: continue
                u = F[j[0]]; o = [x for x in u if x != a and x != b]
                if len(o) != 1: continue
                n1, n2 = np.array([a, o[0], c]), np.array([o[0], b, c]); m0, m1 = min(s0, q(u)), min(q(n1), q(n2))
                if m1 > m0 + .1 and (best is None or m1 > best[0]): best = (m1, j[0], n1, n2)
            if best: 
                for x in (i, best[1]):
                    for k in range(3): l = E.get((min(F[x][k], F[x][(k + 1) % 3]), max(F[x][k], F[x][(k + 1) % 3])), []); x in l and l.remove(x)
                F[i], F[best[1]] = best[2], best[3]; fixed += 1
                for x in (i, best[1]):
                    for k in range(3): E.setdefault((min(F[x][k], F[x][(k + 1) % 3]), max(F[x][k], F[x][(k + 1) % 3])), []).append(x)
    return F, len(bad), fixed
class Piece:
    def __init__(s, name, size): s.name = name; s.size = size; s.parts = []
    def add(s, V, F, uv, w, mat=0, dens=1., keep=1., detail=0, skin=0, flag=0, n=None, tag=None, ao=True, lock=False):
        """V, F tris, uv (t,3,2) metres, w (n,57). keep: weight in the triangle budget. detail: fabric layer. flag: bit field for the game"""
        s.parts.append(dict(v=np.asarray(V, float), f=np.asarray(F, np.int64), uv=np.asarray(uv, float), w=np.asarray(w, np.float32), mat=mat, dens=dens, keep=keep, detail=detail, skin=skin, flag=flag, n=n, tag=tag or f'p{len(s.parts)}', ao=ao, mirror=None)); return s.parts[-1]
    def build(s, context=(), rays=48, aod=.12, pad=6, grid=4):
        """packs, rasterises the high model. Leaves s.P, s.N, s.ao, s.part (index), s.mask, s.ppm"""
        P = s.parts; Wd, H = s.size; F = []; o = 0
        for p in P: p['o'] = o; F.append(p['f'] + o); o += len(p['v'])
        s.V = np.concatenate([p['v'] for p in P]); s.F = np.concatenate(F); s.uvm = np.concatenate([p['uv'] for p in P]); s.dens = np.concatenate([np.full(len(p['f']), p['dens']) for p in P]); s.pid = np.concatenate([np.full(len(p['f']), i) for i, p in enumerate(P)]); s.Nv = np.concatenate([p['n'] if p['n'] is not None else weldn(p['v'], p['f']) for p in P]); s.w = np.concatenate([p['w'] for p in P])
        s.uv, s.ppm = pack(s.F, s.uvm, s.size, pad, s.dens, grid); cv = [s.V] + [c[0] for c in context]; cf = []; o = 0
        for v, f in [(s.V, s.F)] + list(context): cf.append(np.asarray(f) + o); o += len(v)
        t = time.time(); s.av = ao_verts(s.V, s.Nv, np.concatenate(cv), np.concatenate(cf), rays, aod) if rays else np.ones(len(s.V)); print('ao', round(time.time() - t, 1), 's', len(s.F), 'tris')
        at = np.concatenate([s.V[s.F], s.Nv[s.F], s.av[s.F][..., None], s.uvm], -1).astype(np.float32); out = np.zeros((H, Wd, at.shape[2]), np.float32); tid = np.full((H, Wd), -1, np.int32); raster(s.uv, at, out, tid)
        s.mask = tid >= 0; ix = distance_transform_edt(~s.mask, return_distances=False, return_indices=True); s.ix = ix; out = out[ix[0], ix[1]]; s.tid = tid[ix[0], ix[1]]; s.P = out[..., :3]; n = out[..., 3:6]; s.N = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6); s.ao = out[..., 6]; s.uvmap = out[..., 7:9]; s.part = s.pid[s.tid]
        # surface gradient of the two picture axes, per high triangle (metres of surface per pixel, inverted)
        a, b, c = (s.V[s.F[:, k]] for k in range(3)); e1, e2 = b - a, c - a; d1, d2 = s.uv[:, 1] - s.uv[:, 0], s.uv[:, 2] - s.uv[:, 0]; nn = np.cross(e1, e2); a2 = np.maximum((nn * nn).sum(1, keepdims=True), 1e-20); g1, g2 = np.cross(e2, nn) / a2, np.cross(nn, e1) / a2   # gradients of the barycentrics
        s.gU = (g1 * d1[:, :1] + g2 * d2[:, :1]).astype(np.float32); s.gV = (g1 * d1[:, 1:] + g2 * d2[:, 1:]).astype(np.float32); return s
    def feat(s, val):
        """a per-vertex value (n,) or (n,k) as a picture"""
        v = np.asarray(val, np.float32); v = v[:, None] if v.ndim == 1 else v; H, Wd = s.tid.shape; o = np.zeros((H, Wd, v.shape[1]), np.float32); t = np.full((H, Wd), -1, np.int32); raster(s.uv, v[s.F], o, t); o = o[s.ix[0], s.ix[1]]; return o[..., 0] if o.shape[2] == 1 else o
    def bump(s, h):
        """normal of the high model with height h (metres) on it"""
        h = h[s.ix[0], s.ix[1]].astype(np.float32); hu = np.zeros_like(h); hv = np.zeros_like(h); hu[:, 1:-1] = (h[:, 2:] - h[:, :-2]) / 2; hv[1:-1] = (h[2:] - h[:-2]) / 2; n = np.empty(s.N.shape, np.float32); gU, gV = s.gU.astype(np.float32), s.gV.astype(np.float32)
        for y0 in range(0, len(n), 192): q = slice(y0, y0 + 192); m = s.N[q] - (hu[q][..., None] * gU[s.tid[q]] + hv[q][..., None] * gV[s.tid[q]]); n[q] = m / np.linalg.norm(m, axis=-1, keepdims=True)
        return n
    def finish(s, albedo, height, rough, budget, lods=(.42, .14), flags=None, mirror=(), err=(.004, .02, .05)):
        """albedo linear (H,W,3), height metres, rough. mirror: part numbers that are copied to the other side"""
        s.h = height; n = s.bump(height); Wd, H = s.size
        # light mesh: a subset of the high vertices
        key = np.concatenate([np.repeat(np.arange(len(s.F)), 3)[:, None] * 0 + s.F.reshape(-1, 1), np.round(s.uv.reshape(-1, 2) * 16).astype(np.int64)], 1); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.ravel().reshape(-1, 3); src = s.F.reshape(-1)[idx]; uvv = s.uv.reshape(-1, 2)[idx]; pv = np.repeat(s.pid, 3)[idx]
        f = f'{W}/{s.name}'; att = np.c_[s.Nv[src], uvv / np.array(s.size)].astype(np.float32); s.V[src].astype(np.float32).tofile(f + '.sv'); att.tofile(f + '.sa'); I.astype(np.uint32).tofile(f + '.si')
        cuts = np.r_[0, np.cumsum([len(p['f']) for p in s.parts])]; tot = sum(len(p['f']) * p['keep'] for p in s.parts); groups = [[int(cuts[i]), int(cuts[i + 1]), p['keep']] for i, p in enumerate(s.parts)]
        json.dump(dict(groups=groups, budget=budget, lods=lods, err=err), open(f + '.sj', 'w')); r = subprocess.run(['node', os.path.dirname(__file__) + '/simp.mjs', ROOT + '/npm/node_modules', f], capture_output=True, text=True); print(r.stdout.strip(), r.stderr.strip()[-600:]); m = json.load(open(f + '.so')); b = np.fromfile(f + '.sr', np.uint32); L = [[b[a:a + c].reshape(-1, 3) for a, c in lod] for lod in m['lods']]
        used = np.unique(np.concatenate([g.ravel() for l in L for g in l])); mp = np.full(len(src), -1); mp[used] = np.arange(len(used)); vs = src[used]; uvl = uvv[used]; pl = pv[used]; V, N, w = s.V[vs], s.Nv[vs], s.w[vs]; L = [[mp[g] for g in l] for l in L]; ct = []
        for l in L:
            for i, g in enumerate(l): l[i], x_, y_ = unflip(g, V, N); ct.append((x_, y_))
        print('folded', np.array(ct).reshape(3, -1, 2).sum(1).tolist())
        # bake into the frame the shader builds from the light mesh
        F0 = np.concatenate(L[0]); at = np.concatenate([N[F0]], -1).astype(np.float32); o = np.zeros((H, Wd, 3), np.float32); t = np.full((H, Wd), -1, np.int32); raster(uvl[F0].astype(float), at, o, t); hole = t < 0; 
        if hole.any(): ix = distance_transform_edt(hole, return_distances=False, return_indices=True); o = o[ix[0], ix[1]]; t = t[ix[0], ix[1]]
        a, b_, c = (V[F0[:, k]] for k in range(3)); e1, e2 = b_ - a, c - a; d1, d2 = uvl[F0[:, 1]] - uvl[F0[:, 0]], uvl[F0[:, 2]] - uvl[F0[:, 0]]; det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; sg = np.sign(det)[:, None]
        # same as three's getTangentFrame: built from screen derivatives, which reduce to cotangent vectors in the plane of the normal
        nn = np.cross(e1, e2); a2 = np.maximum((nn * nn).sum(1, keepdims=True), 1e-20); g1, g2 = np.cross(e2, nn) / a2, np.cross(nn, e1) / a2; gu = g1 * d1[:, :1] + g2 * d2[:, :1]; gv = g1 * d1[:, 1:] + g2 * d2[:, 1:]; gu, gv = gu.astype(np.float32), gv.astype(np.float32); n = np.asarray(n, np.float32); X, Y = np.zeros((H, Wd), np.float32), np.zeros((H, Wd), np.float32)
        for y0 in range(0, H, 192): # in strips, the whole picture at once took over a gigabyte
            q_ = slice(y0, y0 + 192); NL = o[q_] / np.maximum(np.linalg.norm(o[q_], axis=-1, keepdims=True), 1e-6); U, W_ = gu[t[q_]], gv[t[q_]]; U -= NL * (U * NL).sum(-1, keepdims=True); W_ -= NL * (W_ * NL).sum(-1, keepdims=True); q = np.maximum(np.linalg.norm(U, axis=-1), np.linalg.norm(W_, axis=-1))[..., None] + 1e-12; T, Bt = U / q, W_ / q
            tt, bb, tb = (T * T).sum(-1), (Bt * Bt).sum(-1), (T * Bt).sum(-1); nt, nb_, nz = (n[q_] * T).sum(-1), (n[q_] * Bt).sum(-1), (n[q_] * NL).sum(-1); de = np.maximum(tt * bb - tb * tb, 1e-6); x, y = (nt * bb - nb_ * tb) / de, (nb_ * tt - nt * tb) / de; l = np.sqrt(x * x + y * y + np.maximum(nz, .05) ** 2); X[q_], Y[q_] = x / l, y / l
        x, y = X, Y; o = t = n = None; print('normal spread', np.abs(x[s.mask]).mean().round(3), np.percentile(np.abs(x[s.mask]), 99).round(3))
        s.nrm = np.dstack([x * .5 + .5, y * .5 + .5, np.clip(rough, 0, 1)]).astype(np.float32); s.col = np.clip(srgb(np.clip(albedo, 0, 1)), 0, 1).astype(np.float32)
        Image.fromarray((s.col * 255 + .5).astype(np.uint8)).save(f + '_c.png'); Image.fromarray((np.clip(s.nrm, 0, 1) * 255 + .5).astype(np.uint8)).save(f + '_n.png'); hh = np.clip((height - height[s.mask].min()) / max(np.ptp(height[s.mask]), 1e-9), 0, 1); Image.fromarray((hh * 65535).astype(np.uint16)).save(f + '_h.png'); s.hrange = float(np.ptp(height[s.mask]))
        # mirrored copies
        pf = [dict(detail=p['detail'], skin=p['skin'], flag=p['flag'], tag=p['tag']) for p in s.parts]; ppm = np.array([s.ppm * p['dens'] for p in s.parts]); uvn = uvl / np.array(s.size); det = np.array([p['detail'] for p in s.parts])[pl]; sk = np.array([p['skin'] for p in s.parts], float)[pl]; fl = np.array([p['flag'] for p in s.parts])[pl]; dn = ppm[pl]
        lod = [np.concatenate(l) for l in L]; 
        if len(mirror):
            mi = np.isin(pl, mirror); im = np.where(mi)[0]; mp = np.full(len(pl), -1); mp[im] = np.arange(len(im)) + len(pl); sw = np.arange(57)
            for i, nme in enumerate(RB):
                if nme[:2] in ('R_', 'L_'): sw[i] = RB.index(('L_' if nme[0] == 'R' else 'R_') + nme[2:])
            V = np.r_[V, V[im] * [-1, 1, 1]]; N = np.r_[N, N[im] * [-1, 1, 1]]; w = np.r_[w, w[im][:, sw]]; uvn = np.r_[uvn, uvn[im]]; det, sk, fl, dn = (np.r_[x_, x_[im]] for x_ in (det, sk, fl, dn)); lod = [np.r_[l, mp[l[mi[l[:, 0]]]][:, ::-1]] for l in lod]
        s.L = dict(v=V, n=N, w=w, uv=uvn, detail=det, skin=sk, flag=fl, dens=dn, lod=lod); np.savez(f + '_L.npz', **{k: v for k, v in s.L.items() if k != 'lod'}, **{f'lod{i}': l for i, l in enumerate(lod)}, size=np.array(s.size), hrange=s.hrange); print(s.name, len(V), 'verts', [len(l) for l in lod], 'tris'); return s
def preview_mat(name, detail=True):
    """material for looking at a finished piece in Blender: colour, roughness, height as bump"""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; f = f'{W}/{name}'; d = np.load(f + '_L.npz')
    def img(p, data): n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(p); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n
    c = img(f + '_c.png', 0); t.links.new(c.outputs[0], b.inputs['Base Color']); r = img(f + '_n.png', 1); sr = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(r.outputs[0], sr.inputs[0]); t.links.new(sr.outputs[2], b.inputs['Roughness'])
    h = img(f + '_h.png', 1); bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = float(d['hrange']); bp.inputs['Strength'].default_value = 1; t.links.new(h.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal']); b.inputs['Specular IOR Level'].default_value = .35; return m
def preview(name, pose=None, lod=0, hide=None, at=(0, 0, 0)):
    d = np.load(f'{W}/{name}_L.npz'); V = d['v']; F = d[f'lod{lod}']; w = d['w'].astype(float); w = w / w.sum(1, keepdims=True); V = skin(V, w, posemats(pose)) if pose else V; uv = d['uv'][F].copy(); uv[..., 1] = 1 - uv[..., 1]; o = mesh(name, V + np.array(at), F, uv); o.data.materials.append(bpy.data.materials.get(name) or preview_mat(name)); return o
@nb.njit(cache=True, parallel=True)
def _perlin(P, seed):
    n = P.shape[0]; o = np.empty(n, np.float32)
    def h(x, y, z):
        v = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 974711) & 0xffffffff; v = ((v ^ (v >> 13)) * 1274126177) & 0xffffffff; return (v ^ (v >> 16)) & 15
    def g(c, x, y, z):
        u = x if c < 8 else y; v = y if c < 4 else (x if c == 12 or c == 14 else z); return (u if (c & 1) == 0 else -u) + (v if (c & 2) == 0 else -v)
    for i in nb.prange(n):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]; X, Y, Z = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); x -= X; y -= Y; z -= Z; u, v, w = x * x * x * (x * (x * 6 - 15) + 10), y * y * y * (y * (y * 6 - 15) + 10), z * z * z * (z * (z * 6 - 15) + 10); r = 0.
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): r += (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w) * g(h(X + a, Y + b, Z + c), x - a, y - b, z - c)
        o[i] = r
    return o
def noise(P, freq, oct=1, seed=0, gain=.5):
    s = P.shape[:-1]; Q = np.asarray(P, np.float64).reshape(-1, 3); r = 0; a = 1
    for k in range(oct): r = r + a * _perlin(Q * (freq * 2 ** k) + 31.7 * k, seed + k); a *= gain
    return r.reshape(s)
@nb.njit(cache=True, parallel=True)
def _worley(P, seed):
    n = P.shape[0]; o = np.empty((n, 2), np.float32)
    for i in nb.prange(n):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]; X, Y, Z = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); d1 = 9.; d2 = 9.
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    q = [0., 0., 0.]; v = ((X + a) * 374761393 + (Y + b) * 668265263 + (Z + c) * 1274126177 + seed * 974711) & 0xffffffff
                    for k in range(3): v = ((v ^ (v >> 13)) * 1274126177 + 12345) & 0xffffffff; q[k] = ((v ^ (v >> 16)) & 0xffff) / 65535.
                    d = np.sqrt((X + a + q[0] - x) ** 2 + (Y + b + q[1] - y) ** 2 + (Z + c + q[2] - z) ** 2)
                    if d < d1: d2 = d1; d1 = d
                    elif d < d2: d2 = d
        o[i, 0] = d1; o[i, 1] = d2
    return o
def worley(P, freq, seed=0): r = _worley(np.asarray(P, np.float64).reshape(-1, 3) * freq, seed); return r[:, 0].reshape(P.shape[:-1]), r[:, 1].reshape(P.shape[:-1])
gauss = lambda x, s: np.exp(-(x / s) ** 2 / 2)
mix = lambda a, b, t: a + (b - a) * (np.asarray(t)[..., None] if np.ndim(a) > np.ndim(t) or np.ndim(b) > np.ndim(t) or (np.ndim(a) == 1 and np.ndim(t) == 2) else t)
def polydist(P, pts):
    """distance of points to a 3D polyline, and the running length along it"""
    pts = np.asarray(pts, float); best = np.full(P.shape[:-1], 1e9); al = np.zeros(P.shape[:-1]); L = 0
    for a, b in zip(pts[:-1], pts[1:]):
        d = b - a; l = np.linalg.norm(d); t = np.clip(((P - a) @ d) / l ** 2, 0, 1); q = np.linalg.norm(P - (a + t[..., None] * d), axis=-1); m = q < best; best = np.where(m, q, best); al = np.where(m, L + t * l, al); L += l
    return best, al
def curve(pts, n=40):
    """smooth curve through points"""
    from scipy.interpolate import splprep, splev
    pts = np.asarray(pts, float); t, _ = splprep(pts.T, s=0, k=min(3, len(pts) - 1)); return np.stack(splev(np.linspace(0, 1, n), t), 1)
def weights(o):
    w = np.zeros((len(o.data.vertices), 57)); ix = [BI.get(g.name, -1) for g in o.vertex_groups]
    for v in o.data.vertices:
        for g in v.groups:
            if ix[g.group] >= 0: w[v.index, ix[g.group]] = g.weight
    return w / np.maximum(w.sum(1, keepdims=True), 1e-9)
def subdiv(V, F, w=None, uv=None, lev=2, name='sd', keep_edge=False):
    """Catmull-Clark. F quads/tris. uv per corner list. -> V, F(tri), w, uv(t,3,2)"""
    o = mesh(name, V, F, None, w); 
    if uv is not None: l = o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = lev; m.boundary_smooth = 'PRESERVE_CORNERS' if keep_edge else 'ALL'; m.uv_smooth = 'PRESERVE_BOUNDARIES'; apply_mods(o); r = [verts(o)]
    if uv is not None: f, u = tri_uv(o); r += [f]
    else: f = tris(o); u = None; r += [f]
    r += [weights(o) if w is not None else None, u]; bpy.data.objects.remove(o); return r
