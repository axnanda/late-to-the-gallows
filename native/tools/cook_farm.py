"""Everything built (data/farm/places.json.gz, exported by tools/export/farm.mjs) -> model/farm/*.lfm, tex/farm/*.lft, data/world.lfw.   python3 tools/cook_farm.py OUT ASSETS DATA [--only=barn] [--notex]
WORLD  'LFW1', number of blocks; per block '4s I' tag, bytes; padded to 16; blocks padded to 16 (read by src/farm/farm.cpp, structs there have the same order)
  STRS zero-ended names; everything named holds its place in there
  BLUE per blueprint: name, title, firstPart, parts, firstBond, bonds, firstChunk, chunks, firstDoor, doors, flags (1 loose, 2 shared, 4 building), mass; box 6f; body: form, half 3f, middle 3f
  PART at 3f, q 4f, half 3f, mass, joule, mat u8, form u8, flags u16, firstRange, ranges u16, chunk u16 (in the blueprint)      RANG first index, count in the chunk's model (all levels)
  CHNK model, darkModel, firstPart, parts, door (-1), pad; box 6f       BOND a, b, at 3f, newton, area
  DOOR name, chunk, slides, locked; at 3f, hinge 3f, axis 3f, far (radians or metres), width, height, open at the start
  THNG name, title, place, blueprint, sort, flags, lamp, under; pose 7f     CABL a 3f, b 3f, sag, r, data, from, to, model       and ROOM COVR HIDE CLMB SPOT RNDS LOOS LITE: see the structs
"""
import sys, os, json, gzip, zlib, math, struct, colorsys, collections, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import lf
# ---------------------------------------------------------------- surfaces: material of the first version -> picture, metres per tile, roughness, metal
LAYERS = ['oldwood', 'pine', 'endgrain', 'logend', 'bark', 'plywood', 'galv', 'rust', 'paint', 'steel', 'smooth', 'brick', 'granite', 'concrete', 'soil', 'cloth', 'burlap', 'leather', 'leaves', 'hay']
LOOK = {'wood': ('oldwood', .62, .9, 0), 'pine': ('pine', .8, .8, 0), 'greenwood': ('bark', .9, .95, 0), 'plywood': ('plywood', .7, .8, 0), 'steel': ('steel', 1.5, .5, .9), 'sheetmetal': ('galv', 1.6, .55, .7), 'iron': ('rust', .8, .85, .3), 'painted': ('steelpaint', .9, .55, .0), 'aluminium': ('steel', .8, .45, .9), 'copper': ('steel', .8, .4, 1),
 'glass': ('smooth', 1, .08, 0), 'brick': ('brick', .5, .9, 0), 'stone': ('granite', 1.1, .9, 0), 'concrete': ('concrete', 1.2, .9, 0), 'cloth': ('cloth', .25, .95, 0), 'canvas': ('cloth', .35, .9, 0), 'burlap': ('burlap', .3, .95, 0), 'wool': ('cloth', .16, 1, 0), 'leather': ('leather', .3, .6, 0), 'rubber': ('leather', .25, .8, 0), 'plastic': ('smooth', .5, .5, 0), 'hay': ('hay', .5, 1, 0), 'rope': ('burlap', .1, .95, 0), 'tar': ('soil', .5, .95, 0), 'wire': ('smooth', .2, .6, 0), 'paper': ('cloth', .8, .9, 0), 'battery': ('smooth', .5, .5, 0), 'electronics': ('smooth', .5, .5, 0), 'leaf': ('leaves', .7, 1, 0), 'foam': ('cloth', .3, 1, 0), 'soil': ('soil', 1, 1, 0), 'sand': ('soil', .7, 1, 0), 'sandbag': ('burlap', .45, .95, 0), 'charge': ('smooth', .5, .6, 0)}
MATS = 'None Earth Rock Wood WoodLive Board Metal Sheet Glass Brick Concrete Flesh Cloth Rubber Plastic Hay Water Ice Paper'.split(); PM = {k: i for i, k in enumerate(MATS)}
PHYS = {'wood': 'Wood', 'pine': 'Wood', 'greenwood': 'Wood', 'plywood': 'Board', 'steel': 'Metal', 'sheetmetal': 'Sheet', 'iron': 'Metal', 'painted': 'Sheet', 'aluminium': 'Sheet', 'copper': 'Metal', 'glass': 'Glass', 'brick': 'Brick', 'stone': 'Rock', 'concrete': 'Concrete', 'cloth': 'Cloth', 'canvas': 'Cloth', 'burlap': 'Cloth', 'wool': 'Cloth', 'leather': 'Cloth', 'rubber': 'Rubber', 'plastic': 'Plastic', 'hay': 'Hay', 'rope': 'Cloth', 'tar': 'Board', 'wire': 'Rubber', 'paper': 'Paper', 'battery': 'Plastic', 'electronics': 'Plastic', 'leaf': 'Hay', 'foam': 'Cloth', 'soil': 'Earth', 'sand': 'Earth', 'sandbag': 'Earth', 'charge': 'Plastic'}
DENS = {'wood': 480, 'pine': 460, 'greenwood': 780, 'plywood': 600, 'steel': 7850, 'sheetmetal': 7600, 'iron': 7400, 'painted': 7800, 'aluminium': 2700, 'copper': 8900, 'glass': 2500, 'brick': 1900, 'stone': 2650, 'concrete': 2350, 'cloth': 320, 'canvas': 420, 'burlap': 350, 'wool': 250, 'leather': 900, 'rubber': 1150, 'plastic': 980, 'hay': 130, 'rope': 900, 'tar': 1100, 'wire': 3500, 'paper': 700, 'battery': 2200, 'electronics': 1300, 'leaf': 60, 'foam': 40, 'soil': 1500, 'sand': 1600, 'sandbag': 1500, 'charge': 1500}
STRONG = {'wood': 40, 'pine': 42, 'greenwood': 70, 'plywood': 45, 'steel': 2500, 'sheetmetal': 900, 'iron': 1500, 'painted': 2000, 'aluminium': 1200, 'copper': 900, 'glass': 3, 'brick': 25, 'stone': 60, 'concrete': 45, 'cloth': 400, 'canvas': 900, 'burlap': 500, 'wool': 350, 'leather': 900, 'rubber': 3000, 'plastic': 260, 'hay': 30, 'rope': 2500, 'tar': 50, 'wire': 4000, 'paper': 60, 'battery': 120, 'electronics': 60, 'leaf': 10, 'foam': 40, 'soil': 5, 'sand': 4, 'sandbag': 110, 'charge': 600}
FAMILY = {'box': 'box', 'plank': 'box', 'beam': 'box', 'plate': 'box', 'panel': 'box', 'crate': 'box', 'glass': 'box', 'sheet': 'sheet', 'log': 'log', 'stick': 'log', 'cylinder': 'cyl', 'pipe': 'cyl', 'handle': 'cyl', 'rope': 'cyl', 'disc': 'cyl', 'ring': 'ring', 'wheel': 'wheel', 'can': 'can', 'bottle': 'bottle', 'bucket': 'bucket', 'sphere': 'ball', 'cone': 'cone', 'wedge': 'wedge', 'rock': 'rock', 'chunk': 'rock', 'shard': 'box', 'bag': 'bag', 'cloth': 'box'}
for _d, _v in ((LOOK, ('smooth', 1, .3, 0)), (DENS, 1000), (STRONG, 50)): _d.setdefault('water', _v); _d.setdefault('foam', _v)
PHYS.setdefault('water', 'Plastic'); PHYS.setdefault('foam', 'Plastic')
ROUND = {'log', 'stick', 'cylinder', 'pipe', 'handle', 'rope', 'disc', 'ring', 'wheel', 'can', 'bottle', 'bucket', 'cone'}; BLOB = {'sphere', 'rock', 'chunk', 'bag'}
def h01(*k): return (zlib.crc32(repr(k).encode()) & 0xffffff) / 0xffffff
def axis_of(shape, s):
    if shape == 'wedge' or shape in BLOB or shape == 'cone' and s[0] == s[2]: return 1
    if shape in ROUND:
        a, b, c = abs(s[1] - s[2]), abs(s[0] - s[2]), abs(s[0] - s[1]); m = min(a, b, c)
        if m > .4 * max(s): return 0 if s[0] >= s[1] and s[0] >= s[2] else 2 if s[2] > s[1] else 1
        return 1 if b <= m + 1e-6 else 0 if a <= m + 1e-6 else 2
    return 0 if s[0] >= s[1] and s[0] >= s[2] else 1 if s[1] >= s[2] else 2
# ---------------------------------------------------------------- shapes: every maker gives (P, N, UV, I, end) in the part's own frame, metres; grain along v of the picture; end = 1 where the cut end of a board or log shows
def swap(axis, P): return P if axis == 1 else np.stack([P[:, 1], -P[:, 0], P[:, 2]], 1) if axis == 0 else np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)   # turns Y to the long axis
def along(axis, s): return (s[1], s[0], s[2]) if axis == 0 else (s[0], s[2], s[1]) if axis == 2 else tuple(s)
_box = None
def box_unit():
    global _box
    if _box: return _box
    P, N, B, F = [], [], [], []; ids = {}
    for a in range(3):
        for s in (-1, 1):
            b, c = (a + 1) % 3, (a + 2) % 3; ring = []
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p, n, w = [0] * 3, [0] * 3, [0] * 3; p[a], p[b], p[c] = s * .5, x * .5, y * .5; n[a] = s; w[b], w[c] = x, y; ids[(a, tuple(int(v > 0) for v in p))] = len(P); ring.append(len(P)); P.append(p); N.append(n); B.append(w); F.append((a, s))
            r = ring if s > 0 else [ring[0], ring[3], ring[2], ring[1]]; ids[('f', a, s)] = [r[0], r[1], r[2], r[0], r[2], r[3]]
    flat = {(a, s): ids[('f', a, s)] for a in range(3) for s in (-1, 1)}; edge = []
    P_, N_ = np.array(P, float), np.array(N, float)
    def quad(r):
        q = P_[r]; n = np.cross(q[1] - q[0], q[2] - q[0]) + 0; m = N_[r].mean(0)
        c = q - np.array(B, float)[r] * .05; n = np.cross(c[1] - c[0], c[2] - c[0]); r = r if n @ m > 0 else r[::-1]; edge.extend([r[0], r[1], r[2], r[0], r[2], r[3]])
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for x in (0, 1):
            for y in (0, 1):
                def at(f, t): q = [0] * 3; q[a], q[b], q[c] = t, x, y; return ids[(f, tuple(q))]
                quad([at(b, 0), at(b, 1), at(c, 1), at(c, 0)])
    for k in range(8):
        q = (k & 1, k >> 1 & 1, k >> 2 & 1); t = [ids[(0, q)], ids[(1, q)], ids[(2, q)]]; c = P_[t] - np.array(B, float)[t] * .05; n = np.cross(c[1] - c[0], c[2] - c[0]); edge.extend(t if n @ N_[t].mean(0) > 0 else t[::-1])
    _box = (P_, N_, np.array(B, float), np.array(F), flat, edge); return _box
