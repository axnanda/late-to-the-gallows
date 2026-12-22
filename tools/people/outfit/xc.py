"""A small cloth solver (XPBD, numba): grids of cloth over a body made of points with normals. Fast enough to tailor by trying."""
from lib import *
import numba as nb, time
@nb.njit(cache=True, fastmath=True)
def _solve(X, Xp, W, I, J, L, C, dt, g, sub, damp, cp, cn, cw, mu, thick, T0, pt, pk, air):
    n = len(X); m = len(I); a = C / (dt * dt)
    for s in range(sub):
        for i in range(n):
            if W[i] == 0: 
                Xp[i] = X[i]; continue
            for k in range(3):
                v = (X[i, k] - Xp[i, k]) * damp; Xp[i, k] = X[i, k]; X[i, k] += v + (g * dt * dt if k == 2 else 0.)
        rev = 0
        for q in range(m):
            c = m - 1 - q if rev else q; i, j = I[c], J[c]; w = W[i] + W[j]
            if w == 0: continue
            dx, dy, dz = X[i, 0] - X[j, 0], X[i, 1] - X[j, 1], X[i, 2] - X[j, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; e = -(l - L[c]) / (l * (w + a[c])); wi, wj = W[i] * e, W[j] * e
            X[i, 0] += dx * wi; X[i, 1] += dy * wi; X[i, 2] += dz * wi; X[j, 0] -= dx * wj; X[j, 1] -= dy * wj; X[j, 2] -= dz * wj
        for i in range(n):
            if W[i] == 0: continue
            if pk[i] > 0:
                for k in range(3): X[i, k] += (pt[i, k] - X[i, k]) * pk[i]
            d = 0.
            for k in range(3): d += (X[i, k] - cp[i, k]) * cn[i, k]
            e = thick[i] - d
            if e > 0 and cw[i] > 0:
                for k in range(3): X[i, k] += cn[i, k] * e
                # rubbing: stay where it was, as far as the pressure allows
                t0, t1, t2 = X[i, 0] - Xp[i, 0], X[i, 1] - Xp[i, 1], X[i, 2] - Xp[i, 2]; dn = t0 * cn[i, 0] + t1 * cn[i, 1] + t2 * cn[i, 2]; t0 -= dn * cn[i, 0]; t1 -= dn * cn[i, 1]; t2 -= dn * cn[i, 2]; tl = np.sqrt(t0 * t0 + t1 * t1 + t2 * t2) + 1e-12; f = min(1., mu * e / tl); X[i, 0] -= t0 * f; X[i, 1] -= t1 * f; X[i, 2] -= t2 * f
@nb.njit(cache=True, fastmath=True)
def _push(X, W, P, r, k):
    for q in range(len(P)):
        i, j = P[q, 0], P[q, 1]; w = W[i] + W[j]
        if w == 0: continue
        dx, dy, dz = X[i, 0] - X[j, 0], X[i, 1] - X[j, 1], X[i, 2] - X[j, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
        if l >= r: continue
        e = (r - l) / l / w * k; wi, wj = W[i] * e, W[j] * e; X[i, 0] += dx * wi; X[i, 1] += dy * wi; X[i, 2] += dz * wi; X[j, 0] -= dx * wj; X[j, 1] -= dy * wj; X[j, 2] -= dz * wj
class Cloth:
    """F quads (or tris, repeated index allowed); rest: the pattern (shape the threads want to keep). stretch, shear N/m, bend N m (shirt 1e-5, canvas 6e-5, coat 3e-4), mass kg/m2"""
    def __init__(s, rest, F, stretch=6000., shear=150., bend=3e-5, mass=.16):
        F = [list(dict.fromkeys(int(i) for i in f)) for f in F]; s.F = F; n = len(rest); E = {}; D = []; opp = {}
        for f in F:
            m = len(f)
            for a in range(m): i, j = f[a], f[(a + 1) % m]; E[(min(i, j), max(i, j))] = 1; m == 4 and opp.setdefault((min(i, j), max(i, j)), []).append((f[(a + 3) % 4], f[(a + 2) % 4]) if i < j else (f[(a + 2) % 4], f[(a + 3) % 4]))
            if m == 4: D += [(f[0], f[2]), (f[1], f[3])]
        B = {}
        for (i, j), o in opp.items():
            if len(o) == 2: 
                for k in (0, 1): B[(min(o[0][k], o[1][k]), max(o[0][k], o[1][k]))] = 1
        E, D, B = np.array(list(E)), np.array(D).reshape(-1, 2), np.array(list(B)).reshape(-1, 2); rng = np.random.default_rng(1); s.E = E; dl = lambda q: np.linalg.norm(rest[q[:, 0]] - rest[q[:, 1]], axis=1); area = np.zeros(n)
        for f in F: P = rest[f]; a = np.linalg.norm(sum(np.cross(P[k] - P[0], P[k + 1] - P[0]) for k in range(1, len(f) - 1))) / 2; area[f] += a / len(f)
        s.W = 1 / np.maximum(area * mass, 1e-7); nz = lambda c, q: np.broadcast_to(c, n)[q].mean(1); I = np.concatenate([E, D, B]); L = np.concatenate([dl(E), dl(D), dl(B)]); C = np.concatenate([1 / nz(stretch, E), 1 / nz(shear, D), dl(B) ** 2 / nz(bend, B)]); o = np.concatenate([rng.permutation(len(I))]); s.I, s.J, s.L, s.C = I[o, 0].astype(np.int64), I[o, 1].astype(np.int64), L[o], C[o]; s.kind = np.concatenate([np.zeros(len(E)), np.ones(len(D)), np.full(len(B), 2)])[o]; s.nb = sp.csr_matrix((np.ones(len(I) * 2), (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 0]])), shape=(n, n)); s.edge = dl(E).mean()
    def run(s, X, body, steps=400, sub=10, dt=1 / 600, pin=None, pull=None, target=None, thick=.003, mu=.4, g=-9.81, damp=.985, selfr=.0, log=''):
        """body: (points, normals). pin: 0..1 (1 = nailed). pull: 0..1 per vertex, soft pull to target each substep"""
        t = time.time(); X = np.ascontiguousarray(X, float).copy(); Xp = X.copy(); W = s.W.copy(); n = len(X); 
        if pin is not None: W = W * (1 - np.clip(pin, 0, 1)) ; W[np.asarray(pin) > .98] = 0
        tr = cKDTree(body[0]); pt = X.copy() if target is None else np.asarray(target, float); pk = np.zeros(n) if pull is None else np.asarray(pull, float); th = np.broadcast_to(np.asarray(thick, float), n).copy(); P = np.zeros((0, 2), np.int64)
        for k in range(steps):
            d, j = tr.query(X, 4, workers=4); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True); cp = (body[0][j] * w[..., None]).sum(1); cn = (body[1][j] * w[..., None]).sum(1); cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-12; jn = j[:, 0]; e0 = X - body[0][jn]; ins = (e0 * body[1][jn]).sum(1) < 0; ag = (body[1][j] * body[1][jn][:, None]).sum(-1); w = w * (ag > .3); w /= w.sum(1, keepdims=True); cp = (body[0][j] * w[..., None]).sum(1); cn = (body[1][j] * w[..., None]).sum(1); cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-12; cw = ((d[:, 0] < .025) | (ins & (d[:, 0] < .06))).astype(float); _solve(X, Xp, W, s.I, s.J, s.L, s.C, dt, g, sub, damp, cp, cn, cw, mu, th, 0., pt, pk, 0.)
            if selfr and k % 3 == 0:
                P = cKDTree(X).query_pairs(selfr, output_type='ndarray'); 
                if len(P): P = P[np.asarray(s.nb[P[:, 0], P[:, 1]]).ravel() == 0]
            if selfr and len(P): _push(X, W, P.astype(np.int64), selfr, .5)
        v_ = np.linalg.norm(X - Xp, axis=1) / dt * 1000; s.speed = v_; print(log, 'cloth', n, 'verts', steps * sub, 'substeps', round(time.time() - t, 1), 's  moving', np.percentile(v_, (10, 50, 90, 99)).round(1), 'mm/s', flush=True); return X
