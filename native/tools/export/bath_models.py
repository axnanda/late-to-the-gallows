"""python3 -I tools/export/bath_models.py FOLDER OUT [--look] : basins, toilets, taps of allenai/ai2thor (Apache-2.0, github.com, unity/Assets/Prefabs/SourceFiles) -> one small glb each in OUT (.../models/yard).
They come without pictures: here they get glaze with stains and lime, chrome with spots, laid on from three sides in true scale. A small reader for binary FBX: nets, places, normals; nothing else is asked of it."""
import io, json, math, re, struct, sys, zlib
import numpy as np
from pathlib import Path
from PIL import Image
def tree(b):
    ver = struct.unpack_from('<I', b, 23)[0]; big = ver >= 7500; H = 25 if big else 13
    def prop(at):
        t = chr(b[at]); at += 1
        if t in 'YCIFDL': f, n = {'Y': ('<h', 2), 'C': ('<b', 1), 'I': ('<i', 4), 'F': ('<f', 4), 'D': ('<d', 8), 'L': ('<q', 8)}[t]; return struct.unpack_from(f, b, at)[0], at + n
        if t in 'SR': n = struct.unpack_from('<I', b, at)[0]; return b[at + 4:at + 4 + n], at + 4 + n
        n, enc, size = struct.unpack_from('<III', b, at); d = b[at + 12:at + 12 + size]; d = zlib.decompress(d) if enc else d; return np.frombuffer(d, {'f': '<f4', 'd': '<f8', 'l': '<i8', 'i': '<i4', 'b': 'u1'}[t], n), at + 12 + size
    def node(at):
        end, n, _ = struct.unpack_from('<QQQ' if big else '<III', b, at)
        if not end: return None, at + H
        k = b[at + H - 1]; name = b[at + H:at + H + k].decode('latin1'); at += H + k; P, C = [], []
        for _ in range(n): v, at = prop(at); P.append(v)
        while at < end:
            c, at = node(at)
            if c is None: break
            C.append(c)
        return (name, P, C), end
    out, at = [], 27
    while at < len(b) - 200:
        c, at = node(at)
        if c is None: break
        out.append(c)
    return out
def kid(n, name): return next((c for c in n[2] if c[0] == name), None)
def rot(d): x, y, z = (math.radians(v) for v in d); c, s = math.cos, math.sin; X = np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]); Y = np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]); Z = np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]); return Z @ Y @ X
def nets(path):
    """-> [(name, triangles as places n x 3 x 3, normals or None, name of the paint)] in metres, y up"""
    T = {n[0]: n for n in tree(Path(path).read_bytes())}; S = {p[1][0]: p[1][4:] for p in kid(T['GlobalSettings'], 'Properties70')[2]}; unit = S.get(b'UnitScaleFactor', [1.])[0] / 100; up = S.get(b'UpAxis', [1])[0]
    M, G, A, par, own = {}, {}, {}, {}, {}
    for n in T['Objects'][2]:
        i = n[1][0]
        if n[0] == 'Model':
            q = {p[1][0]: p[1][4:] for p in (kid(n, 'Properties70') or (0, 0, []))[2]}; t, r, pre, s = (q.get(k, d)[:3] for k, d in ((b'Lcl Translation', [0, 0, 0]), (b'Lcl Rotation', [0, 0, 0]), (b'PreRotation', [0, 0, 0]), (b'Lcl Scaling', [1, 1, 1]))); m = np.eye(4); m[:3, :3] = rot(pre) @ rot(r) @ np.diag(s); m[:3, 3] = t; g = np.eye(4); g[:3, 3] = q.get(b'GeometricTranslation', [0, 0, 0])[:3]; g[:3, :3] = rot(q.get(b'GeometricRotation', [0, 0, 0])[:3]) @ np.diag(q.get(b'GeometricScaling', [1, 1, 1])[:3]); M[i] = (n[1][1].split(b'\0')[0].decode('latin1'), m, g)
        elif n[0] == 'Geometry' and kid(n, 'Vertices'): G[i] = n
        elif n[0] == 'Material': A[i] = n[1][1].split(b'\0')[0].decode('latin1')
    for c in T['Connections'][2]:
        a, b = c[1][1], c[1][2]
        if a in M and b in M: par[a] = b
        elif (a in G or a in A) and b in M: own.setdefault(b, []).append(a)
    world = lambda i: (world(par[i]) if i in par else np.eye(4)) @ M[i][1]; out = []
    for i, l in own.items():
        paint = [A[k] for k in l if k in A]
        for k in l:
            if k not in G: continue
            v = np.asarray(kid(G[k], 'Vertices')[1][0], float).reshape(-1, 3); ix = np.asarray(kid(G[k], 'PolygonVertexIndex')[1][0]); tri, at, start, pol = [], [], 0, 0; ends = np.nonzero(ix < 0)[0]
            for e in ends: tri += [(start, j, j + 1) for j in range(start + 1, e)]; at += [pol] * (e - start - 1); start = e + 1; pol += 1
            tri = np.array(tri); q = np.where(ix < 0, ~ix, ix); W = world(i) @ M[i][2]; P = v[q[tri]] @ W[:3, :3].T + W[:3, 3]; N = None; L = kid(G[k], 'LayerElementNormal')
            if L: n = np.asarray(kid(L, 'Normals')[1][0], float).reshape(-1, 3); j = kid(L, 'NormalsIndex'); n = n[np.asarray(j[1][0])] if j else n; n = n[tri] if len(n) == len(ix) else n[q[tri]] if len(n) == len(v) else None; N = None if n is None else n @ np.linalg.inv(W[:3, :3]); N = None if N is None else N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
            L = kid(G[k], 'LayerElementMaterial'); mi = np.asarray(kid(L, 'Materials')[1][0]) if L else np.zeros(1, int); mi = mi[np.array(at)] if len(mi) == pol else np.full(len(tri), mi[0])
            if np.linalg.det(W[:3, :3]) < 0: P = P[:, ::-1]; N = None if N is None else N[:, ::-1]
            if up == 2: f = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1); P = f(P); N = None if N is None else f(N)
            for m in np.unique(mi): s = mi == m; out.append((M[i][0], P[s] * unit, None if N is None else N[s], paint[m] if m < len(paint) else ''))
    return out
