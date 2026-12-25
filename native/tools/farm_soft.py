"""Shapes that are neither boards nor pipes: beds, blankets, pillows, coats on a hook, painted letters. A part carries the tag 'shape:NAME[:more]' and gets its form here, called by shape_of() in cook_farm.py; its box stays what bodies and bullets meet.
Every function gives points, normals, metres on the cloth, corners, and how dark a fold is (0 .. 1)."""
import gzip, json, math, zlib
import numpy as np
from pathlib import Path
LETTERS = {}
def h01(*k): return (zlib.crc32(repr(k).encode()) & 0xffffff) / 0xffffff
def letters():
    if not LETTERS: LETTERS.update(json.loads(gzip.decompress((Path(__file__).resolve().parent.parent / 'data/farm/letters.json.gz').read_bytes())))
    return LETTERS
def width(words, h, font='B', gap=.04):
    """metres of a line of capitals h high"""
    F = letters()[font]; return sum((F.get(c) or F[' '])[0] + gap for c in words) * h - gap * h
def quads(a, b, base=0): i = (np.arange(a - 1)[:, None] * b + np.arange(b - 1)).ravel() + base; return np.stack([i, i + 1, i + b + 1, i, i + b + 1, i + b], 1).reshape(-1, 3)
def grid_normals(G): n = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); return n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-12)
def welded(P, I):
    """soft normals over all corners that lie at the same place"""
    key = np.unique(np.round(P, 4), axis=0, return_inverse=True)[1].ravel(); F = np.zeros((key.max() + 1, 3)); g = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(F, key[I[:, k]], g)
    N = F[key]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def two_sided(G, UV, E, t, up):
    """cloth of thickness t with G as its outer face (up: roughly where that looks); both faces meet at the hem"""
    n = grid_normals(G); n = n if (n * up).sum(2).mean() > 0 else -n; Q = G - n * t; Q[0], Q[-1], Q[:, 0], Q[:, -1] = G[0], G[-1], G[:, 0], G[:, -1]; g = quads(*G.shape[:2]); P = G.reshape(-1, 3); k = np.cross(P[g[:, 1]] - P[g[:, 0]], P[g[:, 2]] - P[g[:, 0]]); g = g if (k * n.reshape(-1, 3)[g[:, 0]]).sum() > 0 else g[:, ::-1]; m = len(P)
    return np.concatenate([P, Q.reshape(-1, 3)]), np.concatenate([n.reshape(-1, 3), -n.reshape(-1, 3)]), np.concatenate([UV.reshape(-1, 2)] * 2), np.concatenate([g, g[:, ::-1] + m]), np.concatenate([E.ravel(), np.full(m, .45)])
def join(L):
    P, N, U, I, E = [], [], [], [], []; b = 0
    for p, n, u, i, e in L: P.append(p); N.append(n); U.append(u); I.append(i + b); E.append(e); b += len(p)
    return np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I).ravel(), np.concatenate(E)
