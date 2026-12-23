# Free models made into guns of ours: read, turn into gun space, cut moving parts free, repaint, take marks off, stamp invented ones,
# bake how much sky each place sees, write one compact glb. Numbers only (numpy, numba), no Blender: about 400 MB.
# Gun space as in the game: -z to the muzzle, +y up, +x right, metres, origin in the web of the firing hand.
#   NH=<work folder> python tools/guns/found_<which>.py <gun>      raw file into $NH/guns/raw, then pack_found.mjs packs it into assets/models
import sys, os, json, struct, math, io, re, base64, subprocess, urllib.parse, time
NH = os.environ.get('NH', '.'); HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1, NH + '/guns/py')
import numpy as np, cv2, numba as nb
from PIL import Image, ImageDraw, ImageFont
SRC = os.environ.get('FOUND', NH + '/dl2/guns/'); RAW = NH + '/guns/raw/'; T0 = time.time(); Image.MAX_IMAGE_PIXELS = None
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
def say(*a): print(*a, f'{time.time() - T0:.0f}s', flush=True)

# ---------- pictures ----------
class Tex:
    'colour (as seen, 0..1), rough, metal, sky (occlusion), nx ny (0 = flat); all the same size'
    def __init__(s, n, col=None, rough=None, metal=None, ao=None, nrm=None, name=''):
        f = lambda a, v, c=1: np.full((n, n, c) if c > 1 else (n, n), v, np.float32) if a is None else fit(a, n)
        s.n, s.name = n, name; s.col = f(col, .5, 3); s.rough = f(rough, .6); s.metal = f(metal, 0.); s.ao = f(ao, 1.); s.nrm = f(nrm, 0., 2); s.pos = None
    def size(s, n):
        if n == s.n: return s
        for k in ('col', 'rough', 'metal', 'ao', 'nrm'): setattr(s, k, fit(getattr(s, k), n))
        s.n = n; s.pos = None; return s
    def copy(s): t = Tex(8); t.__dict__.update({k: v.copy() if isinstance(v, np.ndarray) else v for k, v in s.__dict__.items()}); return t
def fit(a, n): a = np.asarray(a, np.float32); return a if a.shape[0] == n and a.shape[1] == n else cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA if a.shape[0] > n else cv2.INTER_CUBIC)

# ---------- shapes ----------
class Soup:
    'triangles: P (n,3,3) places, N normals, U picture coordinates, M (n) picture, G (n) name of the part they came from'
    def __init__(s, P, N, U, M, G, names): s.P, s.N, s.U, s.M, s.G, s.names = P, N, U, M, G, names
    def __len__(s): return len(s.P)
    def take(s, k): return Soup(s.P[k], s.N[k], s.U[k], s.M[k], s.G[k], s.names)
    def mid(s): return s.P.mean(1)
    def fn(s): n = np.cross(s.P[:, 1] - s.P[:, 0], s.P[:, 2] - s.P[:, 0]); return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    def named(s, rx): return np.isin(s.G, [i for i, n in enumerate(s.names) if re.search(rx, n)])
    def turn(s, m, by=(0, 0, 0)):
        m = np.asarray(m, float); s.P = s.P @ m.T + np.asarray(by, float); q = np.linalg.inv(m).T; s.N = s.N @ q.T; s.N /= np.maximum(np.linalg.norm(s.N, axis=2, keepdims=True), 1e-9)
        if np.linalg.det(m) < 0: s.P, s.N, s.U = s.P[:, ::-1], s.N[:, ::-1], s.U[:, ::-1]
        return s
    def shift(s, x=0, y=0, z=0): s.P = s.P + np.array([x, y, z], float); return s
    def box(s): return s.P.reshape(-1, 3).min(0), s.P.reshape(-1, 3).max(0)
    def comps(s, tol=1e-5):
        'pieces that hang together (by place)'
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
        _, inv = np.unique(np.round(s.P.reshape(-1, 3) / tol).astype(np.int64), axis=0, return_inverse=True); t = inv.reshape(-1, 3); n = t.max() + 1; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); _, lab = cc(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False); c = lab[t[:, 0]]; _, c = np.unique(c, return_inverse=True); return c
    def copy(s): return Soup(s.P.copy(), s.N.copy(), s.U.copy(), s.M.copy(), s.G.copy(), s.names)
def add(*L):
    L = [l for l in L if l is not None and len(l)]; names = []; G = []
    for l in L: G.append(l.G + len(names)); names = names + list(l.names)
    return Soup(*[np.concatenate([getattr(l, k) for l in L]) for k in 'PNUM'], np.concatenate(G), names)