def cloud(n, cells, seed, k=5):
    r = np.random.default_rng(seed); a = sum(np.asarray(Image.fromarray(np.pad(r.random((cells << j, cells << j)).astype('f4'), 2, mode='wrap')).resize((int(n * (1 + 4 / (cells << j))),) * 2, Image.BICUBIC))[int(n * 2 / (cells << j)):][:n, int(n * 2 / (cells << j)):][:, :n] * .5 ** j for j in range(k)); return (a - a.min()) / (a.max() - a.min())
def skins():
    """glaze and chrome, a tile is .8 m; colour, relief, surface each"""
    N = 512; a, b, c = cloud(N, 3, 1), cloud(N, 6, 2), cloud(N, 24, 3, 3); st = np.clip((a - .52) * 3.2, 0, 1) * (.35 + .65 * b); run = np.clip((np.asarray(Image.fromarray(cloud(N, 4, 9)).resize((N, 40), Image.BOX).resize((N, N))) - .55) * 3, 0, 1); lime = np.clip((c * b - .36) * 6, 0, 1); im = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1'))
    white = np.array([.83, .82, .78]) * (1 - .05 * b[..., None]); rust = np.array([.44, .33, .20]); g = white * (1 - .55 * st[..., None]) + rust * .55 * st[..., None]; g = g * (1 - .28 * run[..., None]) + rust * .28 * run[..., None]; g = g * (1 - .12 * lime[..., None]); f = np.zeros((N, N)); gr = np.gradient(np.asarray(im(c).resize((N, N)), 'f4') / 255); bump = np.dstack([.5 - gr[1] * .8, .5 + gr[0] * .8, np.full((N, N), .99)])
    steel = np.array([.60, .60, .58]) * (1 - .25 * a[..., None]); k = np.clip(st + lime * .6, 0, 1); s = steel * (1 - .6 * k[..., None]) + np.array([.42, .40, .34]) * .6 * k[..., None]
    return {'glaze': (im(g), im(bump), im(np.dstack([np.ones((N, N)), .14 + .45 * st + .30 * lime + .2 * run, f]))), 'chrome': (im(s), im(bump), im(np.dstack([np.ones((N, N)), .22 + .5 * k, 1 - .85 * k])))}