# ---------------------------------------------------------------- beds
def spread(s, lod, seed, off, how='made', more=''):
    """a blanket over a mattress s[0] wide: flat on top, over both edges and down; how: made, thrown (pulled off toward the foot, a heap at its upper edge, one side to the floor), slept (made and then lain on). +z is where the head lies"""
    q = [h01(seed, 71, k) * 6.283 for k in range(9)]; hw, l = s[0] / 2, s[2]; r = .05; deep = float(more) if more else .17; A = {'made': .0055, 'slept': .013, 'thrown': .020, 'sheet': .003}[how]
    dl, dr = deep * (.8 + .4 * h01(seed, 72)), deep * (.8 + .4 * h01(seed, 73))
    if how == 'thrown': dl, dr = (.42, .05) if h01(seed, 74) < .5 else (.05, .42)
    arc = r * math.pi / 2; flat = hw - r; k = [1., .62, .28, .0]; mid = {0: [-.9, -.78, -.65, -.52, -.39, -.26, -.13, 0., .13, .26, .39, .52, .65, .78, .9], 1: [-.7, -.2, .3, .75], 2: [-.4, .4], 3: [0.]}[lod]; k = k if lod < 1 else [1., .3, 0.] if lod < 2 else [1., 0.]
    U = [-(flat + arc + dl * v) for v in k] + ([-(flat + arc * .5)] if lod < 2 else []) + [flat * v for v in [-1] + mid + [1]] + ([flat + arc * .5] if lod < 2 else []) + [flat + arc + dr * v for v in k[::-1]]
    nv = {'sheet': [8, 3, 2, 2]}.get(how, [33, 9, 4, 2])[lod]; u, v = np.meshgrid(np.array(U), np.linspace(0, 1, nv)); a = np.abs(u); sg = np.sign(u); th = np.clip((a - flat) / r, 0, math.pi / 2); d = np.maximum(a - flat - arc, 0); drop = np.where(u < 0, dl, dr) + 1e-6
    ext = .09 if how != 'sheet' and lod < 3 else 0.; z = -l / 2 - ext + (l + ext) * v                              # its lower end goes over the foot of the bed
    if how == 'thrown': top = l * (.52 + .20 * u / hw * (1 if q[0] > 3 else -1)) + ext; z = -l / 2 - ext + top * (1 - (1 - v) ** 1.15)
    d = d * (1 + .16 * np.sin(z * 4.1 + q[1]) + .10 * np.sin(z * 9.7 + q[2])); x = sg * (np.minimum(a, flat) + r * np.sin(th) + .05 * d); y = -r * (1 - np.cos(th)) - d; nx, ny = sg * np.sin(th), np.cos(th); on = np.clip(1 - d / drop, 0, 1)
    h = A * (np.sin(x * 9 + z * 5 + q[3]) + .7 * np.sin(z * 13 - x * 6 + q[4]) + .5 * np.sin(x * 21 + z * 17 + q[5])); h = h * (.35 + .65 * on) + (1 - on) * .012 * (np.sin(z * 19 + q[6]) + .5 * np.sin(z * 31 + q[7]))
    if how == 'slept': h = h - .014 * np.exp(-(x / .20) ** 2) * np.exp(-((z - .1) / .55) ** 2) + .016 * np.exp(-((x - .24 * math.copysign(1, q[8] - 3)) / .06) ** 2) * (.6 + .4 * np.sin(z * 5 + q[1]))
    if how == 'thrown': e = np.clip((v - .30) / .70, 0, 1); w = v * 17 + 1.6 * np.sin(x * 5 + q[1]) + q[2]; h = h + e * on * (.030 + .050 * (np.sin(w) * .5 + .5) ** 1.4) + .030 * e ** 3 * on
    if how in ('made', 'slept'): h = h + .012 * np.clip((v - .90) / .05, 0, 1) * on                                                  # turned down: twice as thick there
    if how == 'sheet': h = h + .004
    h = h + .012; foot = -l / 2 + .02; e = np.maximum(foot - z, 0) if how != 'sheet' else 0 * z; y = y - np.maximum(e - .02, 0); z = np.maximum(z, foot - .02 - .004 * np.minimum(e / .05, 1)); G = np.stack([x + nx * h, y + ny * h * (1 - np.clip(e / .03, 0, 1) * .4) + s[1] / 2, z], 2); lap = h - sum(np.roll(np.roll(np.pad(h, 1, 'edge'), i, 0), j, 1)[1:-1, 1:-1] for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))) / 4; E = np.clip(-lap / (A * 1.4 + (.02 if how == 'thrown' else 0)) * (3 if lod == 0 else 1), 0, 1); E = sum(np.roll(np.roll(np.pad(E, 1, 'edge'), i, 0), j, 1)[1:-1, 1:-1] for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9 * .30 + .22 * np.clip(d / .2, 0, 1); up = np.stack([nx, ny, 0 * nx], 2)
    P, N, UV, I, E = two_sided(G, np.stack([u, z], 2) + off, E, .007 if how != 'sheet' else .003, up); return P, N, UV, I.ravel(), E
def pillow(s, lod, seed, off):
    """filled feathers: thick in the middle, a pinched seam, corners like ears, the hollow of a head"""
    nu, nv = [(13, 10), (8, 6), (5, 4), (3, 3)][lod]; q = [h01(seed, 81, k) for k in range(8)]; g = lambda n: np.sin(np.linspace(-1, 1, n) * math.pi / 2); u, v = np.meshgrid(g(nu), g(nv)); L = []
    x = s[0] / 2 * u * (1 - .055 * (1 - v ** 2) * np.abs(u)); z = s[2] / 2 * v * (1 - .10 * (1 - u ** 2) * np.abs(v)); f = np.clip(1 - np.abs(u) ** 2.6, 0, 1) ** .55 * np.clip(1 - np.abs(v) ** 2.4, 0, 1) ** .55
    head = np.exp(-((u - .5 * (q[0] - .5)) / .42) ** 2 - ((v - .3 * (q[1] - .5)) / .55) ** 2); ang = np.arctan2(v, u); fold = np.sin(ang * 5 + q[2] * 6 + 3 * np.hypot(u, v)) * np.hypot(u, v) * .11 + np.sin(u * 7 + v * 4 + q[3] * 6) * .05
    for sg in (1, -1): y = sg * s[1] / 2 * f * (1 + (fold if sg > 0 else 0) - (.34 * head if sg > 0 else .1)) - (s[1] * .10 if sg < 0 else 0) * f; G = np.stack([x, y, z], 2); g_ = quads(nv, nu); L.append((G.reshape(-1, 3), g_ if sg < 0 else g_[:, ::-1], np.clip(-fold * 3, 0, .6).ravel() + .15 * (1 - f.ravel())))
    P = np.concatenate([L[0][0], L[1][0]]); I = np.concatenate([L[0][1], L[1][1] + len(L[0][0])]); k = np.cross(P[I[0, 1]] - P[I[0, 0]], P[I[0, 2]] - P[I[0, 0]]); mid = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); half = len(L[0][1])
    if mid[:half, 1].sum() < 0: I[:half] = I[:half, ::-1]
    if mid[half:, 1].sum() > 0: I[half:] = I[half:, ::-1]
    return P, welded(P, I), P[:, [0, 2]] + off, I.ravel(), np.concatenate([L[0][2], L[1][2]])
