# nets.py [ids]: the shape of every head: a bald skull under all of them, one round of curved subdivision, picture places in the stretched layout -> net/<id>.npz
import sys; sys.path.insert(0, sys.path[0]); from common import *; import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix
os.makedirs(H + '/net', exist_ok=True); C0 = np.array([0, .012, 1.700])
def norm(V, F):
    n = np.zeros_like(V); a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; fn = np.cross(b - a, c - a); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    for k, (p, q, r) in enumerate(((a, b, c), (b, c, a), (c, a, b))): u, w = q - p, r - p; g = np.arccos(np.clip((u * w).sum(1) / np.maximum(np.linalg.norm(u, axis=1) * np.linalg.norm(w, axis=1), 1e-12), -1, 1)); np.add.at(n, F[:, k], fn * g[:, None])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def parts(name):
    B = load(name); hm = [i for i, m in enumerate(B['mats']) if 'head' in m][0]; k = np.where(B['m'] == hm)[0]; F = B['f'][k]; l = comps(F, len(B['v'])); n = {c: (l == c).sum() for c in np.unique(l)}; big = max(n, key=n.get); eyes = [c for c in n if n[c] == 126]; assert len(eyes) == 2, (name, n)
    ev = np.concatenate([B['v'][F[l == c]].reshape(-1, 3) for c in eyes]); op = [i for i, m in enumerate(B['mats']) if 'opacity' in m]; o = np.where(B['m'] == op[0])[0] if op else np.zeros(0, int)
    return B, k[l == big], np.concatenate([k[l == c] for c in eyes]), o, np.r_[0, (ev[:, 1].min() + ev[:, 1].max()) / 2, (ev[:, 2].min() + ev[:, 2].max()) / 2]
