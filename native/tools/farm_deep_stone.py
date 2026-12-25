"""Stone and ice of the lowest level: the shapes and pictures of the ice cave, the ice tunnel and the quarry hall. Not boxes with a picture on them: every face is worked out in space, so that neighbours meet.
Kinds of parts it makes (cook_farm.shape_of asks shape(), cook_farm.surface asks surface()):
  icerock   a piece of an ice wall, roof or floor: melted hollows with sharp rims, wide swells, round corners. The tag cave:<room> says which room it belongs to, without it it is a plain piece (the tunnel)
  icicles   a row of icicles of many lengths along x, hanging from the upper side of its box          spike    one of them, any size, its point up (every cone of ice becomes one)
  pillar    what dripped down and what grew up have met: waist, folds, ripples                        floe     a broken slab or block with flat faces (ice or stone)
  mound     a low heap grown or slid together                                                         hoar     needles of frost round a rod along x
  block     a block of the quarry's wall: split along a row of drill holes, sawn, or torn             ghost    nothing to see, only something to walk into
Pictures: farm/icewall, farm/icefrost, farm/quarryrun (water and rust that ran down granite), written by textures()."""
import math, hashlib
import numpy as np
from farm_yard import cells, h01, turn, X, Y, Z
PI = math.pi; SCULPT = {'icerock', 'icicles', 'spike', 'pillar', 'floe', 'mound', 'hoar', 'block', 'ghost'}; NOBODY = {'icicles', 'hoar', 'pillar', 'mound'}
CAVES = ('deep.icecave', 'deep.icehead'); ROOM = {}   # room -> its box in the frame of its structure, its holes by side
def stamp():
    """goes into the parts as a tag: a change of this file makes them anew"""
    return 'st' + hashlib.sha1(open(__file__, 'rb').read() + repr(sorted(ROOM.items())).encode()).hexdigest()[:8]
# ---------------------------------------------------------------- numbers in space
def hash3(i, seed): h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 + seed * 1274126177) & 0xffffffff; h = ((h ^ h >> 13) * 1274126177) & 0xffffffff; return ((h ^ h >> 16) & 0xffff) / 65535.
def soft(P, cell, seed):
    q = P / cell; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); out = np.zeros(len(P))
    for c in range(8): d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); out += np.prod(np.where(d, f, 1 - f), 1) * hash3(i + d, seed)
    return out
def hollows(P, cell, seed):
    """0 in the middle of a melted hollow, 1 on the rim between two: the marks running air leaves on ice"""
    q = P / cell; i = np.floor(q).astype(np.int64); a = np.full(len(P), 9.); b = a.copy()
    for c in range(27):
        o = i + np.array([c % 3 - 1, c // 3 % 3 - 1, c // 9 - 1]); at = o + .5 + .8 * (np.stack([hash3(o, seed + k) for k in range(3)], 1) - .5); d = ((at - q) ** 2).sum(1); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return np.clip(np.sqrt(a) / np.maximum((np.sqrt(a) + np.sqrt(b)) * .5, 1e-6), 0, 1)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rotm(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def cubed(P, N, I, off, L=None, main=None, at=0):
    """main: the axis a whole wall looks along. Its picture is laid on from there, save on faces that stand nearly edge on: when every face chose for itself, a rough wall was a board of light and dark squares"""
    t = I.reshape(-1, 3); a = np.abs(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]))
    if main is not None: l = np.linalg.norm(a, axis=1) + 1e-12; a[:, main] = np.where(a[:, main] > .26 * l, 9 * l, a[:, main])
    a = a.argmax(1); u, back = np.unique((t * 3 + a[:, None]).ravel(), return_inverse=True); v, side = u // 3, u % 3; Q = P[v]; Q = Q + at
    uv = np.where((side == 0)[:, None], np.stack([Q[:, 2], -Q[:, 1]], 1), np.where((side == 1)[:, None], Q[:, [0, 2]], np.stack([Q[:, 0], -Q[:, 1]], 1))) + off + side[:, None] * .37; return P[v], N[v], uv, back.ravel(), np.zeros(len(v)), (np.ones(len(v)) if L is None else L[v])
def flat(tris, off, light=1.):
    """triangles with a face of their own each"""
    P = np.array(tris, float).reshape(-1, 3); t = P.reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; return cubed(P, np.repeat(n, 3, 0), np.arange(len(P)), off, np.full(len(P), light))
def quads(nu, nv): i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); q = (i * (nv + 1) + j).ravel(); return np.concatenate([np.stack([q, q + nv + 1, q + 1], 1), np.stack([q + 1, q + nv + 1, q + nv + 2], 1)])
def facing(P, T, n):
    """turn triangles so that they look along n (one vector, or one per triangle)"""
    g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); bad = (g * n).sum(1) < 0; T = T.copy(); T[bad] = T[bad][:, ::-1]; return T
def lumpy(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P); [np.add.at(N, T[:, k], n) for k in range(3)]; return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
# ---------------------------------------------------------------- the faces of a cave
def inward(W, name, a, sg):
    """how far the ice stands into the room (metres, minus = it gives way) at the points W of the side a, sg (their coordinate along a does not matter)"""
    r = ROOM[name]; lo, hi, big = np.array(r['lo']), np.array(r['hi']), r['big']; W = W.copy(); W[:, a] = (lo if sg < 0 else hi)[a]; o = [i for i in range(3) if i != a]; D = np.zeros(len(W)); roof, floor = a == 1 and sg > 0, a == 1 and sg < 0; edge = np.full(len(W), 9.)
    for i in o:
        for s2 in (-1, 1):
            t = W[:, i] - lo[i] if s2 < 0 else hi[i] - W[:, i]; R = (.55 if i == 1 and s2 < 0 or floor else 2.5 if roof or i == 1 else 2.) * big * (.65 + .7 * soft(W, 3.3, 7 + a + i)); q = np.maximum(t, .29 * R); D += np.where(q < R, R - np.sqrt(np.maximum(R * R - (R - q) ** 2, 0)), 0); edge = np.minimum(edge, t)
    warp = W + (np.stack([soft(W, 1.3, 21 + k) for k in range(3)], 1) - .5) * .8; rim = hollows(warp, np.array([.78, .50, .78]) if not roof else np.array([.95, .8, .95]), 31); fine = hollows(warp * 1.03 + 5., .27, 37)
    if floor: D = D * .9 - .02 - .05 * soft(W, 1.9, 3) - .035 * (1 - rim ** 2); return np.where(D > 0, D, D), rim, fine
    wave = .85 * soft(W, 2.9, 1) + .40 * soft(W, 1.15, 2); D -= big * (wave - (.18 if not roof else -.05)) ; D -= .17 * (1 - rim ** 2) + .035 * (1 - fine ** 2)
    if roof: D -= big * 1.25 * smooth(.6, 4.5, edge) * (.5 + .9 * soft(W, 4.1, 4)); D += big * .9 * np.clip(1 - np.abs(soft(W, 3.6, 5) - .5) * 9, 0, 1) ** 2       # a dome with ribs hanging from it
    h = np.ones(len(W))
    for u0, u1, w0, w1 in r['holes'].get((a, sg), ()):                       # round a doorway the ice was cut back to the wall
        du = np.maximum(np.maximum(u0 - W[:, o[0] if a else 2], W[:, o[0] if a else 2] - u1), 0) if a != 0 else np.maximum(np.maximum(u0 - W[:, 2], W[:, 2] - u1), 0); dw = np.maximum(np.maximum(w0 - W[:, 1 if a != 1 else 2], W[:, 1 if a != 1 else 2] - w1), 0); h = np.minimum(h, smooth(.25, 1.7, np.hypot(du, dw)))
    return np.where(D > 0, D * h, D * (.12 + .88 * h)), rim, fine