def mattress(s, lod, seed, off):
    """ticking over horsehair: tufts in two rows, a seam like a cord round both edges, lower where people lay"""
    nu, nv = [(11, 21), (6, 10), (3, 5), (2, 2)][lod]; hx, hy, hz = np.array(s) / 2; r = .028; q = h01(seed, 91) * 6.283; u, v = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nv)); x, z = u * (hx - r), v * (hz - r); h = np.zeros_like(x); E = np.zeros_like(x)
    if lod < 2:
        for a in (-.5, 0, .5):
            for b in np.arange(-.8, .81, .32): w = np.exp(-((x - a * hx) ** 2 + (z - b * hz) ** 2) / .045 ** 2); h -= .015 * w; E += .5 * w
        h += .006 * np.sin(x * 11 + z * 3 + q) * (1 - u ** 4) * (1 - v ** 4) - .012 * np.exp(-(u / .55) ** 2 - ((v - .05) / .6) ** 2); E += .22 * np.clip(np.sin(x * 7 + q * 3) * np.sin(z * 4.3 + q * 5) + .5 * np.sin(z * 11 + x * 9 + q) - .35, 0, 1)      # stains
    ring = [(0, i) for i in range(nu)] + [(j, nu - 1) for j in range(1, nv)] + [(nv - 1, i) for i in range(nu - 2, -1, -1)] + [(j, 0) for j in range(nv - 2, 0, -1)]; a, b = np.array(ring).T; X, Z = x[a, b], z[a, b]; ox = np.where(b == 0, -1., np.where(b == nu - 1, 1., 0)); oz = np.where(a == 0, -1., np.where(a == nv - 1, 1., 0)); c = np.hypot(ox, oz); ox, oz = ox / c, oz / c
    per = np.concatenate([[0], np.cumsum(np.hypot(np.diff(np.append(X, X[0])), np.diff(np.append(Z, Z[0]))))]); prof = [(0, hy), (r * .72, hy - .001), (r * 1.18, hy - .010), (r * 1.10, hy - .021), (r * .84, hy - .028), (r * 1.12, 0), (r * .84, -hy + .028), (r * 1.18, -hy + .012), (r * .5, -hy)] if lod == 0 else [(0, hy), (r, hy - .012), (r * 1.05, 0), (r, -hy + .012), (r * .5, -hy)] if lod < 2 else [(0, hy), (r, hy - .02), (r, -hy)]
    G = np.stack([np.stack([np.append(X + ox * e, (X + ox * e)[0]), np.full(len(X) + 1, y), np.append(Z + oz * e, (Z + oz * e)[0])], 1) for e, y in prof]); g = quads(*G.shape[:2]); P2 = G.reshape(-1, 3); k = np.cross(P2[g[:, 1]] - P2[g[:, 0]], P2[g[:, 2]] - P2[g[:, 0]]); g = g if (k * P2[g[:, 0]] * [1, 0, 1]).sum() > 0 else g[:, ::-1]
    P1 = np.stack([x, h + hy, z], 2).reshape(-1, 3); g1 = quads(nv, nu); k = np.cross(P1[g1[:, 1]] - P1[g1[:, 0]], P1[g1[:, 2]] - P1[g1[:, 0]]); g1 = g1 if k[:, 1].sum() > 0 else g1[:, ::-1]; low = np.array([[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]) * [.97, 1, .98]; P = np.concatenate([P1, P2, low]); m = len(P1) + len(P2); I = np.concatenate([g1, g + len(P1), np.array([[0, 1, 2], [0, 2, 3]]) + m]); yy = np.array([p[1] for p in prof])
    side = np.clip(.12 + .25 * (np.abs(yy) > hy - .035) * (np.abs(yy) < hy - .024), 0, 1) if lod == 0 else np.full(len(prof), .1); UV = np.concatenate([P1[:, [0, 2]], np.stack([np.tile(per, len(prof)), np.repeat(yy, len(per))], 1), low[:, [0, 2]]]); return P, welded(P, I), UV + off, I.ravel(), np.concatenate([np.clip(E, 0, .6).ravel(), np.repeat(side, len(per)), np.full(4, .5)])
def folded(s, lod, seed, off, n=5):
    """a blanket folded square and laid down: layers with a round back, none quite over the other"""
    L = []; t = s[1] / n; m = [4, 2, 1, 1][lod]
    for k in range(n if lod < 2 else 1):
        if lod > 1: t = s[1]
        y0 = -s[1] / 2 + t * k; w, d = s[0] * (1 - .05 * h01(seed, k, 1)), s[2] * (1 - .05 * h01(seed, k, 2)); ox, oz = (h01(seed, k, 3) - .5) * .022, (h01(seed, k, 4) - .5) * .022; r = t * .5; a = np.linspace(-math.pi / 2, math.pi / 2, m + 1); o = [(d / 2 - r + r * math.cos(b), r + r * math.sin(b) * 1.04) for b in a] + ([(0, 2 * r + (.006 if k == n - 1 else 0))] if lod == 0 else []) + [(-d / 2 + r - r * math.cos(b), r + r * math.sin(b) * 1.04) for b in a[::-1]]; o = np.array(o); c = len(o)
        for b in range(1): X_ = np.linspace(-w / 2, w / 2, [5, 2, 2, 2][lod]); G = np.stack([np.stack([np.full(c, x_), o[:, 1] + (.004 * math.sin(x_ * 9 + k * 2 + seed_(seed)) if lod == 0 else 0), o[:, 0]], 1) for x_ in X_]) + [ox, y0, oz]; g = quads(*G.shape[:2]); P = G.reshape(-1, 3); q = np.cross(P[g[:, 1]] - P[g[:, 0]], P[g[:, 2]] - P[g[:, 0]]); g = g if (q * (P[g[:, 0]] - [ox, y0 + r, oz]) * [0, 1, 1]).sum() > 0 else g[:, ::-1]; run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]); L.append((P, welded(P, g), np.stack([np.repeat(X_, c), np.tile(run, len(X_))], 1) + off, g, np.tile(np.clip(.5 - np.abs(o[:, 1] / t - .5), 0, 1) * 0 + .55 * (np.minimum(o[:, 1], t - o[:, 1]) < t * .12) * (np.abs(o[:, 0]) > d / 2 - r * 1.5), len(X_))))
        for sg in (-1, 1): P = np.concatenate([[[sg * w / 2 + ox, y0 + r, oz]], np.stack([np.full(c, sg * w / 2 + ox), o[:, 1] + y0, o[:, 0] + oz], 1)]); i = np.arange(1, c); g = np.stack([np.zeros(c - 1, int), i, i + 1], 1); q = np.cross(P[g[:, 1]] - P[g[:, 0]], P[g[:, 2]] - P[g[:, 0]]); g = g if q[:, 0].sum() * sg > 0 else g[:, ::-1]; L.append((P, np.tile([float(sg), 0, 0], (len(P), 1)), P[:, [2, 1]] + off, g, np.append(.0, np.full(c, .35))))
    return join(L)
