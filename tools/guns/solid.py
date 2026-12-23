# Moulded and grown shapes: a body is a function that says how far a place is from its skin (minus = inside); round joins come by themselves.
# The skin is taken out of a grid, set onto the true surface, thinned where it is flat, and laid out in a picture of its own, so found.py can paint it like a found model.
import os, subprocess, struct, tempfile
from pathlib import Path
from found import *
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ball(p, c, r): return np.linalg.norm(p - np.array(c), axis=-1) - r
def limb(p, pts, rs, k=.004, squash=(1, 1)):
    'a run of cones through points, smooth where they meet; squash = how wide it is across x and across the rest'
    d = None; q = p / np.array([squash[0], 1, squash[1]]); P = [np.array(v, float) / np.array([squash[0], 1, squash[1]]) for v in pts]
    for a, b, r0, r1 in zip(P[:-1], P[1:], rs[:-1], rs[1:]): ab = b - a; t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1); e = np.linalg.norm(q - a - t[..., None] * ab, axis=-1) - (r0 + (r1 - r0) * t); d = e if d is None else smin(d, e, k)
    return d
def brick(p, c, size, r=.003, turn=None):
    'a block with round edges'
    q = p - np.array(c); q = q if turn is None else q @ np.asarray(turn); a = np.abs(q) - (np.array(size) / 2 - r); return np.linalg.norm(np.maximum(a, 0), axis=-1) + np.minimum(a.max(-1), 0) - r
def plate(p, out, x0, x1, r=.003, ch=0.):
    'an outline in the side view (z, y), as thick as x0..x1, edges round by r'
    O = np.array(out, float); z, y = p[..., 2], p[..., 1]; d = np.full(z.shape, 9.); s = np.ones(z.shape)
    for i in range(len(O)):
        a, b = O[i], O[i - 1]; e = b - a; wz, wy = z - a[0], y - a[1]; t = np.clip((wz * e[0] + wy * e[1]) / (e @ e), 0, 1); d = np.minimum(d, (wz - e[0] * t) ** 2 + (wy - e[1] * t) ** 2); c = np.stack([y >= a[1], y < b[1], e[0] * wy > e[1] * wz]); s = np.where(c.all(0) | (~c).all(0), -s, s)
    d2 = s * np.sqrt(d) + r; dx = np.maximum(x0 - p[..., 0], p[..., 0] - x1) + r; return np.sqrt(np.maximum(d2, 0) ** 2 + np.maximum(dx, 0) ** 2) + np.minimum(np.maximum(d2, dx), 0) - r