def icerock(p, tags, lod):
    side = next(t for t in tags if len(t) == 2 and t[0] in 'xyz' and t[1] in '+-'); a = 'xyz'.index(side[0]); sg = 1 if side[1] == '+' else -1; s = p[6:9]; u, v = [i for i in range(3) if i != a]; name = next((t[5:] for t in tags if t.startswith('cave:')), ''); at = np.array(p[3:6]); R = rotm(p[9:13]); g = (.14, .24, .75, 2.)[lod]
    nu, nv = max(1, round(s[u] / g)), max(1, round(s[v] / g)); Au, Av = np.linspace(-.5, .5, nu + 1) * s[u], np.linspace(-.5, .5, nv + 1) * s[v]; Au, Av = np.r_[Au[0], Au, Au[-1]], np.r_[Av[0], Av, Av[-1]]; A, B = np.meshgrid(Au, Av, indexing='ij')       # one row more all round, bent back: no slit between two levels of detail
    def out(A, B):
        P = np.zeros((A.size, 3)); P[:, u] = A.ravel(); P[:, v] = B.ravel(); W = P @ R.T + at
        if name: D, rim, fine = inward(W, name, a, sg); r = ROOM[name]; P[:, a] = (r['hi'] if sg > 0 else r['lo'])[a] - sg * D - at[a]
        else: warp = W + (np.stack([soft(W, 1.3, 21 + k) for k in range(3)], 1) - .5) * .7; rim = hollows(warp, np.array([.70, .46, .70]), 31); fine = hollows(warp, .25, 37); D = -.02 - .26 * soft(W, 1.6, 1) - .13 * (1 - rim ** 2) - .03 * (1 - fine ** 2); P[:, a] = -sg * s[a] / 2 - sg * D
        return P, rim, fine
    P, rim, fine = out(A, B); e = .03; pu = (out(A + e, B)[0] - out(A - e, B)[0]) / (2 * e); pv = (out(A, B + e)[0] - out(A, B - e)[0]) / (2 * e); N = np.cross(pu, pv); N *= np.where(N[:, a] * -sg < 0, -1, 1)[:, None]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    ring = np.zeros(A.shape, bool); ring[[0, -1]] = True; ring[:, [0, -1]] = True; P[ring.ravel(), a] += sg * .30
    T = facing(P, quads(nu + 2, nv + 2), np.eye(3)[a] * -sg); W = P @ R.T + at; L = .60 + .32 * rim ** 2 + .08 * fine
    if a != 1: L *= .72 + .28 * smooth(.0, .5, soft(W * [.25, 1., .25], .42, 51) + .12)                    # years, one above the other
    Q, n, uv, I, E, L = cubed(P, N, T.ravel(), (0, 0), L, a, at if abs(R - np.eye(3)).max() < 1e-3 else 0); return Q, n, uv, I, E, np.clip(L, .2, 1)
def spike(h, r, seed, lod, top=1., bend=.03):
    """one icicle, root at y = 0, point at y = h; ripples a thumb apart"""
    seg = (8, 6, 4, 3)[lod] if r > .03 else (5, 4, 3, 3)[lod]; n = max(2, min((16, 7, 3, 1)[lod], int(h / (.06, .15, .5, 9)[lod]))); t = np.linspace(0, 1, n + 1); q = h01(seed, 1) * 6.28; k = (1 - t) ** (.75 + .5 * h01(seed, 2)) * r + .0025; k = k * (1 + .9 * top * np.exp(-t * h / max(r * 2.2, .02))); k *= 1 + (.09 * np.sin(t * h * 95 + q) + .10 * np.sin(t * h * 21 + q * 3) if lod < 2 else 0)
    a = np.arange(seg + 1) / seg * 2 * PI; b = h * bend; cx, cz = np.sin(t * 2.3 + q) * b - math.sin(q) * b, np.cos(t * 1.9 + q * 2) * b - math.cos(q * 2) * b; lob = 1 + (.16 * np.sin(a * 3 + q) + .10 * np.sin(a * 2 + q * 5)); lob[-1] = lob[0]
    P = np.stack([(cx[:, None] + k[:, None] * lob * np.cos(a)), np.repeat((t * h)[:, None], seg + 1, 1), (cz[:, None] + k[:, None] * lob * np.sin(a))], -1).reshape(-1, 3); T = quads(n, seg); mid = P[T].mean(1) - np.stack([np.interp(P[T][:, :, 1].mean(1), t * h, cx), P[T][:, :, 1].mean(1), np.interp(P[T][:, :, 1].mean(1), t * h, cz)], 1); T = facing(P, T, mid); N = lumpy(P, T); w = (np.arange(n + 1) * (seg + 1)); m = N[w] + N[w + seg]; m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-9; N[w] = N[w + seg] = m
    uv = np.stack([np.tile(a / 6.28 * max(.25, r * 5), n + 1) + h01(seed, 3) * 3, P[:, 1]], 1); return P, N, uv, T.ravel(), np.zeros(len(P)), np.repeat(.72 + .28 * t, seg + 1)
def join(G):
    G = [g for g in G if g is not None]
    if not G: return None
    n = np.cumsum([0] + [len(g[0]) for g in G]); return tuple(np.concatenate([g[k] + (n[i] if k == 3 else 0) for i, g in enumerate(G)]) for k in range(6))
def icicles(s, lod, seed):
    G = []; x = -s[0] / 2; k = 0
    while x < s[0] / 2:
        near = 1 - abs(x) / (s[0] / 2 + .05); big = h01(seed, k, 1); l = s[1] * (.10 + .90 * big ** 2.2) * (.35 + .65 * near ** .6); r = .008 + .022 * l ** .8 + .007 * h01(seed, k, 2)
        if not (lod == 1 and l < s[1] * .14 or lod == 2 and l < s[1] * .34):
            P, N, uv, I, E, L = spike(l, r, (seed, k), lod, .6); P = P * [1, -1, 1] + [x, s[1] / 2 + .03, (h01(seed, k, 3) - .5) * s[2]]; I = I.reshape(-1, 3)[:, ::-1].ravel(); G.append((P, N * [1, -1, 1], uv, I, E, L))
        x += r * 1.3 + (.035 + .13 * h01(seed, k, 4) ** 2) * (1 if h01(seed, k, 5) < .9 else 3); k += 1
    return join(G)
def pillar(s, lod, seed):
    h, R = s[1], (s[0] + s[2]) / 4; seg = (44, 24, 12, 7)[lod]; n = max(3, int(h / (.10, .24, .8, 2.)[lod])); t = np.linspace(0, 1, n + 1); a = np.arange(seg + 1) / seg * 2 * PI; Y_, A = np.meshgrid(t * h - h / 2, a, indexing='ij'); q = h01(seed, 1) * 9; m = .42 + .16 * h01(seed, 2); f = np.abs(Y_ / h + .5 - m) / np.maximum(np.where(Y_ / h + .5 < m, m, 1 - m), .1)
    C = np.stack([np.cos(A), np.sin(A)], -1); W = np.stack([C[..., 0] * 1.4 + q, Y_ * .22, C[..., 1] * 1.4 + q], -1).reshape(-1, 3); fold = np.abs(soft(W * [1.9, 1, 1.9], .55, 3) - .5).reshape(A.shape) * 2; big = soft(np.stack([C[..., 0] + q, Y_ * .8, C[..., 1]], -1).reshape(-1, 3), .9, 4).reshape(A.shape)
    r = R * (.40 + .62 * f ** 2.3) * (.72 + .42 * fold) * (.80 + .4 * big) + .018 * np.sin(Y_ * 23 + 3 * np.sin(A * 2 + q) + q); lean = .10 * R * np.sin(Y_ * .9 + q); P = np.stack([C[..., 0] * r + lean, Y_, C[..., 1] * r + lean * .6], -1).reshape(-1, 3); T = quads(n, seg); mid = P[T].mean(1); mid[:, 1] = 0; T = facing(P, T, mid); N = lumpy(P, T); w = np.arange(n + 1) * (seg + 1); e = N[w] + N[w + seg]; e /= np.linalg.norm(e, axis=1, keepdims=True); N[w] = N[w + seg] = e
    uv = np.stack([np.tile(a * R * .8, n + 1), -P[:, 1]], 1); return P, N, uv, T.ravel(), np.zeros(len(P)), np.clip(.62 + .45 * fold.ravel(), .3, 1)