def box(s, bevel, faces=None, off=(0, 0), edges=True):
    U, N, B, F, flat, edge = box_unit(); s = np.array(s, float); P = U * s - B * bevel; ax = int(np.argmax(s)) if s.max() > s.min() + 1e-6 else 1; wide = [i for i in range(3) if i != ax]
    uv = np.zeros((24, 2)); end = np.zeros(24)
    for k in range(6):
        i = slice(k * 4, k * 4 + 4); a = F[k * 4][0]
        if a == ax: uv[i, 0] = P[i][:, wide[0]]; uv[i, 1] = P[i][:, wide[1]]; end[i] = 1
        else: o = [j for j in wide if j != a][0]; uv[i, 0] = P[i][:, o] + a * .31; uv[i, 1] = P[i][:, ax]
    uv += off; I = []
    for f in (faces or flat): I += flat[f]
    if bevel > 0 and edges: I = I + edge
    I = np.array(I); return P, N.copy(), uv, I, end
def lathe(prof, seg, h, r, off=(0, 0), sx=1., sz=1., cap=()):
    """prof: [(radius share, y share)], seg sides; sharp corners where the outline turns; cap: rows whose faces are cut ends"""
    P, N, UV, I, E = [], [], [], [], []; t = np.arange(seg + 1) / seg * 2 * np.pi; c, s = np.cos(t), np.sin(t); n0 = 0
    for k in range(len(prof) - 1):
        (r0, y0), (r1, y1) = prof[k], prof[k + 1]; dy, dr = (y1 - y0) * h, (r1 - r0) * r; l = math.hypot(dy, dr) or 1; nx, ny = dy / l, -dr / l
        def nrm(j):                                                    # soft where two stretches are nearly in line
            if j < 0 or j >= len(prof) - 1: return nx, ny
            (a0, b0), (a1, b1) = prof[j], prof[j + 1]; q, w = (b1 - b0) * h, (a1 - a0) * r; m = math.hypot(q, w) or 1; x, y = q / m, -w / m
            if x * nx + y * ny < .75: return nx, ny
            x, y = x + nx, y + ny; m = math.hypot(x, y); return x / m, y / m
        for (rr, yy), (a, b) in (((r0, y0), nrm(k - 1)), ((r1, y1), nrm(k + 1))):
            P.append(np.stack([c * rr * r * sx, np.full(seg + 1, yy * h), s * rr * r * sz], 1)); N.append(np.stack([c * a, np.full(seg + 1, b), s * a], 1)); e = abs(ny) > .9
            UV.append(np.stack([c * rr * r, s * rr * r], 1) if e else np.stack([t * r, np.full(seg + 1, yy * h)], 1)); E.append(np.full(seg + 1, 1. if e and (k in cap) else 0.))
        i = np.arange(seg); a, b = n0 + i, n0 + seg + 1 + i
        if r0 > 1e-6: I.append(np.stack([a, b, a + 1], 1))
        if r1 > 1e-6: I.append(np.stack([a + 1, b, b + 1], 1))
        n0 += 2 * (seg + 1)
    return np.concatenate(P), np.concatenate(N), np.concatenate(UV) + off, np.concatenate(I).ravel(), np.concatenate(E)
_ico = {}
def ico(d):
    if d in _ico: return _ico[d]
    g = (1 + 5 ** .5) / 2; V = [(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]; V = [np.array(v) / np.linalg.norm(v) for v in V]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(d):
        m, G = {}, []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in m: v = V[a] + V[b]; m[k] = len(V); V.append(v / np.linalg.norm(v))
            return m[k]
        for a, b, c in F: x, y, z = mid(a, b), mid(b, c), mid(c, a); G += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        F = G
    _ico[d] = (np.array(V), np.array(F).ravel()); return _ico[d]
def smooth_normals(P, I):
    t = I.reshape(-1, 3); n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, t[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def cubed(P, N, I, off):
    """the picture from the side each triangle looks to; a corner between two sides is there twice. Chosen for every corner alone, whole triangles were pulled into streaks"""
    t = I.reshape(-1, 3); a = np.abs(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])).argmax(1); key = (t * 3 + a[:, None]).ravel(); u, back = np.unique(key, return_inverse=True); v, side = u // 3, u % 3; Q = P[v]; uv = np.where((side == 0)[:, None], Q[:, [2, 1]], np.where((side == 1)[:, None], Q[:, [0, 2]], Q[:, [0, 1]])) + off + side[:, None] * .37
    return Q, N[v], uv, back.ravel()
def rock(s, lod, seed, off, bag=False):
    D, I = ico(max(0, 2 - lod)); r = np.random.default_rng(seed); s = np.array(s, float)
    if bag:
        a = np.abs(D); k = (a[:, 0] ** 4 + a[:, 1] ** 3.2 + a[:, 2] ** 4) ** -.27 * .5; w = np.sin(D @ [12, 5, 9] + seed) * .03 + np.sin(D @ [23, 31, 17] + seed * 2) * .02; P = D * (k * (1 + w))[:, None] * s; P[:, 1] -= np.maximum(0, -P[:, 1]) * .1
    else:
        q = np.concatenate([np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float) + (r.random((6, 3)) - .5) * .7, r.random((7, 3)) * 2 - 1]); q /= np.linalg.norm(q, axis=1, keepdims=True); e = np.concatenate([np.full(6, .5), .47 + .15 * r.random(7)]); c = D @ q.T
        k = np.where(c > .02, e / np.maximum(c, .02), 9); face = q[k.argmin(1)] / s; k = np.minimum(k.min(1), .74) * .84 + .5 * .16; P = D * k[:, None] * s; P *= 1 + .03 * np.sin(D @ [7.1, 5.3, 6.7] * 1.9 + seed)[:, None]
    N = smooth_normals(P, I)
    if not bag: N = N + 1.1 * face / np.linalg.norm(face, axis=1, keepdims=True); N /= np.linalg.norm(N, axis=1, keepdims=True)      # broken stone has flat faces with worn edges, it is no cushion
    P, N, uv, I = cubed(P, N, I, off); return P, N, uv, I, np.zeros(len(P))
def wedge(s, off):
    x, y, z = np.array(s) / 2; k = math.hypot(s[1], s[2]); ny, nz = s[2] / k, s[1] / k; Q = [([(-x, -y, -z), (x, -y, -z), (x, -y, z), (-x, -y, z)], (0, -1, 0)), ([(-x, -y, -z), (-x, y, -z), (x, y, -z), (x, -y, -z)], (0, 0, -1)), ([(-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, -z)], (0, ny, nz)), ([(-x, -y, -z), (-x, -y, z), (-x, y, -z)], (-1, 0, 0)), ([(x, -y, -z), (x, y, -z), (x, -y, z)], (1, 0, 0))]
    P, N, I = [], [], []
    for q, n in Q: b = len(P); P += q; N += [n] * len(q); I += [b, b + 1, b + 2] + ([b, b + 2, b + 3] if len(q) == 4 else [])
    P, N, I = np.array(P, float), np.array(N, float), np.array(I); t = I.reshape(-1, 3); g = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); bad = (g * N[t[:, 0]]).sum(1) < 0; t[bad] = t[bad][:, ::-1]
    ax = int(np.argmax(s)); o = [i for i in (0, 1, 2) if i != ax]; tip = np.abs(N[:, ax]) > .9; across = P[:, o[0]] * N[:, o[1]] - P[:, o[1]] * N[:, o[0]]; uv = np.where(tip[:, None], P[:, o], np.stack([across, P[:, ax]], 1)) + off; return P, N, uv, t.ravel(), tip * 1.   # the ends show the end of the grain, the sides run along it
def ribbed(s, lod, off):
    """tin roof sheet: thinnest side is its normal, ribs run along the longest"""
    s = list(s); t = int(np.argmin(s)); l = int(np.argmax([v if i != t else -1 for i, v in enumerate(s)])); w = 3 - t - l; n = max(1, int(round(s[w] / .076))) if lod == 0 else 0
    if lod: return box(s, 0, off=off)
    seg = n * 4; u = np.linspace(-.5, .5, seg + 1) * s[w]; k = 2 * np.pi / (s[w] / n); H = .0085 * np.cos(u * k); dH = -.0085 * k * np.sin(u * k); P, N, UV, I = [], [], [], []
    e = [np.eye(3)[i] for i in (w, l, t)]; flip = 1 if np.dot(np.cross(e[0], e[1]), e[2]) > 0 else -1
    for side in (1, -1):
        b = len(P) and sum(map(len, P)); 
        for y in (-.5, .5):
            P.append(np.outer(u, e[0]) + e[1] * y * s[l] + np.outer(H + side * s[t] / 2, e[2])); m = np.stack([-dH, np.zeros_like(u), np.ones_like(u)], 1) * side; m /= np.linalg.norm(m, axis=1, keepdims=True); N.append(m[:, :1] * e[0] + m[:, 2:] * e[2]); UV.append(np.stack([u, np.full_like(u, y * s[l])], 1))
        i = np.arange(seg) + b; j = i + seg + 1; q = np.stack([i, i + 1, j + 1, i, j + 1, j], 1).reshape(-1, 3); I.append(q if side * flip > 0 else q[:, ::-1])
    P = np.concatenate(P); return P, np.concatenate(N), np.concatenate(UV) + off, np.concatenate(I).ravel(), np.zeros(len(P))
