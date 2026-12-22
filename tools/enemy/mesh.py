# Small mesh builder in game space (x right, y up, front is -z) that hands finished meshes to Blender.
import numpy as np, math
rng = np.random.default_rng(11)
SC = {'barn': 1.0, 'clap': 1.1, 'iron': 1.5, 'shingle': 2.6, 'field': 1.7, 'granite': .9, 'timber': .8, 'hay': 1.1, 'paint': 1.6, 'steel': 1.2, 'mud': 2}   # metres covered by one texture tile
def rotY(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rotX(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rotZ(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def nrm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
class Mesh:
    def __init__(s): s.m = {}; s.M = np.eye(3); s.t = np.zeros(3)
    def at(s, t=(0, 0, 0), R=None): s.t = np.array(t, float); s.M = np.eye(3) if R is None else R; return s
    def raw(s, mat, P, N, UV, C, F):
        P = np.asarray(P, float) @ s.M.T + s.t; N = np.asarray(N, float) @ s.M.T; d = s.m.setdefault(mat, [[], [], [], [], [], 0]); n = len(P); C = np.broadcast_to(np.asarray(C, float), (n, 3)) if np.ndim(C) == 1 else np.asarray(C, float)
        d[0].append(P); d[1].append(N); d[2].append(np.asarray(UV, float)); d[3].append(C); d[4].append(np.asarray(F, int) + d[5]); d[5] += n
    # Parametric patch: f(u,v)->points for arrays u,v in 0..1. flip turns the normals.
    def patch(s, mat, f, nu, nv, uv, col=(1, 1, 1), flip=False, sharp=True):
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); u, v = u.ravel(), v.ravel(); P = np.stack(np.broadcast_arrays(*f(u, v)), -1).astype(float); e = 1e-3
        du = np.stack(np.broadcast_arrays(*f(np.minimum(u + e, 1), v)), -1) - np.stack(np.broadcast_arrays(*f(np.maximum(u - e, 0), v)), -1); dv = np.stack(np.broadcast_arrays(*f(u, np.minimum(v + e, 1))), -1) - np.stack(np.broadcast_arrays(*f(u, np.maximum(v - e, 0))), -1); N = nrm(np.cross(du, dv)); i = np.arange(nu); F = []
        for j in range(nv): a = j * (nu + 1) + i; F.append(np.stack([a, a + 1, a + nu + 2, a + nu + 1], -1))
        F = np.concatenate(F); 
        if flip: F = F[:, ::-1]; N = -N
        c = col(P) if callable(col) else col; s.raw(mat, P, N, np.stack(uv(u, v), -1), c, F)
    # Box with chamfered edges. size full lengths, grain: axis along which the wood runs. seg: cuts along the grain.
    def box(s, mat, c, size, R=None, bev=.004, tint=1., grain=None, seg=1, sc=None, off=None, faces='xXyYzZ', jag=0.):
        c, z = np.asarray(c, float), np.asarray(size, float) / 2; R = np.eye(3) if R is None else R; g = int(np.argmax(z)) if grain is None else grain; k = 1 / (sc or SC.get(mat, 1)); o = rng.random(2) * 7 if off is None else off; bev = min(bev, z.min() * .6); tint = np.ones(3) * tint
        for ax in range(3):
            for sg, ch in ((-1, 'xyz'[ax]), (1, 'XYZ'[ax])):
                if ch not in faces: continue
                a, b = [i for i in range(3) if i != ax]
                if a == g: a, b = b, a                                       # v runs along the grain
                n = np.zeros(3); n[ax] = sg; q = np.linspace(-1, 1, (seg if b == g else 1) + 1); P, U = [], []
                for w in q:
                    for h in (-1, 1): p = np.zeros(3); p[ax] = sg * z[ax]; p[a] = h * (z[a] - bev); p[b] = w * (z[b] - bev); P.append(p); U.append((p[a] * k + o[0], p[b] * k + o[1]))
                if mat == 'clap': row = int(o[0] * 97) % 5; U = [(p[b] * k + o[1], 1 - (row + .5 - .4 * p[a] / z[a]) / 4.85) for p in P]          # one painted board per face
                P = np.array(P); F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(q) - 1)]; e = np.cross(P[1] - P[0], P[2] - P[0])
                if e[ax] * sg < 0: F = [f[::-1] for f in F]
                s.raw(mat, P @ R.T + c, np.tile(n, (len(P), 1)) @ R.T, U, tint, F)
        if bev > 0:
            E = []; N = []; U = []; F = []
            for g2 in range(3):
                a, b = [i for i in range(3) if i != g2]
                for sa in (-1, 1):
                    for sb in (-1, 1):
                        i0 = len(E)
                        for w in (-1, 1):
                            for t in (0, 1):
                                p = np.zeros(3); n = np.zeros(3); p[g2] = w * (z[g2] - bev)
                                if t == 0: p[a] = sa * z[a]; p[b] = sb * (z[b] - bev); n[a] = sa
                                else: p[a] = sa * (z[a] - bev); p[b] = sb * z[b]; n[b] = sb
                                E.append(p); N.append(n); U.append((o[0] + (p[a] + p[b]) * k, o[1] + p[g2] * k))
                        f = (i0, i0 + 1, i0 + 3, i0 + 2); e = np.cross(E[i0 + 1] - E[i0], E[i0 + 2] - E[i0]); F.append(f if e[a] * sa + e[b] * sb > 0 else f[::-1])
            if mat == 'clap': U = [(q[1], 1 - (int(o[0] * 97) % 5 + .5) / 4.85) for q in U]
            s.raw(mat, np.array(E) @ R.T + c, np.array(N) @ R.T, U, tint * 1.12, F)
    # Pipe through points.
    def tube(s, mat, pts, r, n=8, tint=1., caps=True, sc=None):
        p = np.asarray(pts, float); k = 1 / (sc or SC.get(mat, 1)); r = np.broadcast_to(r, len(p)); T = nrm(np.gradient(p, axis=0)); up = np.array([0, 1, 0.]) if abs(T[0][1]) < .9 else np.array([1., 0, 0]); P, N, U, F = [], [], [], []; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; a = np.linspace(0, 2 * np.pi, n + 1)
        x = nrm(np.cross(T[0], up))
        for i in range(len(p)): x = nrm(x - T[i] * (x @ T[i])); y = np.cross(T[i], x); d = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y; P.append(p[i] + d * r[i]); N.append(d); U.append(np.stack([a / (2 * np.pi) * max(1, round(2 * np.pi * r.max() * k)), np.full(n + 1, L[i] * k)], -1))
        for i in range(len(p) - 1):
            b = i * (n + 1) + np.arange(n); F.append(np.stack([b, b + n + 1, b + n + 2, b + 1], -1)[:, ::-1])
        s.raw(mat, np.concatenate(P), np.concatenate(N), np.concatenate(U), np.ones(3) * tint, np.concatenate(F)[:, ::-1])
        if caps:
            for i, sg in ((0, -1), (len(p) - 1, 1)): q = P[i][:-1]; s.raw(mat, np.vstack([p[i], q]), np.tile(T[i] * sg, (n + 1, 1)), np.vstack([[.5, .5], .5 + np.stack([np.cos(a[:-1]), np.sin(a[:-1])], -1) * r[i] * k]), np.ones(3) * tint, [(0, 1 + (j + (sg < 0)) % n, 1 + (j + (sg > 0)) % n) for j in range(n)])
    # Turned shape: profile [(radius, height)] around +y at c.
    def lathe(s, mat, c, prof, n=20, tint=1., R=None, smooth=False, sc=None):
        R = np.eye(3) if R is None else R; k = 1 / (sc or SC.get(mat, 1)); a = np.linspace(0, 2 * np.pi, n + 1); L = 0
        for (r0, y0), (r1, y1) in zip(prof[:-1], prof[1:]):
            l = math.hypot(r1 - r0, y1 - y0)
            if l < 1e-6: continue
            nn = np.array([(y1 - y0) / l, -(r1 - r0) / l]); P = np.vstack([np.stack([np.cos(a) * r, np.full(n + 1, y), np.sin(a) * r], -1) for r, y in ((r0, y0), (r1, y1))]); N = np.tile(np.stack([np.cos(a) * nn[0], np.full(n + 1, nn[1]), np.sin(a) * nn[0]], -1), (2, 1)); w = max(1, round(2 * np.pi * max(r0, r1) * k)); U = np.vstack([np.stack([a / (2 * np.pi) * w, np.full(n + 1, q * k)], -1) for q in (L, L + l)]); i = np.arange(n); F = np.stack([i, i + n + 1, i + n + 2, i + 1], -1); s.raw(mat, P @ R.T + np.asarray(c, float), N @ R.T, U, np.ones(3) * tint, F); L += l
    def count(s): return sum(sum((len(f[0]) - 2) * len(f) for f in d[4]) for d in s.m.values())
