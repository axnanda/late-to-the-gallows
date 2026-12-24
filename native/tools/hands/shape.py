"""First step of the player's hands: the LibHand hand (Marin Saric, CC BY 3.0) laid on our bones.   python3 tools/hands/shape.py SOURCES WORK
SOURCES holds libhand/ (github.com/libhand/libhand) and vitruvian/ (github.com/Upliner/CharMorph-vitruvian, CC0); WORK gets step files. Everything for a right hand, in metres, in the standing pose of our skeleton; the left one is its mirror picture.
What is kept: the hand's own easy bend. Our bones of a straight hand are turned into it by one fixed turn per link (turns), so that skin bends half as far as from a flat hand and does not collapse."""
import sys, struct, numpy as np
from pathlib import Path
H = Path(__file__).resolve().parents[1]; sys.path[:0] = [str(H), str(H / 'hands')]
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def quat(q): x, y, z, w = q; return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
def ogre(path):                                                                       # points, uv, triangles of skin and of the cap, and which bone holds what
    b = Path(path).read_bytes(); o = b.index(b'\n') + 1 + 7; sub = []; W = None; P = U = N = None
    def kids(a, e):
        while a + 6 <= e: i, l = struct.unpack_from('<HI', b, a); yield i, a + 6, a + l; a += l
    while o + 6 <= len(b):
        i, l = struct.unpack_from('<HI', b, o); a, e = o + 6, o + l
        if i == 0x5000:
            n = struct.unpack_from('<I', b, a)[0]; el = {}
            for j, c, d in kids(a + 4, e):
                if j == 0x5100:
                    for _, f, _ in kids(c, d): s, t, m, off, ix = struct.unpack_from('<5H', b, f); el[(s, m, ix)] = (t, off)
                elif j == 0x5200:
                    s, sz = struct.unpack_from('<HH', b, c); d_ = np.frombuffer(b, 'u1', n * sz, c + 10).reshape(n, sz)
                    for (q, m, ix), (t, off) in el.items():
                        if q == s and t < 4:
                            v = np.ascontiguousarray(d_[:, off:off + 4 * (t + 1)]).view('<f4').astype(float)
                            if m == 1: P = v
                            elif m == 4: N = v
                            elif m == 7 and ix == 0: U = v
            W = np.zeros((n, 22))
        elif i == 0x4000: q = b.index(b'\n', a) + 1; n = struct.unpack_from('<I', b, q + 1)[0]; w = b[q + 5]; sub.append(np.frombuffer(b, '<u4' if w else '<u2', n, q + 6).reshape(-1, 3).astype(np.int64))
        elif i == 0x7000: v, h, w = struct.unpack_from('<IHf', b, a); W[v, h] += w
        o += l
    return P, N, U, sub, W
def bones(path):
    b = Path(path).read_bytes(); o = b.index(b'\n') + 1; B = {}; Pa = {}; R = {}
    while o + 6 <= len(b):
        i, l = struct.unpack_from('<HI', b, o); a = o + 6
        if i == 0x2000: e = b.index(b'\n', a); h = struct.unpack_from('<H', b, e + 1)[0]; v = struct.unpack_from('<7f', b, e + 3); B[h] = (b[a:e].decode(), np.array(v[:3]), np.array(v[3:])); o = e + 31; continue
        if i == 0x3000: h, p = struct.unpack_from('<HH', b, a); Pa[h] = p
        o += l
    def at(h):
        if h not in R:
            _, p, q = B[h]; M = quat(q)
            if h in Pa: M0, p0 = at(Pa[h]); R[h] = (M0 @ M, p0 + M0 @ p)
            else: R[h] = (M, p)
        return R[h]
    return {B[h][0]: (h, at(h)[1]) for h in B}
def weld(P, cell): _, first, w = np.unique(np.round(P / cell).astype(np.int64), axis=0, return_index=True, return_inverse=True); return first, w.reshape(-1)
def normals(P, T):
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); n = np.zeros_like(P)
    for i in range(3): np.add.at(n, T[:, i], f)
    return unit(n)