def skin(f, lo, hi, step=.002):
    'the surface of f in the box lo..hi: vertices, triangles, normals'
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / step).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]; V = np.empty(tuple(n), np.float32)
    for i in range(0, n[0], 24): X, Y, Z = np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'); V[i:i + 24] = f(np.stack([X, Y, Z], -1))
    s = V < 0; c = np.zeros(tuple(n - 1), np.int16); at = np.zeros(tuple(n - 1) + (3,)); m = np.zeros(tuple(n - 1))
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1): c += s[a:n[0] - 1 + a, b:n[1] - 1 + b, d:n[2] - 1 + d]
    cell = (c > 0) & (c < 8); ids = np.full(cell.shape, -1); w = np.argwhere(cell); ids[cell] = np.arange(len(w)); acc = np.zeros((len(w), 3)); cnt = np.zeros(len(w)); F = []
    for a in range(3):
        o = [i for i in range(3) if i != a]; sl0 = [slice(None)] * 3; sl1 = [slice(None)] * 3; sl0[a] = slice(0, -1); sl1[a] = slice(1, None); v0, v1 = V[tuple(sl0)], V[tuple(sl1)]; e = np.argwhere((v0 < 0) != (v1 < 0)); t0, t1 = v0[tuple(e.T)], v1[tuple(e.T)]; pt = e.astype(float); pt[:, a] += t0 / (t0 - t1); q = []
        ok = np.ones(len(e), bool)
        for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
            g = e.copy(); g[:, o[0]] -= du; g[:, o[1]] -= dv; good = (g >= 0).all(1) & (g < np.array(cell.shape)).all(1); ok &= good; g[~good] = 0; i = ids[tuple(g.T)]; q.append(i); j = good & (i >= 0); np.add.at(acc, i[j], pt[j]); np.add.at(cnt, i[j], 1)
        q = np.stack(q, 1)[ok]; F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    P = lo + acc / cnt[:, None] * step; F = np.concatenate(F); gr = lambda p: np.stack([f(p + d) - f(p - d) for d in np.eye(3) * step * .15], -1) / (step * .3)
    for _ in range(3): g = gr(P); d = f(P); P = P - (np.clip(d, -step, step) / np.maximum((g * g).sum(-1), .2))[:, None] * g * .9
    N = gr(P); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); back = (fn * N[F].mean(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; return P, F, N
def thin(P, F, N, tris, err=.00025):
    d = tempfile.mkdtemp(dir=os.environ['NH'] + '/gp'); open(d + '/a', 'wb').write(struct.pack('<II', len(P), len(F)) + P.astype('<f4').tobytes() + N.astype('<f4').tobytes() + F.astype('<u4').tobytes()); print(subprocess.run(['node', str(Path(__file__).parent / 'slim.mjs'), d + '/a', d + '/b', str(tris), str(err)], capture_output=True, text=True, env={**os.environ, 'NODE_PATH': os.environ['NH'] + '/npm/node_modules'}, cwd=os.environ['NH'] + '/npm').stdout.strip()); F2 = np.fromfile(d + '/b', '<u4').reshape(-1, 3).astype(int); [os.remove(d + '/' + q) for q in 'ab']; os.rmdir(d); return F2
def solid(f, lo, hi, step=.002, tris=9000, tex=1024, name='solid', err=.00025, pad=3):
    'body f as a Soup with a picture of its own; the picture starts grey and is painted by the caller'
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    P, F, N = skin(f, lo, hi, step); F = thin(P, F, N, tris, err) if tris < len(F) else F; T, Q = P[F], N[F]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ar = np.linalg.norm(n, axis=1); T, Q, F, n = T[ar > 1e-13], Q[ar > 1e-13], F[ar > 1e-13], n[ar > 1e-13]; m = Q.sum(1); A = np.concatenate([m, -m], 1).argmax(1); E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); K = E[:, 0] * len(P) + E[:, 1]; o = np.argsort(K, kind='stable'); same = K[o][1:] == K[o][:-1]; fi = np.tile(np.arange(len(F)), 3)[o]; a, b = fi[:-1][same], fi[1:][same]
    for _ in range(6):
        k = A[a] == A[b]; _, c = connected_components(coo_matrix((np.ones(k.sum()), (a[k], b[k])), shape=(len(F),) * 2), directed=False); size = np.bincount(c); small = size[c] < max(12, len(F) // 400)
        if not small.any(): break
        for x, y in ((a, b), (b, a)): z = small[x] & (size[c[y]] > size[c[x]]) & ((m[x] * np.concatenate([np.eye(3), -np.eye(3)])[A[y]]).sum(1) > 0); A[x[z]] = A[y[z]]
    k = A[a] == A[b]; nc, c = connected_components(coo_matrix((np.ones(k.sum()), (a[k], b[k])), shape=(len(F),) * 2), directed=False); uv = np.zeros((len(F), 3, 2)); R = []
    for i in range(nc): s = c == i; x = A[np.flatnonzero(s)[0]] % 3; o2 = [2, 1] if x == 0 else [0, 2] if x == 1 else [0, 1]; q = T[s][..., o2]; q0 = q.reshape(-1, 2).min(0); wh = q.reshape(-1, 2).max(0) - q0; tr = wh[1] > wh[0]; q = q - q0; q = q[..., ::-1] if tr else q; uv[s] = q; R.append((wh[::-1] if tr else wh, s))
    order = sorted(range(nc), key=lambda i: -R[i][0][1])
    def pack(sc):
        x = y = pad; row = 0; at = {}
        for i in order:
            w, h = R[i][0] * sc + pad * 2
            if x + w > tex: x = pad; y += row; row = 0
            if x + w > tex or y + h > tex: return None
            at[i] = (x + pad, y + pad); x += w; row = max(row, h)
        return at
    l, h = 10., 60000.
    for _ in range(34): mid_ = (l + h) / 2; l, h = (mid_, h) if pack(mid_) else (l, mid_)
    at = pack(l)
    for i in range(nc): uv[R[i][1]] = (uv[R[i][1]] * l + np.array(at[i])) / tex
    TEX.append(Tex(tex, name=name)); ti = len(TEX) - 1; S = Soup(T, Q, uv, np.full(len(T), ti), np.zeros(len(T), int), [name]); say(name, len(T), 'triangles', nc, 'pieces', f'{l / 1000:.1f} texels per mm'); return S, ti
def bumps(t, h, S=None):
    'a height picture (metres) pressed into the surface: finite differences along the surface, whatever the layout'
    gx = np.zeros_like(h); gy = np.zeros_like(h); gx[:, 1:-1] = (h[:, 2:] - h[:, :-2]) / 2; gy[1:-1] = (h[2:] - h[:-2]) / 2; m = t.tri >= 0; e = np.ones_like(m); e[:, 1:-1] &= m[:, 2:] & m[:, :-2]; e[1:-1] &= m[2:] & m[:-2]; p = np.where(m[..., None], t.pos, 0); step = np.linalg.norm(np.roll(p, -1, 1) - p, axis=2); step = np.median(step[m & np.roll(m, -1, 1)]); t.nrm[..., 0] += np.where(e, -gx / step, 0); t.nrm[..., 1] += np.where(e, gy / step, 0) * SIGN * -1