rot = lambda ax, deg: (lambda c, s: np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax]))(math.cos(math.radians(deg)), math.sin(math.radians(deg)))
def trs(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    m = np.eye(4); x, y, z, w = n.get('rotation', [0, 0, 0, 1]); R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]); m[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); m[:3, 3] = n.get('translation', [0, 0, 0]); return m
TEX = []                                                        # every picture set in play; Soup.M points here
def load(path, only=None, drop=None, size=None, tex=True):
    'a glb or gltf -> Soup in the space of its scene. only / drop: names of nodes. Bones stand as in the file.'
    path = path if os.path.isabs(path) else SRC + path; b = open(path, 'rb').read(); base = os.path.dirname(path)
    if b[:4] == b'glTF': n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); g = b[28 + n:]
    else: j = json.loads(b); g = None
    if 'EXT_meshopt_compression' in j.get('extensionsUsed', []):
        t = f'{NH}/guns/cache/{os.getpid()}.glb'; subprocess.run(['node', SRC + '_find/unpack.mjs', SRC + '_find/dec.mjs', path, t], check=True); b = open(t, 'rb').read(); os.remove(t); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); g = b[28 + n:]
    B = [g if not x.get('uri') else base64.b64decode(x['uri'].split(',', 1)[1]) if x['uri'].startswith('data:') else open(os.path.join(base, urllib.parse.unquote(x['uri'])), 'rb').read() for x in j.get('buffers', [])]
    def acc(i):
        a = j['accessors'][i]; t = CT[a['componentType']]; c = NC[a['type']]
        if 'bufferView' not in a: return np.zeros((a['count'], c), np.float32)
        v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); r = np.ndarray((a['count'], c), t, B[v['buffer']], o, (v.get('byteStride') or np.dtype(t).itemsize * c, np.dtype(t).itemsize))
        return np.maximum(r.astype(np.float32) / np.iinfo(t).max, -1) if a.get('normalized') else r
    def pic(q):
        if q is None: return None
        t = j['textures'][q['index']]; s = t.get('source'); s = next((e['source'] for e in t.get('extensions', {}).values() if 'source' in e), None) if s is None else s; im = j['images'][s]
        if 'bufferView' in im: v = j['bufferViews'][im['bufferView']]; d = B[v['buffer']][v.get('byteOffset', 0):][:v['byteLength']]
        elif im['uri'].startswith('data:'): d = base64.b64decode(im['uri'].split(',', 1)[1])
        else: d = open(os.path.join(base, urllib.parse.unquote(im['uri'])), 'rb').read()
        return np.array(Image.open(io.BytesIO(d)).convert('RGB'), np.float32) / 255
    mats = {}
    def mat(i):
        if i in mats: return mats[i]
        m = j['materials'][i] if i is not None else {}; p = m.get('pbrMetallicRoughness', {}); f = p.get('baseColorFactor', [1, 1, 1, 1]); ps = [pic(x) if tex else None for x in (p.get('baseColorTexture'), p.get('metallicRoughnessTexture'), m.get('normalTexture'), m.get('occlusionTexture'))]; own = max([x.shape[0] for x in ps if x is not None] + [64]); n = size if size and own * 2 >= size else own
        c, r, q, o = ps; fc = np.array(f[:3], np.float32); col = None if c is None else srgb(lin(fit(c, n)) * fc) if min(f[:3]) < .999 else c; t = Tex(n, col, None if r is None else r[..., 1] * p.get('roughnessFactor', 1), None if r is None else r[..., 2] * p.get('metallicFactor', 1), None if o is None else o[..., 0], None if q is None else (q[..., :2] * 2 - 1) * np.array([1, 1], np.float32), m.get('name', ''))
        if c is None: t.col[:] = srgb(fc)
        if r is None: t.rough[:] = p.get('roughnessFactor', 1); t.metal[:] = p.get('metallicFactor', 1)
        TEX.append(t); mats[i] = len(TEX) - 1; return mats[i]
    N = j['nodes']; world = {}
    def walk(i, m):
        w = m @ trs(N[i]); world[i] = w
        for c in N[i].get('children', []): walk(c, w)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    out = []
    for i, w in world.items():
        n = N[i]; nm = n.get('name', str(i))
        if 'mesh' not in n or (only and not re.search(only, nm)) or (drop and re.search(drop, nm)): continue
        for p in j['meshes'][n['mesh']]['primitives']:
            a = p['attributes']; ix = acc(p['indices']).reshape(-1).astype(np.int64) if 'indices' in p else np.arange(j['accessors'][a['POSITION']]['count']); ix = ix[:len(ix) // 3 * 3]; P = acc(a['POSITION']).astype(float); Nn = acc(a['NORMAL']).astype(float) if 'NORMAL' in a else None; m = w
            if 'skin' in n and 'JOINTS_0' in a:
                sk = j['skins'][n['skin']]; ib = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); J = np.stack([world[q] @ ib[k] for k, q in enumerate(sk['joints'])]); jj = acc(a['JOINTS_0']).astype(int); ww = acc(a['WEIGHTS_0']).astype(float); S = np.einsum('vk,vkij->vij', ww, J[jj]); P = np.einsum('vij,vj->vi', S[:, :3, :3], P) + S[:, :3, 3]; Nn = np.einsum('vij,vj->vi', S[:, :3, :3], Nn); G_ = [sk['joints'][k] for k in jj[np.arange(len(jj)), ww.argmax(1)]]; nms = np.array([N[k].get('name', str(k)) for k in G_]); m = np.eye(4)
            else: nms = None
            U = acc(a['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in a else np.zeros((len(P), 2)); mi = p.get('material'); q = j['materials'][mi].get('pbrMetallicRoughness', {}).get('baseColorTexture') if mi is not None else None; kt = (q or {}).get('extensions', {}).get('KHR_texture_transform')
            if kt: U = U * np.array(kt.get('scale', [1, 1])) + np.array(kt.get('offset', [0, 0]))
            P = P @ m[:3, :3].T + m[:3, 3]; q = np.linalg.inv(m[:3, :3]).T; T = ix.reshape(-1, 3); F = P[T]
            if np.linalg.det(m[:3, :3]) < 0: T = T[:, ::-1]; F = P[T]
            NN = Nn[T] @ q.T if Nn is not None else np.repeat(np.cross(F[:, 1] - F[:, 0], F[:, 2] - F[:, 0])[:, None], 3, 1); NN = NN / np.maximum(np.linalg.norm(NN, axis=2, keepdims=True), 1e-12)
            if nms is not None: u, g_ = np.unique(nms[T[:, 0]], return_inverse=True); out.append(Soup(F, NN, U[T], np.full(len(T), mat(mi)), g_, [str(x) for x in u]))
            else: out.append(Soup(F, NN, U[T], np.full(len(T), mat(mi)), np.zeros(len(T), int), [nm]))
    s = add(*out); k = np.linalg.norm(np.cross(s.P[:, 1] - s.P[:, 0], s.P[:, 2] - s.P[:, 0]), axis=1) > 1e-14; return s.take(k)

# ---------- where every texel lies on the gun ----------
@nb.njit(cache=True)
def _fill(U, P, N, n, pos, nor, tri):
    for t in range(len(U)):
        a, b, c = U[t, 0] * n, U[t, 1] * n, U[t, 2] * n; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        x0, x1 = int(np.floor(min(a[0], b[0], c[0]) - 1)), int(np.ceil(max(a[0], b[0], c[0]) + 1)); y0, y1 = int(np.floor(min(a[1], b[1], c[1]) - 1)), int(np.ceil(max(a[1], b[1], c[1]) + 1))
        if x1 - x0 > 2 * n or y1 - y0 > 2 * n: continue
        e = .75 / max(1., np.sqrt(abs(d)))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + .5, y + .5; w1 = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / d; w2 = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2
                if w0 < -e or w1 < -e or w2 < -e: continue
                i, k = y % n, x % n; inside = w0 >= 0 and w1 >= 0 and w2 >= 0
                if tri[i, k] >= 0 and not inside: continue
                tri[i, k] = t
                for q in range(3): pos[i, k, q] = w0 * P[t, 0, q] + w1 * P[t, 1, q] + w2 * P[t, 2, q]; nor[i, k, q] = w0 * N[t, 0, q] + w1 * N[t, 1, q] + w2 * N[t, 2, q]
def where(ti, S):
    'for picture ti: place, normal and triangle of each texel (tri -1: nothing there)'
    t = TEX[ti]; k = np.flatnonzero(S.M == ti); pos = np.zeros((t.n, t.n, 3), np.float32); nor = np.zeros((t.n, t.n, 3), np.float32); tri = np.full((t.n, t.n), -1, np.int32); _fill(S.U[k], S.P[k], S.N[k], t.n, pos, nor, tri); nor /= np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-6); t.pos, t.nor, t.tri, t.own = pos, nor, np.where(tri >= 0, k[tri] if len(k) else -1, -1), S; return t
def sky(ti, S, rays=48, reach=.12, res=1024, low=.0, others=None, keep=.5):
    'how much sky each place sees, against everything in S; multiplied into what the picture already has (keep = how much of the old one stays)'
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    t = TEX[ti]; sc = rs.EmbreeScene(); al = S if others is None else add(S, others); TriangleMesh(sc, al.P.astype(np.float32)); n = min(res, t.n); k = np.flatnonzero(S.M == ti); pos = np.zeros((n, n, 3), np.float32); nor = np.zeros((n, n, 3), np.float32); tri = np.full((n, n), -1, np.int32); _fill(S.U[k], S.P[k], S.N[k], n, pos, nor, tri); nor /= np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-6); on = np.argwhere(tri >= 0); P = pos[on[:, 0], on[:, 1]]; N = nor[on[:, 0], on[:, 1]]; F = S.fn()[k].astype(np.float32)[tri[on[:, 0], on[:, 1]]]; h = np.zeros(len(P), np.float32); rng = np.random.default_rng(3)
    a = np.where(np.abs(N[:, :1]) > .9, [[0, 1, 0]], [[1, 0, 0]]).astype(np.float32); T = np.cross(N, a); T /= np.linalg.norm(T, axis=1, keepdims=True); Bt = np.cross(N, T); turn = rng.random(len(P)).astype(np.float32) * 6.283
    for r in range(rays):
        u = (r + .5) / rays; ph = r * 2.39996 + turn; s_ = math.sqrt(u); c = math.sqrt(1 - u); d = (T * (np.cos(ph) * s_)[:, None] + Bt * (np.sin(ph) * s_)[:, None] + N * c).astype(np.float32); o = P + F * .0004 + N * .0002; q = sc.run(o, d, dists=np.full(len(P), reach, np.float32), query='DISTANCE'); h += np.clip(q / reach, 0, 1) ** .5
    v = np.zeros((n, n), np.float32); v[on[:, 0], on[:, 1]] = h / rays; m = (tri >= 0).astype(np.float32)
    for sg in (1.0, 2.5, 6): g = cv2.GaussianBlur(v * m, (0, 0), sg) / np.maximum(cv2.GaussianBlur(m, (0, 0), sg), 1e-4); v = np.where(m > 0, v, np.where(cv2.GaussianBlur(m, (0, 0), sg) > 1e-3, g, v)); m = np.maximum(m, cv2.GaussianBlur(m, (0, 0), sg) > 1e-3).astype(np.float32)
    v = np.where(m > 0, v, 1); v = cv2.GaussianBlur(v, (0, 0), .8); v = low + (1 - low) * np.clip(v, 0, 1); t.ao = np.clip((t.ao * keep + 1 - keep) * fit(v, t.n), 0, 1); return t

