"""Crowns as they stand late in October: python3 tools/export/crowns.py IN.bin.xz OUT.bin.xz   (own work)
Takes the shapes of the first tree generator (tools/export/forest.mjs, kept as data/forest/mesh0.bin.xz) and gives every crown clumps, holes, bare ends and an uneven outline. Nothing is added: no level gets one triangle more.
All three levels go through the same fields of the same place in the crown, so near, middle and lean agree; the far pictures are drawn from the result (tools/export/far_bake.py).
Each corner of a card learns two numbers (the two bytes that were empty): the clump it belongs to (1..255) and how exposed that clump is to the wind (0..255). shaders/forest.hlsli lets whole clumps go by them, others on every tree."""
import lzma, sys
from pathlib import Path
import numpy as np
KIND = np.dtype([('H', '<f4'), ('lo', '<f4'), ('R', '<f4'), ('r', '<f4'), ('low', '<u4'), ('lod', '<u4', (3, 4))])
CORNER = np.dtype([('p', '<i2', 3), ('rad', '<u2'), ('n', 'i1', 2), ('ao', 'u1'), ('kind', 'u1'), ('uv', '<u2', 2), ('bend', 'u1'), ('rnd', 'u1'), ('clump', 'u1'), ('bare', 'u1')])
#            size of a clump (share of H), flat (1 = round), holes, outline, shelves (height m, how much), pulled together
SORTS = dict(hemlock=(.075, 1.9, .17, .46, 1.9, .42, 0), spruce=(.070, 1.9, .13, .38, 1.5, .30, 0), pine=(.085, 2.4, .20, .46, 2.5, .66, .10),
             hard=(.078, 1.25, .30, .50, 3.1, .34, .34), pole=(.11, 1.2, .20, .42, 2.4, .24, .26), larch=(.08, 1.6, .15, .22, 1.6, .20, 0))
OF = [*['hemlock'] * 3, *['spruce'] * 3, *['pine'] * 2, *['hard'] * 13, *['pole'] * 3, None, None, 'larch', None, 'pole']
SCALE = np.array([1 / 2048, 1 / 1024, 1 / 2048], np.float32)
def smooth(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def lattice(i, j, k, s):
    h = (i.astype(np.int64) * 73856093 ^ j.astype(np.int64) * 19349663 ^ k.astype(np.int64) * 83492791 ^ s * 2654435761) & 0xffffffff; h ^= h >> 16; h = h * 0x7feb352d & 0xffffffff; h ^= h >> 15; h = h * 0x846ca68b & 0xffffffff; h ^= h >> 16; return (h >> 8).astype(np.float32) / 16777216
def noise(p, s):                                                            # soft noise of a place, 0..1
    f = np.floor(p); u = p - f; u = u * u * (3 - 2 * u); f = f.astype(np.int64); o = 0
    for c in range(8): d = [(c >> a) & 1 for a in range(3)]; w = 1
    for c in range(8):
        d = [(c >> a) & 1 for a in range(3)]; w = np.prod([u[:, a] if d[a] else 1 - u[:, a] for a in range(3)], axis=0); o = o + w * lattice(f[:, 0] + d[0], f[:, 1] + d[1], f[:, 2] + d[2], s)
    return o
def octdec(n): x, y = np.maximum(n[:, 0] / 127., -1), np.maximum(n[:, 1] / 127., -1); z = 1 - abs(x) - abs(y); t = np.maximum(-z, 0); x = x + np.where(x >= 0, -t, t); y = y + np.where(y >= 0, -t, t); v = np.stack([x, y, z], 1); return v / np.linalg.norm(v, axis=1, keepdims=True)
def octenc(v): v = v / np.abs(v).sum(1, keepdims=True); x, y = v[:, 0], v[:, 1]; X, Y = (1 - abs(y)) * np.where(x >= 0, 1, -1), (1 - abs(x)) * np.where(y >= 0, 1, -1); low = v[:, 2] < 0; return np.rint(np.stack([np.where(low, X, x), np.where(low, Y, y)], 1) * 127).astype(np.int8)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-6)
def bend(p, H, lo, sort, seed):                                             # the outline: no crown is round. A smooth shift of every place, so that leaves stay on their twigs and twigs on their boughs
    _, _, _, out, shelf, much, _ = SORTS[sort]; r = np.hypot(p[:, 0], p[:, 2]); w = smooth(.15, 1.1, r) * smooth(lo * .7, lo + .6, p[:, 1]); d = np.stack([p[:, 0] / np.maximum(r, .05), p[:, 1] * 0, p[:, 2] / np.maximum(r, .05)], 1)
    a = noise(d * 1.15 + np.stack([0 * r, p[:, 1] / (H * .17), 0 * r], 1) + 40, seed) * .68 + noise(d * 2.4 + np.stack([0 * r, p[:, 1] / (H * .075), 0 * r], 1) + 80, seed + 1) * .32
    q = p.copy(); grow = 1 + w * out * np.clip((a - .5) * 3.4, -1.25, 1.0); q[:, 0] *= grow; q[:, 2] *= grow
    ph = noise(d * .9 + np.stack([0 * r, p[:, 1] / (H * .5), 0 * r], 1) + 20, seed + 2) * 9; q[:, 1] += w * much * shelf / 6.283 * np.sin(p[:, 1] * 6.283 / shelf + ph); return q