def floe(s, lod, seed, off, stone=False):
    """a broken block: five to seven sides, upper and lower face askew, edges knocked off, and one corner gone"""
    k = 4 if stone else 5 + int(h01(seed, 1) * 2.99); a0 = [(i + (.10 if stone else .55) * (h01(seed, i, 2) - .5)) / k * 2 * PI + (PI / 4 if stone else 0) for i in range(k)]; s = np.array(s); r = [(1.36 if stone else 1.) * (.86 + .28 * h01(seed, i, 3)) / 2 for i in range(k)]; tilt = [(h01(seed, j, 4) - .5) * (.10 if stone else .5) for j in range(4)]
    ring = lambda y, f, j: [np.array([math.cos(q) * w * f, y + tilt[j] * math.cos(q) * w + tilt[j + 1] * math.sin(q) * w, math.sin(q) * w * f]) for q, w in zip(a0, r)]
    B, M, U, T_ = ring(-.5, .92, 2), ring(-.36, 1., 2), ring(.34, .97, 0), ring(.46, .84, 0); lay = [B, M, U, T_] if lod == 0 else [M, U]; c = int(h01(seed, 6) * k); tris = []
    if lod == 0: lay[2] = [v * (.80 if i == c else 1) for i, v in enumerate(lay[2])]; lay[3] = [v * [.62, 1.1, .62] if i == c else v for i, v in enumerate(lay[3])]
    for L0, L1 in zip(lay, lay[1:]):
        for i in range(k): j = (i + 1) % k; tris += [[L0[i], L1[i], L1[j]], [L0[i], L1[j], L0[j]]]
    for L_, up in ((lay[-1], 1), (lay[0], 0)):
        m = sum(L_) / k; m = m + [0, (.05 if up else -.03), 0]
        for i in range(k): j = (i + 1) % k; tris.append([L_[i], m, L_[j]] if up else [L_[j], m, L_[i]])
    t = np.array(tris) * s; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); bad = (n * t.mean(1)).sum(1) < 0; t[bad] = t[bad][:, ::-1]
    if lod == 0 and max(s) > .5: t = finer(finer(t)) if max(s) > 1.1 else finer(t); q = t.reshape(-1, 3); w = np.round(q, 4) + h01(seed, 8) * 50; q = q * (1 + .10 * (soft(w, max(s) * .23, 9)[:, None] - .5)); t = q.reshape(-1, 3, 3)
    g = flat(t, off); L = .78 + .22 * soft(g[0] + h01(seed, 9) * 9, .5, 3); return (*g[:5], L)
def finer(t): a, b, c = t[:, 0], t[:, 1], t[:, 2]; x, y, z = (a + b) / 2, (b + c) / 2, (c + a) / 2; return np.concatenate([np.stack(v, 1) for v in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))])
def mound(s, lod, seed):
    n, seg = (12, 6, 3, 2)[lod], (30, 16, 9, 6)[lod]; t = np.linspace(0, 1, n + 1); a = np.arange(seg + 1) / seg * 2 * PI; T_, A = np.meshgrid(t, a, indexing='ij'); q = h01(seed, 1) * 40; rim = 1 + .22 * np.sin(A * 2 + q) + .13 * np.sin(A * 3 + q * 2) + .06 * np.sin(A * 7 + q); x, z = np.cos(A) * T_ * rim * s[0] / 2, np.sin(A) * T_ * rim * s[2] / 2; W = np.stack([x + q, 0 * x, z + q], -1).reshape(-1, 3); y = ((1 - T_ ** 2) ** 1.3 * (.62 + .7 * soft(W, .55, 3).reshape(A.shape)) * s[1] - (1 - hollows(W, .34, 5).reshape(A.shape) ** 2) * min(.05, s[1] * .2) * (1 - T_)) - .03 * T_ - s[1] / 2
    P = np.stack([x, y, z], -1).reshape(-1, 3); T = facing(P, quads(n, seg), np.array([0, 1., 0])); N = lumpy(P, T); w = np.arange(n + 1) * (seg + 1); e = N[w] + N[w + seg]; e /= np.linalg.norm(e, axis=1, keepdims=True) + 1e-9; N[w] = N[w + seg] = e; N[:seg + 1] = N[:seg + 1].sum(0) / (np.linalg.norm(N[:seg + 1].sum(0)) + 1e-9); return P, N, P[:, [0, 2]] + q, T.ravel(), np.zeros(len(P)), np.full(len(P), .95)
def hoar(s, lod, seed):
    if lod > 1: return None
    n = min(int((520, 150)[lod] * max(s[0], .1)), (900, 220)[lod]); r = np.random.default_rng(int(h01(seed, 1) * 1e6)); x = (r.random(n) - .5) * s[0]; a = r.random(n) * 2 * PI; l = s[1] * (.25 + .75 * r.random(n) ** 2) * (1 if lod == 0 else 1.4); w = l * (.05 if lod == 0 else .12); D = np.stack([(r.random(n) - .5) * .9, np.cos(a), np.sin(a)], 1); D /= np.linalg.norm(D, axis=1, keepdims=True); o = np.stack([x, np.cos(a) * s[2] / 2, np.sin(a) * s[2] / 2], 1); q = np.cross(D, r.normal(size=(n, 3))); q /= np.linalg.norm(q, axis=1, keepdims=True); m = o + D * (l * .45)[:, None]; e = o + D * l[:, None]
    P = np.stack([o, m + q * w[:, None], e, o, e, m - q * w[:, None]], 1).reshape(-1, 3); N = np.repeat(D * .8 + np.cross(q, D) * .5, 6, 0); N /= np.linalg.norm(N, axis=1, keepdims=True); return P, N, P[:, :2] * 1., np.arange(len(P)), np.zeros(len(P)), np.full(len(P), 1.)