CAN = [(0, -.485), (.93, -.485), (.93, -.5), (1, -.5), (1, -.19), (1.0, -.167 - .012), (1.03, -.167), (1.0, -.167 + .012), (1, .155), (1.03, .167), (1, .179), (1, .5), (.93, .5), (.93, .485), (0, .485)]
TYRE = [(0, -.12), (.5, -.12), (.56, -.3), (.60, -.40), (.62, -.46), (.72, -.5), (.90, -.46), (.97, -.34), (1, -.18), (1, .18), (.97, .34), (.90, .46), (.72, .5), (.62, .46), (.60, .40), (.56, .30), (.50, .14), (.20, .10), (.17, .26), (0, .26)]
TYRE_V = [0, .08, .11, .14, .16, .21, .30, .36, .42, .58, .64, .70, .79, .84, .86, .89, .92, .955, .975, 1.]      # where each point of TYRE lies in the picture of a tyre
BOTTLE = [(0, -.47), (.8, -.5), (.98, -.48), (1, -.44), (1, .1), (.95, .18), (.6, .27), (.36, .33), (.32, .4), (.32, .455), (.38, .46), (.38, .49), (.3, .5), (0, .5)]
BUCKET = [(0, -.49), (.7, -.5), (.73, -.48), (.97, .47), (1, .5), (.96, .5), (.94, .46), (.7, -.45), (0, -.46)]
def bevel(p, seed): b = {'wood': .003, 'pine': .002, 'plywood': .0012, 'stone': .012, 'brick': .006, 'concrete': .008, 'hay': .03, 'sheetmetal': .0008}.get(p[1], .0015); return min(b * (.6 + .8 * h01(seed)), min(p[6:9]) * .28)
def shape_of(p, tags, lod, seed):
    """lod 0 fine .. 3 far. None = not worth drawing"""
    kind, mat, s = p[0], p[1], p[6:9]; fam = FAMILY[kind]; big = max(s); mid = sorted(s)[1]; off = (h01(seed, 1) * 3, h01(seed, 2) * 3)
    if lod == 1 and (big < .035): return None
    if lod == 2 and ('deep' in tags and big < 1.2 or big < .16 or mid < .03 and big < .6): return None
    if lod == 3 and ('in' in tags or 'deep' in tags or big < .5 or mid < .07): return None
    ax = axis_of(kind, s)
    if fam in ('box', 'sheet'):
        if fam == 'sheet' and 'ribbed' in tags: return ribbed(s, lod, off)
        if lod >= 2 and any(t in tags for t in ('far+', 'far-', 'far2')):
            t = int(np.argmin(s)); return box(s, 0 if big <= .05 else bevel(p, seed), [(t, 1)] if 'far+' in tags else [(t, -1)] if 'far-' in tags else [(t, 1), (t, -1)], off, edges=False)
        return box(s, bevel(p, seed) if big > .05 else 0, off=off, edges=lod == 0)
    if fam == 'wedge': return wedge(s, off)
    if fam in ('rock', 'bag'): return rock(s, (0 if big > .75 and fam == 'rock' or big > .3 and fam == 'bag' else 1) + lod, int(h01(seed, 3) * 1e6), off, fam == 'bag')
    if fam == 'ball': D, I = ico(max(0, (2 if big > .06 else 1) - lod)); P, D, uv, I = cubed(D * np.array(s) / 2, D, I, off); return P, D, uv, I, np.zeros(len(P))
    c = along(ax, s); r, h = (c[0] + c[2]) / 4, c[1]; seg = [12 if r < .05 else 18 if r < .2 else 28, 7 if r < .05 else 12, 5 if r < .1 else 8, 4 if r < .1 else 6][lod]; seg = max(3, min(seg, 6)) if r < .008 else seg
    if fam == 'can': g = lathe(CAN if lod < 2 else [(0, -.5), (1, -.5), (1, .5), (0, .5)], seg, h, r, off)
    elif fam == 'wheel':
        q = lod < 2; g = lathe(TYRE if q else [(0, -.4), (.6, -.4), (1, -.4), (1, .4), (.6, .4), (0, .4)], seg, h, r, off)
        if mat == 'rubber': v = TYRE_V if q else [0, .16, .36, .64, .86, 1]; g = (g[0], g[1], np.stack([np.tile(np.arange(seg + 1) / seg * 12 + int(off[0] * 9) / 9, 2 * (len(v) - 1)), np.repeat([w for a, b in zip(v, v[1:]) for w in (a, b)], seg + 1)], 1), *g[3:])      # u: twelve pictures round the wheel, v: from hub to hub over the tread
    elif fam == 'bottle': g = lathe(BOTTLE if lod < 2 else [(0, -.5), (1, -.5), (1, .15), (.35, .3), (.35, .5), (0, .5)], min(seg, 14), h, r, off)
    elif fam == 'bucket': g = lathe(BUCKET, seg, h, r, off)
    elif fam == 'cone': g = lathe([(0, -.5), (1, -.5), (.03, .5), (0, .5)], seg, h, r, off)
    elif fam == 'ring': n = 8 if lod == 0 else 4; a = -np.arange(n + 1) / n * 2 * np.pi; t = min(.45, h / max(r, 1e-3) / 2); g = lathe([(1 - t + t * math.cos(q), .5 * math.sin(q)) for q in a][::-1], max(seg, 8), h, r, off)
    elif fam == 'log':
        rows = [5, 3, 1, 1][lod]; pr = [(0, -.5)] + [(1, -.5 + k / rows) for k in range(rows + 1)] + [(0, .5)]; P, N, UV, I, E = lathe(pr, seg, h, r, off, cap=(0, len(pr) - 2)); u = P[:, 1] / max(h, 1e-6); a = np.arctan2(P[:, 2], P[:, 0]); q = h01(seed, 4) * 30
        k = 1 + .035 * np.sin(a * 2 + q) + .025 * np.sin(a * 5 + q * .3 + u * 3) - (.22 * (u + .5) if kind == 'stick' else .03 * u); P[:, 0] *= k; P[:, 2] *= k; b = min(h * .03, r * 2) if kind == 'stick' else h * .006; P[:, 0] += np.sin(u * 2.6 * (2.5 if kind == 'stick' else 1) + q) * b; P[:, 2] += np.cos(u * 2.1 * (2.5 if kind == 'stick' else 1) + q * 1.7) * b; g = (P, N, UV, I, E)
    else: g = lathe([(0, -.5), (.94, -.5), (1, -.5 + min(.1, r * .06 / max(h, 1e-3))), (1, .5 - min(.1, r * .06 / max(h, 1e-3))), (.94, .5), (0, .5)] if lod == 0 and r > .012 else [(0, -.5), (1, -.5), (1, .5), (0, .5)], seg, h, r, off, cap=(0, 4) if lod == 0 and r > .012 else (0, 2))
    P, N, UV, I, E = g; return swap(ax, P), swap(ax, N), UV, I, E

# ---------------------------------------------------------------- fresh scans in true scale (assets/surface, made by tools/export/surfaces.py): metres per tile; without them the old pictures of assets/matter serve
INPUTS = ['assets/matter/*.webp', 'assets/surface/*.webp']; FRESH = {'boards': 1.903, 'boardsin': 2.096, 'pine': 1.913, 'oldwood': .5, 'plywood': .5, 'galv': 1.1, 'rust': 2.2, 'granite': 1.8, 'concrete': 2.2, 'steelpaint': 1., 'plaster': 2., 'shingle': 1.4}; HAVE = set()
BORDER = {'boards': [0, 323, 557, 880, 1030, 1195, 1517, 1677, 1826, 2048], 'boardsin': [0, 205, 425, 648, 942, 1169, 1379, 1610, 1829, 2048], 'pine': [0, 158, 315, 473, 630, 788, 945, 1103, 1260, 1418, 1575, 1733, 1890, 2048]}   # real boards side by side in one picture
FINE = {'boards': ('oldwood', .16), 'boardsin': ('oldwood', .20), 'pine': ('oldwood', .24), 'oldwood': ('oldwood', .16), 'plywood': ('oldwood', .20), 'galv': ('tin', .30), 'rust': ('rust', .20), 'granite': ('rock', .40), 'concrete': ('concrete', .30), 'steelpaint': ('oldpaint', .16), 'shingle': ('asphalt', .30), 'plaster': ('concrete', .30)}   # grain close by, metres of its tile
def have(assets): HAVE.clear(); HAVE.update(k for k in [*FRESH, 'rustskin'] if os.path.exists(f'{assets}/surface/{k}' + ('_c.webp' if k != 'rustskin' else '.webp'))); return HAVE
def board_uv(P, N, uv, s, seed, name):
    """every board of a wall is cut from one of the real boards in the picture, at a place of its own along it; what is wider is laid a little larger, and what is much wider shows several boards joined"""
    tile, b = FRESH[name], [v / 2048 * FRESH[name] for v in BORDER[name]]; s = np.array(s, float); ax = int(np.argmax(s)) if s.max() > s.min() + 1e-6 else 1; wide = [i for i in range(3) if i != ax]; W = s[wide].max(); a = np.abs(N).argmax(1); uv = uv.copy(); turn = -1. if h01(seed, 13) < .5 else 1.; own = [b[i + 1] - b[i] - .016 for i in range(len(b) - 1)]; fit = [i for i, w in enumerate(own) if w >= W * .92] or [i for i, w in enumerate(own) if w > max(own) * .7]; c = fit[int(h01(seed, 11) * len(fit)) % len(fit)]
    k = min(1., own[c] / max(W, 1e-6)); shift = h01(seed, 12) * tile
    for f in wide:
        o = [j for j in wide if j != f][0]; i = a == f
        if k < .6: uv[i, 0] = P[i][:, o] + shift + f * .37; uv[i, 1] = P[i][:, ax] + shift * 1.7                       # table tops, bottoms of boxes
        else: uv[i, 0] = b[c] + .008 + own[c] / 2 + turn * P[i][:, o] * k + (own[c] - s[o] * k) * (h01(seed, 14, f) - .5) * .98; uv[i, 1] = turn * P[i][:, ax] * k + shift + f * .23
    return uv / tile
def sheet_uv(P, s, R, seed, tile):
    """a sheet of tin: u across the ribs, v = metres from its lower end, so that the shader knows where water stands and nails sit"""
    s = list(s); t = int(np.argmin(s)); l = int(np.argmax([v if i != t else -1 for i, v in enumerate(s)])); w = 3 - t - l; up = 1. if R[1, l] >= 0 else -1.; return np.stack([P[:, w] + .076 * int(h01(seed, 15) * 60), P[:, l] * up + s[l] / 2], 1) / tile
