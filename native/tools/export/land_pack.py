"""python3 tools/export/land_pack.py RAW data/land : makes the raw arrays of land.mjs small enough to commit (differences between neighbours, then xz)."""
import sys, lzma, json, numpy as np
a, b = sys.argv[1] + '/', sys.argv[2] + '/'; J = json.load(open(a + 'land.json'))
def put(n, x, how=6): d = lzma.compress(np.ascontiguousarray(x).tobytes(), preset=how); open(b + n + '.xz', 'wb').write(d); print(n, len(d))
H = np.fromfile(a + 'height.f32', '<f4').reshape(2049, 2049); lo, hi = float(H.min()) - .5, float(H.max()) + .5; q = np.round((H - lo) / (hi - lo) * 65535).astype(np.int32); J['lo'], J['hi'] = lo, hi
p = q.copy(); p[:, 1:] -= q[:, :-1]; p[1:, 1:] -= q[:-1, 1:] - q[:-1, :-1]; p = (p & 0xffff).astype('<u2'); put('height', np.stack([p & 255, p >> 8]).astype('u1'))     # each number less its three neighbours, low and high bytes apart
put('flags', np.fromfile(a + 'flags.u8', 'u1')); M = np.fromfile(a + 'map.u8', 'u1').reshape(-1, 1025, 4); put('map', np.moveaxis(M, 2, 0)); m = np.fromfile(a + 'mask.u8', 'u1').reshape(-1, 2); put('mask', m.T)
R = np.fromfile(a + 'road.f32', '<f4').reshape(-1, 2); put('road', np.round(np.clip(R[:, 0], -40, 40) * 256).astype('<i2')); put('coarse', np.round(np.fromfile(a + 'coarse.f32', '<f4').reshape(-1, 3).T * 255).astype('u1'))
S = np.fromfile(a + 'stones.f32', '<f4').reshape(-1, 16); put('stones', S.T.astype('<f4')); put('solids', np.fromfile(a + 'solids.f32', '<f4').reshape(-1, 6).T); open(b + 'land.json.xz', 'wb').write(lzma.compress(json.dumps(J, separators=(',', ':')).encode()))