def rays(sc, P, N, F, n=40, reach=.12):
    rng = np.random.default_rng(2); a = np.where(np.abs(N[:, :1]) > .9, [[0, 1, 0]], [[1, 0, 0]]); T = np.cross(N, a); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); B = np.cross(N, T); h = np.zeros(len(P), np.float32); t = rng.random(len(P)) * 6.283
    for r in range(n): u = (r + .5) / n; ph = r * 2.39996 + t; s_ = math.sqrt(u); d = (T * (np.cos(ph) * s_)[:, None] + B * (np.sin(ph) * s_)[:, None] + N * math.sqrt(1 - u)).astype(np.float32); q = sc.run((P + F * .0006 + N * .0006).astype(np.float32), d, dists=np.full(len(P), reach, np.float32), query='DISTANCE'); h += np.clip(q / reach, 0, 1) ** .5
    return h / n

# ---------- paint ----------
def curve(t, m, gain=1., gamma=1., tint=(1, 1, 1), sat=1.):
    'm: weight 0..1 per texel. Works on light, not on numbers'
    c = lin(t.col); g = c @ np.array([.2126, .7152, .0722], np.float32); c = g[..., None] + (c - g[..., None]) * sat; c = np.maximum(c, 0) ** gamma * gain * np.array(tint, np.float32); m = np.broadcast_to(np.asarray(m, np.float32), t.rough.shape)[..., None]; t.col = np.clip(t.col * (1 - m) + srgb(np.clip(c, 0, 1)) * m, 0, 1).astype(np.float32)
def paint(t, m, col=None, rough=None, metal=None, keep=.5):
    'another colour where m; keep = how much of the old light and dark (wear, dirt) shows through'
    m = np.asarray(m, np.float32); M3 = m[..., None]
    if col is not None: c = lin(t.col); g = c.mean(2); w = m > .5; mid = np.median(g[w]) if w.any() else .1; k = np.clip(g / max(mid, 1e-4), .15, 6) ** keep; t.col = (t.col * (1 - M3) + srgb(np.clip(np.array(col, np.float32) * k[..., None], 0, 1)) * M3).astype(np.float32)
    if rough is not None: r = t.rough; w = m > .5; mid = np.median(r[w]) if w.any() else .5; t.rough = r * (1 - m) + np.clip(rough + (r - mid) * keep, .05, 1) * m
    if metal is not None: t.metal = t.metal * (1 - m) + metal * m
def region(t, fn, soft=0):
    'mask from the place of each texel: fn(x, y, z, normal) -> bool'
    m = (fn(t.pos[..., 0], t.pos[..., 1], t.pos[..., 2], t.nor) & (t.tri >= 0)).astype(np.float32); return cv2.GaussianBlur(m, (0, 0), soft) if soft else m
def heal(t, m, grow=3, flat=1.):
    'take a mark off: the picture closes over it, the relief lies flat'
    k = cv2.dilate((np.asarray(m) > .3).astype(np.uint8), np.ones((grow * 2 + 1,) * 2, np.uint8)); ys, xs = np.nonzero(k)
    if not len(ys): return
    n, lab, st, _ = cv2.connectedComponentsWithStats(k)
    for i in range(1, n):
        x, y, w, h, _ = st[i]; p = 14; s = np.s_[max(0, y - p):y + h + p, max(0, x - p):x + w + p]; mm = (lab[s] == i).astype(np.uint8); own = (t.tri[s] >= 0) if t.pos is not None else np.ones(mm.shape, bool); hole = (mm | ~own).astype(np.uint8)
        c = cv2.inpaint((t.col[s] * 255).astype(np.uint8), hole, 5, cv2.INPAINT_TELEA) / 255.; e = np.random.default_rng(1).normal(0, .006, mm.shape)[..., None]; t.col[s] = np.where(mm[..., None] > 0, np.clip(c + e, 0, 1), t.col[s])
        for q in ('rough', 'metal'): a = getattr(t, q); a[s] = np.where(mm > 0, cv2.inpaint((a[s] * 255).astype(np.uint8), hole, 5, cv2.INPAINT_TELEA) / 255., a[s])
        t.nrm[s] = np.where(mm[..., None] > 0, t.nrm[s] * (1 - flat), t.nrm[s])
def noise(n, sizes, seed=1):
    'soft clouds, middle 0, spread 1; sizes in texels'
    rng = np.random.default_rng(seed); o = np.zeros((n, n), np.float32)
    for q, w in sizes: g = cv2.GaussianBlur(rng.normal(0, 1, (n, n)).astype(np.float32), (0, 0), q); o += g / g.std() * w
    return o / o.std()
def edges(t, S, lo=180, hi=700):
    'where the shape bends outwards (1 / metres): there the finish goes first'
    m = (t.tri >= 0); d = np.zeros((t.n, t.n), np.float32)
    for ax in (0, 1):
        dp = np.roll(t.pos, -1, ax) - np.roll(t.pos, 1, ax); dn = np.roll(t.nor, -1, ax) - np.roll(t.nor, 1, ax); ok = m & np.roll(m, 1, ax) & np.roll(m, -1, ax); l2 = (dp ** 2).sum(2); ok &= (l2 < (texel(t, S) * 8) ** 2) & (l2 > 1e-12); d = np.maximum(d, np.where(ok, (dp * dn).sum(2) / np.maximum(l2, 1e-12), 0))
    d = cv2.GaussianBlur(d, (0, 0), 1.); return np.clip((d - lo) / (hi - lo), 0, 1)