# ---------------------------------------------------------------- colours: about sixty materials, the rest is the lightness of the single part (vertex colour a)
def lin(c):
    if not c: return None
    if isinstance(c, str): v = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(v < .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
    return np.array(c, float)
MEAN = {'woodpaint': .50, 'steel': .615, 'smooth': .80, 'cloth': .62, 'leather': .60, 'steelpaint': .72}; TABLE = {}; ORDER = []
F_CUT, F_TWO, F_GLASS, F_GLOW, F_BUILT = 1, 2, 64, 128, 2048   # built: shaders/farm_weather.hlsli, field wrap = its kind
GRAIN = {'oldwood': ('g_oldwood', 3.9), 'pine': ('g_oldwood', 5.), 'plywood': ('g_oldwood', 4.4), 'endgrain': ('g_oldwood', 2.1), 'bark': ('g_bark', 4.5), 'galv': ('g_tin', 5.3), 'rust': ('g_rust', 4.), 'granite': ('g_rock', 2.75), 'concrete': ('g_concrete', 4.), 'steel': ('g_tin', 3.), 'brick': ('g_rock', 1.3)}   # close up: grain.pack of COOK
def material(name, color, normal, surf, tint=(1, 1, 1), rough=1., metal=1., flags=0, glow='', power=0., bump=1., scale=1., spec=1., cut=.5, detail='', kind=0):
    grain = 8.; l = color[5:-2]
    if l in HAVE:                                                      # fresh: spec = metres per tile (the shader wants true metres); paint, rust: detail = what lies on top, glow (without power) = the grain
        if l in BORDER: bump *= .55                                    # in low sun along the wall the full relief of the scan looked like cast plaster
        fine, m = FINE[l]; spec, grain = FRESH[l], FRESH[l] / m; skin = 'farm/paint_d' if kind == 1 else 'farm/rustskin' if kind in (3, 4, 8, 9) and 'rustskin' in HAVE else ''
        if skin: detail, glow = skin, 'detail/g_' + fine
        else: detail = 'detail/g_' + fine
    elif not detail and color[5:-2] in GRAIN: detail, grain = 'detail/' + GRAIN[color[5:-2]][0], GRAIN[color[5:-2]][1]
    if name not in TABLE: TABLE[name] = dict(name='farm/' + name, color=color, normal=normal, surf=surf, glow=glow, detail=detail, tint=[*[float(min(1, max(0, t))) for t in tint], 1.], rough=rough, metal=metal, spec=spec, flags=flags | (F_BUILT if kind else 0), detailScale=grain, bump=bump, glowPower=power, uvScale=scale, cut=cut, wrap=float(kind)); ORDER.append(name)
    return name
def T(l): return f'farm/{l}_c', f'farm/{l}_n', f'farm/{l}_s'
def quant(c, steps=10):
    """colour -> (one of few colours, lightness .6..1)"""
    L = max(float(max(c)), .004); h = np.round(np.array(c) / L * steps) / steps; b = 1.6 ** math.ceil(math.log(L) / math.log(1.6) - 1e-6); b = min(b, 1.); return np.maximum(h, .02) * b, min(1., max(.35, L / b))
def field(P, m, k=0):
    """slow noise over a whole wall, 0..1: how weathered a board is comes from its place, not from dice"""
    q = [v / m + 31.7 * k for v in P]; i = [math.floor(v) for v in q]; f = [v - j for v, j in zip(q, i)]; f = [v * v * (3 - 2 * v) for v in f]; r = 0.
    for c in range(8): o = [c >> j & 1 for j in range(3)]; r += h01('f', i[0] + o[0], i[1] + o[1], i[2] + o[2], k) * math.prod(f[j] if o[j] else 1 - f[j] for j in range(3))
    return r
def calm(bp):
    """paints of one building that are nearly alike become one paint"""
    looks = bp['looks']; groups = []; n = collections.Counter(p[2] for p in bp['parts'] if p[1] in ('wood', 'pine', 'plywood', 'painted'))
    for l, c in n.most_common():
        q = lin(looks[l][0])
        if q is None or max(q) > 1: continue
        g = next((g for g in groups if np.abs(q - g[0]).max() < .30 * max(g[0].max(), .06)), None)
        if g is None: groups.append(g := [q, 0, np.zeros(3), []])
        g[1] += c; g[2] = g[2] + q * c; g[3].append(l)
    for _, c, t, ls in groups:
        for l in ls: looks[l] = [list(map(float, t / c)), *looks[l][1:]]
def surface(p, look, end, lod=0):
    """-> name of the material, metres per tile, lightness"""
    mat, col, tags, rust = p[1], lin(look[0]), look[1], look[2]; l, tile, rough, metal = LOOK[mat]; a = 1.; seed = p[-2]; far = 'ribbed' in tags and lod > 0 and FAMILY[p[0]] == 'sheet'   # far: a flat sheet, the shader draws its ribs
    vary = .84 + .12 * field(p[3:6], 2.2) + .04 * h01(seed, 7)
    if FAMILY[p[0]] == 'rock' and mat == 'stone': vary *= .60 + .40 * h01(seed, 23)            # field stones are of many kinds: pale granite beside dark schist
    if 'mesh' in tags: return material('chainlink', 'farm/chainlink_c', 'farm/chainlink_n', '', rough=.5, metal=.8, flags=F_CUT | F_TWO, cut=.35), .3, 1.
    if 'screen' in tags: return material('screen', 'farm/screen_c', '', '', (.02, .02, .02), .12, 0, F_GLOW, 'farm/screen_c', 3.), 1, 1.   # set low for the night: at 90 nits they were two white holes in a dark barn
    if 'bulb' in tags or 'flood' in tags: return material('bulb' if 'flood' not in tags else 'floodglass', 'farm/smooth_c', '', '', (1, .95, .85), .3, 0, F_GLOW, 'farm/warm', 9000. if 'flood' not in tags else 60000.), 1, 1.
    if 'heater' in tags: return material('heater', 'farm/smooth_c', '', '', (.2, .1, .06), .5, 0, F_GLOW, 'farm/ember', 1500.), 1, 1.
    if 'led' in tags or 'beacon' in tags:
        c = col if col is not None else np.array([.1, 1, .3]); c = c / max(c.max(), 1e-3); k = 'red' if c[0] > .8 and c[1] < .4 else 'amber' if c[0] > .8 else 'blue' if c[2] > .8 and c[0] < .5 else 'green' if c[1] > .7 else 'white'; return material('led-' + k, 'farm/smooth_c', '', '', c * .5, .4, 0, F_GLOW, 'farm/led_' + k, 400. if 'beacon' in tags else 60.), 1, 1.
    if mat == 'glass':
        if col is not None: q, a = quant(np.minimum(col, 1)); return material('bottle-%02x%02x%02x' % tuple(int(v * 255) for v in q), 'farm/smooth_c', 'farm/smooth_n', 'farm/glass_s', q * .8, .1, 0), 1, a
        return material('pane', 'farm/pane_c', 'farm/pane_n', 'farm/glass_s', (.8, .9, .88), .06, 0, F_GLASS | F_TWO, bump=.4), 1.1, 1.
    if mat == 'hay' and min(p[6:9]) <= .07 and 'bale' not in tags: return material('chaff', 'farm/chaff_c', '', '', (1, 1, 1), 1, 0, F_CUT, cut=.4), .55, vary    # what fell from the loft: loose stalks with the boards between them, not a mat
    out = 'in' not in tags and 'dry' not in tags; K = 2 if out else 6; end = end and sorted(p[6:9])[1] < .42 or end and mat == 'greenwood'
    if mat in ('wood', 'pine', 'greenwood', 'plywood') and end: k = 'logend' if mat == 'greenwood' else 'endgrain'; return material(k + ('' if out else '-in'), *T('endgrain'), rough=1, metal=0, kind=0 if mat == 'greenwood' else K), .34, vary * (.6 if mat == 'wood' else 1)
    boxy = FAMILY[p[0]] == 'box'
    if mat == 'wood' and 'boards' in HAVE and 'boardsin' in HAVE: l = ('boards' if out or col is not None else 'boardsin') if boxy else 'oldwood'; tile = FRESH[l]
    if mat in ('pine', 'plywood') and mat in HAVE: l = mat if mat == 'plywood' or boxy else 'oldwood'; tile = FRESH[l]
    if mat in ('wood', 'pine', 'plywood') and col is not None:
        q, a = quant(col); w = l if l in HAVE else 'oldwood'; return material('paintwood-%s%02x%02x%02x' % (w[:2], *(int(v * 255) for v in q)), *T(w), q, rough=1, metal=0, detail='farm/paint_d', kind=1), tile if mat == 'wood' or l in HAVE else .62, a * (.86 + .11 * field(p[3:6], 2.2) + .03 * h01(seed, 7))
    if mat == 'concrete' and (rust or 0) > .5 and col is not None: q, a = quant(np.minimum(col, 1.)); w = 'plaster' if 'plaster' in HAVE else 'smooth'; return material('plaster-%02x%02x%02x' % tuple(int(v * 255) for v in q), *T(w), np.minimum(1, q / (.6 if w == 'plaster' else .80)), rough=1 if w == 'plaster' else 1.7, metal=0, bump=.35 if w == 'plaster' else 1.), FRESH.get(w, 1.4), a * vary   # inside walls
    if mat == 'iron' and (rust or 0) > .55 and col is None: return material('rust', *T('rust'), rough=1, metal=0), FRESH['rust'] if 'rust' in HAVE else tile, vary
    if mat in ('sheetmetal', 'iron') and (col is None or mat == 'sheetmetal' and max(col) > .3): return material(('zinc' if mat == 'sheetmetal' else 'iron') + ('-far' if far else ''), *T('galv'), (.6, .6, .6) if mat == 'sheetmetal' else (.35, .34, .33), rough=1, metal=.55, kind=8 if far else 3), FRESH['galv'] if 'galv' in HAVE else tile, vary
    if l in ('oldwood', 'pine', 'plywood', 'bark', 'galv', 'rust', 'brick', 'granite', 'concrete', 'soil', 'burlap', 'hay', 'leaves') and mat not in ('sheetmetal', 'iron'):
        kk = K if l in ('oldwood', 'pine', 'plywood') else 5 if l in ('brick', 'granite', 'concrete') else 7 if mat == 'tar' else 0; sx = '-in' if kk == 6 else ''
        if mat == 'tar' and 'shingle' in HAVE: l = 'shingle'
        tile = FRESH[l] if l in HAVE else tile
        if col is None: return material((l if mat != 'tar' else 'tar') + sx, *T(l), {'tar': (.8, .85, .95) if l != 'shingle' else (1, 1, 1), 'hay': (.68, .68, .68), 'plywood': (.7, .7, .7), 'pine': (.76, .92, 1) if l in HAVE else (1, 1, 1)}.get(mat, (1, 1, 1)), rough=1, metal=1 if l in ('galv',) else 0, kind=kk), tile, vary
        own = {'rust': .16, 'granite': .23, 'concrete': .30, 'soil': .115, 'galv': .41, 'burlap': .278, 'brick': .267, 'hay': .417, 'bark': .12, 'shingle': .102}.get(l, .3)
        if mat in ('stone', 'concrete'): l, own = 'concrete' if mat == 'concrete' or max(col) > .3 else 'granite', .30 if mat == 'concrete' or max(col) > .3 else .23
        q, a = quant(col); return material('%s-%02x%02x%02x' % ((l,) + tuple(int(v * 255) for v in q)) + sx, *T(l), np.minimum(1, q / own), rough=1, metal=0, kind=kk, bump=.7 if l == 'concrete' else 1.), tile, a * vary
    if mat == 'rubber' and FAMILY[p[0]] == 'wheel': return material('tyre', *T('tyre'), rough=1, metal=1), 1., vary
    own = {'steel': .615, 'steelpaint': .615, 'smooth': .80, 'cloth': .62, 'leather': .60}.get(l, .615)
    if col is None: col = {'steel': [.36, .35, .34], 'rubber': [.03, .03, .032], 'plastic': [.075, .08, .08], 'leather': [.12, .065, .04], 'cloth': [.26, .25, .22], 'painted': [.3, .3, .28], 'aluminium': [.5, .5, .5], 'copper': [.6, .3, .18], 'canvas': [.36, .35, .28], 'wire': [.03, .03, .03], 'paper': [.6, .52, .38], 'battery': [.05, .05, .06], 'electronics': [.1, .11, .1]}.get(mat, [.3, .3, .3])
    elif not isinstance(look[0], str) and mat in ('plastic', 'electronics', 'battery'): col = col * {'plastic': .078, 'electronics': .2, 'battery': .12}[mat]   # these lists are shares of the stuff's own colour
    if mat in ('steel', 'aluminium', 'iron', 'copper', 'painted', 'sheetmetal'):
        bare = mat in ('steel', 'aluminium', 'copper') and not look[0]; q, a = quant(np.minimum(col, 1.)); w = 'steelpaint' if 'steelpaint' in HAVE else 'steel'; tile = FRESH[w] if w in HAVE else tile; own = .72 if w in HAVE else own; return material('steel-%02x%02x%02x%s' % (tuple(int(v * 255) for v in q) + ('m' if bare else '-far' if far else '',)), *T(w), q if not bare else np.minimum(1, q / own), rough=1, metal=.9 if bare else 0, detail='' if bare else 'farm/paint_d', kind=(9 if far else 4) if not bare else 0), tile, a
    q, a = quant(np.minimum(col, 1.)); return material('%s-%02x%02x%02x' % ((l,) + tuple(int(v * 255) for v in q)), *T(l), np.minimum(1, q / own), rough=2.2 if mat == 'plastic' else 1, metal=0), tile, a
# ---------------------------------------------------------------- blueprints
def rotm(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def yawq(y): return (0., math.sin(y / 2), 0., math.cos(y / 2))
FOOT, HOLDS, LEAF, PANE, GLOWS, MESH, INSIDE, HEAVY, NOBODY = 1, 2, 4, 8, 16, 32, 64, 128, 256
GLOW_TAGS = {'bulb', 'led', 'screen', 'heater', 'beacon', 'flood'}
class Strs:
    def __init__(s): s.b, s.at = b'\0', {'': 0}
    def __call__(s, t):
        t = str(t or '')
        if t not in s.at: s.at[t] = len(s.b); s.b += t.encode() + b'\0'
        return s.at[t]
def leaves(bp):
    """parts of each door: what hangs together with the hinge's leaf"""
    adj = collections.defaultdict(list)
    for b in bp['bonds']: adj[b[0]].append(b[1]); adj[b[1]].append(b[0])
    out = []
    for d in bp['doors']:
        l = next((l for l in bp['links'] if l['type'] in ('hinge', 'slide') and math.dist(l['at'], d['at']) < .06), None)
        if not l or not isinstance(l['a'], int): out.append((d, None, [])); continue
        seen, todo = {l['a']}, [l['a']]
        while todo and len(seen) < 200:
            for q in adj[todo.pop()]:
                if q not in seen and q != l['b'] and ('leaf' in bp['looks'][bp['parts'][q][2]][1] or 'door' in bp['looks'][bp['parts'][q][2]][1] or bp['parts'][q][2] == bp['parts'][l['a']][2]): seen.add(q); todo.append(q)
        out.append((d, l, sorted(seen)))
    return out
def split(ids, at, most):
    if len(ids) <= most: return [ids]
    P = at[ids]; a = int(np.argmax(P.max(0) - P.min(0))); o = np.argsort(P[:, a], kind='stable'); h = len(ids) // 2; return split(ids[o[:h]], at, most) + split(ids[o[h:]], at, most)
class Air:
    """what stands in the way of the light: a grid of 9 cm cells, for the soft shadow in corners, under eaves and between boards"""
    def __init__(s, parts, step=.09):
        at = np.array([p[3:6] for p in parts]); R = [rotm(p[9:13]) for p in parts]; ex = np.array([np.abs(r) @ np.array(p[6:9]) / 2 for r, p in zip(R, parts)]); s.step = step; s.lo = (at - ex).min(0) - .3; s.n = np.minimum(np.ceil(((at + ex).max(0) + .3 - s.lo) / step).astype(int) + 1, 640); s.g = np.zeros(int(np.prod(s.n)), bool)
        for p, r in zip(parts, R):
            if p[1] == 'glass' or max(p[6:9]) < .06: continue
            k = [np.linspace(-.5, .5, max(1, int(v / step * 1.25) + 1)) * v if v > step * .5 else np.zeros(1) for v in p[6:9]]; q = np.stack(np.meshgrid(*k, indexing='ij'), -1).reshape(-1, 3) @ r.T + np.array(p[3:6]); s.g[s.cell(q)] = True
    def cell(s, q): i = np.clip(((q - s.lo) / s.step).astype(int), 0, s.n - 1); return (i[..., 0] * s.n[1] + i[..., 1]) * s.n[2] + i[..., 2]
    def light(s, P, N):
        rng = np.random.default_rng(5); d = rng.normal(size=(10, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); out = np.zeros(len(P)); far = np.array([.16, .3, .5, .8, 1.2]); amount = np.array([1., .95, .8, .6, .4])
        for k in range(10):
            v = N * 1.05 + d[k]; v /= np.linalg.norm(v, axis=1, keepdims=True) + 1e-9; hit = np.zeros(len(P))
            for f, a in zip(far, amount): hit = np.maximum(hit, s.g[s.cell(P + N * .05 + v * f)] * a)
            out += hit
        return np.clip(1.08 - out / 10 * .95, .12, 1.)
def make_model(path, parts, looks, order, dark=False, pivot=(0, 0, 0), air=None, wet=True):
    """one chunk: parts in this order; -> ranges per part [(first index, count)]"""
    V, NN, U, C, idx, lods, plist, ranges = [], [], [], [], [], [], [], [[] for _ in order]; nv = ni = 0; mats, matno = [], {}; pivot = np.array(pivot)
    for lod in range(4):
        by = collections.OrderedDict()
        for k, i in enumerate(order):
            p = parts[i]; look = looks[p[2]]; g = shape_of(p, look[1], lod, (path, i) if False else p[-1])
            if g is None: continue
            P, N, uv, I, E = g; R = rotm(p[9:13]); PO, NO = P, N; P = P @ R.T + np.array(p[3:6]) - pivot; N = N @ R.T
            wood = p[1] in ('wood', 'pine', 'greenwood', 'plywood') and lod < 2; tri = I.reshape(-1, 3); e = E[tri].min(1) > .5 if wood else np.zeros(len(tri), bool)
            for isend in (False, True):
                t = tri[e == isend]
                if not len(t): continue
                m, tile, light = surface(p, look, isend, lod); l = TABLE[m]['color'][5:-2] if m else ''; m = (m + '#') if dark and TABLE[m]['flags'] & F_GLOW else m
                if m.endswith('#') and m not in TABLE: TABLE[m] = dict(TABLE[m[:-1]], name='farm/' + m, flags=TABLE[m[:-1]]['flags'] & ~F_GLOW, glow='', glowPower=0., tint=[v * .5 for v in TABLE[m[:-1]]['tint'][:3]] + [1.]); ORDER.append(m)
                used = np.unique(t); re = np.full(len(P), -1); re[used] = np.arange(len(used)); c = np.ones((len(used), 4)); c[:, 3] = light; out = 'in' not in look[1] and 'dry' not in look[1]; c[:, 1] = min(1., look[2] or 0); c[:, 2] = 1 - max(.022, min(1., look[3] or 0)) if out else .996; uvs = uv[used] / tile
                if l in BORDER and l in HAVE and not isend and FAMILY[p[0]] == 'box': uvs = board_uv(PO, NO, uv, p[6:9], p[-1], l)[used]
                elif l in ('galv', 'steelpaint') and l in HAVE and FAMILY[p[0]] == 'sheet': uvs = sheet_uv(PO, p[6:9], R, p[-1], FRESH[l])[used]
                if isend:                                               # no two ends alike: turned, and what was sawn or split from a log has the heart of the tree beside it
                    w = h01(p[-1], 21) * 2 * math.pi; q = uvs - uv[used].mean(0) / tile; uvs = q @ np.array([[math.cos(w), -math.sin(w)], [math.sin(w), math.cos(w)]]) + .5 + (0 if FAMILY[p[0]] == 'log' else np.array([.30, .22]) * (h01(p[-1], 22) + .3))
                by.setdefault(m, []).append((k, P[used], N[used], uvs, c, re[t]))
        if not by: continue
        first = len(plist); start = ni
        for m, l in by.items():
            if m not in matno: matno[m] = len(mats); mats.append(TABLE[m])
            f = ni
            for k, P, N, uv, c, t in l: V.append(P); NN.append(N); U.append(uv); C.append(c); idx.append(t.ravel() + nv); ranges[k].append((ni, t.size)); nv += len(P); ni += t.size
            plist.append((f, ni - f, matno[m]))
        lods.append((first, len(plist) - first, (0., .006, .03, .12)[lod]))
    if not V: return None
    V, NN, U, C, idx = np.concatenate(V), np.concatenate(NN), np.concatenate(U), np.concatenate(C), np.concatenate(idx)
    if air is not None: C[:, 0] = air.light(V + pivot, NN)
    key = np.concatenate([V, NN, U, C], 1).astype('<f4'); _, one, back = np.unique(np.ascontiguousarray(key).view([('', '<f4')] * key.shape[1]).ravel(), return_index=True, return_inverse=True); o = np.argsort(one, kind='stable'); rank = np.empty(len(o), int); rank[o] = np.arange(len(o)); one = one[o]; idx = rank[back.ravel()][idx]; V, NN, U, C = V[one], NN[one], U[one], C[one]
    tan = lf.tangents(V, NN, U, idx); os.makedirs(os.path.dirname(path), exist_ok=True)
    lf.write_model(path, lf.vertices(V, NN, U, tan, C), idx, plist, mats, lods); return ranges, V.min(0), V.max(0), ni // 3
JOBS = {}
def job(name):
    bp, chunks, D, out = JOBS[name]; air = Air(bp['parts']); r = []
    for c, (ids, k, w) in enumerate(chunks):
        pivot = D[k][1]['at'] if w == 'door' else (0, 0, 0); r.append(make_model(f'{out}/model/farm/{name}-{c}.lfm', bp['parts'], bp['looks'], ids, pivot=pivot, air=air))
        if w == 'glow': make_model(f'{out}/model/farm/{name}-{c}d.lfm', bp['parts'], bp['looks'], ids, dark=True, air=air)
    return name, r, list(TABLE)
def cook(out, assets, data, only=None, tex=True, log=print):
    have(assets)
    doc = json.load(gzip.open(os.path.join(data, 'farm/places.json.gz'))); S = Strs(); bps, plan, PP = doc['bps'], doc['plan'], doc['P']; count = collections.Counter(t['bp'] for t in doc['things'])
    BLUE, PART, RANG, CHNK, BOND, DOOR = [], [], [], [], [], []; blueno, tris, info = {}, 0, {}
    for name, bp in bps.items():
        if only and name not in only or not count[name]: continue
        parts, looks = bp['parts'], bp['looks']; n = len(parts)
        calm(bp)
        for i, p in enumerate(parts): p += [(name, i), (name, i)]
        at = np.array([p[3:6] for p in parts]); D = leaves(bp); left = np.ones(n, bool); groups = []
        for d, l, ids in D:
            if l: left[ids] = False; groups.append((ids, len(groups), 'door'))
            else: groups.append(([], len(groups), 'none'))
        glow = [i for i in range(n) if left[i] and GLOW_TAGS & set(looks[parts[i][2]][1])]; left[glow] = False; order, chunks = [], []
        for g in split(np.nonzero(left)[0], at, 420):
            if len(g): chunks.append((list(map(int, g)), -1, 'body'))
        if glow: chunks.append((glow, -1, 'glow'))
        for ids, k, w in groups:
            if w == 'door': chunks.append((ids, k, 'door'))
        JOBS[name] = (bp, chunks, D, out)
    import multiprocessing as mp; made, used = {}, set(); names = sorted(JOBS, key=lambda n: -len(bps[n]['parts']))
    if hasattr(os, 'fork'):
        with mp.get_context('fork').Pool(int(os.environ.get('LF_JOBS', '2'))) as pool:
            for n, r, t in pool.imap_unordered(job, names): made[n] = r; used |= set(t)
    else:
        for n in names: _, made[n], t = job(n); used |= set(t)
    for name, (bp, chunks, D, _) in JOBS.items():
        parts, looks = bp['parts'], bp['looks']; n = len(parts); at = np.array([p[3:6] for p in parts])
        info[name] = dict(first=len(PART), parts=n); blueno[name] = len(BLUE); fc, fp, fb, fd = len(CHNK), len(PART), len(BOND), len(DOOR); renum = {}
        for ids, k, w in chunks:
            c = len(CHNK) - fc; mn = f'farm/{name}-{c}'; pivot = D[k][1]['at'] if w == 'door' else (0, 0, 0); r = made[name][c]; dk = ''
            if r is None: r = ([[] for _ in ids], np.zeros(3), np.zeros(3), 0); mn = ''
            if w == 'glow' and mn: dk = mn + 'd'
            tris += r[3] * count[name]; first = len(PART) - fp
            for j, i in enumerate(ids):
                p = parts[i]; look = looks[p[2]]; tags = set(look[1]); renum[i] = len(PART) - fp; s = p[6:9]; kind = p[0]; big, small = max(s), min(s); fl = 0; vol = s[0] * s[1] * s[2] * (.6 if kind in BLOB else .785 if kind in ROUND else 1) * (.08 if kind in ('pipe', 'can', 'crate', 'bucket', 'wheel') else .3 if kind == 'panel' else 1)
                if 'foot' in tags: fl |= FOOT
                if kind in ('beam', 'log') and big > 1 or kind == 'rock' and 'foot' in tags or 'leg' in tags or 'rafter' in tags: fl |= HOLDS
                if w == 'door': fl |= LEAF
                if p[1] == 'glass': fl |= PANE
                if w == 'glow': fl |= GLOWS
                if 'mesh' in tags: fl |= MESH
                if 'in' in tags: fl |= INSIDE
                if big < .10 or sorted(s)[1] < .03 and big < .8 or 'fine' in tags and big < .5: fl |= NOBODY
                mass = max(.01, vol * DENS[p[1]]); ph = PHYS[p[1]]; ph = 'Board' if ph == 'Wood' and small < .06 else 'Metal' if ph == 'Sheet' and small > .012 else ph; ax = axis_of(kind, s) if kind in ROUND else 1; q = p[9:13]; half = [v / 2 for v in s]; form = 0
                if kind in ROUND: form = 1; half = [v / 2 for v in along(ax, s)]; h = math.sqrt(.5); q = qmul(q, (0, 0, -h, h) if ax == 0 else (h, 0, 0, h) if ax == 2 else (0, 0, 0, 1))
                elif kind in BLOB: form = 0 if kind != 'sphere' else 2; half = [v * .43 for v in s] if kind != 'sphere' else half
                elif kind == 'wedge': form = 3
                PART.append(struct.pack('<3f4f3f2f2BHI2H', *p[3:6], *q, *half, mass, mass * STRONG[p[1]], PM[ph], form, fl, len(RANG), len(r[0][j]), c))
                RANG += r[0][j]
            CHNK.append(struct.pack('<5Ii6f', S(mn), S(dk), first, len(ids), r[3], k, *(r[1] + pivot), *(r[2] + pivot)))
        for a, b, t, x, y, z, area, Sn in bp['bonds']: BOND.append(struct.pack('<2I5f', renum[a], renum[b], x, y, z, float(Sn if Sn is not None else (area or 0) * 3e5), area or 0.))
        for k, (d, l, ids) in enumerate(D):
            if not l: DOOR.append(struct.pack('<4I13f', S(d['name']), NONE, 0, 0, *d['at'], *d['at'], 0, 1, 0, 0, 1, 2, 0)); continue
            ch = next(i for i, c in enumerate(chunks) if c[1] == k and c[2] == 'door'); P = at[ids]; lo = np.min([np.array(parts[i][3:6]) - np.abs(rotm(parts[i][9:13])) @ np.array(parts[i][6:9]) / 2 for i in ids], 0); hi = np.max([np.array(parts[i][3:6]) + np.abs(rotm(parts[i][9:13])) @ np.array(parts[i][6:9]) / 2 for i in ids], 0); mid = (lo + hi) / 2; far = max(d['limit'], key=abs); far = far if d['type'] == 'slide' else math.radians(far)
            DOOR.append(struct.pack('<4I13f', S(d['name']), ch, int(d['type'] == 'slide'), int(bool(d.get('locked'))), *mid, *l['at'], *(l.get('axis') or [0, 1, 0]), far, max(hi[0] - lo[0], hi[2] - lo[2]), hi[1] - lo[1], START.get(d['name'], START.get(d['name'].rstrip('LR'), 0.))))
        ex = np.array([np.abs(rotm(p[9:13])) @ np.array(p[6:9]) / 2 for p in parts]); lo, hi = (at - ex).min(0), (at + ex).max(0); mass = sum(struct.unpack_from('<f', PART[fp + i], 40)[0] for i in range(n)); rnd = name in ('drum', 'drum2', 'tyre', 'spool')
        BLUE.append(struct.pack('<11I14f', S(name), S(bp['name']), fp, n, fb, len(BOND) - fb, fc, len(CHNK) - fc, fd, len(DOOR) - fd, (2 if count[name] > 1 else 0) | (4 if 'building' in bp['tags'] else 0), mass, *lo, *hi, 1. if rnd else 0., *((hi - lo) / 2), *((hi + lo) / 2)))
    sorts = {'house': 0, 'item': 1, 'yard': 2, 'fence': 3, 'wall': 4, 'rails': 5, 'place': 6, 'camera': 7}; THNG = []; thno = {}
    for t in doc['things']:
        if t['bp'] not in blueno: continue
        thno[t['id']] = len(THNG); THNG.append(struct.pack('<7Ii7f', S(t['id']), S(t.get('name') or ''), S(t.get('place') or ('farm' if t['kind'] != 'place' else '')), blueno[t['bp']], sorts[t['kind']], int(bool(t.get('loose'))), S(t.get('sound') or ''), t.get('lamp', -1), t['x'], t['y'], t['z'], *(t.get('q') or yawq(t['yaw']))))
    things = {t['id']: t for t in doc['things']}
    # ---- cables
    CABL = []
    def world(id, p): t = things[id]; c, s = math.cos(t['yaw']), math.sin(t['yaw']); return (t['x'] + p[0] * c + p[2] * s, t['y'] + p[1], t['z'] - p[0] * s + p[2] * c)
    def tube(name, a, b, sag, r, seg):
        a, b = np.array(a, float), np.array(b, float); u = np.linspace(0, 1, seg + 1); L = a[None] + (b - a)[None] * u[:, None]; L[:, 1] -= sag * 4 * u * (1 - u); mid = (a + b) / 2; P, N, U, I = [], [], [], []; n = 5; G = np.gradient(L, axis=0); G /= np.linalg.norm(G, axis=1, keepdims=True); X = np.cross(G, [0, 1, 0]); X /= np.maximum(np.linalg.norm(X, axis=1, keepdims=True), 1e-6); Y = np.cross(X, G)
        for k in range(n + 1): q = k / n * 2 * math.pi; m = X * math.cos(q) + Y * math.sin(q); P.append(L - mid + m * r); N.append(m); U.append(np.stack([np.full(seg + 1, k / n * .1), u * math.dist(a, b)], 1))
        for k in range(n):
            i = np.arange(seg) + k * (seg + 1); j = i + seg + 1; I.append(np.stack([i, i + 1, j, j, i + 1, j + 1], 1).reshape(-1, 3))
        P, N, U, I = np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I); g = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I[(g * N[I[:, 0]]).sum(1) < 0] = I[(g * N[I[:, 0]]).sum(1) < 0][:, ::-1]
        m = TABLE[material('cable', *T('leather'), (.035, .035, .037), rough=.8, metal=0)]; lf.write_model(f'{out}/model/{name}.lfm', lf.vertices(P, N, U, lf.tangents(P, N, U, I.ravel()), np.ones((len(P), 4))), I.ravel(), [(0, I.size, 0)], [m]); return mid
    os.makedirs(f'{out}/model/farm', exist_ok=True)
    def cable(a, b, sag, r, dat, f, t): n = f'farm/cable{len(CABL)}'; tube(n, a, b, sag, r, 8 if math.dist(a, b) < 25 else 16); CABL.append(struct.pack('<8f2iII', *a, *b, sag, r, dat, thno.get(f, -1), thno.get(t, -1) & 0xffffffff, S(n)))
    if not only:
        for f, t, pw, fi in doc['runs']:
            (fid, *fp_), (tid, *tp) = (x if isinstance(x, list) else [x] for x in (f, t))
            for k, has in ((0, pw), (1, fi)):
                if has: sd = .45 if k else -.45; a = world(fid, (fp_[0] + (.18 if k else 0), fp_[1], fp_[2]) if fp_ else (sd, 5.79, -.13)); b = world(tid, (tp[0] + (.18 if k else 0), tp[1], tp[2]) if tp else (sd, 5.79, -.13)); d = math.dist(a, b); cable(a, b, d * .024 + .05, .0075 if not k else .006, k, fid, tid)
        m = things['mast']
        for i, g in enumerate(doc['guys']):
            for h in (6.2, 12.2, 17.2): f = things[f'guyfoot{i}']; cable((m['x'] + math.cos(g) * .22, m['y'] + h, m['z'] + math.sin(g) * .22), (f['x'], f['y'] + .5, f['z']), .06, .006, 2, 'mast', f'guyfoot{i}')
        for line in ('farm', 'high'):
            L = sorted([p for p in doc['places'] if p['line'] == line], key=lambda p: int(''.join(c for c in p['id'] if c.isdigit())))
            for A, B in zip(L, L[1:]):
                near = math.hypot(B['x'] - A['x'], B['z'] - A['z'])
                for k in range(min(len(A['w']), len(B['w']))): cable(A['w'][k], B['w'][k], 5.2 + (k % 2) * .25 if line == 'high' else near * (.016 if k == 3 else .013) + .1, .016 if line == 'high' else .011 if k == 3 else .008, 3 if line == 'high' else int(k == 3), A['id'], B['id'])
    # ---- rooms, cover, spots ...
    ROOM = [struct.pack('<2I7f3ffiI', S(r['id']), S(next((t['sound'] for t in doc['things'] if t['id'] == r['of']), '') or 'house'), r['x'], (r['y0'] + r['y1']) / 2, r['z'], *yawq(r['yaw']), r['hx'], (r['y1'] - r['y0']) / 2, r['hz'], .10 if r['id'] in ('cellar', 'privy', 'servers', 'latrine') else .22, thno.get(r['of'], -1), S(','.join(r['doors']))) for r in plan['rooms']] + [struct.pack('<2I7f3ffiI', S(r['id']), S(r['sound'] if isinstance(r['sound'], str) else 'cabin'), *r['at'], *yawq(r['yaw']), *r['half'], r['sky'] or .2, -1, 0) for r in PP['rooms']]
    COVR = [struct.pack('<5f', *c) for c in plan['cover'] + PP['cover']]
    HIDE = [struct.pack('<5f2I', h['x'], h['y'], h['z'], h['r'], h['k'], S(h['kind']), h['bodies']) for h in plan['hides']] + [struct.pack('<5f2I', *h['at'], h['r'], h['k'], S(h['kind']), h['bodies']) for h in PP['hides']]
    CLMB = [struct.pack('<8f', c['x'], c['y0'], c['z'], c['x'], c['y1'], c['z'], c['yaw'], c['w']) for c in plan['climb']] + [struct.pack('<8f', *c['at'], c['at'][0], c['y1'], c['at'][2], c['yaw'], c['w']) for c in PP['climb']]
    SP = []; sp = lambda n, k, p, y=0.: SP.append(struct.pack('<2I4f', S(n), S(k), *p, y)); O = plan['objectives']
    if 'mast' in things and not only:
        legs = sorted([p for p in bps['mast']['parts'] if 'leg' in bps['mast']['looks'][p[2]][1]], key=lambda p: p[4])[:4]
        for i, p in enumerate(legs): sp(f'mast.leg{i}', 'leg', world('mast', (p[3], max(.6, p[4] - p[7] / 2 + .5), p[5])))
        for t, k in (('mast', 'mast'), ('genset', 'generator'), ('fueltank', 'fuel'), ('server', 'server'), ('trailer', 'trailer'), ('dockbarn', 'dock.barn'), ('dockshed', 'dock.shed'), ('line0', 'linehead')): sp(k, 'thing', world(t, (0, .9, 0)), things[t]['yaw'])
        sp('splice', 'splice', world('line0', (0, 1.4, -.25)), things['line0']['yaw']); sp('server.rack', 'rack', world('server', (-1.2, 1.1, .3)), things['server']['yaw']); sp('server.inside', 'stand', world('server', (1.2, .3, -.45)), things['server']['yaw'])
        for i, r in enumerate(plan['rigs']): sp(f'chair{i}', r['op'], (r['x'], r['y'], r['z']), r['yaw'])
        sp('tackroom', 'room', world('barn', (-4.1, .3, 4.6)), things['barn']['yaw']); sp('bed', 'bed', world('house', (-2.9, 3.0, -2.6)), things['house']['yaw']); sp('boom', 'gate', world('y-boom1', (0, 1, 0)) if 'y-boom1' in things else (0, 0, 0))
        for p in plan['posts']: sp('post.' + p['id'], 'post', (p['x'], p['y'], p['z']), p['yaw'])
        for i, p in enumerate(plan['parking']): sp(f'park{i}', 'park', (p['x'], p['y'], p['z']), p['yaw'])
        for i, p in enumerate(plan['approaches']): sp(f'way{i}', p['name'], (p['x'], p['y'], p['z']))
        for i, p in enumerate(plan['sniper']): sp(f'ridge{i}', 'ridge', (p['x'], p['y'], p['z']))
        for d in plan['docks']:
            for i, b in enumerate(d['bays']): sp(f"bay.{d['id']}{i}", 'bay', (b['x'], b['y'], b['z']), b['yaw'])
        for c in plan['cameras']: sp('camera.' + c['id'], 'camera', (c['x'], c['y'], c['z']), c['yaw'])
        for c in doc['cams']: sp('trailcam.' + c['id'], 'trailcam', (c['x'], c['y'], c['z']))
        for p in doc['places']:
            if p['show']: sp('place.' + p['id'], p['name'], (p['x'], p['y'], p['z']), p['yaw'])
        for q in PP['spots']: sp(f"{q['id']}.{q['place']}", q['id'], q['at'], q['yaw'])
        for w in plan['wells'] or []: sp('well', 'well', (w['x'], w['y'], w['z']))
    if not only:
        by = {f"{q['id']}.{q['place']}": q for q in PP['spots']}; pl = {p['id']: p for p in doc['places']}
        for n, k in (('camp.box', 'stash.camp'), ('camp.fire', 'fire.camp'), ('camp.radio', 'fire.camp'), ('sugar.chair', 'local.sugar'), ('split.radio', 'patrolRadio.split'), ('landing.nest', 'nest.landing'), ('nest', 'nest.landing'), ('cellar.fire', 'fireplace.cellar'), ('tower.cab', 'cab.tower'), ('fuse', 'fuse.line6'), ('splice.pole', 'splice.line6')):
            if k in by: sp(n, n.split('.')[-1], by[k]['at'], by[k]['yaw'])
        sp('smoke.house', 'smoke', world('house', (-4.05, 8.95, .35)))
        if 'steam.sugar' in by: sp('smoke.sugar', 'steam', by['steam.sugar']['at'])
        if 'fire.camp' in by: sp('smoke.camp', 'smoke', by['fire.camp']['at'])
        for n, k in (('narrows', 'narrows'), ('register', 'register'), ('dam', 'culvert1'), ('bridge', 'bridge')): sp(n, 'place', (pl[k]['x'], pl[k]['y'], pl[k]['z']), pl[k]['yaw'])
        for t, n in (('coop', 'hen.door'), ('henhouse', 'hen.door'), ('sugar', 'exit.north')):
            if t in things: sp(n, 'door', world(t, (0, 1, 1)), things[t]['yaw'])
    RNDS = [struct.pack('<4I', S(r['id']), int(r['pair']), 0, len(r['pts'])) + b''.join(struct.pack('<5f', p['x'], p['y'], p['z'], p['wait'], p.get('yaw', 99.) if p.get('yaw') is not None else 99.) for p in r['pts']) for r in plan['routes']]
    LOOS = [struct.pack('<2I7f', S(l['kind']), S(l['place']), *l['at'], *yawq(l['yaw'])) for l in PP['loose']]
    LITE = [struct.pack('<I6ff2I', S(l['kind']), *l['at'], *(l['to'] or (0, 0, 0)), float(l['power']) if l['to'] or l['kind'] != 'work' else 1., int(bool(l['on'])), S(l['place'])) for l in PP['lights']]
    blocks = [('STRS', None), ('BLUE', BLUE), ('PART', PART), ('RANG', [struct.pack('<2I', a, b) for a, b in RANG]), ('CHNK', CHNK), ('BOND', BOND), ('DOOR', DOOR), ('THNG', THNG), ('CABL', CABL), ('ROOM', ROOM), ('COVR', COVR), ('HIDE', HIDE), ('CLMB', CLMB), ('SPOT', SP), ('RNDS', RNDS), ('LOOS', LOOS), ('LITE', LITE)]; blocks = [(t, S.b if b is None else b''.join(b)) for t, b in blocks]; pad = lambda b: b + b'\0' * (-len(b) % 16)
    os.makedirs(f'{out}/data', exist_ok=True)
    with open(f'{out}/data/world.lfw', 'wb') as f:
        f.write(pad(struct.pack('<4sI', b'LFW1', len(blocks)) + b''.join(struct.pack('<4sI', t.encode(), len(b)) for t, b in blocks)))
        for _, b in blocks: f.write(pad(b))
    if tex: textures(out, assets)
    log(f'farm: {len(BLUE)} blueprints, {len(THNG)} things, {len(PART)} parts, {len(CHNK)} chunks, {len(CABL)} cables, {len(used) + 1} materials, {tris / 1e6:.2f} M triangles standing at the finest level')
NONE = 0xffffffff; START = {'barnfront': .9, 'kitchendoor': .75, 'parlordoor': .6, 'pantrydoor': 1., 'shopdoor': .5, 'shopside': .8, 'bed1door': .8, 'cellardoor': 0., 'milkdoor': 0.}
def qmul(a, b): return (a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2])
# ---------------------------------------------------------------- pictures
def tyre(out):
    """an old winter tyre: v from hub to hub (TYRE_V), u a twelfth of the way round. Rusty wheel, side with its rings and fine cracks, ribs and blocks with worn edges, dry earth between them"""
    from scipy import ndimage as nd
    W, H = 512, 1024; r = np.random.default_rng(77); v, u = (np.mgrid[0:H, 0:W] + .5) / np.array([H, W])[:, None, None]; S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    def cloud(y, x): n = nd.gaussian_filter(r.standard_normal((H, W)), (y, x), mode='wrap'); return np.clip(n / n.std() * .25 + .5, 0, 1)
    c1, c2, fine = cloud(26, 26), cloud(6, 6), cloud(1.1, 1.1); m = np.abs(v - .5) * 2; tread = S(.30, .275, m); t = (v - .36) / .28; zig = .012 * np.abs((u * 4) % 2 - 1)
    ring = np.minimum.reduce([np.abs(t - q - zig) for q in (.24, .5, .76)]); rib = np.floor(np.clip(t * 4, 0, 3.99)); lug = np.abs(((u * 4 + rib * .37 + (t * 4 % 1 - .5) * .35) % 1) - .5); sipe = np.abs(((u * 12 + rib * .3 + np.sin(t * 60) * .05) % 1) - .5)
    top = S(.022, .038, ring) * S(.055, .085, lug) * (1 - .35 * S(.05, .02, sipe)); side = S(.30, .33, m) * S(.72, .69, m); cuts = S(.09, .05, np.abs(((u * 8) % 1) - .5)) * S(.30, .31, m) * S(.40, .38, m); rings = .5 + .5 * np.cos(m * 420); wheel = S(.70, .73, m); crack = S(.62, .70, cloud(1.2, 14)) * side
    h = tread * top * 1. + side * (.62 + .07 * rings * S(.44, .46, m) * S(.60, .58, m) + .10 * S(.012, .006, np.abs(m - .43)) + .10 * S(.012, .006, np.abs(m - .62)) - .3 * cuts - .10 * crack) + wheel * (.35 + .04 * c2) + .035 * fine
    low = nd.gaussian_filter(h, 7, mode='wrap') - h; earth = np.clip(S(.0, .22, low) * .75 + S(.35, 1.05, c1) * .5 * (.6 + .8 * c2), 0, 1) * (1 - .55 * tread * top) * (1 - .4 * wheel); rust = np.array([.115, .058, .032]) * (.6 + .8 * c2[..., None]); rub = np.array([.021, .021, .022]) * (.75 + .45 * c1 + .5 * tread * top * c2)[..., None]
    col = rub * (1 - wheel[..., None]) + rust * wheel[..., None]; col = col * (1 - .7 * earth[..., None]) + np.array([.085, .068, .047]) * .7 * earth[..., None]; gy, gx = np.gradient(nd.gaussian_filter(h, .8, mode='wrap')); n = np.dstack([-gx * 5, gy * 5, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    enc = np.where(col <= .0031308, col * 12.92, 1.055 * np.clip(col, 0, 1) ** (1 / 2.4) - .055); rough = np.clip(.80 + .10 * c1 - .10 * tread * top + .1 * earth, 0, 1); occ = 1 - np.clip(low * 1.5, 0, .6)
    save(out, 'farm/tyre_c', enc, 'color'); save(out, 'farm/tyre_n', n * .5 + .5, 'normal'); save(out, 'farm/tyre_s', np.dstack([occ, rough, .25 * wheel * (1 - earth), h * .8 + .1]), 'surf', bumps=n * .5 + .5)
def textures(out, assets):
    from PIL import Image; os.makedirs(f'{out}/tex/farm', exist_ok=True); A = os.path.join(assets, 'matter'); im = {n: Image.open(f'{A}/{n}.webp').convert('RGB') for n in ('colour0', 'colour1', 'normal', 'surface')}
    f = lambda i: np.asarray(i, np.float32) / 255
    for k in sorted(HAVE):                                              # fresh scans as they are; the surface picture carries height in its alpha, small steps of it know how rough the bends make them
        if k == 'rustskin': save(out, 'farm/rustskin', np.asarray(Image.open(f'{assets}/surface/{k}.webp').convert('RGBA'), np.float32) / 255, 'skin'); continue
        c, n, s = (np.asarray(Image.open(f'{assets}/surface/{k}_{q}.webp').convert('RGB'), np.float32) / 255 for q in 'cns'); b = n[..., :2] * 2 - 1; h = n[..., 2]; h = half(h) if len(h) > len(s) else h
        save(out, f'farm/{k}_c', c, 'color'); save(out, f'farm/{k}_n', np.dstack([n[..., :2], np.sqrt(np.clip(1 - (b ** 2).sum(2), .05, 1)) * .5 + .5]), 'normal'); save(out, f'farm/{k}_s', np.dstack([s[..., 0], s[..., 1], np.ones_like(h), h]), 'surf', bumps=n)
    tyre(out)
    for i, k in enumerate(LAYERS):
        if k in HAVE: continue
        c = f(im['colour0' if i < 10 else 'colour1'].crop((0, i % 10 * 1024, 1024, i % 10 * 1024 + 1024))); n = f(im['normal'].crop((0, i * 512, 512, i * 512 + 512))); s = f(im['surface'].crop((0, i * 512, 512, i * 512 + 512)))
        rough = s[..., 0]; occ = s[..., 1]; bend = n[..., :2] * 2 - 1
        if k == 'steel':                                               # painted or dull steel: clouds, runs, scratches, a few chips
            m = cloudy(1024, 4, 11) * .5 + cloudy(1024, 32, 17, 3) * .5; run = np.repeat(wrap_noise(1024, 128, 5)[:1], 1024, 0) * wrap_noise(1024, 6, 6); chip = np.clip((cloudy(1024, 48, 23, 3) - .755) * 26, 0, 1); base = .62 + (m - .5) * .30 - run * .10; c = np.dstack([base * 1.13] * 3); c = c * (1 - chip[..., None]) + np.array([.42, .27, .19]) * chip[..., None]; rough = half(np.clip(.48 + (m - .5) * .5 + chip * .4, .2, 1)); occ = np.ones((512, 512)); bend = relief(half(m * .4 - chip * .5), 1.1)
        elif k in ('pine', 'plywood', 'galv', 'rust', 'smooth', 'paint', 'oldwood', 'cloth', 'burlap', 'hay', 'leaves'):   # the scans are flat there: relief from light and dark of the picture
            h = half(c.mean(2)); low = sum(np.roll(np.roll(h, x, 0), y, 1) for x in (-6, 0, 6) for y in (-6, 0, 6)) / 9; bend = bend + relief(h - low, {'oldwood': 1.2, 'paint': 1.6, 'rust': 2.4, 'galv': 1.4, 'smooth': .8}.get(k, 2.0))
        if k in ('galv',): rough = np.clip(rough * .7 + (1 - half(c.mean(2))) * .45, .2, 1)
        if k == 'paint': worn = 1 - np.clip(s[..., 2] * 1.0, 0, 1); rough = np.clip(rough * .55 + .35 + worn * 0, 0, 1)
        q = np.sqrt(np.clip(1 - (bend ** 2).sum(2), .05, 1)); n = np.dstack([bend * .5 + .5, q * .5 + .5]); 
        if k == 'paint': save(out, 'farm/paint_d', np.dstack([c.mean(2), np.kron(s[..., 2], np.ones((2, 2))), np.zeros((1024, 1024))]), 'plain'); continue
        save(out, f'farm/{k}_c', c, 'color'); save(out, f'farm/{k}_n', n, 'normal'); save(out, f'farm/{k}_s', np.dstack([occ, rough, np.ones_like(occ), s[..., 2]]), 'surf')
    y, x = np.mgrid[0:256, 0:256] / 256.; rng = np.random.default_rng(1)
    w = np.minimum(np.abs((x + y) % .25 - .125), np.abs((x - y) % .25 - .125)); a = np.clip((.014 - w) / .008 + .5, 0, 1); save(out, 'farm/chainlink_c', np.dstack([np.full_like(a, .55)] * 3 + [a]), 'cut'); g = np.gradient(a); save(out, 'farm/chainlink_n', np.dstack([.5 - g[1] * .8, .5 + g[0] * .8, np.ones_like(a)]), 'normal')
    from PIL import ImageDraw; N = 1024; im2 = Image.new('RGBA', (N, N), (120, 96, 56, 0)); dr = ImageDraw.Draw(im2); r2 = np.random.default_rng(7)      # loose stalks: drawn round the edges so that the picture tiles; thicker in some places
    for i in range(1500):
        px, pz = r2.random(2) * N; thick = math.sin(px / N * 2 * math.pi) * math.sin(pz / N * 2 * math.pi + 1) * .5 + .5
        if r2.random() > .25 + .75 * thick: continue
        l = N * (.03 + .16 * r2.random() ** 2); an = r2.random() * 2 * math.pi; bend = (r2.random() - .5) * .7; g = .55 + .45 * r2.random() * (.5 + .5 * i / 1500); q = r2.random(); col = tuple(int(v * g) for v in ((178, 160, 120) if q < .6 else (136, 114, 80) if q < .9 else (118, 114, 84))) + (255,)
        pts = [(px + math.cos(an + bend * t) * l * t, pz + math.sin(an + bend * t) * l * t) for t in (0, .33, .66, 1)]
        for ox in (-N, 0, N):
            for oz in (-N, 0, N): dr.line([(a + ox, b + oz) for a, b in pts], fill=col, width=int(3 + r2.random() * 3))
    save(out, 'farm/chaff_c', np.asarray(im2, np.float32) / 255, 'cut')
    flat = lambda c: np.broadcast_to(np.array(c, np.float32), (8, 8, len(c))).copy()
    for n, c in {'warm': (1, .78, .50), 'ember': (1, .35, .09), 'led_red': (1, .05, .03), 'led_amber': (1, .55, .1), 'led_blue': (.15, .45, 1), 'led_green': (.1, 1, .3), 'led_white': (1, 1, 1)}.items(): save(out, f'farm/{n}', flat(c), 'color')
    big = lambda k: np.kron(rng.random((256 // k, 256 // k)), np.ones((k, k))); from PIL import ImageFilter; soft = lambda a, r: np.asarray(Image.fromarray((a * 255).astype('u1')).resize((256, 256)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    d = soft(rng.random((32, 32)), 6); d = (d - d.min()) / (d.max() - d.min()); edge = np.clip(1 - np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)) * 14, 0, 1); dirt = np.clip(d * .35 + edge * .4, 0, 1); save(out, 'farm/pane_c', np.dstack([.32 * np.ones_like(d), .33 * np.ones_like(d), .30 * np.ones_like(d), .10 + .5 * dirt]), 'cut'); q = soft(rng.random((8, 8)), 14); g = np.gradient(q); save(out, 'farm/pane_n', np.dstack([.5 - g[1] * 6, .5 + g[0] * 6, np.ones_like(q)]), 'normal'); save(out, 'farm/glass_s', np.dstack([np.ones_like(d), .06 + dirt * .5, np.zeros_like(d), np.ones_like(d)]), 'surf')
    # WARDEN's screens: the valley in lines, dots for bodies, lists
    h = sum(soft(rng.random((8 << k, 8 << k)), 12 >> k) * .55 ** k for k in range(3)); l = np.abs((h * 16) % 1 - .5); s = np.zeros((256, 256, 3)); s += np.array([.004, .02, .024]); s[l < .045] = (.05, .30, .27); s[:, 180:] = (.005, .012, .018)
    for r in range(12, 244, 8):
        k = int(20 + rng.random() * 45); s[r:r + 3, 186:186 + k][rng.random((3, k)) < .7] = (.35, .55, .5) if rng.random() < .85 else (.9, .45, .08)
    for _ in range(9): a, b = rng.integers(20, 160), rng.integers(20, 236); s[b - 2:b + 3, a - 2:a + 3] = (.3, 1, .5) if rng.random() < .7 else (1, .4, .08)
    save(out, 'farm/screen_c', np.where(s < .0031308, s * 12.92, 1.055 * np.maximum(s, 1e-9) ** (1 / 2.4) - .055), 'color')
def save(out, name, a, kind, bumps=None):
    import cooklib; a = (np.clip(np.asarray(a, np.float32), 0, 1) * 255 + .5).astype('u1'); a = a if a.shape[2] == 4 else np.dstack([a, np.full(a.shape[:2], 255, 'u1')]); cooklib.texture(out, name, a, {'cut': 'color', 'skin': 'color'}.get(kind, kind), cut=.35 if 'chain' in name else 0, normals=None if bumps is None else np.dstack([bumps[..., :2], np.ones(bumps.shape[:2])]))
def wrap_noise(n, cells, seed):
    """smooth noise that tiles"""
    g = np.random.default_rng(seed).random((cells, cells)); t = np.arange(n) / n * cells; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); a = g[i][:, i]; b = g[i][:, (i + 1) % cells]; c = g[(i + 1) % cells][:, i]; d = g[(i + 1) % cells][:, (i + 1) % cells]; return (a * (1 - f) + b * f) * (1 - f)[:, None] + (c * (1 - f) + d * f) * f[:, None]
def cloudy(n, cells, seed, oct_=4): return sum(wrap_noise(n, cells << k, seed + k) * .5 ** k for k in range(oct_)) / sum(.5 ** k for k in range(oct_))
def relief(h, k): gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); return np.dstack([-gx * k, gy * k])
def half(a): return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
if __name__ == '__main__':
    o = [a for a in sys.argv[1:] if not a.startswith('--')]; only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None); cook(o[0], o[1], o[2], only, '--notex' not in sys.argv)
