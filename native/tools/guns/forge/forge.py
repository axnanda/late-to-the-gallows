"""The smithy: guns and tools from scratch, by numbers. Bodies come from outlines, turned profiles and sweeps with round edges; every one lays its own skin flat, and all skins are painted at once, point by point in space:
steel that is blued, phosphated or bare where hands and holsters rub it, polymer, walnut with the grain along the stock, cord, rubber, paint that has chipped off edges. All our own work, nothing downloaded.
Gun space: metres, -z to the muzzle, +y up, +x to the right, 0 in the web of the firing hand.   python3 tools/guns/forge/make.py NAME OUT.glb"""
import io, json, struct, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from scipy.spatial import cKDTree
unit = lambda v: np.asarray(v, float) / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
AX = {'x': 0, 'y': 1, 'z': 2}
# ---- outlines
def rnd(pts, r, seg=3, closed=True, sharp=12):
    """an outline with every corner turned by radius r (or one for each point): points, normals to the right of the way (outward for an outline that runs against the clock)"""
    P = np.array(pts, float); n = len(P); R = np.broadcast_to(np.asarray(r, float), (n,)); out, nor = [], []; right = lambda d: np.array([d[1], -d[0]])
    for i in range(n):
        if not closed and i in (0, n - 1): d = unit(P[1] - P[0]) if i == 0 else unit(P[-1] - P[-2]); out.append(P[i]); nor.append(right(d)); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; d0, d1 = unit(b - a), unit(c - b); turn = np.arctan2(d0[0] * d1[1] - d0[1] * d1[0], d0 @ d1); la, lb = np.linalg.norm(b - a), np.linalg.norm(c - b)
        if abs(turn) < np.radians(sharp) or R[i] <= 0: out.append(b); nor.append(unit(right(d0) + right(d1))); continue
        t = min(R[i] * np.tan(abs(turn) / 2), .48 * la, .48 * lb); k = max(1, int(np.ceil(seg * abs(turn) / (np.pi / 2)))); r_ = t / np.tan(abs(turn) / 2); s = np.sign(turn); c_ = b - d0 * t - right(d0) * r_ * s
        for j in range(k + 1): a_ = turn * j / k; v = np.array([right(d0)[0] * np.cos(a_) - right(d0)[1] * np.sin(a_), right(d0)[0] * np.sin(a_) + right(d0)[1] * np.cos(a_)]); out.append(c_ + v * r_ * s); nor.append(v)
    return np.array(out), np.array(nor)
def area2(P): x, y = P[:, 0], P[:, 1]; return float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum())
def circle(c, r, n=24): a = np.arange(n) * 2 * np.pi / n; return np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)
def oval(c, w, h, r, turn=0.):
    q = np.array([[-w, -h], [w, -h], [w, h], [-w, h]]) / 2; cs, sn = np.cos(turn), np.sin(turn); return np.stack([c[0] + q[:, 0] * cs - q[:, 1] * sn, c[1] + q[:, 0] * sn + q[:, 1] * cs], 1)
def ears(P, ring):
    """triangles of a simple outline (ring = numbers of its points, against the clock)"""
    ring = list(ring); out = []; X = lambda a, b, c: (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]); guard = 0
    while len(ring) > 3 and guard < 400000:
        best = None; Q = P[ring]
        for i in range(len(ring)):
            a, b, c = ring[i - 1], ring[i], ring[(i + 1) % len(ring)]; x = X(a, b, c); guard += 1
            if x <= 1e-14: continue
            A, B, C = P[a], P[b], P[c]; e = lambda u, v: (v[0] - u[0]) * (Q[:, 1] - u[1]) - (v[1] - u[1]) * (Q[:, 0] - u[0]); inn = (e(A, B) > -1e-13) & (e(B, C) > -1e-13) & (e(C, A) > -1e-13)
            far = (np.abs(Q - A).sum(1) > 1e-9) & (np.abs(Q - B).sum(1) > 1e-9) & (np.abs(Q - C).sum(1) > 1e-9)
            if (inn & far).any(): continue
            l = max(np.linalg.norm(A - B), np.linalg.norm(B - C), np.linalg.norm(C - A)); q = x / l / l
            if best is None or q > best[0]: best = (q, i)
            if q > .5: break
        if best is None: i = min(range(len(ring)), key=lambda i: abs(X(ring[i - 1], ring[i], ring[(i + 1) % len(ring)])))
        else: i = best[1]; out.append((ring[i - 1], ring[i], ring[(i + 1) % len(ring)]))
        ring.pop(i)
    if len(ring) == 3: out.append(tuple(ring))
    return out