def worn(t, S, where_, amount=.6, col=(.40, .39, .37), rough=.32, seed=2, lo=180, hi=700):
    'bare steel at the corners, thinning out into scratches; where_: mask'
    e = cv2.GaussianBlur(edges(t, S, lo, hi), (0, 0), 1.2); k = noise(t.n, ((2, .5), (9, .8), (40, 1.)), seed); w = np.clip((e * 1.5 + k * .30 - (1.25 - amount)) * 2.4, 0, 1) * (e > .02) * where_; paint(t, w, col, rough, 1., .2); return w
def clad(t, mask, src, box, per=3600., gain=1., rough=0., relief=1., along='z', seed=0.):
    'a surface cut from another picture (Tex, box in its texels, lying along x) laid over the places in mask: mirrored on, from the side or from above as the place looks'
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0; P, N = t.pos, t.nor; A = {'z': 2, 'y': 1, 'x': 0}[along]; o = [i for i in range(3) if i != A]; a = P[..., A] * per + seed * 977; tri = lambda v, n: np.abs((v % (2 * n - 2)) - (n - 1)); out = []; sel = mask > .01
    for i in (0, 1):
        v = P[..., o[1 - i]] * per + 31 * i; mx = (x0 + tri(a, w)).astype(np.float32); my = (y0 + tri(v, h)).astype(np.float32); out.append([cv2.remap(q, mx, my, cv2.INTER_LINEAR) for q in (src.col, src.rough, src.nrm)])
    k = np.clip((np.abs(N[..., o[0]]) - np.abs(N[..., o[1]])) * 2.5 + .5, 0, 1)[..., None]; M = (mask * sel)[..., None]; c = out[1][0] * (1 - k) + out[0][0] * k; r = out[1][1] * (1 - k[..., 0]) + out[0][1] * k[..., 0]; n = out[1][2] * (1 - k) + out[0][2] * k; t.col = (t.col * (1 - M) + srgb(np.clip(lin(c) * gain, 0, 1)) * M).astype(np.float32); t.rough = t.rough * (1 - mask) + np.clip(r + rough, .1, 1) * mask; t.nrm = (t.nrm * (1 - .5 * M) + n * relief * M * .7).astype(np.float32); t.metal = t.metal * (1 - mask)
FONT = {'plain': 'DejaVuSans-Bold.ttf', 'thin': 'DejaVuSansCondensed.ttf', 'serif': 'DejaVuSerif-Bold.ttf', 'mono': 'DejaVuSansMono-Bold.ttf'}
def words(lines, font='plain', gap=1.25, px=96):
    'a picture of text, white on black'
    import glob; f = next((g for d in ('/usr/share/fonts', NH) for g in glob.glob(d + '/**/' + FONT[font], recursive=True)), None); F = ImageFont.truetype(f, px) if f else ImageFont.load_default(px); L = lines if isinstance(lines, (list, tuple)) else [lines]; w = max(int(F.getlength(l)) for l in L) + 8; h = int(px * gap); im = Image.new('L', (w, h * len(L) + 8)); d = ImageDraw.Draw(im)
    for i, l in enumerate(L): d.text((4, 2 + i * h), l, 255, F)
    return np.array(im, np.float32) / 255
def stamp(ti, S, img, at, right, up, wide, cut=.5, col=None, dark=.5, rough=None, reach=.012, face=.4):
    'press a picture into the surface (or print it: cut 0, col given): at = its middle, right and up = its directions, wide = metres'
    t = TEX[ti]; t.own is S if t.pos is not None else None
    if t.pos is None or t.own is not S: where(ti, S)
    r = np.array(right, float); r /= np.linalg.norm(r); u = np.array(up, float); u -= r * (u @ r); u /= np.linalg.norm(u); n = np.cross(r, u); d = t.pos - np.array(at, np.float32); x = d @ r / wide + .5; H, W = img.shape; y = .5 - d @ u / (wide * H / W); ok = (np.abs(d @ n) < reach) & (t.nor @ n > face) & (x > 0) & (x < 1) & (y > 0) & (y < 1) & (t.tri >= 0)
    if not ok.any(): say('stamp fell beside the gun', at); return
    m = np.zeros((t.n, t.n), np.float32); im = cv2.GaussianBlur(img, (0, 0), max(.6, W / (wide / texel(t, S)) * .45)); m[ok] = cv2.remap(im, (x[ok] * W).astype(np.float32)[:, None], (y[ok] * H).astype(np.float32)[:, None], cv2.INTER_LINEAR)[:, 0]
    if cut: gx = cv2.Sobel(m, cv2.CV_32F, 1, 0, ksize=3) / 4; gy = cv2.Sobel(m, cv2.CV_32F, 0, 1, ksize=3) / 4; t.nrm[..., 0] += gx * cut * 1.6; t.nrm[..., 1] += gy * cut * 1.6 * SIGN
    c = lin(t.col); k = m[..., None]; t.col = srgb(np.clip(c * (1 - k * dark) if col is None else c * (1 - k) + np.array(col, np.float32) * k, 0, 1)).astype(np.float32)
    if rough is not None: t.rough = t.rough * (1 - m) + rough * m
SIGN = -1
def texel(t, S):
    'metres one texel covers, in the middle'
    if getattr(t, '_mpt', None): return t._mpt
    k = S.M == TEX.index(t); a = np.linalg.norm(np.cross(S.P[k][:, 1] - S.P[k][:, 0], S.P[k][:, 2] - S.P[k][:, 0]), axis=1); e1 = S.U[k][:, 1] - S.U[k][:, 0]; e2 = S.U[k][:, 2] - S.U[k][:, 0]; b = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) * t.n * t.n; return math.sqrt(a.sum() / max(b.sum(), 1e-9))

# ---------- pieces made here ----------
LAYER = {n: i for i, n in enumerate(['steel', 'park', 'anod', 'poly', 'wood', 'rubber', 'web', 'tape', 'leather', 'check', 'stipple', 'cast', 'hull', 'plain'])}; PAINTS = []
def paintid(layer, col, rough=.6, metal=0., wear=.4, dirt=.3): PAINTS.append((LAYER[layer], tuple(col), rough, metal, wear, dirt)); return -1 - len(PAINTS)
def made(T, N, mat, name='made'): T = np.array(T, float); N = np.array(N, float); c = np.einsum('ij,ij->i', np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), N.mean(1)); T[c < 0] = T[c < 0][:, ::-1]; N[c < 0] = N[c < 0][:, ::-1]; return Soup(T, N, np.zeros((len(T), 3, 2)), np.full(len(T), mat), np.zeros(len(T), int), [name])
def lathe(prof, at=(0, 0, 0), axis='z', n=36, mat=-2, sharp=30, squash=1.):
    'prof: (radius, along) points; smooth over the outline unless it bends more than sharp degrees'
    p = np.array(prof, float); d = np.diff(p, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); q = np.stack([d[:, 1], -d[:, 0]], 1); a = np.arange(n + 1) * 2 * math.pi / n; cs = np.stack([np.cos(a), np.sin(a) * squash], 1); T, N = [], []; ax = {'z': np.eye(3), 'y': np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0]], float), 'x': np.array([[0, 0, 1], [0, 1, 0], [1, 0, 0]], float)}[axis]
    lim = math.cos(math.radians(sharp))
    for i in range(len(d)):
        n0 = q[i] + q[i - 1] if i and d[i] @ d[i - 1] > lim else q[i]; n1 = q[i] + q[i + 1] if i + 1 < len(d) and d[i] @ d[i + 1] > lim else q[i]; n0 = n0 / np.linalg.norm(n0); n1 = n1 / np.linalg.norm(n1); f = lambda r, k: np.array([cs[k][0] * r[0], cs[k][1] * r[0], r[1]]); g = lambda m, k: np.array([cs[k][0] * m[0], cs[k][1] * m[0], m[1]])
        for k in range(n):
            A, B, C, D = f(p[i], k), f(p[i], k + 1), f(p[i + 1], k + 1), f(p[i + 1], k); na, nb_, nc, nd = g(n0, k), g(n0, k + 1), g(n1, k + 1), g(n1, k)
            if p[i][0] > 1e-7: T.append([A, B, C]); N.append([na, nb_, nc])
            if p[i + 1][0] > 1e-7: T.append([A, C, D]); N.append([na, nc, nd])
    T = np.array(T) @ ax.T + np.array(at, float); N = np.array(N) @ ax.T; return made(T, N, mat)
