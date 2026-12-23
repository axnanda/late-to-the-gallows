"""The ground: heights, what lies where, brooks, stones (data/land/*.xz, made once by tools/export) -> files of the game. Colours and reliefs of the ground: cook_land_tex.py"""
import os, lzma, json, struct, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import lf
from scipy.ndimage import map_coordinates, gaussian_filter
here = os.path.dirname(os.path.abspath(__file__)); N = 2049
def rd(data, n, t, *shape): return np.frombuffer(lzma.decompress(open(os.path.join(data, 'land', n + '.xz'), 'rb').read()), t).reshape(*shape)
def sm(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def noise(n, cells, seed):                                    # smooth random numbers 0..1, n x n, `cells` hills across
    g = np.random.default_rng(seed).random((cells + 3, cells + 3), np.float32); t = np.linspace(0, cells, n, endpoint=False, dtype=np.float32); i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f)
    a = g[:, i] * (1 - f) + g[:, i + 1] * f; return a[i] * (1 - f)[:, None] + a[i + 1] * f[:, None]
def up(a, n, off=.5):                                         # a grid over the whole map with its points on the rim -> n x n squares, read at their middles
    k = (a.shape[0] - 1) / n; t = (np.arange(n, dtype=np.float32) + off) * k; i = np.minimum(t.astype(int), a.shape[0] - 2); f = (t - i).astype(np.float32); a = a.astype(np.float32); b = a[:, i] * (1 - f) + a[:, i + 1] * f; return b[i] * (1 - f)[:, None] + b[i + 1] * f[:, None]