def fill(rings):
    """an outline and its holes (these with the clock), all points in one list"""
    P = np.concatenate(rings); at = np.cumsum([0] + [len(r) for r in rings]); ring = list(range(at[1])); holes = sorted(range(1, len(rings)), key=lambda h: -rings[h][:, 0].max()); cross = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    segs = [(at[r] + i, at[r] + (i + 1) % len(rings[r])) for r in range(len(rings)) for i in range(len(rings[r]))]
    for h in holes:
        H = list(range(at[h], at[h + 1])); best = None
        for i in H:
            d = np.linalg.norm(P[ring] - P[i], axis=1)
            for j in np.argsort(d)[:14]:
                if best is not None and d[j] >= best[0]: break
                a, b = P[i], P[ring[j]]; ok = True
                for u, v in segs:
                    if u in (i, ring[j]) or v in (i, ring[j]): continue
                    if cross(a, b, P[u]) * cross(a, b, P[v]) < 0 and cross(P[u], P[v], a) * cross(P[u], P[v], b) < 0: ok = False; break
                if ok: best = (d[j], H.index(i), int(j)); break
        _, i, j = best; ring = ring[:j + 1] + H[i:] + H[:i + 1] + ring[j:]
    return P, ears(P, ring)
# ---- the smithy
class Forge:
    def __init__(s, name): s.name = name; s.charts = []; s.pieces = {'body': np.zeros(3)}; s.up = {}; s.points = {}; s.edges = []; s.now = 'body'; s.kind = 'black'; s.body = 0; s.marks = []; s.hands = []; s.checks = []; s.sheet = 0; s.grain = np.array([0., 0, 1]); s.seen = 1.; s.extra = []
    def piece(s, name, at=(0, 0, 0), up=None): s.pieces[name] = np.array(at, float); s.now = name; s.up[name] = up; return s
    def on(s, kind=None, piece=None, grain=None, seen=None):
        if kind: s.kind = kind
        if piece: s.now = piece
        if grain is not None: s.grain = np.array(grain, float)
        if seen is not None: s.seen = seen            # how finely its skin is painted: 1 all, .5 half
        return s
    def point(s, name, at, look=None): s.points[name] = (np.array(at, float), look, s.now)
    def chart(s, P, N, UV, F, edge=()):
        P, N, UV, F = np.asarray(P, float), unit(N), np.asarray(UV, float), np.asarray(F, int).reshape(-1, 3); T = P[F]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ok = np.linalg.norm(n, axis=1) > 1e-13; F, n = F[ok], n[ok]
        if not len(F): return
        F = np.where(((n * N[F].mean(1)).sum(1) < 0)[:, None], F[:, ::-1], F); s.charts.append(dict(P=P, N=N, UV=UV - UV.min(0), F=F, kind=s.kind, piece=s.now, body=s.body, grain=s.grain, seen=s.seen))
        for e in edge: s.edges.append((np.asarray(e, float), s.body))
    def grid(s, G, N, U, V, edge=()):
        """a sheet of (a, b) points; U, V its measures in metres. Too long sheets are cut"""
        a, b = G.shape[:2]; most = .30; cuts = [0]
        for i in range(1, a):
            if U[i].max() - U[cuts[-1]].min() > most and i - cuts[-1] > 1: cuts.append(i - 1)
        cuts.append(a - 1)
        for c0, c1 in zip(cuts[:-1], cuts[1:]):
            g, n, u, v = G[c0:c1 + 1], N[c0:c1 + 1], U[c0:c1 + 1], V[c0:c1 + 1]; k = np.arange((c1 - c0 + 1) * b).reshape(-1, b); q = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], -1).reshape(-1, 4); s.chart(g.reshape(-1, 3), n.reshape(-1, 3), np.stack([u, v], -1).reshape(-1, 2), np.concatenate([q[:, :3], q[:, [0, 2, 3]]]))
        for e in edge: s.edges.append((np.asarray(e, float), s.body))
    # an outline in two axes, drawn out along the third from lo to hi. ax 'x': outline (z, y); 'z': (x, y); 'y': (x, z)
    def prism(s, out, lo, hi, ax='x', r=.0012, corner=None, holes=(), seg=2, caps=(1, 1), at=None, frame=None):
        s.body += 1; plane = {'x': (2, 1), 'z': (0, 1), 'y': (0, 2)}[ax]; c = AX[ax]; rings = []; r = min(r, (hi - lo) * .45); M = None if frame is None else np.asarray(frame, float); base = np.zeros(3) if at is None else np.array(at, float)
        put = lambda p2, h: (lambda q: (q if M is None else q @ M.T) + base)(np.stack([p2[:, 0], p2[:, 1], np.broadcast_to(h, len(p2))], 1)[:, np.argsort([plane[0], plane[1], c])])
        turn = lambda n2, h: (lambda q: q if M is None else q @ M.T)(np.stack([n2[:, 0], n2[:, 1], np.broadcast_to(h, len(n2))], 1)[:, np.argsort([plane[0], plane[1], c])])
        for k, o in enumerate([out, *holes]):
            o = np.array(o, float); cr = (r if corner is None else corner) if k == 0 else r
            if (area2(o) > 0) != (k == 0): o = o[::-1]; cr = cr if np.isscalar(cr) else np.asarray(cr)[::-1]
            q, n = rnd(o, cr, 3); rings.append((q, n, k))
        lev = []
        for j in range(seg + 1): a = np.pi / 2 * j / seg; lev.append((lo + r * (1 - np.sin(a)), r * (1 - np.cos(a)), np.cos(a), -np.sin(a)) if caps[0] else (lo, 0, 1, 0))
        lev = lev[::-1] if caps[0] else lev[:1]
        top = [(hi - r * (1 - np.sin(np.pi / 2 * j / seg)), r * (1 - np.cos(np.pi / 2 * j / seg)), np.cos(np.pi / 2 * j / seg), np.sin(np.pi / 2 * j / seg)) for j in range(seg + 1)] if caps[1] else [(hi, 0, 1, 0)]; lev += top; H = np.array([l[0] for l in lev]); vv = np.concatenate([[0], np.cumsum(np.hypot(np.diff(H), np.diff([l[1] for l in lev])))])
        for q, n, k in rings:
            m = len(q); w = np.r_[np.arange(m), 0]; uu = np.concatenate([[0], np.cumsum(np.linalg.norm(q[w[1:]] - q[w[:-1]], axis=1))]); G = np.stack([put(q[w] - n[w] * l[1], l[0]) for l in lev], 1); Nn = np.stack([turn(n[w] * l[2], l[3]) for l in lev], 1); e = [G[:, max(0, seg // 2)] if caps[0] else None, G[:, -1 - seg // 2] if caps[1] else None]
            s.grid(G, Nn, np.repeat(uu[:, None], len(lev), 1), np.repeat(vv[None], m + 1, 0), [x for x in e if x is not None and r > 0])
            if k == 0 and hi - lo > .002:                                                             # the corners along the way
                d = np.abs(np.arctan2(*(lambda a, b: (a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)))(n, np.roll(n, -1, 0)))); sharp = np.flatnonzero((d > .3) & (np.linalg.norm(np.roll(q, -1, 0) - q, axis=1) < .006))
                for i in sharp: s.edges.append((np.linspace(put(q[i:i + 1], lo)[0], put(q[i:i + 1], hi)[0], max(2, int((hi - lo) / .0015))), s.body))
        for side, cap in enumerate(caps):
            if not cap: continue
            P, F = fill([q - n * r for q, n, _ in rings]); h = hi if side else lo; W = put(P, h); s.chart(W, np.repeat(turn(np.zeros((1, 2)), 1. if side else -1.), len(P), 0), P * ([1, 1] if side else [-1, 1]), F)
        return s
    def box(s, c, size, r=.0012, ax='x', **k): c, z = np.array(c, float), np.array(size, float); i = AX[ax]; o = {'x': (2, 1), 'z': (0, 1), 'y': (0, 2)}[ax]; return s.prism(oval((c[o[0]], c[o[1]]), z[o[0]], z[o[1]], 0), c[i] - z[i] / 2, c[i] + z[i] / 2, ax, r, **k)
    def frame(s, d, up=(0, 1, 0)):
        d = unit(np.array(d, float)); u = np.array(up, float); u = np.array([1., 0, 0]) if abs(d @ unit(u)) > .97 else u; x = unit(np.cross(u, d)); return np.stack([x, np.cross(d, x), d], 1)
    # turned on the lathe: (along the axis, radius). at, d = where the axis starts and goes
    def lathe(s, prof, at=(0, 0, 0), d=(0, 0, 1), n=32, r=.0006, seg=2, part=1., twist=0., cuts=None, inside=False):
        """cuts(angle, along) -> metres taken off the radius: flutes, knurls, flats"""
        s.body += 1; q, nn = rnd(prof, r, seg, closed=False); M = s.frame(d); at = np.array(at, float); a = np.arange(n + 1) * 2 * np.pi * part / n + twist; ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); dq = np.diff(q, axis=0); face = np.abs(dq[:, 1]) > np.abs(dq[:, 0]) * 1.2; i = 0; flip = 1. if True else -1.
        nn = -nn if ((nn[:, 1] * np.gradient(ln)).sum() < 0) != inside else nn; corner = [k for k in range(1, len(prof) - 1)]
        while i < len(dq):
            j = i
            while j + 1 < len(dq) and face[j + 1] == face[i]: j += 1
            k = np.arange(i, j + 2); R = q[k, 1]; rr = np.repeat(R[None], n + 1, 0)
            if cuts is not None: rr = np.maximum(rr - np.stack([cuts(a, z) for z in q[k, 0]], 1), 0)
            G = at + np.stack([np.cos(a)[:, None] * rr, np.sin(a)[:, None] * rr, np.repeat(q[k, 0][None], n + 1, 0)], -1) @ M.T
            if cuts is None: Nn = np.stack([np.cos(a)[:, None] * nn[k, 1], np.sin(a)[:, None] * nn[k, 1], np.repeat(nn[k, 0][None], n + 1, 0)], -1) @ M.T
            else:
                e = 1e-4; da = np.stack([(cuts(a + e, z) - cuts(a - e, z)) / (2 * e) for z in q[k, 0]], 1) / np.maximum(rr, 1e-5); tn = np.stack([-np.sin(a), np.cos(a), 0 * a], -1)[:, None]; Nn = (np.stack([np.cos(a)[:, None] * nn[k, 1], np.sin(a)[:, None] * nn[k, 1], np.repeat(nn[k, 0][None], n + 1, 0)], -1) + tn * (da * nn[k, 1])[..., None]) @ M.T
            if face[i]: s.sheetPolar(G, Nn, np.stack([np.cos(a)[:, None] * R, np.sin(a)[:, None] * R], -1))
            else: s.grid(G, Nn, np.repeat((a * R.max())[:, None], len(k), 1), np.repeat(ln[k][None], n + 1, 0))
            i = j + 1
        p0 = np.array(prof, float)
        for k in corner:
            d0, d1 = unit(p0[k] - p0[k - 1]), unit(p0[k + 1] - p0[k])
            if (d0 @ d1) < .9 and d0[0] * d1[1] - d0[1] * d1[0] < 0: m = max(12, int(2 * np.pi * p0[k, 1] / .0015)); b = np.arange(m) * 2 * np.pi * part / m; s.edges.append((at + np.stack([np.cos(b) * p0[k, 1], np.sin(b) * p0[k, 1], np.full(m, p0[k, 0])], -1) @ M.T, s.body))
        return s
    def sheetPolar(s, G, N, UV): a, b = G.shape[:2]; k = np.arange(a * b).reshape(a, b); q = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], -1).reshape(-1, 4); s.chart(G.reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), np.concatenate([q[:, :3], q[:, [0, 2, 3]]]))
    # a section led along a way. stations: (x, y, z, half width, half height[, power]) ; smooth = points between two stations
    def sweep(s, st, n=24, smooth=4, ends=(1, 1), power=2., up=(0, 1, 0), cap=.5, closed=False, mod=None, across=None, edge=None):
        s.body += 1; S = np.array([list(q) + [power] * (6 - len(q)) for q in st], float)
        if smooth > 1 and len(S) > 2: S = spline(S, smooth, closed)
        P = S[:, :3]; T = unit(np.gradient(P, axis=0)) if not closed else unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); u = np.array(up, float); X = np.cross(np.broadcast_to(u, T.shape), -T); X = unit(X) if across is None else np.broadcast_to(np.array(across, float), T.shape); Y = np.cross(-T, X); a = np.arange(n + 1) * 2 * np.pi / n; ca, sa = np.cos(a), np.sin(a); rows = []; rn = []
        def ring(p, x, y, w, h, m, f=1.): e = 2 / m; cx, cy = np.sign(ca) * np.abs(ca) ** e, np.sign(sa) * np.abs(sa) ** e; return p + (cx * w * f)[:, None] * x + (cy * h * f)[:, None] * y
        G = np.stack([ring(P[i], X[i], Y[i], *S[i, 3:6]) for i in range(len(S))], 1)
        if mod is not None: G = mod(G, S)
        def end(i, sg):
            c = P[i]; t = T[i] * sg; d = min(S[i, 3], S[i, 4]) * cap; r = []
            for k in range(1, 5): b = np.pi / 2 * k / 4; r.append(c + (G[:, i] - c) * (1 - cap * (1 - np.cos(b)) if k < 4 else 1 - cap) + t * d * np.sin(b))
            return r, c + t * d
        cols = [G[:, i] for i in range(len(S))]; tips = []
        if closed: cols.append(G[:, 0])
        else:
            if ends[0]: r, c = end(0, -1); cols = r[::-1] + cols; tips.append((0, c, -T[0]))
            if ends[1]: r, c = end(len(S) - 1, 1); cols = cols + r; tips.append((-1, c, T[-1]))
        G = np.stack(cols, 1); du = np.roll(G[:-1], -1, 0) - np.roll(G[:-1], 1, 0); du = np.concatenate([du, du[:1]]); dv = np.gradient(G, axis=1)
        if closed: dv[:, 0] = dv[:, -1] = G[:, 1] - G[:, -2]
        N = np.cross(du, dv); c = G[:-1].mean(0); N = np.where(((N * (G - c[None])).sum(-1, keepdims=True).sum() < 0), -N, N); per = np.linalg.norm(np.diff(G, axis=0), axis=-1).sum(0).max(); U = np.repeat((np.arange(n + 1) / n * per)[:, None], G.shape[1], 1); V = np.repeat(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=-1).mean(0))])[None], n + 1, 0)
        s.gridV(G, N, U, V)
        for i, c, t in tips:
            R = G[:-1, i]; x, y = s.frame(t)[:, 0], s.frame(t)[:, 1]; Q = np.concatenate([R, R.mean(0)[None]]); F = [(k, (k + 1) % n, n) for k in range(n)]; s.chart(Q, np.repeat(t[None], n + 1, 0), np.stack([Q @ x, Q @ y], 1), F)
            if cap < .35: s.edges.append((R, s.body))
        return s
    def gridV(s, G, N, U, V):
        most = .30; cuts = [0]
        for i in range(1, G.shape[1]):
            if V[0, i] - V[0, cuts[-1]] > most and i - cuts[-1] > 1: cuts.append(i - 1)
        cuts.append(G.shape[1] - 1)
        for a, b in zip(cuts[:-1], cuts[1:]): s.grid(G[:, a:b + 1], N[:, a:b + 1], U[:, a:b + 1], V[:, a:b + 1])
    def tube(s, pts, r, n=16, smooth=6, ends=(1, 1), cap=.9, closed=False): return s.sweep([(*p, r, r) for p in pts], n, smooth, ends, 2., cap=cap, closed=closed, up=(0, 1, 0) if abs(unit(np.array(pts[-1], float) - pts[0])[1]) < .9 or closed else (0, 0, 1))
    def wind(s, a, b, r, wire, turns, n=8, per=20):
        """wire or cord wound round a thing"""
        a, b = np.array(a, float), np.array(b, float); M = s.frame(b - a); k = int(turns * per) + 1; t = np.linspace(0, 1, k); w = t * turns * 2 * np.pi; P = a + (b - a) * t[:, None] + (np.cos(w)[:, None] * M[:, 0] + np.sin(w)[:, None] * M[:, 1]) * (r(t)[:, None] if callable(r) else r); s.body += 1; T = unit(np.gradient(P, axis=0)); O = unit(P - (a + (b - a) * t[:, None])); Y = np.cross(T, O); c = np.arange(n + 1) * 2 * np.pi / n
        G = P[None] + wire * (np.cos(c)[:, None, None] * O[None] + np.sin(c)[:, None, None] * Y[None]); N = G - P[None]; V = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s.gridV(G, N, np.repeat((c * wire)[:, None], k, 1), np.repeat(V[None], n + 1, 0)); return s
    def screw(s, at, d, r=.0035, slot='slot', turn=.4, high=.0010, sunk=False):
        M = s.frame(d); at = np.array(at, float); c, sn = np.cos(turn), np.sin(turn); M = M @ np.array([[c, -sn, 0], [sn, c, 0], [0, 0, 1]]); n = 20; w = r * .17
        if slot == 'slot':
            for sg in (1, -1): a = np.linspace(np.arcsin(w / r), np.pi - np.arcsin(w / r), 9); s.prism(np.stack([np.cos(a) * r, np.sin(a) * r], 1) * sg, -.002, high, 'z', r=min(.00035, high * .4), corner=0, caps=(0, 1), at=at, frame=M)
            s.lathe([(high * .15, 1e-5), (high * .15, r * .98)], at, d, 16)
        else:
            a = np.arange(6) * np.pi / 3 if slot == 'hex' else None; h = r * .52; hole = np.stack([np.cos(a) * h, np.sin(a) * h], 1) if slot == 'hex' else np.array([[-w, -h], [w, -h], [w, -w], [h, -w], [h, w], [w, w], [w, h], [-w, h], [-w, w], [-h, w], [-h, -w], [-w, -w]]); s.prism(circle((0, 0), r, 20), -.002, high, 'z', r=min(.0004, high * .4), corner=0, holes=[hole], caps=(0, 1), at=at, frame=M); s.lathe([(high - r * .6, 1e-5), (high - r * .6, h * 1.1)], at, d, 12)
        return s
    def pin(s, x0, x1, y, z, r=.0022): return s.lathe([(x0, 1e-5), (x0, r), (x1, r), (x1, 1e-5)], (0, y, z), (1, 0, 0), 16, r=.0004)
    def rail(s, z0, z1, y, x=0., w=.0212, h=.0095):
        """a sight rail with its teeth, y = its top"""
        base = [(x - w * .37, y - h), (x + w * .37, y - h), (x + w * .37, y - h * .62), (x + w * .40, y - h * .5), (x - w * .40, y - h * .5), (x - w * .37, y - h * .62)]; s.prism(base, z0, z1, 'z', r=.0004); k = int((z1 - z0) / .01001); p = (z1 - z0) / k
        o = [(x - w * .37, y - h * .62), (x + w * .37, y - h * .62), (x + w * .5, y - h * .36), (x + w * .5, y - h * .24), (x + w * .37, y), (x - w * .37, y), (x - w * .5, y - h * .24), (x - w * .5, y - h * .36)]
        for i in range(k): s.prism(o, z0 + i * p + .0026 * (i > 0), z0 + (i + 1) * p - .0026 * (i < k - 1), 'z', r=.0005)
        return s
    def mark(s, text, at, right, up, size, depth=-.00012, fill=None, font=None): s.marks.append((text, np.array(at, float), unit(right), unit(up), size, depth, fill))
    def check(s, at, right, up, w, h, lean=.0, pitch=.0021): s.checks.append((np.array(at, float), unit(right), unit(up), w, h, lean, pitch))   # a field of cut diamonds with a line round it
    def hand(s, at, r, k=1.): s.hands.append((np.array(at, float), r, k))
def spline(S, k, closed=False):
    n = len(S); g = lambda i: S[i % n] if closed else S[min(max(i, 0), n - 1)] if 0 <= i < n else (2 * S[0] - S[1] if i < 0 else 2 * S[-1] - S[-2]); out = []
    for i in range(n if closed else n - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); ta = tb = .5; l0, l1, l2 = (max(np.linalg.norm((y - x)[:3]), 1e-6) ** .5 for x, y in ((a, b), (b, c), (c, d)))
        m1 = (b - a) / l0 - (c - a) / (l0 + l1) + (c - b) / l1; m2 = (c - b) / l1 - (d - b) / (l1 + l2) + (d - c) / l2; m1 *= l1; m2 *= l1
        for j in range(k): t = j / k; out.append((2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * m1 + (-2 * t ** 3 + 3 * t * t) * c + (t ** 3 - t * t) * m2)
    if not closed: out.append(S[-1])
    return np.array(out)