def main(src, dst):
    b = lzma.decompress(Path(src).read_bytes()); h = np.frombuffer(b, '<u4', 4); K = np.frombuffer(b, KIND, h[1], 16).copy(); V = np.frombuffer(b, CORNER, h[2], 16 + h[1] * 68).copy(); I = np.frombuffer(b, '<u4', h[3], 16 + h[1] * 68 + h[2] * 20).copy(); before = int(K['lod'][:, :, [1, 3]].sum() // 3)
    P = V['p'].astype(np.float32) * SCALE; N = octdec(V['n'].astype(np.float32)); A = V['ao'].astype(np.float32) / 255; newI = []; at = 0; O = K['lod'].copy()
    for k in range(h[1]):
        sort = OF[k] if k < 29 else None; H, lo = float(K['H'][k]), float(K['lo'][k]); seeds = hole = None; rng = np.random.default_rng(77 + k); touched = np.zeros(len(V), bool)
        for L in range(3):
            a, n, c, m = (int(x) for x in K['lod'][k][L]); wood, leaf = I[a:a + n], I[c:c + m]
            if L and (K['lod'][k][L] == K['lod'][k][L - 1]).all(): O[k][L] = O[k][L - 1]; continue
            if sort:
                size, flat, holes, _, _, _, pull = SORTS[sort]; size *= H; own = np.unique(np.concatenate([wood, leaf])); own = own[~touched[own]]; touched[own] = True; P[own] = bend(P[own], H, lo, sort, 900 + k * 7)
                tri = leaf.reshape(-1, 3); first = tri[:, 0]; start = np.r_[True, first[1:] != first[:-1]]; card = np.cumsum(start) - 1; nc = card[-1] + 1; vid, vc = [], []
                for j in range(3): vid.append(tri[:, j]); vc.append(card)
                vid = np.concatenate(vid); vc = np.concatenate(vc); vid, ui = np.unique(vid, return_index=True); vc = vc[ui]; cnt = np.bincount(vc, minlength=nc)[:, None]; mid = np.stack([np.bincount(vc, P[vid, j], nc) for j in range(3)], 1) / cnt; kind0 = np.zeros(nc, np.uint8)
                kind0[vc] = V['kind'][vid]; uvx, uvy = np.bincount(vc, V['uv'][vid, 0], nc) / cnt[:, 0] / 65535, 1 - np.bincount(vc, V['uv'][vid, 1], nc) / cnt[:, 0] / 65535
                row = np.floor(uvy * 8 + .0); col = np.floor(uvx * 4); twig = ((row == 6) & (col < 3)) | ((row >= 2) & (row < 4) & (col == 3)); falls = (kind0 & 16) > 0; crown = falls | (~twig & (mid[:, 1] > lo * .5)); crown = crown if crown.any() else mid[:, 1] > lo
                S = np.array([1, flat, 1], np.float32)
                if seeds is None:                                           # places of the clumps, from the finest level: every one at least a clump away from the others
                    q = mid[crown] * S; q = q[rng.permutation(len(q))]; take = []
                    for x in q:
                        if not take or min(((np.array(take) - x) ** 2).sum(1)) > size * size: take.append(x)
                        if len(take) >= 250: break
                    seeds = np.array(take, np.float32) / S; v = noise(seeds / (size * 1.9) + 9, 500 + k) * .75 + rng.random(len(seeds)) * .25; hh = np.clip((seeds[:, 1] - lo) / (H - lo), 0, 1); top = smooth(.90, .97, hh); hole = v + top < np.quantile(v, holes); full = np.where(~hole)[0]; dd = (((seeds[hole][:, None] - seeds[full][None]) * S) ** 2).sum(2); to = np.arange(len(seeds)); to[hole] = full[dd.argmin(1)]
                    r = np.hypot(seeds[:, 0], seeds[:, 2]); wide = np.maximum(r.max() * .8, .5); bare = np.clip(.15 + .50 * hh + .35 * np.clip(r / wide, 0, 1.2) + (rng.random(len(seeds)) - .5) * .25, 0, 1)
                    if k < 8: bare = np.where(hh > .86, 0, np.maximum(bare, .2))      # an evergreen never loses its top (shaders/forest.hlsli: 0 stays)
                d2 = np.concatenate([(((mid[i:i + 512, None] - seeds[None]) * S) ** 2).sum(2) for i in range(0, nc, 512)]); near = d2.argmin(1); drop = np.zeros(nc, bool); green = k < 8 or sort == 'larch'; gone = hole[near] & crown
                if green: drop = gone & (np.arange(nc) * 2654435761 % 4294967296 / 4294967296 < .9); target = mid + (seeds[near] - mid) * pull * crown[:, None]
                else: target = np.where((gone & falls)[:, None], seeds[to[near]] + (mid - seeds[near]) * .8, mid + (seeds[near] - mid) * pull * crown[:, None]); near = np.where(gone & falls, to[near], near); bald = hole[near] & twig & ~falls & (mid[:, 1] > lo) & (np.arange(nc) * 2654435761 % 4294967296 / 4294967296 < .6); drop |= bald      # fewer twigs too where the crown is open
                P[vid] += (target - mid)[vc]; e = P[vid] - seeds[near[vc]]; e[:, 1] *= flat; c_ = crown[vc]; out = unit(e + np.array([0, .30 * size, 0])); up = np.clip(.5 + (e[:, 1] * .75 + .35 * (np.hypot(P[vid, 0], P[vid, 2]) - np.hypot(seeds[near[vc], 0], seeds[near[vc], 2]))) / size, 0, 1)
                A[vid] = np.where(c_, A[vid] * (.60 + .46 * up), A[vid]); flip = (N[vid] * out).sum(1) < 0; nn = np.where(flip[:, None], -N[vid], N[vid]); N[vid] = np.where(c_[:, None], unit(nn * .62 + out * .38), N[vid]); V['clump'][vid] = np.where(c_, near[vc] + 1, 0); V['bare'][vid] = np.where(c_, np.rint(bare[near[vc]] * 255), 0); leaf = tri[~drop[card]].reshape(-1)
                if L == 0: print(f'{k:2d} {sort:8s} H {H:.0f} clumps {len(seeds)} holes {int(hole.sum())} cards {nc} dropped {int(drop.sum())} moved {int((gone & falls).sum())}')
            O[k][L] = (at, len(wood), at + len(wood), len(leaf)); newI += [wood, leaf]; at += len(wood) + len(leaf)
    I = np.concatenate(newI).astype('<u4'); V['p'] = np.clip(np.rint(P / SCALE), -32767, 32767).astype('<i2'); V['n'] = octenc(N); V['ao'] = np.clip(np.rint(A * 255), 0, 255).astype(np.uint8); K['lod'] = O; after = int(O[:, :, [1, 3]].sum() // 3); print('triangles', before, '->', after); h = h.copy(); h[3] = len(I)
    Path(dst).write_bytes(lzma.compress(h.tobytes() + K.tobytes() + V.tobytes() + I.tobytes(), preset=9))
if __name__ == '__main__': main(*sys.argv[1:3])