def upc(a, n): t = (np.arange(n) + .5) * a.shape[0] / n - .5; y, x = np.meshgrid(t, t, indexing='ij'); return map_coordinates(a.astype(np.float32), [y, x], order=1, mode='nearest')
def cook(out, assets, data):
    d = os.path.join(out, 'data'); os.makedirs(d, exist_ok=True); J = json.loads(lzma.decompress(open(os.path.join(data, 'land', 'land.json.xz'), 'rb').read()))
    q = rd(data, 'height', 'u1', 2, N, N).astype(np.uint32); q = q[0] | q[1] << 8; q[:, 1:] = np.cumsum(q[:, 1:], 0, dtype=np.uint32); q = np.cumsum(q, 1, dtype=np.uint32) & 0xffff
    lo, hi = J['lo'], J['hi']; H = lo + q.astype(np.float32) * (hi - lo) / 65535; open(os.path.join(d, 'land.height'), 'wb').write(struct.pack('<4I2f2I', 1, N, 0, 0, lo, hi, 0, 0) + q.astype('<u2').tobytes())
    f = J['far']; open(os.path.join(d, 'land.far'), 'wb').write(struct.pack('<4I2f2I', 1, f['n'], int(f['half']), 0, f['min'], f['max'], 0, 0) + open(os.path.join(assets, 'terrain', 'far.bin'), 'rb').read())
    flags = rd(data, 'flags', 'u1', N, N); M = rd(data, 'map', 'u1', 4, -1, 1025); yard = np.moveaxis(M[:, 1025:, :496], 0, 2); M = M[:, :1025].astype(np.float32); mask = rd(data, 'mask', 'u1', 2, 1025, 1025).astype(np.float32); road = rd(data, 'road', '<i2', 1025, 1025).astype(np.float32) / 256; co = rd(data, 'coarse', 'u1', 3, 256, 256) / 255
    # ---- what lies where, one square metre a cell, 2048 x 2048
    n = 2048; edge, trk, mud, ledge = up(M[0], n) / 16 - 4, up(M[1], n) / 32, up(M[2], n) / 255, up(M[3], n) / 255; rd8, opn = up(mask[0], n) / 8, up(mask[1], n) / 255; rocky, wet, hem = (upc(c, n) for c in co)
    n1, n2, n3, n4 = noise(n, 11, 1), noise(n, 70, 2), noise(n, 325, 3), noise(n, 900, 4); Hc = (H[:-1, :-1] + H[1:, 1:] + H[1:, :-1] + H[:-1, 1:]) / 4; gx, gz = (H[:, 1:] - H[:, :-1]), (H[1:] - H[:-1]); slope = 1 - 1 / np.sqrt(1 + (gx[:-1] + gx[1:]) ** 2 / 4 + (gz[:, :-1] + gz[:, 1:]) ** 2 / 4)
    hollow = gaussian_filter(Hc, 3) - Hc                          # above 0: a dip, where leaves gather and water stands
    grass = sm(.36, .62, opn + (n2 - .5) * .45 + (n3 - .5) * .22); rock = np.maximum(sm(.20, .32, slope + (n2 - .5) * .12) * sm(3.5, 6, rd8), sm(.35, .8, ledge + (n3 - .5) * .3)); needle = (1 - grass) * sm(.40, .62, hem * .75 + n1 * .22 + (n2 - .5) * .35 + (n3 - .5) * .16)
    lane = np.exp(-(trk - .78) ** 2 / .07) * (trk < 3); mud = np.maximum(mud, sm(1.1, .1, edge + (n3 - .5) * .9) * sm(-9, -2, edge)); mud = np.maximum(mud, lane * (.35 + .5 * n2)); brook = sm(.3, -.2, edge) * sm(.012, .03, slope); mud = np.clip(mud * (1 - .85 * brook), 0, 1)
    bare = np.clip(np.maximum(lane * .55, sm(.9, .2, trk) * .25), 0, 1) * sm(3, 4.5, rd8); moss = np.clip(sm(.42, .75, wet * .5 + hem * .3 + n2 * .35 + (n4 - .5) * .3 + sm(6, 1, edge) * .25 + rocky * .12) * (1 - grass) * (1 - .6 * bare), 0, 1); gravel = np.clip(brook * 1.2, 0, 1)
    enc = lambda *c: (np.clip(np.stack(c, 2), 0, 1) * 255 + .5).astype(np.uint8)
    damp = np.clip(np.maximum(sm(3.5, .2, edge), np.maximum(wet * .35, sm(.02, .16, hollow) * .5)), 0, 1)
    A = enc(needle, grass, mud, rock); B = enc(bare, gravel, moss, damp); D = np.clip(edge / 16 + .25, 0, 1)
    def mips(a, name, fmt): m = lf.mip_chain(a.astype(np.float32) / 255); lf.write_texture(os.path.join(out, 'tex', name + '.lft'), fmt, a.shape[1], a.shape[0], b''.join((np.clip(x, 0, 1) * 255 + .5).astype('u1').tobytes() for x in m), 1, len(m))
    os.makedirs(os.path.join(out, 'tex'), exist_ok=True); import cooklib as ck; ck.texture(out, 'land.kindsA', A, 'plain', quality=0); ck.texture(out, 'land.kindsB', B, 'plain', quality=0)
    r1 = np.clip(up(np.clip(road, -16, 16), n) / 32 + .5, 0, 1); far = np.abs(up(np.abs(road), n)) > 12; r1 = np.where(far & (np.abs(r1 - .5) < .3), np.where(r1 < .5, 0, 1.0), r1); r1 = (r1[::2, ::2] + r1[1::2, ::2] + r1[::2, 1::2] + r1[1::2, 1::2]) / 4; lf.write_texture(os.path.join(out, 'tex', 'land.road.lft'), 'R16', n // 2, n // 2, (r1 * 65535 + .5).astype('<u2').tobytes())
    y = np.zeros((432, 512, 4), 'u1'); y[:, :496] = yard[:432]; lf.write_texture(os.path.join(out, 'tex', 'land.yard.lft'), 'RGBA8', 512, 432, y.tobytes())
    from cook_land_tex import move; move(out, 'land.kindsA', 'land.kindsB', 'land.road', 'land.yard')
    # ---- for the rules of the game: the kind of every square metre (its corner points, 2049 x 2049) and the level of the water over it
    K = np.zeros((N, N), 'u1'); pad = lambda a: np.pad(a, ((0, 1), (0, 1)), 'edge'); K[pad(needle) > .5] = 1; K[pad(grass) > .5] = 2; K[(pad(grass) > .5) & (pad(opn) > .8) & (pad(rd8) > 12)] = 3; K[pad(moss) > .75] = 4; K[pad(mud) > .5] = 5; K[pad(gravel) > .5] = 6; K[(flags & 8) > 0] = 8; K[pad(rock) > .6] = 8; K[pad(rd8) < 2.6] = 6
    W = np.full((N, N), -1e9, np.float32); best = np.full((N, N), 1e9, np.float32)
    for name, s in J['streams'].items():
        x, z, L, hw = (np.array(s[k], np.float32) for k in ('x', 'z', 'L', 'hw'))
        for i in range(len(x)):
            R = hw[i] + 1.2; i0, i1, j0, j1 = int(np.ceil(x[i] - R)) + 1024, int(np.floor(x[i] + R)) + 1024, int(np.ceil(z[i] - R)) + 1024, int(np.floor(z[i] + R)) + 1024
            for j in range(max(0, j0), min(N - 1, j1) + 1):
                for k in range(max(0, i0), min(N - 1, i1) + 1):
                    e = (k - 1024 - x[i]) ** 2 + (j - 1024 - z[i]) ** 2
                    if e < R * R and e < best[j, k]: best[j, k] = e; W[j, k] = L[i]
    for p in J['ponds']:
        c = p['cells']; f1 = W.reshape(-1); t = np.zeros((N, N), bool); t1 = t.reshape(-1)
        for a, m in zip(c[::2], c[1::2]): t1[a:a + m] = True
        t = t | np.roll(t, 1, 0) | np.roll(t, -1, 0) | np.roll(t, 1, 1) | np.roll(t, -1, 1); W[t] = p['level']
    w16 = np.where(W > 0, np.clip((W - lo) / (hi - lo) * 65534 + 1, 1, 65535), 0).astype('<u2'); K[(W > H + .02) & (W > 0)] = 9
    open(os.path.join(d, 'land.kinds'), 'wb').write(K.tobytes()); open(os.path.join(d, 'land.water'), 'wb').write(w16.tobytes())
    open(os.path.join(d, 'land.rock'), 'wb').write((np.stack(co, 2) * 255).astype('u1').tobytes()); open(os.path.join(d, 'land.open'), 'wb').write(mask[1].astype('u1').tobytes())     # coarse: 256 x 256 x (rocky, wet, hemlock) ; openness 1025 x 1025
    # ---- lines and places, plain numbers: count, then for each  kind, width, points, x z x z ...
    F = []; I = lambda *v: F.extend(struct.pack('<f', float(x)) for x in v)
    lines = [(0, 5.2, J['roads'][0]), (0, 5.2, [J['roads'][0][-1]] + J['roads'][1])] + [(1, 2 * t['wide'], t['pts']) for t in J['tracks']] + [(2, 1.0, P) for k, P in J['trails'].items() if k not in ('postroad', 'sugar_road')] + [(3 if w['kind'] != 'neat' else 4, .8, w['pts']) for w in J['walls']]
    I(len(lines)); [I(k, w, len(P), *[c for p in P for c in p[:2]]) for k, w, P in lines]; open(os.path.join(d, 'land.lines'), 'wb').write(b''.join(F)); F.clear()
    I(len(J['streams'])); [I(len(s['x']), *[v for r in zip(*(s[k] for k in ('x', 'z', 'L', 'hw', 'dep', 'v', 'white', 'nx', 'nz'))) for v in r]) for s in J['streams'].values()]; open(os.path.join(d, 'land.brooks'), 'wb').write(b''.join(F)); F.clear()
    I(len(J['ponds'])); [I(p['level'], p['x'], p['z'], p['x0'], p['z0'], p['x1'], p['z1']) for p in J['ponds']]; I(len(J['spans'])); [I(s['x'], s['z'], s['yaw'], s['len'], s['wide'], s['y'], s['under'], {'box': 0, 'pipe': 1, 'bridge': 2}[s['kind']]) for s in J['spans']]; open(os.path.join(d, 'land.places'), 'wb').write(b''.join(F))
    json.dump({k: J[k] for k in ('start', 'site', 'hline', 'line', 'trails', 'walls', 'pond', 'bog', 'spans')}, open(os.path.join(d, 'land.json'), 'w'), separators=(',', ':'))
    S = rd(data, 'stones', '<f4', 16, -1).T; open(os.path.join(d, 'land.stones'), 'wb').write(S.astype('<f4').tobytes()); open(os.path.join(d, 'land.solids'), 'wb').write(rd(data, 'solids', '<f4', 6, -1).T.astype('<f4').tobytes()); return J, S
if __name__ == '__main__':
    a = sys.argv; cook(a[1], a[2], a[3])