B0, s0, e0, _, EYE = parts('Business_Male_04')
def smp(im, uv): q = uv * S - .5; return cv2.remap(im, q[..., 0].astype(np.float32).reshape(-1, 1), q[..., 1].astype(np.float32).reshape(-1, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(uv.shape[:-1])
def tidyskin(B, k):  # the mouth's inside goes to the strip below
    uv = B['uv'][k]; inner = (uv[..., 0].max(1) < .245) & (uv[..., 1].min(1) > .55); return inner
bald = BVHTree.FromPolygons([tuple(x) for x in B0['v']], [tuple(int(i) for i in f) for f in B0['f'][s0][~tidyskin(B0, s0)]])
def onto(P):
    o = np.zeros(len(P))
    for i, p in enumerate(P):
        d = p - C0; l = np.linalg.norm(d); d = d / l; h = bald.ray_cast(Vector(C0 + d * .05), Vector(d), .3); o[i] = l if h[0] is None else np.linalg.norm(np.array(h[0]) - C0)
    return o
def skull(k, V, F, uv):
    """what carried hair or a hat becomes the bald man's skull, bent so that it meets this man's face without a step"""
    m = np.asarray(Image.open(f'{H}/tx/{k}_hairmask.png')).astype(np.float32) / 255; w = np.zeros(len(V)); np.maximum.at(w, F.ravel(), smp(m, warp(uv)).ravel()); r = np.linalg.norm(V - C0, axis=1); ear = (np.abs(V[:, 0]) > .074) & (V[:, 1] > -.045) & (V[:, 1] < .05) & (V[:, 2] < 1.735); up = V[:, 2] > 1.60
    hv = np.unique(F); inc = np.zeros(len(V), bool); inc[hv] = ((w[hv] > .5) | (V[hv, 1] < -.050)) & ~ear[hv] & up[hv];  # and the whole back of the head: some have their hair modelled there
    ci = np.where(inc)[0]; e = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2).tocsr(); A = ((A + A.T) > 0).astype(float); rim = np.array([i for i in hv if not inc[i] and up[i] and A[i, ci].sum() > 0 and not ear[i]])
    dl = r[rim] - onto(V[rim]); good = np.abs(dl) < .010; far = rim[~good]; rim, dl = rim[good], dl[good]; V = V.copy(); reach = .055  # a ray that runs along the neck says nothing
    def seat(P): d = cKDTree(V[rim]); dd, ii = d.query(P, k=min(12, len(rim))); g = np.exp(-dd / .014) + 1e-12; de = (g * dl[ii]).sum(1) / g.sum(1) * np.exp(-(dd[:, 0] / reach) ** 2) + np.median(dl) * .5 * (1 - np.exp(-(dd[:, 0] / reach) ** 2)); u = P - C0; return C0 + u / np.linalg.norm(u, axis=1, keepdims=True) * (onto(P) + de)[:, None]
    V[ci] = seat(V[ci]); deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    for _ in range(6): L = (A @ V) / deg[:, None]; V[ci] = V[ci] * .6 + L[ci] * .4; V[ci] = seat(V[ci]) * .7 + V[ci] * .3
    if len(far):  # where the rim said nothing: lay it smoothly between
        dd = cKDTree(V[far]).query(V[ci])[0]; near = ci[dd < .035]; k = np.exp(-(dd[dd < .035] / .02) ** 2)[:, None]
        for _ in range(40): V[near] += ((A[near] @ V) / deg[near][:, None] - V[near]) * .6 * k
    print('  skull', len(ci), 'rim', len(rim), 'step mm', np.percentile(dl * 1e3, (5, 50, 95)).round(1), 'crown', V[hv][:, 2].max().round(3)); return V
def divide(P, N, W, UV, F, FU):
    """one round of curved subdivision. P, N, W by point, UV by picture point; F, FU: corners into both"""
    def mids(F, n): e = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; q = np.sort(e, 1); u, i = np.unique(q[:, 0].astype(np.int64) * n + q[:, 1], return_inverse=True); return np.stack([u // n, u % n], 1), i.ravel().reshape(3, -1).T
    e, m = mids(F, len(P)); a, b = P[e[:, 0]], P[e[:, 1]]; na, nb = N[e[:, 0]], N[e[:, 1]]; d = b - a; mid = (a + b) / 2 - (((d * na).sum(1)[:, None] * na) - ((d * nb).sum(1)[:, None] * nb)) / 8
    eu, mu = mids(FU, len(UV)); P2 = np.r_[P, mid]; W2 = np.r_[W, (W[e[:, 0]] + W[e[:, 1]]) / 2]; U2 = np.r_[UV, (UV[eu[:, 0]] + UV[eu[:, 1]]) / 2]
    sp = lambda F, M, n: np.concatenate([np.stack([F[:, 0], M[:, 0] + n, M[:, 2] + n], 1), np.stack([M[:, 0] + n, F[:, 1], M[:, 1] + n], 1), np.stack([M[:, 2] + n, M[:, 1] + n, F[:, 2]], 1), np.stack([M[:, 0] + n, M[:, 1] + n, M[:, 2] + n], 1)]); return P2, W2, U2, sp(F, m, len(P)), sp(FU, mu, len(UV))
def one(k):
    B, sk, ey, op, eye = parts(WHO[k][0]); mv = EYE - eye if WHO[k][2] else np.zeros(3); V = B['v'] + mv; F = B['f'][sk]; uv = B['uv'][sk]; print(k, 'moved', mv.round(4)); inner = tidyskin(B, sk)
    if k != 'cole': V = skull(k, V, F, uv)
    ce = V[F].mean(1); back = (ce[:, 1] < -.01) & (ce[:, 2] > 1.50); bad = back & (inner | (uv[..., 1].min(1) > .68)); inner = inner & ~back; wuv = warp(uv)
    if bad.any():  # a knot or a plait had its own corner of the picture: the place on the bald man's head instead
        ok = ~tidyskin(B0, s0); cp, cu = B0['v'][B0['f'][s0][ok]].reshape(-1, 3), warp(B0['uv'][s0][ok]).reshape(-1, 2); di = lambda P: (P - C0) / np.linalg.norm(P - C0, axis=1, keepdims=True)
        for s_ in (-1, 1):
            on = np.sign(np.median(cp[(cu[:, 0] < .3), 0])); half = (cu[:, 0] < .5) if s_ == on else (cu[:, 0] >= .5); t = bad & (np.where(ce[:, 0] >= 0, 1, -1) == s_)
            if t.any(): d, i = cKDTree(di(cp[half])).query(di(V[F[t]].reshape(-1, 3)), k=4); g = 1 / (d + 1e-4) ** 2; wuv[t] = ((cu[half][i] * g[..., None]).sum(1) / g.sum(1)[:, None]).reshape(-1, 3, 2)
        print('  new places', int(bad.sum()))
    q = uv.reshape(-1, 3, 2)[inner]; lo, hi = np.array([0, .58]), np.array([.24, 1.]); wuv[inner] = (q - lo) / (hi - lo) * [.12, .12] + [.13, .878]
    keep = ~((V[F][..., 2].max(1) < 1.462)); F, wuv, inner = F[keep], wuv[keep], inner[keep]
    # points and picture points
    pu, fi = np.unique(F, return_inverse=True); fi = fi.reshape(-1, 3); P = V[pu]; Wt = B['w'][pu]; key = np.round(wuv.reshape(-1, 2) * 1e5).astype(np.int64); _, ui, fu = np.unique(key[:, 0] * 10 ** 6 + key[:, 1], return_index=True, return_inverse=True); fu = fu.reshape(-1, 3); U = wuv.reshape(-1, 2)[ui]; N = norm(P, fi)
    P2, W2, U2, F2, FU2 = divide(P, N, Wt, U, fi, fu); N2 = norm(P2, F2); inn2 = np.tile(inner, 4)
    # how thin the flesh is: a ray inwards. Ears and the wings of the nose let the light through.
    sk2 = F2[~inn2]; bv = BVHTree.FromPolygons([tuple(x) for x in P2], [tuple(int(i) for i in f) for f in sk2]); th = np.full(len(P2), .05)
    for i in np.unique(sk2):
        if P2[i, 2] < 1.585: continue
        h = bv.ray_cast(Vector(P2[i] - N2[i] * .0008), Vector(-N2[i]), .05); th[i] = h[3] if h[0] is not None else .05
    th = np.minimum(th, .05); thin = np.clip(1 - th / .012, 0, 1); 
    for _ in range(2): s_ = np.zeros(len(P2)); c_ = np.zeros(len(P2)); [(np.add.at(s_, F2[:, a], thin[F2[:, b]]), np.add.at(c_, F2[:, a], 1)) for a in range(3) for b in range(3) if a != b]; thin = thin * .5 + s_ / np.maximum(c_, 1) * .5
    # one corner table: (point, picture point)
    def table(F, FU, part, P, N, W, U, T): c = F.ravel().astype(np.int64) * (len(U) + 1) + FU.ravel(); u, i, inv = np.unique(c, return_index=True, return_inverse=True); return P[F.ravel()[i]], N[F.ravel()[i]], W[F.ravel()[i]], U[FU.ravel()[i]], T[F.ravel()[i]], part.repeat(3)[i], inv.ravel().reshape(-1, 3)
    hi_ = table(F2, FU2, inn2, P2, N2, W2, U2, thin); base = 4 * np.arange(0)  # coarse mesh uses the first points of the fine one
    c = F2.ravel().astype(np.int64) * (len(U2) + 1) + FU2.ravel(); u = np.unique(c); lo_f = np.searchsorted(u, fi.ravel().astype(np.int64) * (len(U2) + 1) + fu.ravel()).reshape(-1, 3)
    # eyes: own picture places, flat onto the front: the iris (12 mm) fills 60 % of the patch
    E = B['f'][ey]; eu, ef = np.unique(E, return_inverse=True); ef = ef.reshape(-1, 3); EP = V[eu] if k == 'cole' or not WHO[k][2] else B['v'][eu] + mv; EN = norm(EP, ef); euv = np.zeros((len(eu), 2)); lids = []
    for s_ in (-1, 1): i = np.where(EP[:, 0] * s_ > 0)[0]; top = EP[i][:, 1] > EP[i][:, 1].max() - .0012; c = np.r_[(EP[i][:, 0].min() + EP[i][:, 0].max()) / 2, (EP[i][:, 2].min() + EP[i][:, 2].max()) / 2]; d = EP[i][:, [0, 2]] - c; r = np.linalg.norm(d, axis=1); rr = np.where(r < .006, r / .006 * .30, np.minimum(.30 + (r - .006) / .013 * .19, .49)); d = d / np.maximum(r, 1e-9)[:, None] * rr[:, None]; euv[i] = np.stack([.5 + d[:, 0], .5 - d[:, 1]], 1) * .12 + [.004, .878]; lids.append(c)
    # skull map: distance of the bald skin from C0 by direction (24 round, 12 up), for hats and hair
    np.savez_compressed(f'{H}/net/{k}.npz', v=hi_[0], n=hi_[1], w=hi_[2], uv=hi_[3], thin=hi_[4], inner=hi_[5], f=hi_[6], f1=lo_f, ev=EP, en=EN, ew=B['w'][eu], euv=euv, ef=ef, eyes=np.array(lids), mv=mv, opv=B['v'][B['f'][op]] + mv, opuv=B['uv'][op], opw=B['w'][B['f'][op]]); print('  points', len(hi_[0]), 'faces', len(F2), 'eyes', np.round(lids, 4).tolist(), 'thin', round(float((hi_[4] > .4).mean()), 3), flush=True)
if __name__ == '__main__':
    for k in (sys.argv[1:] or WHO): one(k)