def seed_(seed): return h01(seed, 5) * 6.283
# ---------------------------------------------------------------- clothes
def coat(s, lod, seed, off, long='coat'):
    """a coat on a hook: it hangs by its loop, so the collar stands up, the shoulders fall, the sleeves hang down before it, the folds open toward the hem. The wall is at +z"""
    q = [h01(seed, 61, k) for k in range(12)]; kx, h, kz = s[0] / .50, s[1], s[2] / .20; na, ny = [(22, 13), (12, 8), (7, 5), (5, 3)][lod]; T = np.linspace(0, 1, ny) ** 1.25; th = np.linspace(0, 1, na) * 2 * math.pi; th = th - (.62 if lod == 0 else .3) * np.sin(th - 4.712389); th[-1] = th[0] + 2 * math.pi; t, a = np.meshgrid(T, th, indexing='ij'); f = lambda P: np.interp(t, *zip(*P)) * kx; L = []
    W = f(((0, .058), (.045, .085), (.075, .066), (.13, .150), (.20, .182), (.5, .172), (1, .225))); D = f(((0, .034), (.045, .062), (.075, .046), (.13, .060), (.25, .070), (1, .092))) / kx * kz; c, k = np.cos(a), np.sin(a); fold = .5 * np.sin(a * 5 + q[0] * 6 + t * 1.2) + .35 * np.sin(a * 9 + q[1] * 6 - t * 1.5) + .25 * np.sin(a * 3 + q[2] * 6); g = np.clip((t - .10) / .9, 0, 1); amp = .020 * g ** .7
    x = W * np.sign(c) * np.abs(c) ** .85 + amp * fold * c * .6 + .012 * np.sin(t * 5 + q[3] * 6) * g; z = D * k + amp * fold * (k < .3); front = np.exp(-(np.angle(np.exp(1j * (a - 4.712 )) ) / .10) ** 2) * (t > .06); z = np.minimum(z + .030 * front * (.4 + g), .058 * kz); y = h / 2 - t * h * (1 + .02 * np.sin(a * 2 + q[5] * 6)); G = np.stack([x, y, z], 2)
    def tube(G, E):
        P = G.reshape(-1, 3); g = quads(*G.shape[:2]); ax = G.mean(1, keepdims=True); out = (G - ax).reshape(-1, 3); n = np.cross(P[g[:, 1]] - P[g[:, 0]], P[g[:, 2]] - P[g[:, 0]]); g = g if (n * out[g[:, 0]]).sum() > 0 else g[:, ::-1]; per = np.concatenate([np.zeros((len(G), 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1); L.append((P, welded(P, g), np.stack([per, -G[..., 1]], 2).reshape(-1, 2) + off, g, E.ravel()))
        for j, sg in ((-1, -1), (0, 1)):                                    # what one sees when looking into it: dark
            r = G[j]; m = r.mean(0) + [0, -.03 * sg if j else -.02, 0]; Q = np.concatenate([[m], r]); i = np.arange(1, len(r)); g = np.stack([0 * i, i, i + 1], 1); n = np.cross(Q[g[:, 1]] - Q[g[:, 0]], Q[g[:, 2]] - Q[g[:, 0]]); g = g if n[:, 1].sum() * sg > 0 else g[:, ::-1]; L.append((Q, np.tile([0., sg, 0], (len(Q), 1)), Q[:, [0, 2]] + off, g, np.full(len(Q), .85)))
    tube(G, np.clip(.75 * front + .55 * np.clip(-fold, 0, 1) * g + .30 * (np.abs(t - .075) < .02), 0, .85))
    if long != 'cape':
        nb, nr = [(10, 9), (7, 6), (5, 3), (4, 2)][lod]; b = np.linspace(0, 1, nb) * 2 * math.pi; w = np.linspace(0, 1, nr)
        for sg in (-1, 1):
            e = q[6 + (sg > 0)]; X = np.interp(w, (0, .12, .4, .75, 1), (.125, .172, .200 + .02 * e, .205 + .02 * e, .185 + .03 * e)) * sg * kx; Y = h / 2 - np.interp(w, (0, .12, 1), (.105, .150, .70 + .03 * e)); Z = np.interp(w, (0, .3, 1), (-.005, -.030, -.050 - .02 * e)) * kz; R = np.interp(w, (0, .12, .6, .9, 1), (.040, .064, .056, .050, .054)); cr = .10 * np.sin(w * 21 + q[8] * 6) * np.clip(w * 3, 0, 1); G = np.stack([X[:, None] + np.cos(b) * (R * (1 + cr))[:, None], Y[:, None] - .02 * np.cos(b) * sg * (1 - w)[:, None], Z[:, None] + np.sin(b) * (R * .78 * (1 - cr))[:, None]], 2); tube(G, np.clip(-cr[:, None] * 4 + 0 * b, 0, .5))
    return join(L)
# ---------------------------------------------------------------- signs
def say(s, words, font, off):
    """painted letters on their box: read by whoever looks along +z, so they run toward -x and look to -z"""
    F = letters()[font]; h = s[1]; P, I = [], []; x = 0.; b = 0; gap = .04
    for c in words:
        w, V, T = F.get(c) or F[' ']; V = np.array(V, float).reshape(-1, 2)
        if len(V): P.append(V + [x, 0]); I.append(np.array(T, int).reshape(-1, 3) + b); b += len(V)
        x += w + gap
    if not P: return None
    P = np.concatenate(P) * h; I = np.concatenate(I); w = (x - gap) * h; Q = np.stack([w / 2 - P[:, 0], P[:, 1] - h / 2, np.full(len(P), -s[2] / 2)], 1); n = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]])[:, 2]; I[n > 0] = I[n > 0][:, ::-1]; return Q, np.tile([0., 0, -1], (len(Q), 1)), P + off, I.ravel(), np.zeros(len(Q))