def box(size, at=(0, 0, 0), mat=-2, bev=.0006, turn=None):
    'a box with its edges broken'
    h = np.array(size, float) / 2; b = min(bev, h.min() * .9); T, N = [], []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for s_ in (-1, 1):
            c = []
            for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = np.zeros(3); q[ax] = s_ * h[ax]; q[u] = a * (h[u] - b); q[v] = d * (h[v] - b); c.append(q)
            n = np.zeros(3); n[ax] = s_; T += [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]; N += [[n] * 3] * 2
    for ax in range(3):                                                # edges along ax
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for a in (-1, 1):
            for d in (-1, 1):
                p = []
                for e in (-1, 1):
                    q = np.zeros(3); q[ax] = e * (h[ax] - b); q1 = q.copy(); q1[u] = a * h[u]; q1[v] = d * (h[v] - b); q2 = q.copy(); q2[u] = a * (h[u] - b); q2[v] = d * h[v]; p += [q1, q2]
                nu = np.zeros(3); nu[u] = a; nv = np.zeros(3); nv[v] = d; T += [[p[0], p[1], p[3]], [p[0], p[3], p[2]]]; N += [[nu, nv, nv], [nu, nv, nu]]
    for a in (-1, 1):
        for d in (-1, 1):
            for e in (-1, 1): s3 = np.array([a, d, e], float); T.append([s3 * (h - np.array([0, b, b])), s3 * (h - np.array([b, 0, b])), s3 * (h - np.array([b, b, 0]))]); N.append([[a, 0, 0], [0, d, 0], [0, 0, e]])
    T, N = np.array(T, float), np.array(N, float)
    if turn is not None: T = T @ np.asarray(turn).T; N = N @ np.asarray(turn).T
    return made(T + np.array(at, float), N, mat)
def strap(path, wide, thick, mat, side=(1, 0, 0), twist=None):
    'a band along points, its breadth towards side; twist = degrees at each point'
    P = np.array(path, float); T, N = [], []; R = []; L = np.zeros(len(P))
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t); w = np.array(side, float); w -= t * (w @ t); w /= np.linalg.norm(w); u = np.cross(t, w)
        if twist is not None: a = math.radians(twist[i]); w, u = w * math.cos(a) + u * math.sin(a), u * math.cos(a) - w * math.sin(a)
        R.append((P[i], w, u))
    e = .30; rim = [(-.5, -e), (-.5, e), (-.44, .5), (.44, .5), (.5, e), (.5, -e), (.44, -.5), (-.44, -.5)]
    for i in range(len(P) - 1):
        for k in range(8):
            a, b = rim[k], rim[(k + 1) % 8]; f = lambda r, q: r[0] + r[1] * q[0] * wide + r[2] * q[1] * thick; g = lambda r, q: r[1] * (q[0] * .3 if abs(q[0]) < .5 else np.sign(q[0])) + r[2] * (np.sign(q[1]) if abs(q[1]) >= .5 else q[1]); A, B, C, D = f(R[i], a), f(R[i], b), f(R[i + 1], b), f(R[i + 1], a); T += [[A, B, C], [A, C, D]]; N += [[g(R[i], a), g(R[i], b), g(R[i + 1], b)], [g(R[i], a), g(R[i + 1], b), g(R[i + 1], a)]]
    N = np.array(N); return made(T, N / np.linalg.norm(N, axis=2, keepdims=True), mat, 'strap')
def hang(a, b, sag, n=22, sway=.0):
    'the line a slack sling takes between two rings'
    a, b = np.array(a, float), np.array(b, float); t = np.linspace(0, 1, n)[:, None]; p = a + (b - a) * t; k = np.linspace(-1, 1, n); c = (np.cosh(1.5 * k) - np.cosh(1.5)) / (np.cosh(1.5) - 1); p[:, 1] += c * sag; p[:, 0] += np.sin(t[:, 0] * math.pi) * sway; return p
def sling(a, b, sag=.10, wide=.030, web=None, metal=None, buckle=.35, sway=.004, thick=.0021):
    web = web or paintid('web', (.017, .017, .015), .92, 0, .3, .12); metal = metal or paintid('park', (.02, .02, .021), .45, 1, .6, .3); p = hang(a, b, sag, 26, sway); L = [strap(p, wide, thick, web, twist=np.sin(np.linspace(0, 1, len(p)) * 6.28) * 9)]; i = int(len(p) * buckle); d = p[i + 1] - p[i - 1]; d /= np.linalg.norm(d); ang = math.degrees(math.atan2(d[1], -d[2])); R = rot('x', ang)
    L += [strap(p[i:i + 5] + np.array([0, -.0024, 0]), wide * .98, thick, web), box((wide + .009, .0052, .0022), p[i] - d * .006, metal, .0008, R), box((wide + .009, .0052, .0022), p[i] + d * .006, metal, .0008, R), box((.0032, .0052, .0140), p[i] + np.array([wide / 2 + .003, 0, 0]), metal, .0008, R), box((.0032, .0052, .0140), p[i] - np.array([wide / 2 + .003, 0, 0]), metal, .0008, R)]
    for q, r in ((p[0], p[1]), (p[-1], p[-2])):                         # each end goes round a wire loop and back
        w = wide / 2 + .002; e = (r - q) / np.linalg.norm(r - q); L += [tube([q + [-w, 0, 0], q + [w, 0, 0], q + [w - .001, 0, 0] - e * .006, q + [.003, 0, 0] - e * .013, q + [-.003, 0, 0] - e * .013, q + [-w + .001, 0, 0] - e * .006, q + [-w, 0, 0]], .0016, 8, metal), strap([q - e * .002 + [0, .002, 0], q + e * .02 + [0, .0022, 0], q + e * .045 + [0, .0020, 0]], wide * .99, thick, web), box((wide + .003, .0065, .010), q + e * .040 + np.array([0, .001, 0]), metal if 0 else web, .001)]
    return add(*L)