def block(p, tags, lod, seed, off):
    """a block of the wall. Its front stands in the plane of its body's front; behind it four sides, because its neighbours stand back"""
    side = next(t for t in tags if len(t) == 2 and t[0] in 'xyz' and t[1] in '+-'); a = 'xyz'.index(side[0]); sg = 1 if side[1] == '+' else -1; s = p[6:9]; u, v = [i for i in range(3) if i != a]; at = np.array(p[3:6]); way = 'drill' if 'drill' in tags else 'sawn' if 'sawn' in tags else 'torn'; su, sv = s[u], s[v]
    if a == 0: u, v = 2, 1; su, sv = s[2], s[1]
    g = (.30, .55, 1.6, 4.)[lod]; cu = np.linspace(-.5, .5, max(1, round(su / g)) + 1) * su; cv = np.linspace(-.5, .5, max(1, round(sv / g)) + 1) * sv; pitch = .27 + .10 * h01(seed, 3); lie = 0
    if way == 'drill' and lod < 2:                                         # the halves of the holes along which it was split
        n = int((su - .16) / pitch); hole = -su / 2 + (su - (n - 1) * pitch) / 2 + np.arange(n) * pitch; w = .022; o = (-1.05, -.6, 0, .6, 1.05) if lod == 0 else (-1.1, 0, 1.1); cu = np.unique(np.round(np.r_[-su / 2, su / 2, (hole[:, None] + np.array(o) * w).ravel()], 4)); cu = cu[np.abs(cu) <= su / 2]
    lip = min(.05, su * .1, sv * .1); cu = np.unique(np.round(np.r_[cu, -su / 2 + lip, su / 2 - lip], 4)) if lod < 2 else cu; cv = np.unique(np.round(np.r_[cv, -sv / 2 + lip, sv / 2 - lip], 4)) if lod < 2 else cv; A, B = np.meshgrid(cu, cv, indexing='ij')
    def out(A, B):
        P = np.zeros((A.size, 3)); x, y = A.ravel(), B.ravel(); P[:, u], P[:, v] = x, y; W = P + at; e = np.minimum(su / 2 - np.abs(x), sv / 2 - np.abs(y)); d = np.zeros(len(P)); lean = ((h01(seed, 5) - .5) * x / su + (h01(seed, 6) - .5) * y / sv)
        if way == 'torn': q = W + (soft(W, 1.1, 3)[:, None] - .5) * 1.2; d = .22 * soft(W, 1.5, 1) + .10 * soft(W, .5, 2) + .13 * hash3(np.floor(q / [1.3, .9, 1.1]).astype(np.int64), 5) + .12 * lean
        elif way == 'drill':
            d = .05 * soft(W, .9, 1) + .03 * soft(W, .35, 2) + .08 * lean; k = (x + su / 2 - (su - (int((su - .16) / pitch) - 1) * pitch) / 2) / pitch; f = (k - np.round(k)) * pitch / .022; d = d + np.sqrt(np.maximum(1 - f * f, 0)) * .022 * smooth(.40, .54, soft(W * [1, .5, 1], 1.4, 8) + .06) if lod < 2 else d
        else: d = .012 * soft(W, 1.4, 1) + .010 * np.sin(np.hypot(x + su * .7, y + sv) * 26) * soft(W, .8, 6) + .06 * lean + .02
        d = d + smooth(lip * 1.05, 0, e) * (.012 + .16 * np.maximum(soft(W, .45, 9) - .42, 0) + .22 * np.maximum(soft(W, 1.3, 10) - .66, 0)); return P, d, W
    P, d, W = out(A, B); P[:, a] = -sg * s[a] / 2 + sg * d; e = .012; dx = (out(A + e, B)[1] - out(A - e, B)[1]) / (2 * e); dy = (out(A, B + e)[1] - out(A, B - e)[1]) / (2 * e); N = np.zeros_like(P); N[:, a] = -sg; N[:, u] = dx; N[:, v] = dy; N /= np.linalg.norm(N, axis=1, keepdims=True); T = facing(P, quads(len(cu) - 1, len(cv) - 1), np.eye(3)[a] * -sg)
    top = (sv / 2 - P[:, v]) / sv if a != 1 else .5 * np.ones(len(P)); st = soft(np.stack([W[:, u] * 1.0, W[:, 1] * .10, W[:, a] * 0 + 7], 1), .34, 12); L = (.88 + .12 * soft(W, 2.1, 14)) * (1 - .45 * smooth(.52, .8, st) * (1 - .5 * top)) * (.62 + .38 * smooth(0, .16, np.minimum(su / 2 - np.abs(P[:, u]), sv / 2 - np.abs(P[:, v])))); G = [cubed(P, N, T.ravel(), off, L, a)]
    nu, nv = len(cu), len(cv); idx = np.arange(nu * nv).reshape(nu, nv); back = sg * s[a] / 2
    for line, ax, z in ((idx[0], u, -1), (idx[-1], u, 1), (idx[:, 0], v, -1), (idx[:, -1], v, 1)):
        if lod < 2 and len(line) > 12: line = line[np.unique(np.r_[np.arange(0, len(line), 3), len(line) - 1])]
        f = P[line]; b = f.copy(); b[:, a] = back; Q = np.concatenate([f, b]); m = len(line); t = np.stack([np.arange(m - 1), np.arange(m - 1) + 1, np.arange(m - 1) + m], 1); t = np.concatenate([t, np.stack([np.arange(m - 1) + 1, np.arange(m - 1) + m + 1, np.arange(m - 1) + m], 1)]); n = np.eye(3)[ax] * z; t = facing(Q, t, n); G.append(cubed(Q, np.tile(n, (2 * m, 1)), t.ravel(), off, np.r_[np.full(m, .70), np.full(m, .40)]))
    return join(G)
def takes(p): return p[0] in SCULPT or p[1] == 'ice' and p[0] in ('crag', 'rock', 'chunk', 'cone')
def shape(p, tags, lod, seed):
    """lod 0 fine .. 3 far; None: nothing to draw. The sixth thing is the lightness of every point"""
    kind, mat, s = p[0], p[1], p[6:9]; big = max(s); off = (h01(seed, 1) * 3, h01(seed, 2) * 3)
    if kind == 'ghost': return None
    if kind in ('icerock', 'crag'): return icerock(p, tags, lod)
    if kind == 'block': return block(p, tags, lod, seed, off)
    if lod == 3 and big < 3 or lod == 2 and big < .45: return None
    if kind == 'icicles': return icicles(s, lod, seed)
    if kind in ('cone', 'spike'):
        P, N, uv, I, E, L = spike(s[1], (s[0] + s[2]) / 4, seed, lod, .25 if s[0] > .2 else .7, .02); P[:, 1] -= s[1] / 2; return P, N, uv, I, E, L
    if kind == 'pillar': return pillar(s, lod, seed)
    if kind == 'mound': return mound(s, lod, seed)
    if kind == 'hoar': return hoar(s, lod, seed)
    return floe(s, min(lod, 1), seed, off, mat == 'stone' and kind == 'floe')
def surface(p, look, material, table, have):
    """-> name of the material, metres per tile, lightness"""
    kind, mat, tags, seed = p[0], p[1], look[1], p[-2]; F_TWO, F_LEAF = 2, 4
    def through(name, k):                                                  # light goes through thin ice: the way of a leaf
        table[name]['wrap'] = k; return name
    if mat == 'glass': return material('iceglass', 'farm/icewall_c', 'farm/icewall_n', 'farm/glass_s', (.55, .80, .90), .10, 0, 64 | F_TWO, bump=.5), 2.4, 1.   # ice as clear as a pane: one sees what is in it
    if mat != 'ice':
        if 'run' in tags or kind == 'block' and h01(seed, 71) < .30: return material('quarryrun', 'farm/quarryrun_c', 'farm/quarryrun_n', 'farm/quarryrun_s', rough=1, metal=0, bump=1.2, detail='detail/g_rock'), 3.6, .86 + .14 * h01(seed, 72)
        q = 'quarry' if 'quarry' in have else 'granite'; t = ((1, 1, 1), (.86, .84, .80), (.78, .80, .83))[int(h01(seed, 73) * 2.99)]; return material('quarrycut%d' % int(h01(seed, 73) * 2.99), f'farm/{q}_c', f'farm/{q}_n', f'farm/{q}_s', t, rough=1, metal=0, bump=1.4, detail='detail/g_rock'), 1.8, .88 + .12 * h01(seed, 74)
    frost = lambda f=0, n='icefrost': material(n, 'farm/icefrost_c', 'farm/icefrost_n', 'farm/icefrost_s', rough=1, metal=0, bump=1.2, spec=1.2, flags=f)
    if kind == 'hoar': return through(frost(F_TWO | F_LEAF, 'icehoar'), .5), .5, 1.
    if 'pool' in tags: return material('icepool', 'farm/icewall_c', 'farm/icewall_n', 'farm/icewall_s', (.55, .70, .76), rough=.35, metal=0, bump=.12, spec=1.6), 4., 1.   # water that froze on the floor
    if kind == 'mound' or 'frost' in tags: return frost(), 1.6, .92
    if kind in ('icicles', 'cone', 'spike'): return through(material('iceclear', 'farm/smooth_c', 'farm/icewall_n', '', (.66, .82, .94), rough=.13, metal=0, bump=.22, spec=1.6, flags=F_LEAF), .8), 1.5, 1.
    if kind in ('icerock', 'crag'): return material('icewall', 'farm/icewall_c', 'farm/icewall_n', 'farm/icewall_s', rough=1, metal=0, bump=.9, spec=1.5), 4., 1.
    v = int(h01(seed, 41) * 2.99); return through(material('iceblock%d' % v, 'farm/icewall_c', 'farm/icewall_n', 'farm/icewall_s', ((.86, .96, 1.), (1, 1, 1), (.62, .82, .92))[v], rough=.9, metal=0, bump=.8, spec=1.5, flags=F_LEAF), .45), 2.2, 1.