def spread(X, T, turns, k=.6, own=True):                                              # what lies on the skin flows into its neighbours
    from scipy.sparse import coo_matrix, diags; n = len(X); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A.data[:] = 1; d = np.maximum(np.asarray(A.sum(1)).ravel(), 1); A = diags(k / d) @ A; X = X.astype(float)
    for _ in range(turns): X = X * (1 - k) + A @ X
    return X
def between(a, b): c = float(a @ b); v = np.cross(a, b); K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
F, WR, EL = 42, 13, 12                                                                 # first finger bone, wrist, elbow of the right side
def frame(b): d = unit(b[F + 6] - b[WR]); pm = -np.cross(d, unit(b[F + 3] - b[F + 12])); pm = unit(pm - d * (pm @ d)); return np.stack([d, pm, np.cross(d, pm)], 1)
def main(src, work, length=.191):
    import cook_people as c; S = Path(src); old = np.asarray(c.shapes(H.parent / 'data')[0]['rig']['bind']).reshape(-1, 3); P, _, U, (T, cap), W = ogre(S / 'libhand/hand_model/ogre/hand.mesh'); J = bones(S / 'libhand/hand_model/ogre/hand.skeleton'); at = lambda n: J[n][1]
    names = [[f'finger{f}joint{j}' for j in (1, 2, 3)] for f in (5, 4, 3, 2, 1)]; jt = np.array([[at(n) for n in q] for q in names]); wr = at('metacarpals')
    near = lambda f: W[:, J[names[f][2]][0]] > .5; tip = np.array([P[near(f)][np.argmax((P[near(f)] - jt[f, 2]) @ unit(jt[f, 2] - jt[f, 1]))] for f in range(5)])
    m = jt[2]; long = np.linalg.norm(m[0] - wr) + np.linalg.norm(m[1] - m[0]) + np.linalg.norm(m[2] - m[1]) + np.linalg.norm(tip[2] - m[2]); s = length / long
    nb = old.copy(); k = np.zeros((57, 3)); k[WR] = wr; k[F:F + 15] = jt.reshape(-1, 3); A = frame(k); B = frame(old); R = B @ A.T; go = lambda x: old[WR] + (x - wr) @ R.T * s; assert np.linalg.det(R) > .99
    P = go(P); nb[F:F + 15] = go(jt.reshape(-1, 3)); tips = go(tip)
    first, w = weld(P, 1e-6); V = P[first]; t = w[T]; ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); T, t = T[ok], t[ok]; WV = W[first]
    print('scale', round(s * 1000, 1), 'mm; points', len(V), 'triangles', len(t))
    # ---- the open end grows up the forearm, so that there is skin under every sleeve
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); edge = u[n == 1]; d = unit(old[EL] - old[WR]); keep = (V[edge].mean(1) - old[WR]) @ d > .015; edge = edge[keep]; ring = [edge[0, 0], edge[0, 1]]; left = {i: [] for i in np.unique(edge)}; [left[a].append(b) or left[b].append(a) for a, b in edge]
    while True:
        q = [x for x in left[ring[-1]] if x != ring[-2]]
        if not q or q[0] == ring[0] or len(ring) > 4000: break
        ring.append(q[0])
    ring = np.array(ring); c0 = V[ring].mean(0); a0 = (c0 - old[WR]) @ d; line = old[WR] + d * a0; rows = 7; step = .0085; P2, last, tri, uvs, cor = [V], ring, [], [], {}; n = len(V); src_ = {}
    for i in range(1, rows + 1):
        g = i / rows; x = V[ring] - c0; x = x - np.outer(x @ d, d); wide = 1 + .20 * ss(0, 1, g) ; fl = (V[ring] - c0) @ d * (1 - ss(0, .35, g)); y = line + d * (step * i) + (c0 - line) * (1 - ss(0, 1, g)) + x * wide + np.outer(fl, d); P2.append(y); new = n + np.arange(len(ring)); n += len(ring); a, b = last, new; a1, b1 = np.roll(a, -1), np.roll(b, -1); q = np.concatenate([np.stack([a, a1, b1], 1), np.stack([a, b1, b], 1)]); tri.append(q); last = new
        for j, v in enumerate(new): src_[v] = (ring[j], i)
    V2 = np.concatenate(P2); t2 = np.concatenate(tri); f = np.cross(V2[t2[:, 1]] - V2[t2[:, 0]], V2[t2[:, 2]] - V2[t2[:, 0]]); mid = V2[t2].mean(1) - line; out = ((mid - np.outer(mid @ d, d)) * f).sum(1).mean(); t2 = t2 if out > 0 else t2[:, [0, 2, 1]]
    # ---- which bone holds what: the nearest link by its bisecting planes, then softened over the skin
    J2 = nb[F:F + 15].reshape(5, 3, 3); lab = np.zeros(len(V2), int); WV2 = np.concatenate([WV, WV[[src_[i][0] for i in range(len(V), len(V2))]]]); fin = np.stack([WV2[:, [J[q][0] for q in names[f]]].sum(1) for f in range(5)], 1); f_ = fin.argmax(1); has = fin.max(1) > .28
    for f in range(5):
        a, b, c_ = J2[f]; d0, d1, d2 = unit(b - a), unit(c_ - b), unit(tips[f] - c_); m = has & (f_ == f); x = V2 - a; up = (x @ d0) > (-.002 if f else .004); lab[m & up] = 1 + f * 3; lab[m & up & ((V2 - b) @ unit(d0 + d1) > 0)] = 2 + f * 3; lab[m & up & ((V2 - c_) @ unit(d1 + d2) > 0) & ((V2 - b) @ unit(d0 + d1) > 0)] = 3 + f * 3
    X = np.zeros((len(V2), 17)); X[np.arange(len(V2)), lab] = 1; T2 = np.concatenate([t, t2]); far_ = (V2 - old[WR]) @ d; X[:, 16] = 0
    soft = spread(X, T2, 60); wide = spread(X, T2, 150); base = spread((np.isin(lab, [1, 4, 7, 10, 13]) | (lab == 0)).astype(float)[:, None], T2, 10); X = soft * (1 - base) + wide * base
    g = ss(-.022, .020, far_ + 0)[:, None]; X = X * (1 - g); X[:, 16] = g[:, 0]; X /= X.sum(1, keepdims=True)
    q = np.argsort(-X, 1)[:, :4]; w4 = np.take_along_axis(X, q, 1); w4[w4 < .01] = 0; w4 /= w4.sum(1, keepdims=True); X4 = np.zeros_like(X); np.put_along_axis(X4, q, w4, 1)
    # ---- turns: from the straight hand of the tables to this one
    O = old[F:F + 15].reshape(5, 3, 3); turns = np.zeros((5, 3, 3, 3))
    for f in range(5):
        o = [unit(O[f, 1] - O[f, 0]), unit(O[f, 2] - O[f, 1])]; o.append(unit(o[1] + (o[1] - o[0]) * .5)); n_ = [unit(J2[f, 1] - J2[f, 0]), unit(J2[f, 2] - J2[f, 1]), unit(tips[f] - J2[f, 2])]
        for j in range(3): turns[f, j] = between(n_[j], o[j])
    np.savez(Path(work) / 'shape.npz', V=V2, T=T2, X=X4, lab=lab, UT=T, UU=U, UW=w, nskin=len(t), src=np.array([[a, *b] for a, b in src_.items()]), bind=nb, old=old, turns=turns, tips=tips, ringn=len(ring), d=d); print('turn of the first links, degrees', [round(float(np.degrees(np.arccos((np.trace(turns[f, 0]) - 1) / 2)))) for f in range(5)], [round(float(np.degrees(np.arccos((np.trace(turns[f, 1]) - 1) / 2)))) for f in range(5)])
if __name__ == '__main__': main(*sys.argv[1:3])