OLD = {}
def old(id, sel=None, part=None, to=None, comp=None):
    'pieces of our first guns that stay (sights, legs, screens), with their own map. sel(mid, layer, name) -> bool per triangle'
    if id not in OLD:
        f = NH + '/guns/oldguns/guns-' + id + '.glb'; t = f'{NH}/guns/cache/{os.getpid()}.glb'; subprocess.run(['node', SRC + '_find/unpack.mjs', SRC + '_find/dec.mjs', f, t], check=True); b = open(t, 'rb').read(); os.remove(t); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); g = b[28 + n:]
        def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; r = np.ndarray((a['count'], c), t, g, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or np.dtype(t).itemsize * c, np.dtype(t).itemsize)); return np.maximum(r.astype(np.float32) / np.iinfo(t).max, -1) if a.get('normalized') else np.array(r)
        v = j['bufferViews'][j['images'][0]['bufferView']]; pic = g[v.get('byteOffset', 0):][:v['byteLength']]; L = []
        for q in j['nodes']:
            if 'mesh' not in q: continue
            p = j['meshes'][q['mesh']]['primitives'][0]; a = {k: acc(x) for k, x in p['attributes'].items()}; a['POSITION'] = a['POSITION'].astype(np.float32); L.append((q['name'], np.array(q.get('translation', [0, 0, 0]), float), a, acc(p['indices']).reshape(-1, 3).astype(np.int64)))
        OLD[id] = (L, pic)
    L, pic = OLD[id]; out = []
    for name, pv, a, T in L:
        if part and not re.fullmatch(part, name): continue
        P = a['POSITION'] + pv
        if sel is not None: T = T[sel(P[T].mean(1), np.round(a['_M'][T[:, 0], 0] * 16).astype(int), name)]
        if comp is not None and name in ('body', part):                         # whole pieces by their box: comp(lo, hi, layer) -> keep
            F = P[T].astype(float); c = Soup(F, F, np.zeros((len(F), 3, 2)), np.zeros(len(F), int), np.zeros(len(F), int), ['o']).comps(2e-5); lay = np.round(a['_M'][T[:, 0], 0] * 16).astype(int); ok = np.zeros(len(T), bool)
            for q in range(c.max() + 1):
                m = c == q; f = F[m].reshape(-1, 3)
                if comp(f.min(0), f.max(0), int(np.bincount(lay[m]).argmax())): ok |= m
            T = T[ok]
        if not len(T): continue
        u, inv = np.unique(T, return_inverse=True); out.append(dict(name=to or name, pivot=pv, a={k: v[u] for k, v in a.items()}, T=inv.reshape(-1, 3), src=id, pic=pic))
    return out
def oldcomps(id, part='body'):
    'which piece each triangle of an old gun belongs to'
    o = old(id, None, part)[0]; P = o['a']['POSITION'][o['T']].astype(float) + o['pivot']; s = Soup(P, P, np.zeros((len(P), 3, 2)), np.zeros(len(P), int), np.zeros(len(P), int), [part]); return s, s.comps(2e-5), np.round(o['a']['_M'][o['T'][:, 0], 0] * 16).astype(int)

# ---------- a gun ----------
class Gun:
    def __init__(s, id): s.id = id; s.parts = {}; s.pivot = {}; s.sock = {}; s.olds = []
    def part(s, name, soup, pivot=(0, 0, 0)): s.parts[name] = add(s.parts[name], soup) if name in s.parts else soup; s.pivot.setdefault(name, tuple(float(x) for x in pivot)); return s
    def keep(s, L, pivot=None, by=(0, 0, 0), scale=1., dark=1.):
        'dark: how light the finish of the old piece is now'
        for o in L: o = dict(o); o['a'] = dict(o['a'], _C=o['a']['_C'] * np.array([math.sqrt(dark)] * 3 + [1], np.float32)); o['pivot'] = np.array(o['pivot'], float) * scale + np.array(by, float); o['a'] = dict(o['a'], POSITION=(o['a']['POSITION'] * scale).astype(np.float32)); s.olds.append(o)
        return s
    def sockets(s, **k): s.sock.update({n: tuple(float(q) for q in v) for n, v in k.items()}); return s
    def whole(s): return add(*[p for n, p in s.parts.items() if not n.startswith('x_')])
def quad(name, c, r, n=28, ry=None, z=None, flat=False):
    'a round pane for glass: middle, radius; looks to +z (the eye)'
    a = np.arange(n) * 2 * math.pi / n; ry = ry or r; p = np.stack([c[0] + np.cos(a) * r, c[1] + np.sin(a) * ry, np.full(n, c[2])], 1); m = np.array(c, float); P = np.stack([np.stack([m, p[i], p[(i + 1) % n]]) for i in range(n)]); N = np.zeros_like(P); N[..., 2] = 1; U = np.stack([.5 + (P[..., 0] - c[0]) / r / 2, .5 - (P[..., 1] - c[1]) / ry / 2], -1); return Soup(P, N, U, np.full(n, -1), np.zeros(n, int), [name])
def tube(P, r, n=10, mat=-2):
    'a round bar through points'
    P = np.array(P, float); rings = []; pn = None
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t); pn = np.cross(t, [0, 1, 0] if abs(t[1]) < .9 else [1, 0, 0]) if pn is None else pn - t * (pn @ t); pn /= np.linalg.norm(pn); b = np.cross(t, pn); a = np.arange(n) * 2 * math.pi / n; q = np.cos(a)[:, None] * pn + np.sin(a)[:, None] * b; rings.append((P[i] + q * r, q))
    T, N = [], []
    for (a, na), (b, nb_) in zip(rings, rings[1:]):
        for k in range(n): l = (k + 1) % n; T += [[a[k], b[l], a[l]], [a[k], b[k], b[l]]]; N += [[na[k], nb_[l], na[l]], [na[k], nb_[k], nb_[l]]]
    T = np.array(T); N = np.array(N); c = np.einsum('ij,ij->i', np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), N.mean(1)); T[c < 0] = T[c < 0][:, ::-1]; N[c < 0] = N[c < 0][:, ::-1]; return Soup(T, N, np.zeros((len(T), 3, 2)), np.full(len(T), mat), np.zeros(len(T), int), ['tube'])