def write(path, parts):
    """parts: (places, normals, 'glaze' or 'chrome'); stands on 0, middle on 0"""
    A = np.concatenate([p[0].reshape(-1, 3) for p in parts]); off = np.array([(A[:, 0].min() + A[:, 0].max()) / 2, A[:, 1].min(), (A[:, 2].min() + A[:, 2].max()) / 2]); blob, views, accs, prims, mats, texs, imgs = bytearray(), [], [], [], [], [], []; S = skins()
    def view(b): views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b))); blob.extend(b); blob.extend(b'\0' * (-len(blob) % 4)); return len(views) - 1
    for kind in sorted({p[2] for p in parts}):
        P = np.concatenate([p[0] for p in parts if p[2] == kind]) - off; N = np.concatenate([p[1] if p[1] is not None else np.repeat((lambda c: c / np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-12))(np.cross(p[0][:, 1] - p[0][:, 0], p[0][:, 2] - p[0][:, 0]))[:, None], 3, 1) for p in parts if p[2] == kind]); ax = np.abs(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])).argmax(1)
        U = np.where((ax == 0)[:, None, None], P[..., [2, 1]], np.where((ax == 1)[:, None, None], P[..., [0, 2]], P[..., [0, 1]])) / .8; U[..., 1] *= -1; V = np.concatenate([P, N, U], -1).reshape(-1, 8).astype('<f4'); V, idx = np.unique(np.round(V, 5), axis=0, return_inverse=True); at = {}
        for n, a, t in (('POSITION', V[:, :3], 'VEC3'), ('NORMAL', V[:, 3:6], 'VEC3'), ('TEXCOORD_0', V[:, 6:], 'VEC2')): accs.append(dict(bufferView=view(np.ascontiguousarray(a).tobytes()), componentType=5126, count=len(a), type=t, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if n == 'POSITION' else {}))); at[n] = len(accs) - 1
        accs.append(dict(bufferView=view(idx.ravel().astype('<u4').tobytes()), componentType=5125, count=idx.size, type='SCALAR')); prims.append(dict(attributes=at, indices=len(accs) - 1, material=len(mats))); T = []
        for q in S[kind]: o = io.BytesIO(); q.save(o, 'WEBP', quality=90, method=6); imgs.append(dict(bufferView=view(o.getvalue()), mimeType='image/webp')); texs.append(dict(source=len(imgs) - 1)); T.append(dict(index=len(texs) - 1))
        mats.append(dict(name=f'bath_{kind}', pbrMetallicRoughness=dict(baseColorTexture=T[0], metallicRoughnessTexture=T[2]), normalTexture=T[1]))
    j = json.dumps(dict(asset=dict(version='2.0'), scenes=[dict(nodes=[0])], scene=0, nodes=[dict(mesh=0, name=Path(path).stem)], meshes=[dict(primitives=prims)], materials=mats, textures=texs, images=imgs, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)); s = A.max(0) - A.min(0); print(Path(path).stem, '%.2f x %.2f x %.2f' % tuple(s), sum(len(p[0]) for p in parts), 'triangles', flush=True)
METAL = ('metal', 'chrom', 'steel', 'tap', 'faucet', 'silver', 'drain', 'handle', 'lever')
# out of which file, under which name, which nets (pattern of their name, '' = all), how high it really is in metres (0 = as it came), turned by quarter turns round y
TAKE = [('Toilet1_done', 'toilet_01', '', .80, 1), ('Toilet2', 'toilet_02', '', .82, 0), ('sinks_grp', 'pedestal_sink_02', '^sink.*_1$', 0, 0), ('sinks_grp', 'pedestal_sink_03', '^sink.*_4$', 0, 0), ('sinks_grp', 'basin_01', '^sink.*_3$', 0, 0), ('sinks_grp', 'basin_02', '^sink.*_5$', 0, 0), ('SinkTap', 'sink_tap', '', 0, 0), ('Tap1', 'wall_tap_01', 'Joint.001', .30, 0), ('Tap2', 'wall_tap_02', '', .28, 0), ('Shower2', 'shower_01', '', 0, 0), ('ShowerHead1', 'shower_head_01', '', 0, 0), ('ToiletpaperRoll1', 'toilet_roll', '', 0, 0)]
if __name__ == '__main__':
    F, O = Path(sys.argv[1]), Path(sys.argv[2]); O.mkdir(parents=True, exist_ok=True)
    if '--look' in sys.argv:
        for f in sorted(F.glob('*.fbx')):
            for n, P, N, m in nets(f): q = P.reshape(-1, 3); print(f.stem, '|', n, '|', m, '|', np.round(q.min(0), 3), np.round(q.max(0), 3), len(P))
        sys.exit()
    for f, name, part, high, turn in TAKE:
        L = [q for q in nets(F / (f + '.fbx')) if re.search(part, q[0])]; A = np.concatenate([q[1].reshape(-1, 3) for q in L]); k = high / (A[:, 1].max() - A[:, 1].min()) if high else 1.; R = rot((0, 90 * turn, 0)); write(O / (name + '.glb'), [(P * k @ R.T, None if N is None else N @ R.T, 'chrome' if any(w in (n + m).lower() for w in METAL) or name.startswith(('wall_tap', 'sink_tap', 'shower')) or 'secondary' in m or 'hole' in m else 'glaze') for n, P, N, m in L])
