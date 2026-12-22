"""Reads the scanned stones (glTF from Poly Haven) as plain arrays, welded, y up, longest side 1, standing on y = 0."""
import json, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def mat(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    M = np.eye(4); s = np.array(n.get('scale', [1, 1, 1])); x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * s; M[:3, 3] = n.get('translation', [0, 0, 0]); return M
def load(D, name):
    g = json.load(open(D + name + '/' + name + '.gltf')); bufs = [np.fromfile(D + name + '/' + b['uri'], np.uint8) for b in g['buffers']]; out = []
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); sz = t().itemsize * c; st = v.get('byteStride', 0) or sz
        r = np.lib.stride_tricks.as_strided(bufs[v['buffer']][o:], (a['count'], sz), (st, 1)).copy().reshape(-1).view(t).reshape(a['count'], c); return r.astype(float) / np.iinfo(t).max if a.get('normalized') else r
    def walk(i, M):
        n = g['nodes'][i]; M = M @ mat(n)
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']: A = p['attributes']; out.append((acc(A['POSITION']) @ M[:3, :3].T + M[:3, 3], acc(p['indices']).reshape(-1, 3).astype(np.int64), acc(A['TEXCOORD_0']).astype(float)))
        for c in n.get('children', []): walk(c, M)
    for r in g['scenes'][g.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return out
def stones(D):
    out = []
    for name, layer, pick in (('rock_moss_set_02', 0, range(7)), ('rock_moss_set_01', 1, (2, 4, 5, 3)), ('namaqualand_boulder_04', 5, (0,))):
        S = load(D, name)
        for k in pick:
            P, F, U = S[k]; q, i = np.unique(np.round(P * 1e5).astype(np.int64), axis=0, return_inverse=True); i = i.ravel(); W = np.zeros((len(q), 3)); W[i] = P; C = (U[F] % 1.00001); F = i[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, C = F[ok], C[ok]
            real = np.ptp(W, 0).max(); W -= (W.max(0) + W.min(0)) / 2; W /= real; W[:, 1] -= W[:, 1].min(); out.append(dict(P=W, F=F, U=C, L=layer, name=f'{name}:{k}', real=real))
    return out