# ---------------------------------------------------------------- pictures
def textures(save, assets, only=None):
    import os; from PIL import Image; from cook_farm import cloudy, wrap_noise, relief, half
    N = 1024; mix = lambda a, b, t: a + (np.array(b, np.float32) - a) * t[..., None]; y, x = np.mgrid[0:N, 0:N] / N; S = lambda a, b, v: smooth(a, b, v)
    def net(n, seed, wx=0., wy=0.):
        """hollows that tile: distance to the nearest of n x n points and to the border between two"""
        r = np.random.default_rng(seed); pt = r.random((n, n, 2)) * .8 + .1; X_, Y_ = (x + wx) * n, (y + wy) * n; i, j = np.floor(X_).astype(int), np.floor(Y_).astype(int); a = np.full((N, N), 9.); b = a.copy(); d_ = np.zeros((N, N))
        for u in (-1, 0, 1):
            for v in (-1, 0, 1): q = pt[(j + v) % n, (i + u) % n]; d = np.hypot(i + u + q[..., 0] - X_, j + v + q[..., 1] - Y_); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
        return a, b - a
    c1, c2, c3 = cloudy(N, 3, 1), cloudy(N, 9, 2), cloudy(N, 40, 3, 3); warp = (cloudy(N, 5, 4) - .5) * .12, (cloudy(N, 5, 5) - .5) * .12
    a1, e1 = net(11, 6, *warp); a2, e2 = net(26, 7, *warp); _, f1 = net(4, 8, warp[0] * 2.2, warp[1] * 2.2); _, f2 = net(9, 9, warp[1] * 1.6, warp[0] * 1.6)
    c9 = cloudy(N, 16, 19); white = S(.46, .68, c1 * .56 + c2 * .32 + c9 * .12 + .16 * (np.minimum(a1, 1) - .4) + .10 * (np.minimum(a2, 1) - .4)); crack = np.clip(1 - f1 / .022, 0, 1) * S(.42, .55, c2) + .7 * np.clip(1 - f2 / .030, 0, 1) * S(.5, .62, cloudy(N, 7, 10)); veil = np.clip(1 - f1 / .16, 0, 1) ** 2 * S(.45, .6, c2) * .45                # planes of old cracks in the clear ice, with a white veil beside them
    r = np.random.default_rng(3); bub = np.zeros((N, N))                   # strings of bubbles
    for k in range(2600):
        px, py = r.integers(0, N, 2); n = 1 + int(5 * r.random() ** 3); w = r.random() * .8 + .5
        for j in range(n):
            cy, cx = (py + j * int(6 + 5 * w)) % N, (px + int(j * (r.random() - .5) * 2)) % N; m = int(2 + 2 * w); yy, xx = np.mgrid[-m:m + 1, -m:m + 1]; v = np.clip(1.4 * w - np.hypot(yy * .8, xx) / 1.25, 0, 1); iy, ix = (cy + yy) % N, (cx + xx) % N; bub[iy, ix] = np.maximum(bub[iy, ix], v)
    dirt = np.zeros((N, N))
    for k, (at, w, a) in enumerate(((.17, .010, .7), (.205, .004, .9), (.23, .018, .4), (.55, .005, .9), (.575, .012, .55), (.60, .003, .8), (.86, .007, .7))): d = np.abs((y - at + (c1 - .5) * .13 + (c2 - .5) * .035 + .5) % 1 - .5); dirt = np.maximum(dirt, np.clip(1.3 - d / w, 0, 1) * a * S(.38, .56, cloudy(N, 11, 20 + k)))
    dirt = dirt * S(.36, .62, c3 * .6 + c9 * .4) * 1.05; clear = 1 - white
    if not only or 'icewall' in only:
        col = np.zeros((N, N, 3), np.float32) + np.float32((.43, .60, .66)); col = mix(col, (.29, .47, .56), S(.45, .62, cloudy(N, 4, 12)) * clear); col = mix(col, (.70, .80, .83), white * .80 + veil * clear); col = mix(col, (.92, .96, .98), np.clip(bub * (.35 + .5 * clear) + crack * .75, 0, 1)); col = mix(col, (.30, .275, .23), np.clip(dirt, 0, .9)); col *= (1 + (c3 - .5) * .10)[..., None]
        h = (np.minimum(a1, 1) ** 2 * .55 + np.minimum(a2, 1) ** 2 * .22 + c3 * .06 * white + dirt * .05 - crack * .06); rel = relief(h, 13.); s = np.dstack([1 - .25 * dirt - .12 * (1 - np.clip(a1, 0, 1)), np.clip(.10 + .34 * white + .6 * dirt + .25 * crack + .10 * c3, .06, 1), 0 * h, np.clip(1 - .55 * white - dirt, .1, 1)])
        q = np.sqrt(np.clip(1 - (rel ** 2).sum(2), .05, 1)); n = np.dstack([rel * .5 + .5, q * .5 + .5]); save('farm/icewall_c', col, 'color'); save('farm/icewall_n', n, 'normal'); save('farm/icewall_s', np.dstack([s[..., 0], s[..., 1], np.zeros_like(h), s[..., 3]])[::2, ::2], 'surf', n)
    if not only or 'icefrost' in only:
        a3, e3 = net(60, 13, *warp); fine = wrap_noise(N, 256, 14) * .5 + wrap_noise(N, 512, 15) * .5; h = (1 - np.minimum(a3, 1)) * .30 + fine * .45 + c2 * .8; rel = relief(h, 2.6); col = np.zeros((N, N, 3), np.float32) + np.float32((.80, .86, .89)); col = mix(col, (.62, .73, .79), S(.45, .7, c2)); col = mix(col, (.45, .43, .39), S(.60, .78, c1) * .5 * c3); col *= (.86 + .28 * fine)[..., None]; q = np.sqrt(np.clip(1 - (rel ** 2).sum(2), .05, 1)); n = np.dstack([rel * .5 + .5, q * .5 + .5])
        save('farm/icefrost_c', col, 'color'); save('farm/icefrost_n', n, 'normal'); save('farm/icefrost_s', np.dstack([.75 + .25 * fine, np.where(wrap_noise(N, 512, 16) > .93, .16, .78), 0 * h, .6 + 0 * h])[::2, ::2], 'surf', n)
    if not only or 'quarryrun' in only:
        f = lambda k: next((np.asarray(Image.open(q).convert('RGB').resize((N // 2, N // 2), Image.LANCZOS), np.float32) / 255 for q in (f'{assets}/surface/quarry_{k}.webp', f'{assets}/surface/granite_{k}.webp') if os.path.exists(q)), None); c, n, s = f('c'), f('n'), f('s')
        if c is None: c, n, s = np.full((N // 2, N // 2, 3), .5, np.float32), np.full((N // 2, N // 2, 3), .5, np.float32), np.full((N // 2, N // 2, 3), .8, np.float32)
        c = c * .45 + (c @ np.float32((.3, .59, .11)))[..., None] * np.float32((.57, .55, .53)); c9_ = cloudy(N, 18, 37); t = lambda v: np.tile(v, (2, 2, 1)); c, n, s = t(c).copy(), t(n), t(s).copy(); wob = (cloudy(N, 6, 30) - .5) * .16; g = np.random.default_rng(31).random((2, 64)); u = ((x + wob * .5) % 1) * 64; i = u.astype(int) % 64; q = u % 1; q = q * q * (3 - 2 * q); run = g[0][i] * (1 - q) + g[0][(i + 1) % 64] * q; u = ((x + wob * .3) % 1) * 20; i = u.astype(int) % 20; q = u % 1; q = q * q * (3 - 2 * q); wide = g[1][i] * (1 - q) + g[1][(i + 1) % 20] * q
        fade = .5 + .5 * np.cos(2 * PI * (y - wide)); tear = S(.34, .62, cloudy(N, 6, 35)); wet = S(.46, .78, wide * .60 + run * .26 + c9_ * .22 - .06) * (.25 + .75 * fade) * (.35 + .65 * tear); rust = S(.66, .84, (1 - wide) * .6 + run * .4) * (.25 + .75 * np.clip(1 - ((y + run) % 1) * 1.1, 0, 1)) * S(.3, .6, cloudy(N, 5, 33)); lime = S(.72, .90, run * .8 + c9_ * .2) * S(.45, .7, 1 - wide) * .5 * tear
        c = c * (1 - .60 * wet)[..., None]; c = mix(c, (.42, .24, .12), np.clip(rust * .85, 0, .85)); c = np.clip(mix(c, (.74, .73, .68), lime * .7) * 1.16, 0, 1); s[..., 1] = np.clip(s[..., 1] * (1 - .66 * wet) + .15 * rust, .10, 1)
        b = n[..., :2] * 2 - 1; hh = n[..., 2]; save('farm/quarryrun_c', c, 'color'); save('farm/quarryrun_n', np.dstack([n[..., :2], np.sqrt(np.clip(1 - (b ** 2).sum(2), .05, 1)) * .5 + .5]), 'normal'); save('farm/quarryrun_s', np.dstack([s[..., 0], s[..., 1], np.ones_like(hh), hh])[::2, ::2], 'surf', n)
# ---------------------------------------------------------------- where it stands
ICE = ['dry', 'foot', 'bed']
def enter(d, v, big):
    H = d.hut(v.of); x, y, z, _ = H.f[-1]; ROOM[v.name] = dict(lo=(v.x0 + x, v.low + y, v.z0 + z), hi=(v.x1 + x, v.top + y, v.z1 + z), big=big, holes={}); return H, (x, y, z)
def stands(name, H, a, sg, x, y, z):
    """how far the ice stands into the room beside a point of the world, and the coordinate of its face there"""
    X0, Y0, Z0, _ = H.f[0]; D = float(inward(np.array([[x + X0, y + Y0, z + Z0]]), name, a, sg)[0][0]); r = ROOM[name]; return D, (r['hi'] if sg > 0 else r['lo'])[a] - sg * D - (X0, Y0, Z0)[a]
def cave(d, v):
    """the lining of a room in the ice"""
    big = 1. if v.name == 'deep.icecave' else .42; H, o = enter(d, v, big); F = list(d.faces(v)); r = ROOM[v.name]
    for ax, sg, plane, a, b, u0, u1, w0, w1, holes, e in F: r['holes'][ax, sg] = [(h[0] + o[a], h[1] + o[a], h[2] + o[b], h[3] + o[b]) for h in holes]
    r['holes'] = {k: tuple(map(tuple, h)) for k, h in r['holes'].items()}
    for ax, sg, plane, a, b, *_ , holes, e in F:
        lo, hi = (v.x0, v.low, v.z0), (v.x1, v.top, v.z1); side = 'xyz'[ax] + ('+' if sg > 0 else '-')
        more = 1.1 * big if ax == 1 else 0.; top = 1.9 * big if ax != 1 else more; low = .2 if ax != 1 else more            # each face reaches behind its neighbours, for they give way
        for u0, u1, w0, w1 in cells(lo[a] - (more or .5), hi[a] + (more or .5), lo[b] - low, hi[b] + top, 1.7, 1.7, holes):
            g = np.array([(p, q) for p in np.linspace(u0, u1, 3) for q in np.linspace(w0, w1, 3)]); W = np.zeros((9, 3)); W[:, a], W[:, b] = g[:, 0] + o[a], g[:, 1] + o[b]; D = float(inward(W, v.name, ax, sg)[0].mean()); D = 0. if side == 'y-' else D if ax == 1 else max(D, 0.)
            d.piece(H, ax, sg, plane - sg * D, a, b, (u0, u1, w0, w1), 'icerock', 'ice', H.look(0, [*ICE, side, 'cave:' + v.name, *(['frost'] if side == 'y-' else [])], 0, .3), t=.3)
def rows(H, name, n, lo, hi, seed, x0, x1, z0, z1, keep=lambda x, z: True):
    """icicles under the roof, in rows that follow its folds"""
    C = H.look(0, [*ICE, 'fine'], 0, .1)
    for k in range(n):
        x, z = x0 + (x1 - x0) * h01(seed, k, 1), z0 + (z1 - z0) * h01(seed, k, 2); a = PI * (.25 + .5 * soft(np.array([[x, 3., z]]), 3.6, 5)[0]) * (1 if k % 5 else -1); L = .6 + .8 * h01(seed, k, 3); l = lo + (hi - lo) * h01(seed, k, 4) ** 2.6
        if not keep(x, z): l = min(l, .35)
        c, s = math.cos(a), math.sin(a); ys = [stands(name, H, 1, 1, x + c * q * L, 0, z - s * q * L)[1] for q in (-.4, 0, .4)]; y = min(ys)
        if max(ys) - y > .7: continue
        H.add('icicles', 'ice', C, (x, y - l / 2 + .16, z), (L, l, .10 + .16 * h01(seed, k, 5)), turn((-(ys[2] - ys[0]) * 0, 1, 0), a), on=[])
def icecave(d):
    v = d.by['deep.icecave']; H = d.hut(v.of); y = v.y0; C = H.look(0, ICE, 0, .2); roof = lambda x, z: stands(v.name, H, 1, 1, x, 0, z)[1]; way = lambda x, z, e=0.: (446 - 1 - e < z < 449.4 + e and x > -151.5 - e) or (z < 444.5 + e and -157.6 - e < x < -151.4 + e) or (-155.5 < x < -147 and abs(z - (440.5 + (x + 154.5) * .86)) < 1.7 + e)
    for x, z, w, h2 in ((-160.4, 451.4, 3.3, 0), (-148.3, 451.9, 2.3, 0), (-148.7, 442.4, 1.7, 0), (-156.4, 449.7, 1.9, 0), (-157.7, 450.9, 1.0, 0)):
        t = max(roof(x + a, z + b) for a in (-w * .4, 0, w * .4) for b in (-w * .4, 0, w * .4)) + .35; H.add('pillar', 'ice', C, (x, (y - .15 + t) / 2, z), (w, t - y + .15, w * .92), turn(Y, x), on=[]); H.add('ghost', 'ice', C, (x, y + 1.5, z), (w * .55, 3., w * .5), turn(Y, x), on=[]); H.add('mound', 'ice', C, (x, y + .16, z), (w * 1.7, .40, w * 1.6), turn(Y, x * 2), on=[]); H.boxnav(x - w * .36, x + w * .36, z - w * .36, z + w * .36, y, y + 2, 0)
        for k in range(9):                                                 # what drips beside it grows up beside it
            a = k * 2.4 + x; e = w * (.42 + .38 * h01('sg', x, k)); l = .18 + .95 * h01('sg', x, k, 1) ** 2.5; r = .09 + l * .20; u, q = x + e * math.cos(a), z + e * math.sin(a)
            if not way(u, q): H.add('spike', 'ice', C, (u, y + l / 2 - .05, q), (r, l, r), turn(Y, k), on=[])
        rows(H, v.name, 9, .5, 2.4, ('rp', x), x - w * .9, x + w * .9, z - w * .9, z + w * .9)
    rows(H, v.name, 150, .18, 2.1, 'cv', v.x0 + .9, v.x1 - .9, v.z0 + .9, v.z1 - .9, lambda x, z: not way(x, z, .4)); rows(H, v.name, 60, .5, 2.6, 'cw', v.x0 + .5, v.x0 + 3.2, v.z0 + .6, v.z1 - .6); rows(H, v.name, 40, .4, 1.9, 'cx', v.x0 + .8, v.x1 - .8, v.z1 - 2.6, v.z1 - .5)
    C2 = H.look(0, [*ICE, 'fine'], 0, .1); H.add('icicles', 'ice', C2, (-154.5, y + 2.36, 440.42), (2.5, .50, .12), on=[]); H.add('icicles', 'ice', C2, (-146.42, y + 2.36, 447.2), (2.3, .46, .12), turn(Y, PI / 2), on=[]); H.add('hoar', 'ice', C2, (-154.5, y + 2.60, 440.36), (3.2, .045, .10), on=[]); H.add('hoar', 'ice', C2, (-146.36, y + 2.60, 447.2), (3., .045, .10), turn(Y, PI / 2), on=[])
    for k in range(54):                                                    # a piece of the roof came down in the south-west corner of the way in: slabs on slabs, crumbs round them
        q = h01('fl', k) ** .7; a = 2 * PI * h01('fl', k, 1); far = k >= 34; x, z = (-159.6 + 2.6 * q * math.cos(a), 443.0 + 2.1 * q * math.sin(a)) if not far else (v.x0 + 1. + 15 * h01('fl', k, 2), v.z0 + 1. + 14 * h01('fl', k, 3)); s = (.16 + 1.25 * h01('fl', k, 4) ** 2.2 * (1.25 - q)) if not far else .08 + .42 * h01('fl', k, 4) ** 2
        if way(x, z, s * .5): continue
        up = max(0., (1 - q) * .55) if not far else 0; H.add('floe', 'ice', C, (x, y + up + s * .18, z), (s * 1.25, s * (.34 + .4 * h01('fl', k, 5)), s), turn((math.cos(k), .0, math.sin(k)), (.15 + .5 * h01('fl', k, 6)) * (not far)) if k % 2 else turn(Y, a * 2), on=[]); s > .55 and H.boxnav(x - s * .5, x + s * .5, z - s * .5, z + s * .5, y, y + s * .5, 0 if s > 1 else 4)
    for k in range(26):                                                    # frost and snow that drifted to the foot of the walls
        q = k / 26; x, z = ((v.x0 + .7, v.z0 + 1 + 14 * h01('sn', k)), (v.x1 - .7, v.z0 + 1 + 14 * h01('sn', k)), (v.x0 + 1 + 15 * h01('sn', k), v.z1 - .7), (v.x0 + 1 + 15 * h01('sn', k), v.z0 + .7))[k % 4]; w = 1.1 + 1.5 * h01('sn', k, 1)
        if not way(x, z, .3): H.add('mound', 'ice', H.look(0, [*ICE, 'frost'], 0, .2), (x, y + .12, z), (w * 1.4, .28 + .2 * h01('sn', k, 2), w), turn(Y, 0 if k % 4 > 1 else PI / 2), on=[])
    for x, z, a, b in ((-153.2, 446.4, 8.6, 4.6), (-149.9, 450.6, 4., 2.4), (-159.0, 454.2, 3.8, 2.2), (-157.6, 447.0, 3.4, 2.6)): H.add('mound', 'ice', H.look(0, [*ICE, 'pool'], 0, .1), (x, y + .02, z), (a, .07, b), turn(Y, .3 * x), on=[])      # what melted ran together and froze again
    from farm_deep_dress import Room
    r = Room(d, v.name); [r.fx('drip', x, 6.2, z) for x, z in ((-1.4, -1.6), (3.6, 1.7), (-4.2, 5.))]; r.done()
    for x, z, t, w in ((-161.9, 448.6, (-158.4, 279.5, 446.6), 150), (-151.6, 454.9, (-154.2, 280.2, 450.6), 150), (-147.2, 444.6, (-151.4, 280., 446.4), 120)): lamp_up(d, H, x, y, z, t, w, 'd3-ice')
def lamp_up(d, H, x, y, z, to, power, of, reach=1.):
    """a small lamp on the floor that looks up at the rock: without it a roof is only a black lid"""
    a = math.atan2(to[0] - x, to[2] - z); H.push(x, y, z, a); K = H.look('#c9a227', ICE, .3, .5); b = H.add('box', 'painted', K, (0, .20, 0), (.30, .22, .12), turn(X, -.7), on=[]); H.add('pipe', 'steel', H.look('#2d3133', ICE, .3, .5), (0, .05, 0), (.36, .03, .03), on=[]); H.add('box', 'electronics', H.look('#ffffff', ['in', 'dry', 'foot', 'bed', 'bulb', 'fine'], 0, .05), (0, .245, .05), (.24, .15, .012), turn(X, -.7), on=[b]); H.pop()
    d.reds = getattr(d, 'reds', []); d.reds.append(dict(kind='up', at=[x, y + .42, z], to=list(to), power=power, on=1, place=of))
# ---------------------------------------------------------------- the quarry
def broken(R, side):
    """some blocks are split once more, upright or across, never in the middle: a wall of equal squares looks like tiles"""
    out = []
    for r in R:
        q = h01('br', side, *(round(t, 1) for t in r)); w, h = r[1] - r[0], r[3] - r[2]; f = .26 + .48 * h01(q)
        if q < .30 and h > 2.2: m = r[2] + h * f; out += [(r[0], r[1], r[2], m), (r[0], r[1], m, r[3])]
        elif q < .62 and w > 2.6: m = r[0] + w * f; out += [(r[0], m, r[2], r[3]), (m, r[1], r[2], r[3])]
        else: out.append(r)
    return out
def quarry(d, v):
    """walls of blocks: courses as high as a man could drill, split along rows of holes; low down dressed, higher up torn and full of ledges"""
    H = d.hut(v.of); lo, hi = (v.x0, v.low, v.z0), (v.x1, v.top, v.z1); fronts = []
    def one(ax, sg, plane, a, b, r, out_, deep_, way, *t): 
        f = plane + sg * out_; q = [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2]; T = max(.15, deep_ - out_); c, s = [0, 0, 0], [0, 0, 0]; c[ax] = f + sg * T / 2; s[ax] = T; c[a], c[b] = q; s[a], s[b] = r[1] - r[0], r[3] - r[2]; H.add('block', 'stone', H.look(0, [*ICE, 'xyz'[ax] + ('+' if sg > 0 else '-'), way, *t], 0, .4), c, s, on=[]); fronts.append((ax, sg, f, r, out_))
    for ax, sg, plane, a, b, u0, u1, w0, w1, holes, e in d.faces(v):
        side = 'xyz'[ax] + ('+' if sg > 0 else '-'); k0 = h01(side)
        if side == 'y-':                                                   # the bed under the black water stays as it was
            for r in cells(u0, u1, w0, w1, 3.6, 3.6, holes): d.piece(H, ax, sg, plane, a, b, r, 'crag', 'stone', H.look(0, [*ICE, side, 'calm', 'skin:quarry'], 0, .3), t=.3)
            continue
        if side == 'y+':
            for r in cells(lo[a], hi[a], lo[b], hi[b], 5.4, 4.2, holes, 1.):
                m = (r[0] + r[1]) / 2, (r[2] + r[3]) / 2; q = h01('roof', *map(round, m)); low = q < .16 and not (abs(m[0] + 88) < 7 and abs(m[1] - 440) < 6) and r[2] > 424; o = -.30 - .5 * h01(q) if low else .02 + .22 * h01(q, 1) if q < .6 else .5 + 1.2 * h01(q, 2); one(ax, sg, plane, a, b, r, o, 2.1, 'torn' if q > .3 else 'sawn', *(['run'] if h01(q, 3) < .35 else []))
            continue
        quay = {'z-': 276.6, 'x-': 276.6, 'x+': 276.6}.get(side, 270.6); H0 = [q for q in (quay, 280.1, 283.75) if q < hi[1]]; U = [lo[a]] + [lo[a] + (hi[a] - lo[a]) * (i + .30 * (h01(side, i) - .5)) / n for n in [round((hi[a] - lo[a]) / 4.6)] for i in range(1, n)] + [hi[a]]
        for i, (p, q) in enumerate(zip(U, U[1:])):
            j = .55 * (h01(side, i, 'j') - .5); V = [lo[1], quay, 280.1 + (j if side != 'z-' else 0), 283.9 + (0 if side == 'z-' else 2 * j), hi[1]]
            for w, (y0, y1) in enumerate(zip(V, V[1:])):
                for r in broken(cells(p, q, y0, y1, 5., 3.6 if w else 3.4, holes, .5), side):
                    if min(r[1] - r[0], r[3] - r[2]) < .03: continue
                    c = h01('blk', side, *(round(t, 1) for t in r)); near = any(r[0] < h[1] + .2 and r[1] > h[0] - .2 and r[2] < h[3] + .2 and r[3] > h[2] - .2 for h in holes); behind = side == 'z-' and y1 > 284 or side == 'z+' and y1 < 277 and r[1] > -68.8 or side == 'x+' and y1 < 276.7 and r[1] > 457
                    if near or behind or y0 < quay and y1 <= quay + .01 and r[3] > 272.3 and side != 'z+': o = .0 + .05 * h01(c, 1)
                    else: o = .10 * h01(c, 1) if c < .34 else .25 + .30 * h01(c, 1) if c < .68 else .65 + .55 * h01(c, 1) if c < .90 else -.10 - (.45 if side == 'z+' and y0 > 270 or y0 > 280 else .05) * h01(c, 1)
                    way = 'sawn' if c * 7 % 1 < (.30 if w == 0 else .12) else 'drill' if c * 13 % 1 < (.75 if w < 3 else .45) else 'torn'
                    one(ax, sg, plane, a, b, r, o, .24 if behind else .5 if near else 1.75, way, *(['run'] if c * 29 % 1 < .34 else []))
    # two pillars the quarrymen left standing to carry the roof, out in the water
    for x, z, w in ((-100.6, 454.0, 4.0), (-76.0, 453.4, 4.4)):
        for sx, sz in ((0, -1), (0, 1), (-1, 0), (1, 0)):
            ax, sg = (0, -sx) if sx else (2, -sz); a = 2 if ax == 0 else 0; m = (x, z)[a // 2 if a else 0]; plane = (x if ax == 0 else z) - sg * w / 2; y0 = lo[1]; k = 0
            while y0 < hi[1] + .3:
                y1 = min(y0 + 2.3 + 1.2 * h01('pl', x, k), hi[1] + 1.4); q = h01('pl', x, k, sx, sz); f = .55 * (y1 > hi[1] - 1.5) ; one(ax, sg, plane, a, 1, (m - w / 2 - .02 - f * .5, m + w / 2 + .02 + f * .5, y0, y1), -f * .5 + .30 * h01(q, 1) * (k > 0), w * .48, 'drill' if q < .6 else 'torn', *(['run'] if q * 5 % 1 < .5 else [])); y0 = y1; k += 1
    return fronts
def hall(d):
    """what lies and hangs about in it: fallen blocks, bolts with rust under them, a tongue of ice, lamps that look up"""
    H = d.hut('d3-hall'); S = H.look(0, ICE, 0, .5); L3, W = 272.5, 272.0; I = lambda *t: H.look('#6a4a38', [*ICE, 'skin:rustplate', *t], .4, .9)
    for k, (x, z, s, up) in enumerate(((-105.2, 457.2, 2.5, .7), (-103.0, 458.4, 1.8, 1.3), (-106.8, 455.6, 1.4, .1), (-90.4, 457.6, 2.8, .6), (-88.2, 456.6, 1.7, -.1), (-91.2, 455.0, 1.2, -.2), (-81.6, 457.9, 2.2, .3), (-79.8, 456.4, 1.3, -.2), (-71.2, 450.6, 1.5, -.2), (-98.0, 451.0, 1.3, -.2), (-72.6, 456.8, 2.0, .3), (-93.6, 425.6, 1.4, -.35), (-76.6, 426.4, 1.7, -.2))): H.add('floe', 'stone', S, (x, W + up * .6 - .15, z), (s * 1.3, s * .78, s), turn((math.cos(k), .25, math.sin(k)), .16 + .5 * h01('fb', k)), on=[])        # blocks that fell or were never fetched, half in the water
    for k, (x, z, s, yaw) in enumerate(((-110.7, 421.6, 1.05, .2), (-110.9, 420.3, .8, .9), (-65.2, 458.6, 1.2, .15), (-66.6, 458.9, .9, .6), (-65.0, 457.2, .7, 1.), (-109.8, 422.0, .5, .4))): H.add('floe', 'stone', S, (x, L3 + s * .36, z), (s * 1.35, s * .74, s * .9), turn(Y, yaw), on=[]); H.boxnav(x - s * .65, x + s * .65, z - s * .55, z + s * .55, L3, L3 + s * .74, 4)
    for k in range(34): z = 418.5 + 41 * h01('cr', k); w = k % 3; x = (-111.6 + .5 * h01('cr', k, 1), -64.4 - .5 * h01('cr', k, 1), -111 + 46 * h01('cr', k, 1))[w]; z = 418.3 + .35 * h01('cr', k, 2) if w == 2 else z; s = .06 + .26 * h01('cr', k, 3) ** 2.4; z < 449 and H.add('chunk', 'stone', S, (x, L3 + s * .25, z), (s * 1.3, s * .8, s), turn(Y, k), on=[])
    for k in range(38):                                                    # bolts in the roof, a square plate under each, some with a strap to the next
        x, z = -110 + 5.05 * (k % 10) + 1.2 * (h01('bo', k) - .5), 420.5 + 9.6 * (k // 10) + 1.6 * (h01('bo', k, 1) - .5); H.add('box', 'iron', I(), (x, 287.50, z), (.30, .03, .30), turn(Y, k), on=[]); H.add('pipe', 'iron', I(), (x, 287.75, z), (.04, .7, .04), on=[])
        if k % 3 == 0 and k % 10 < 9: H.add('plate', 'iron', I(), (x + 2.5, 287.53, z), (5.2, .012, .20), turn(Z, .01), on=[])
    C = H.look(0, [*ICE, 'fine'], 0, .1)
    for k in range(30): x, z = -111 + 46 * h01('li', k), 424 + 35 * h01('li', k, 1); l = .3 + 1.5 * h01('li', k, 2) ** 2; H.add('cone', 'stone', S, (x, 287.75 - l / 2, z), (.10 + .16 * l, l, .10 + .16 * l), turn(Z, PI), on=[])       # lime that drips
    for z0, n in ((443.8, 7), (450.2, 5)): [H.add('icicles', 'ice', C, (-111.72, 276.7 + 1.1 * h01('hi', k) - .5, z0 + .8 * k), (.95, .7 + 1.6 * h01('hi', k, 1), .22), turn(Y, PI / 2), on=[]) for k in range(n)]      # over the way to the ice the wall is hung with it
    [H.add('mound', 'ice', S, (-111.4, L3 + .12, z), (1.5, .34, .9), turn(Y, PI / 2), on=[]) for z in (445., 449.)]
    y = L3
    for x, z, t, w in ((-111.2, 430.2, (-108., 286.5, 434.), 2000), (-64.8, 444.4, (-70., 286.5, 440.), 2000), (-94.6, 445.4, (-100.6, 284., 452.), 2300), (-81.4, 445.4, (-76.6, 284., 451.6), 2300), (-94.4, 418.7, (-92., 286.8, 426.), 1500), (-78.6, 418.7, (-80., 286.8, 426.), 1500)): lamp_up(d, H, x, y, z, t, w, 'd3-hall')
def tunnel(d):
    """rows of icicles along both sides of the tunnel's roof, frost on its pins and timbers, drifts at its feet"""
    v = d.by['deep.icetunnel']; H = d.hut(v.of); C = H.look(0, [*ICE, 'fine'], 0, .1); m, w = (v.x0 + v.x1) / 2, v.x1 - v.x0; a = math.atan2(v.y1 - v.y0, v.z1 - v.z0)
    for k in range(64): z = v.z0 + .8 + (v.z1 - v.z0 - 1.6) * (k + .5 * h01('tn', k)) / 64; e = 1 if k % 2 else -1; l = .16 + .75 * h01('tn', k, 1) ** 2.4; H.add('icicles', 'ice', C, (m + e * (w / 2 - .06 - .30 * h01('tn', k, 2) ** 2), v.at(z) + v.h - l / 2 + .10, z), (.95, l, .16), turn(Y, PI / 2), on=[])
    for k in range(20): z = v.z0 + 1.4 + (v.z1 - v.z0 - 2.6) * h01('ts', k); e = 1 if k % 2 else -1; H.add('mound', 'ice', H.look(0, [*ICE, 'frost'], 0, .2), (m + e * (w / 2 - .08), v.at(z) + .06, z), (1.7, .30, .75), turn(Y, PI / 2), on=[])
    for k in range(8): z = v.z0 + 4.2 + 7.1 * k; H.add('hoar', 'ice', C, (m, v.at(z) + v.h - .10, z), (w - .1, .06, .16), on=[]); [H.add('hoar', 'ice', C, (m + u * (w / 2 - .13), v.at(z) + v.h - .55, z), (.8, .05, .15), turn(Z, PI / 2), on=[]) for u in (-1, 1)]
def furnish(d):
    for f in (icecave, hall, tunnel): f(d)
def seal(d):
    t = stamp()                                                            # a change here makes every part anew that is shaped here
    for H in d.H.values():
        used = {p[2] for p in H.b['parts'] if takes(p)}
        for i in used: H.b['looks'][i][1] = [*H.b['looks'][i][1], t]