def flat(s, polys, off):
    """convex fields on the front (-z) of a box, points in halves of its width and height"""
    P, I = [], []; b = 0
    for q in polys: q = np.array(q, float) * [s[0] / 2, s[1] / 2]; P.append(q); i = np.arange(1, len(q) - 1); I.append(np.stack([0 * i, i, i + 1], 1) + b); b += len(q)
    P, I = np.concatenate(P), np.concatenate(I); Q = np.column_stack([P, np.full(len(P), -s[2] / 2)]); n = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]])[:, 2]; I[n > 0] = I[n > 0][:, ::-1]; return Q, np.tile([0., 0, -1], (len(Q), 1)), P + off, I.ravel(), np.zeros(len(Q))
def rounded(x, y, r, s, n=5): return [(sx * (x - r / s[0] * 2) + r / s[0] * 2 * math.cos(a), sy * (y - r / s[1] * 2) + r / s[1] * 2 * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in [(a0 + k / n) * math.pi / 2 for k in range(n + 1)]]
def between(A, B): return [[A[k], A[(k + 1) % len(A)], B[(k + 1) % len(A)], B[k]] for k in range(len(A))]
def rim(s, off, inset=.010, wide=.007, r=.022): f = lambda d: rounded(1 - 2 * d / s[0], 1 - 2 * d / s[1], max(r - d, .003), s); return flat(s, between(f(inset), f(inset + wide)), off)
def field(s, off, r=.022): return flat(s, [rounded(1, 1, r, s)], off)
def bars(s, off, step=.14):
    """slanting bars over a field, cut off at its edges"""
    out = []; w, h = s[0], s[1]; k = int((w + h) / step) + 2
    for j in range(-1, k):
        x = -w / 2 - h + step * j; q = [(x, -h / 2), (x + step / 2, -h / 2), (x + step / 2 + h, h / 2), (x + h, h / 2)]
        for lim, sg in ((-w / 2, 1), (w / 2, -1)):                          # cut the bar at both ends of the field
            r = []
            for a, b in zip(q, q[1:] + q[:1]):
                ia, ib = (a[0] - lim) * sg >= 0, (b[0] - lim) * sg >= 0
                if ia: r.append(a)
                if ia != ib: f = (lim - a[0]) / (b[0] - a[0]); r.append((lim, a[1] + (b[1] - a[1]) * f))
            q = r
            if len(q) < 3: break
        if len(q) >= 3: out.append([(a / w * 2, b / h * 2) for a, b in q])
    return flat(s, out, off)
def triangle(s, off, f=1.): c = [(math.cos(a) * f, math.sin(a) * f * 1.0 - .18 * f) for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6)]; r = .16 * f; out = []; [out.extend([(x * (1 - r / f) + r * math.cos(b + e), (y + .18 * f) * (1 - r / f) - .18 * f + r * math.sin(b + e)) for e in (-.9, -.45, 0, .45, .9)]) for (x, y), b in zip(c, (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6))]; return flat(s, [out], off)
def pool(s, lod, seed, off):
    """water on a floor: one outline that runs out in tongues and draws back between them, and a drop or two beside it. Looks to -z, laid down by whoever puts it there"""
    n = (64, 40, 20, 12)[lod]; q = [h01(seed, 71, k) * 6.283 for k in range(6)]; f = lambda a: .70 + .13 * math.sin(2 * a + q[0]) + .09 * math.sin(3 * a + q[1]) + .06 * math.sin(5 * a + q[2]) + .035 * math.sin(9 * a + q[3]) + .02 * math.sin(14 * a + q[4])
    ring = [(f(a) * math.cos(a), f(a) * math.sin(a)) for a in (k * 2 * math.pi / n for k in range(n))]; L = [[(0, 0)] + ring + ring[:1]]
    if lod < 2:
        for k in range(3): a = q[5] + 2.1 * k + h01(seed, k); r = .03 + .05 * h01(seed, 72, k); d = min(.96 - r, f(a) + .10 + r); L.append([(d * math.cos(a) + r * math.cos(j * .6283), d * math.sin(a) + r * .8 * math.sin(j * .6283)) for j in range(10)])
    return flat(s, L, off)
def shape(name, s, lod, seed, off):
    n, *more = name.split(':', 1); more = more[0] if more else ''
    if n == 'say': return say(s, more[2:], more[0], off)
    if n == 'spread': how, _, d = more.partition(','); return spread(s, lod, seed, off, how or 'made', d)
    if n == 'coat': return coat(s, lod, seed, off, more or 'coat')
    if n == 'triangle': return triangle(s, off, float(more or 1))
    return dict(pillow=pillow, mattress=mattress, folded=folded)[n](s, lod, seed, off) if n in ('pillow', 'mattress', 'folded') else pool(s, lod, seed, off) if n == 'pool' else dict(rim=rim, field=field, bars=bars)[n](s, off)