def weld(cols): K = np.concatenate([np.round(c.reshape(len(c), -1) * q).astype(np.int64) for c, q in cols], 1); _, i, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); return i, inv.reshape(-1)
def webp(a, q, rgb=True): b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=4); return b.getvalue()
def bleed(t):
    'paint runs over the edge of each piece, so that nothing foreign shows at the seams when seen from afar'
    if t.pos is None: return
    m = (t.tri >= 0).astype(np.uint8)
    if m.mean() > .97: return
    _, lab = cv2.distanceTransformWithLabels(1 - m, cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(m); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = ys * t.n + xs; src = idx[lab]
    for k in ('col', 'rough', 'metal', 'ao', 'nrm'): a = getattr(t, k); f = a.reshape(t.n * t.n, -1)[src.reshape(-1)].reshape(a.shape); setattr(t, k, f.astype(np.float32))
def write(g, q=(82, 80, 78), nsize=None, msize=None, lite=True):
    'the raw glb: parts with their pivots, sockets, pictures; and a bare mesh with colours per corner for the far version'
    os.makedirs(RAW, exist_ok=True); used = sorted({int(m) for p in g.parts.values() for m in np.unique(p.M) if m >= 0}); al = g.whole(); j = dict(asset=dict(version='2.0', extras=dict(found=1)), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[{}], materials=[], textures=[], images=[]); B = bytearray()
    def view(b, tg=None): 
        while len(B) % 4: B.append(0)
        j['bufferViews'].append(dict(buffer=0, byteOffset=len(B), byteLength=len(b), **({'target': tg} if tg else {}))); B.extend(b); return len(j['bufferViews']) - 1
    def acc(a, ty, ct, idx=False, mm=False): j['accessors'].append(dict(bufferView=view(a.tobytes(), 34963 if idx else 34962), componentType=ct, count=len(a), type=ty, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {}))); return len(j['accessors']) - 1
    def img(b): j['images'].append(dict(bufferView=view(b), mimeType='image/webp')); j['textures'].append(dict(source=len(j['images']) - 1)); return dict(index=len(j['textures']) - 1)
    mi = {}; sizes = []
    for ti in used:
        t = TEX[ti]; where(ti, al) if t.pos is None or t.own is not al else None; bleed(t); cn = t.n; nn = nsize or cn; mn = msize or max(512, cn // 2); L = np.sqrt(np.maximum(1 - (t.nrm ** 2).sum(2), .04)); nrm = np.concatenate([t.nrm, L[..., None]], 2); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True); nrm = fit(nrm, nn); bs = [webp(t.col, q[0]), webp(nrm * .5 + .5, q[1]), webp(fit(np.stack([t.ao, t.rough, t.metal], 2), mn), q[2])]; sizes.append((t.name[:14], cn, [len(b) // 1024 for b in bs])); a, b, c = map(img, bs)
        j['materials'].append(dict(name=f'found{len(mi)}', extras=dict(mpu=round(texel(t, al) * t.n, 4)), pbrMetallicRoughness=dict(baseColorTexture=a, metallicRoughnessTexture=c, metallicFactor=1, roughnessFactor=1), normalTexture=b, occlusionTexture=c)); mi[ti] = len(j['materials']) - 1
    tris = 0; oldmat = {}; both = {}
    if any((p.M < 0).any() for p in g.parts.values()): j['materials'].append(dict(name='gunself', pbrMetallicRoughness=dict(metallicFactor=0))); selfm = len(j['materials']) - 1
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    scn = rs.EmbreeScene(); TriangleMesh(scn, al.P.astype(np.float32))
    for name, S in g.parts.items():
        pv = np.array(g.pivot[name]); prims = []
        for ti in np.unique(S.M[S.M >= 0]):
            k = S.take(S.M == ti); P = (k.P - pv).reshape(-1, 3).astype(np.float32); N = k.N.reshape(-1, 3).astype(np.float32); U = k.U.copy(); U -= np.floor(U.min(1, keepdims=True) + 1e-6) if ti >= 0 else 0; U = U.reshape(-1, 2).astype(np.float32); i, inv = weld([(P, 2e5), (N, 200), (U, 2e4)]); T = inv.reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; tris += len(T)
            ix = T.reshape(-1).astype(np.uint16 if len(i) < 65536 else np.uint32); at = dict(POSITION=acc(P[i], 'VEC3', 5126, mm=True), NORMAL=acc(N[i], 'VEC3', 5126), TEXCOORD_0=acc(U[i], 'VEC2', 5126)); prims.append(dict(attributes=at, indices=acc(ix, 'SCALAR', 5123 if ix.dtype == np.uint16 else 5125, True), **({'material': mi[int(ti)]} if ti >= 0 else {})))
        if (S.M < 0).any():
            k = S.take(S.M < 0); P = (k.P - pv).reshape(-1, 3).astype(np.float32); N = k.N.reshape(-1, 3).astype(np.float32); f = np.abs(k.fn()).argmax(1); U = np.stack([np.where(f[:, None] == 0, k.P[..., 2], k.P[..., 0]), np.where(f[:, None] == 1, k.P[..., 2], k.P[..., 1])], -1).reshape(-1, 2).astype(np.float32) * .5 + .5; pt = np.array([PAINTS[-1 - m - 1] for m in k.M], dtype=object); C = np.sqrt(np.clip(np.array([list(x[1]) for x in pt], np.float32), 0, 1)); X = np.array([[x[0] / 16, x[2], x[3], np.floor(x[4] * 15 + .5) / 16 + min(x[5], .99) / 16 * .94] for x in pt], np.float32); o = rays(scn, k.P.reshape(-1, 3), N, np.repeat(k.fn(), 3, 0)); C = np.concatenate([np.repeat(C, 3, 0), o[:, None]], 1); X = np.repeat(X, 3, 0); i, inv = weld([(P, 2e5), (N, 100), (U, 2e4), (X, 255), (C[:, :3], 255)]); T = inv.reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; tris += len(T); q8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
            at = dict(POSITION=acc(P[i], 'VEC3', 5126, mm=True), NORMAL=acc(N[i], 'VEC3', 5126), TEXCOORD_0=acc(U[i], 'VEC2', 5126), _C=acc(q8(C[i]), 'VEC4', 5121), _M=acc(q8(X[i]), 'VEC4', 5121)); [j['accessors'][at[n]].update(normalized=True) for n in ('_C', '_M')]; prims.append(dict(attributes=at, indices=acc(T.reshape(-1).astype(np.uint32), 'SCALAR', 5125, True), material=selfm))
        j['meshes'].append(dict(primitives=prims)); j['nodes'].append(dict(name=re.sub(r'#.*', '', name), mesh=len(j['meshes']) - 1, translation=pv.tolist()))
    for o in g.olds:
        if o['src'] not in oldmat: im = img(o['pic']); j['materials'].append(dict(name='gunold', pbrMetallicRoughness=dict(metallicFactor=0, baseColorTexture=dict(im, texCoord=1)))); oldmat[o['src']] = len(j['materials']) - 1
        A = o['a']; at = dict(POSITION=acc(A['POSITION'], 'VEC3', 5126, mm=True), NORMAL=acc(A['NORMAL'].astype(np.float32), 'VEC3', 5126), TEXCOORD_0=acc(A['TEXCOORD_0'].astype(np.float32), 'VEC2', 5126), TEXCOORD_1=acc(A['TEXCOORD_1'].astype(np.float32), 'VEC2', 5126), _C=acc((A['_C'] * 255 + .5).astype(np.uint8), 'VEC4', 5121), _M=acc((A['_M'] * 255 + .5).astype(np.uint8), 'VEC4', 5121)); [j['accessors'][at[n]].update(normalized=True) for n in ('_C', '_M')]; tris += len(o['T']); j['meshes'].append(dict(primitives=[dict(attributes=at, indices=acc(o['T'].reshape(-1).astype(np.uint32), 'SCALAR', 5125, True), material=oldmat[o['src']])])); nm = o['name']; j['nodes'].append(dict(name=nm if nm not in g.parts else nm + '_o', mesh=len(j['meshes']) - 1, translation=[float(x) for x in o['pivot']]))
    for n, p in g.sock.items(): j['nodes'].append(dict(name=n + '_s' if n in g.parts or n in ('mag', 'charge') else n, translation=list(p)))
    by = {q['name']: i for i, q in enumerate(j['nodes']) if 'mesh' in q}; kids = set()                      # old pieces of a part that moves hang on it (the body stays flat)
    for i, q in enumerate(j['nodes']):
        n = q['name'][:-2]
        if q['name'].endswith('_o') and n in by and n != 'body': u = j['nodes'][by[n]]; u.setdefault('children', []).append(i); q['translation'] = [a - b for a, b in zip(q['translation'], u['translation'])]; kids.add(i)
    j['scenes'][0]['nodes'] = [i for i in range(len(j['nodes'])) if i not in kids]; glb(RAW + g.id + '.glb', j, B); say(g.id, tris, 'triangles', 'kB', sizes, os.path.getsize(RAW + g.id + '.glb') // 1024)
    if lite: far(g, al)
def glb(path, j, B):
    while len(B) % 4: B.append(0)
    j['buffers'] = [dict(byteLength=len(B))]; J = json.dumps(j).encode(); J += b' ' * (-len(J) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))
def far(g, al, name=None):
    'colour, sky and kind per corner; pack_found.mjs thins it out'
    P = al.P.reshape(-1, 3).astype(np.float32); N = al.N.reshape(-1, 3).astype(np.float32); C = np.full((len(P), 4), .5, np.float32); X = np.zeros((len(P), 4), np.float32); X[:] = (0, .55, .5, .3)
    for ti in np.unique(al.M):
        k = np.repeat(al.M == ti, 3)
        if ti < 0: q = PAINTS[-2 - ti]; C[k] = (*[math.sqrt(x) for x in q[1]], .85); X[k] = (q[0] / 16, q[2], q[3], .3); continue
        t = TEX[ti]; s = max(1, t.n // 256); f = lambda a: cv2.resize(a, (t.n // s, t.n // s), interpolation=cv2.INTER_AREA); u = (al.U.reshape(-1, 2)[k] % 1 * (t.n // s)).astype(int).clip(0, t.n // s - 1); c = f(lin(t.col).astype(np.float32))[u[:, 1], u[:, 0]]; m = f(t.metal)[u[:, 1], u[:, 0]]; r = f(t.rough)[u[:, 1], u[:, 0]]; o = f(t.ao)[u[:, 1], u[:, 0]]; C[k] = np.concatenate([np.sqrt(np.clip(c, 0, 1)), o[:, None]], 1); X[k] = np.stack([np.where(m > .5, 1 / 16, 3 / 16), r, m, np.full(len(m), .3)], 1)
    for o in g.olds:
        if o['name'].startswith('x_'): continue
        A = o['a']; t = o['T'].reshape(-1); P = np.concatenate([P, (A['POSITION'] + o['pivot'])[t].astype(np.float32)]); N = np.concatenate([N, A['NORMAL'][t].astype(np.float32)]); C = np.concatenate([C, np.concatenate([A['_C'][t][:, :3], np.full((len(t), 1), .8)], 1).astype(np.float32)]); X = np.concatenate([X, A['_M'][t].astype(np.float32)])
    i, inv = weld([(P, 2e4), (N, 6)]); q = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); j = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name=name or g.id, mesh=0)], accessors=[], bufferViews=[], buffers=[{}]); B = bytearray(); at = {}
    for n, a, ty, ct, nm in (('POSITION', P[i], 'VEC3', 5126, 0), ('NORMAL', N[i], 'VEC3', 5126, 0), ('_C', q(C[i]), 'VEC4', 5121, 1), ('_M', q(X[i]), 'VEC4', 5121, 1), ('TEXCOORD_0', P[i][:, [2, 1]], 'VEC2', 5126, 0), ('I', inv.astype(np.uint32), 'SCALAR', 5125, 0)):
        while len(B) % 4: B.append(0)
        j['bufferViews'].append(dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes)); B += a.tobytes(); j['accessors'].append(dict(bufferView=len(j['bufferViews']) - 1, componentType=ct, count=len(a), type=ty, **({'normalized': True} if nm else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if n == 'POSITION' else {}))); at[n] = len(j['accessors']) - 1
    ii = at.pop('I'); j['meshes'] = [dict(primitives=[dict(attributes=at, indices=ii)])]; glb(RAW + (name or g.id) + '.lite.glb', j, B)

# ---------- looking ----------
@nb.njit(cache=True)
def _ras(P, V, W, H, z, idb, sh):
    for t in range(len(P)):
        a, b, c = P[t, 0], P[t, 1], P[t, 2]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(H - 1, int(max(a[1], b[1], c[1])) + 1) + 1):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(W - 1, int(max(a[0], b[0], c[0])) + 1) + 1):
                w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2
                if w0 < -1e-3 or w1 < -1e-3 or w2 < -1e-3: continue
                q = w0 * a[2] + w1 * b[2] + w2 * c[2]
                if q > z[y, x]: z[y, x] = q; idb[y, x] = t; sh[y, x] = V[t]
def draw(S, out, view='right', lab=None, box=None, W=1800, H=None, tex=False, labels=True):
    'flat picture of a soup, each piece its own colour with its number; axes: right = seen from +x, left, top, front, back'
    ax = {'right': (2, 1, 0, -1, 1), 'left': (2, 1, 0, 1, -1), 'top': (2, 0, 1, -1, 1), 'front': (0, 1, 2, -1, -1), 'back': (0, 1, 2, 1, 1), 'below': (2, 0, 1, -1, -1)}[view]; lab = S.G if lab is None else lab; k = np.ones(len(S), bool)
    if box is not None: lo, hi = np.array(box[0]), np.array(box[1]); m = S.mid(); k = ((m >= lo) & (m <= hi)).all(1)
    T = S.take(k); lab = lab[k]; p = T.P[..., [ax[0], ax[1], ax[2]]] * np.array([ax[3], 1, ax[4]]); lo, hi = (p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)); s = (W - 60) / (hi[0] - lo[0]); H = H or int((hi[1] - lo[1]) * s + 60); q = np.stack([(p[..., 0] - lo[0]) * s + 30, H - 30 - (p[..., 1] - lo[1]) * s, p[..., 2] * s], -1); z = np.full((H, W), -1e30); idb = np.full((H, W), -1, np.int32); sh = np.zeros((H, W)); f = T.fn(); v = .35 + .65 * np.abs(f @ np.array([.55, .62, .56])); _ras(q, v, W, H, z, idb, sh); on = idb >= 0; rng = np.random.default_rng(5); pal = .35 + .6 * rng.random((int(lab.max()) + 1, 3)); im = np.full((H, W, 3), .15); im[on] = pal[lab[idb[on]]] * sh[on][:, None]
    I = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(I)
    if labels:
        for l in np.unique(lab):
            w = np.argwhere(on & (lab[np.maximum(idb, 0)] == l))
            if len(w) < 6: continue
            c = w[np.argmin(np.abs(w - np.median(w, 0)).sum(1))]; d.text((c[1] - 6, c[0] - 6), str(l), (255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    zz = lambda x: ax[3] * ((x - 30) / s + lo[0])
    for x in range(30, W - 30, 150): d.text((x, H - 14), f'{zz(x):.3f}', (200, 200, 120)); d.line((x, H - 22, x, H - 16), (200, 200, 120))
    for y in range(30, H - 30, 75): d.text((1, y - 5), f'{lo[1] + (H - 30 - y) / s:.3f}', (200, 200, 120))
    I.save(out)
def table(S, lab, least=0):
    for l in np.unique(lab):
        k = S.take(lab == l)
        if len(k) < least: continue
        lo, hi = k.box(); print(l, len(k), 'tri', np.round(lo, 3), np.round(hi, 3), sorted({k.names[g] for g in np.unique(k.G)})[:2])
