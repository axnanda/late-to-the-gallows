"""Kitchen of the assets: everything a cook_<part>.py needs. numpy, pillow, scipy; the heavy work is C++ (tools/texc.cpp, tools/meshc.cpp), compiled here by itself with g++ or clang.
  texture(out, name, image, kind, ...)   -> <out>/tex/<name>.lft     kinds: color (BC7 sRGB) normal (BC5, y up) surf (BC7: r occlusion, g roughness, b metal, a height) plain (BC7 numbers) mask (BC4) hdr (BC6H, floats) raw (RGBA8) rawcolor (RGBA8 sRGB)
  glb(path)                              -> Glb: nodes, meshes, materials, pictures, skins, clips. meshopt compression and webp are read
  Model(name)                            -> collects pieces or a skinned net, makes levels of detail, tangents, order, occlusion; write(out) -> <out>/model/<name>.lfm
"""
import ctypes, hashlib, io, json, os, struct, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
import lf
HERE = Path(__file__).resolve().parent; THREADS = int(os.environ.get('COOK_THREADS', '2')); CACHE = Path(os.environ.get('COOK_CACHE', Path(tempfile.gettempdir()) / 'lf-cook-cache'))
Image.MAX_IMAGE_PIXELS = None
# ---- the C++ part
def _lib():
    src = [HERE / 'texc.cpp', HERE / 'meshc.cpp', HERE / 'third/bc7enc/bc7enc.cpp', *sorted((HERE / 'third/meshopt').glob('*.cpp'))]; key = hashlib.sha1(b''.join(p.read_bytes() for p in src)).hexdigest()[:12]; so = CACHE / f'libcook-{key}.so'
    if not so.exists():
        CACHE.mkdir(parents=True, exist_ok=True); tmp = so.with_suffix(f'.{os.getpid()}'); subprocess.run([os.environ.get('CXX', 'g++'), '-std=c++20', '-O3', '-march=x86-64-v3', '-fPIC', '-shared', '-o', str(tmp), *map(str, src), '-lpthread'], check=True); os.replace(tmp, so)
    L = ctypes.CDLL(str(so)); L.texc_size.restype = L.texc_size6.restype = L.mesh_weld.restype = L.mesh_fetch.restype = L.mesh_simplify.restype = ctypes.c_int64; return L
_L = None
def L():
    global _L
    if _L is None: _L = _lib()
    return _L
P = lambda a: a.ctypes.data_as(ctypes.c_void_p) if a is not None else None; I = ctypes.c_int; Z = ctypes.c_size_t; F = ctypes.c_float
# ---- pictures
def load(img, channels=4):
    """path, bytes, PIL picture or numpy (h,w[,c]; 0..255 or floats 0..1) -> uint8 h,w,4"""
    if isinstance(img, (str, Path)): img = Image.open(img)
    elif isinstance(img, (bytes, bytearray)): img = Image.open(io.BytesIO(img))
    if isinstance(img, Image.Image): a = np.asarray(img.convert('RGBA'))
    else:
        a = np.asarray(img); a = np.clip(np.round(a * 255), 0, 255).astype(np.uint8) if a.dtype.kind == 'f' else a.astype(np.uint8)
        if a.ndim == 2: a = np.repeat(a[..., None], 3, 2)
        if a.shape[2] == 1: a = np.repeat(a, 3, 2)
        if a.shape[2] == 2: a = np.concatenate([a, np.zeros_like(a[..., :1])], 2)
        if a.shape[2] == 3: a = np.concatenate([a, np.full_like(a[..., :1], 255)], 2)
    return np.ascontiguousarray(a)
def power2(n): return 1 << int(round(np.log2(max(4, n))))
def resize(a, w, h):
    """uint8 h,w,4 -> other size, channel by channel (so a colour under a hole survives)"""
    if a.shape[1] == w and a.shape[0] == h: return a
    return np.ascontiguousarray(np.stack([np.asarray(Image.fromarray(a[..., c]).resize((w, h), Image.LANCZOS)) for c in range(a.shape[2])], 2))
KINDS = {'color': (0, 'BC7s', 1), 'normal': (1, 'BC5', 0), 'surf': (2, 'BC7', 0), 'plain': (2, 'BC7', 0), 'mask': (3, 'BC4', 0), 'raw': (4, 'RGBA8', 0), 'rawcolor': (4, 'RGBA8s', 1)}
def encode(img, kind, size=None, cut=0, normals=None, flip=False, quality=1, mips=True):
    k, fmt, srgb = KINDS[kind]; a = load(img); w, h = (power2(a.shape[1]), power2(a.shape[0])) if size is None else (size, size) if isinstance(size, int) else size; a = resize(a, w, h)
    if flip: a = a.copy(); a[..., 1] = 255 - a[..., 1]                                             # normals of the DirectX kind (y down) -> ours (y up)
    n = resize(load(normals), w, h) if normals is not None else None; m = int(np.log2(max(w, h))) + 1 if mips else 1; out = np.empty(L().texc_size(w, h, k, m), np.uint8)
    L().texc(P(a), w, h, k, m, srgb, int(kind == 'normal'), F(cut), P(n), quality, THREADS, P(out)); return fmt, w, h, m, out.tobytes()
def texture(out, name, img, kind='color', size=None, cut=0, normals=None, flip=False, quality=1, mips=True):
    """Writes <out>/tex/<name>.lft; what was cooked before comes from the cache. size: number, (w,h) or None = the picture's own, next power of two.
    cut: holes (alpha) keep their covered share at this value. normals (with 'surf'): roughness of the smaller mips grows where these normals disagree. flip: the normal picture has y down. img may be a list: layers of an array texture"""
    p = Path(out) / 'tex' / (name + '.lft'); p.parent.mkdir(parents=True, exist_ok=True); many = img if isinstance(img, list) else [img]; h = hashlib.sha1(repr((3, kind, size, cut, flip, quality, mips, len(many))).encode())
    if kind == 'hdr':
        a = [np.ascontiguousarray(np.asarray(x, np.float32)[..., :3]) for x in many]; hh, ww = a[0].shape[:2]; m = int(np.log2(max(ww, hh))) + 1 if mips else 1; bs = []
        for x in a: b = np.empty(L().texc_size6(ww, hh, m), np.uint8); L().texc6(P(x), ww, hh, m, THREADS, P(b)); bs.append(b.tobytes())
        lf.write_texture(p, 'BC6H', ww, hh, b''.join(bs), len(bs), m, 4 if len(bs) > 1 else 0); return name
    a = [load(x) for x in many]
    for x in a: h.update(str(x.shape).encode()); h.update(x)
    if normals is not None: normals = load(normals); h.update(normals)
    c = CACHE / 'tex' / h.hexdigest()
    if c.exists():
        try: p.unlink()
        except FileNotFoundError: pass
        try: os.link(c, p)
        except OSError: p.write_bytes(c.read_bytes())
        return name
    r = [encode(x, kind, size, cut, normals, flip, quality, mips) for x in a]; fmt, w, hh, m, _ = r[0]; c.parent.mkdir(parents=True, exist_ok=True); tmp = c.with_suffix(f'.{os.getpid()}'); lf.write_texture(tmp, fmt, w, hh, b''.join(x[4] for x in r), len(r), m, 4 if len(r) > 1 else 0); os.replace(tmp, c)
    if p.exists(): p.unlink()
    try: os.link(c, p)
    except OSError: p.write_bytes(c.read_bytes())
    return name
# ---- glb
DT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def trs(t=(0, 0, 0), q=(0, 0, 0, 1), s=(1, 1, 1)):
    x, y, z, w = np.asarray(q, float) / max(1e-12, np.linalg.norm(q)); m = np.eye(4); m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.asarray(s, float); m[:3, 3] = t; return m
def quat(m):
    m = np.asarray(m, float)[:3, :3]; m = m / np.maximum(np.linalg.norm(m, axis=0), 1e-12); K = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]]]) / 3
    v, e = np.linalg.eigh(K); q = e[:, v.argmax()]; return q * (1 if q[3] >= 0 else -1)
def pose(m): m = np.asarray(m, float); return [round(float(x), 6) for x in (*m[:3, 3], *quat(m))]
class Node: pass
class Glb:
    def __init__(self, path):
        d = Path(path).read_bytes(); n = struct.unpack_from('<I', d, 12)[0]; self.path = Path(path); self.j = j = json.loads(d[20:20 + n]); self.bin = d[28 + n:]; self._v = {}; self.materials = j.get('materials', []); self.nodes = []; par = {}
        for i, x in enumerate(j.get('nodes', [])):
            for c in x.get('children', []): par[c] = i
        for i, x in enumerate(j.get('nodes', [])):
            o = Node(); o.i = i; o.name = x.get('name', ''); o.parent = par.get(i, -1); o.extras = x.get('extras', {}); o.children = x.get('children', []); o.skin = x.get('skin'); o.local = np.asarray(x['matrix'], float).reshape(4, 4).T if 'matrix' in x else trs(x.get('translation', (0, 0, 0)), x.get('rotation', (0, 0, 0, 1)), x.get('scale', (1, 1, 1))); o.mesh = x.get('mesh'); self.nodes.append(o)
        def world(i): o = self.nodes[i]; return o.local if o.parent < 0 else world(o.parent) @ o.local
        for i, o in enumerate(self.nodes): o.world = world(i)
    def view(self, i):
        if i in self._v: return self._v[i]
        v = self.j['bufferViews'][i]; c = (v.get('extensions') or {}).get('EXT_meshopt_compression') or (v.get('extensions') or {}).get('KHR_meshopt_compression')
        if c:
            s = np.frombuffer(self.bin, np.uint8, c['byteLength'], c.get('byteOffset', 0)); o = np.empty(c['count'] * c['byteStride'], np.uint8); r = L().mesh_decode(P(o), Z(c['count']), Z(c['byteStride']), P(s), Z(len(s)), ['ATTRIBUTES', 'TRIANGLES', 'INDICES'].index(c['mode']), ['NONE', 'OCTAHEDRAL', 'QUATERNION', 'EXPONENTIAL'].index(c.get('filter', 'NONE'))); assert r == 0, (self.path, i, r)
        else: o = np.frombuffer(self.bin, np.uint8, v['byteLength'], v.get('byteOffset', 0))
        self._v[i] = o; return o
    def acc(self, i, raw=False):
        a = self.j['accessors'][i]; dt = np.dtype(DT[a['componentType']]); n = NC[a['type']]; k = a['count']
        if 'bufferView' not in a: return np.zeros((k, n), np.float32)
        v = self.j['bufferViews'][a['bufferView']]; b = self.view(a['bufferView']); st = v.get('byteStride') or (v.get('extensions', {}).get('EXT_meshopt_compression') or {}).get('byteStride') or dt.itemsize * n
        if a.get('componentType') == 5125 or n == 1: st = v.get('byteStride') or dt.itemsize * n
        x = np.lib.stride_tricks.as_strided(b[a.get('byteOffset', 0):].view(np.uint8), (k, dt.itemsize * n), (st, 1)).copy().view(dt).reshape(k, n)
        if raw: return x
        if a.get('normalized'): x = np.maximum(x.astype(np.float32) / {'i1': 127, 'u1': 255, '<i2': 32767, '<u2': 65535}[DT[a['componentType']]], -1)
        return x.astype(np.float32) if dt.kind == 'f' or a.get('normalized') else x
    def prims(self, node):
        """list of dicts: pos nrm uv uv1 col joints weights + own attributes (_C ...), idx, mat (dict or None), matId"""
        r = []
        for p in self.j['meshes'][node.mesh]['primitives']:
            d = {}
            for k, v in p['attributes'].items(): d[{'POSITION': 'pos', 'NORMAL': 'nrm', 'TEXCOORD_0': 'uv', 'TEXCOORD_1': 'uv1', 'COLOR_0': 'col', 'JOINTS_0': 'joints', 'WEIGHTS_0': 'weights', 'TANGENT': 'tan'}.get(k, k)] = self.acc(v, raw=k == 'JOINTS_0')
            uv = d.get('uv'); d['pos'] = d['pos'].astype(np.float32); d['idx'] = self.acc(p['indices'], raw=True).astype(np.uint32).ravel() if 'indices' in p else np.arange(len(d['pos']), dtype=np.uint32); d['matId'] = p.get('material'); d['mat'] = self.materials[p['material']] if 'material' in p else None; r.append(d)
        return r
    def picture(self, texIndex):
        t = self.j['textures'][texIndex]; i = t.get('source', (t.get('extensions', {}).get('EXT_texture_webp') or {}).get('source')); im = self.j['images'][i]
        if 'bufferView' in im: v = self.j['bufferViews'][im['bufferView']]; return Image.open(io.BytesIO(self.bin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))
        return Image.open(self.path.parent / im['uri'])
def glb(path): return Glb(path)
def transform(m, pos, nrm=None):
    m = np.asarray(m, float); p = pos @ m[:3, :3].T + m[:3, 3]
    if nrm is None: return p.astype(np.float32)
    n = nrm @ np.linalg.inv(m[:3, :3]); return p.astype(np.float32), (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)).astype(np.float32)
def normals_of(pos, idx, angle=None):
    f = np.asarray(idx).reshape(-1, 3); a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]; g = np.cross(b - a, c - a); n = np.zeros_like(pos)
    for k in range(3): np.add.at(n, f[:, k], g)
    return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)).astype(np.float32)
# ---- a model
def fine(n, bend=1., rough=.5, colour=.12):
    """a detail picture from a picture of slopes and height (0..255): slopes, roughness and colour each at their own strength, every channel averages one half"""
    n = np.asarray(n).astype(np.float32); f = lambda a, k: np.clip(127.5 + (a - a.mean()) * k, 0, 255); return np.round(np.dstack([f(n[..., 0], bend), f(n[..., 1], bend), f(n[..., 2], rough), f(n[..., 2], colour)])).astype(np.uint8)
def material(name, color='', normal='', surf='', tint=(1, 1, 1, 1), rough=1., metal=0., spec=.5, flags=0, glow='', glowPower=0., detail='', detailScale=0., bump=1., uvScale=1., cut=.5, wrap=0.):
    """rough and metal multiply what the picture surf says (without a picture they are the value). tint: linear factor on the colour, 0..1"""
    d = dict(name=name, color=color, normal=normal, surf=surf, glow=glow, detail=detail, tint=[round(float(x), 4) for x in tint], rough=round(float(rough), 4), metal=round(float(metal), 4), spec=round(float(spec), 4), flags=int(flags), detailScale=round(float(detailScale), 4), bump=round(float(bump), 4), glowPower=float(glowPower), uvScale=float(uvScale), cut=float(cut), wrap=float(wrap)); return d
CUT, TWOSIDED, LEAF, SKIN, HAIR, CLOTH, GLASS, GLOW, DECAL, DETAIL, WATER = (1 << i for i in range(11))
class Model:
    def __init__(self, name): self.name = name; self.pieces = []; self.names = {}; self.points = []; self.mats = []; self.matAt = {}; self.nets = []; self.bones = []; self.clips = []; self.keys = None; self.notes = {}
    def mat(self, m):
        k = json.dumps(m, sort_keys=True)
        if k not in self.matAt: self.matAt[k] = len(self.mats); self.mats.append(m)
        return self.matAt[k]
    def piece(self, name, rest=None, parent=None):
        """a moving part; rest: 4x4 in model space. Its vertices are given in its own frame"""
        if name in self.names: return self.names[name]
        self.names[name] = len(self.pieces); self.pieces.append(dict(name=name, rest=np.eye(4) if rest is None else np.asarray(rest, float), parent=self.names.get(parent, -1) if isinstance(parent, str) else -1 if parent is None else parent)); return self.names[name]
    def point(self, name, m, on=-1): self.points.append(dict(name=name, bone=self.names.get(on, -1) if isinstance(on, str) else on, at=pose(m if np.ndim(m) == 2 else trs(m))))
    def add(self, pos, nrm, uv, idx, mat, piece=0, col=None, tan=None, joints=None, weights=None, lods=True, level=None, keep=False):
        """level: this net is only for that level of detail (made by hand); else all levels are made from it. keep: never made simpler (glass, lens)"""
        pos = np.asarray(pos, np.float32); idx = np.asarray(idx, np.uint32).ravel(); nrm = normals_of(pos, idx) if nrm is None else np.asarray(nrm, np.float32); n = len(pos); uv = np.zeros((n, 2), np.float32) if uv is None else np.asarray(uv, np.float32); col = np.ones((n, 4), np.float32) if col is None else np.asarray(col, np.float32)
        if col.shape[1] == 3: col = np.concatenate([col, np.ones((n, 1), np.float32)], 1)
        self.nets.append(dict(pos=pos, nrm=nrm, uv=uv, idx=idx, mat=mat if isinstance(mat, int) else self.mat(mat), piece=piece if isinstance(piece, int) else self.piece(piece), col=col, joints=joints, weights=weights, level=level, keep=keep))
    def occlusion(self, reach=.12, rays=48, power=1.):
        """bakes how much sky each corner sees into colour r (whole model, pieces at rest)"""
        ps = []; ns = []; ix = []; at = 0; nets = [n for n in self.nets if n['level'] in (None, 0)]; solid = []
        for n in nets: m = self.pieces[n['piece']]['rest'] if self.pieces else np.eye(4); p, q = transform(m, n['pos'], n['nrm']); ps.append(p); ns.append(q); f = self.mats[n['mat']]['flags']; solid.append(n['idx'] + at) if not f & (GLASS | DECAL) else None; at += len(p)
        if not ps: return
        p = np.ascontiguousarray(np.concatenate(ps), np.float32); q = np.ascontiguousarray(np.concatenate(ns), np.float32); i = np.ascontiguousarray(np.concatenate(solid), np.uint32); o = np.empty(len(p), np.float32); L().mesh_occlusion(P(o), P(p), P(q), Z(len(p)), P(i), Z(len(i)), F(reach), rays, THREADS); at = 0
        for n in nets: k = len(n['pos']); n['col'] = n['col'].copy(); n['col'][:, 0] *= o[at:at + k] ** power; at += k
        for n in self.nets:
            if n['level'] not in (None, 0):
                from scipy.spatial import cKDTree
                m = self.pieces[n['piece']]['rest'] if self.pieces else np.eye(4); n['col'] = n['col'].copy(); n['col'][:, 0] *= o[cKDTree(p).query(transform(m, n['pos']))[1]] ** power
    def split(self):
        """tangents and welding: one net per piece, material and level, corner by corner"""
        groups = {}
        for n in self.nets: groups.setdefault((n['level'], n['piece'], n['mat'], n['keep']), []).append(n)
        out = []
        for (level, piece, mat, keep), ns in groups.items():
            cat = lambda k: np.concatenate([n[k] for n in ns]); at = np.cumsum([0] + [len(n['pos']) for n in ns[:-1]]); idx = np.ascontiguousarray(np.concatenate([n['idx'] + a for n, a in zip(ns, at)]), np.uint32); pos, nrm, uv, col = (np.ascontiguousarray(cat(k), np.float32) for k in ('pos', 'nrm', 'uv', 'col'))
            f = idx.reshape(-1, 3); a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]; ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-14; idx = np.ascontiguousarray(f[ok].ravel())
            if not len(idx): continue
            t = np.empty((len(idx), 4), np.float32); L().mesh_tangents(P(t), P(idx), Z(len(idx)), P(pos), P(nrm), P(uv), Z(len(pos))); t = np.nan_to_num(t); bad = np.linalg.norm(t[:, :3], axis=1) < .5
            if bad.any(): t[bad] = lf.default_tangents(nrm[idx[bad]].astype(np.float64))
            v = np.concatenate([pos[idx], nrm[idx], uv[idx], col[idx]], 1).astype(np.float32); q = np.concatenate([v, np.round(t * 24)], 1).astype(np.float32); extra = None
            if ns[0]['joints'] is not None: j = np.concatenate([n['joints'] for n in ns]).astype(np.float32)[idx]; w = np.concatenate([n['weights'] for n in ns]).astype(np.float32)[idx]; extra = np.concatenate([j, w], 1); q = np.concatenate([q, extra], 1)
            q = np.ascontiguousarray(q + 0.); remap = np.empty(len(q), np.uint32); k = L().mesh_weld(P(remap), None, Z(len(q)), P(q), Z(len(q)), Z(q.shape[1] * 4)); first = np.full(k, -1, np.int64); first[remap[::-1]] = np.arange(len(q))[::-1]
            out.append(dict(level=level, piece=piece, mat=mat, keep=keep, v=v[first], t=t[first], skin=extra[first] if extra is not None else None, idx=np.ascontiguousarray(remap)))
        return out
    def write(self, out, lods=(1, .4, .15, .05), errors=None, minimum=60, order=True):
        """lods: share of the triangles each level may keep. Levels made by hand (level=) are taken as they are. errors: how far each level is off, metres (else .0015, .005, .02, .06 of the size: what looks the same from where it is used)"""
        nets = self.split(); hand = sorted({n['level'] for n in nets if n['level'] is not None}); assert nets, self.name; p = np.concatenate([n['v'][:, :3] for n in nets]); size = float(np.linalg.norm(p.max(0) - p.min(0))); V, T, S, IDX = [], [], [], []; parts, lodRows, at = [], [], 0; per = [[] for _ in self.pieces]
        for n in nets: n['at'] = at; at += len(n['v']); V.append(n['v']); T.append(n['t']); S.append(n['skin'])
        nl = max([len(lods) if any(n['level'] is None for n in nets) else 1, *[h + 1 for h in hand]]); count = 0; total0 = sum(len(n['idx']) for n in nets if n['level'] in (None, 0)); last = None
        for l in range(nl):
            first, err, rows, tris = len(parts), 0., [], 0
            for n in nets:
                if n['level'] is not None and n['level'] != l: continue
                if n['level'] is not None or l == 0 or n['keep']: i, e = n['idx'], 0.
                else: i, e = self.simplify(n, lods[l], size, l)
                if len(i): rows.append((n['piece'], n['mat'], n, i)); tris += len(i)
            if l and last is not None and tris > last * .82 and hand == []: continue                                 # a level that saves nothing is left out
            last = tris; rows.sort(key=lambda r: (r[0], r[1]))
            for k, (pc, mt, n, i) in enumerate(rows):
                i = np.ascontiguousarray(i.copy()); order and L().mesh_order(P(i), Z(len(i)), Z(len(n['v']))); parts.append((count, len(i), mt, pc)); IDX.append(i + n['at']); count += len(i)
            e = (errors[l] if errors else size * (0, .0015, .005, .02, .06, .1)[l]) if l else 0.; lodRows.append((first, len(parts) - first, max(e, lodRows[-1][2] * 1.5 + 1e-5 if l else 0)))
            for k in range(len(self.pieces)): mine = [q for q in range(first, len(parts)) if parts[q][3] == k]; per[k].append([mine[0], len(mine)] if mine else [first, 0])
        V = np.concatenate(V); T = np.concatenate(T); idx = np.concatenate(IDX); remap = np.empty(len(V), np.uint32); used = L().mesh_fetch(P(remap), P(np.ascontiguousarray(idx, np.uint32)), Z(len(idx)), Z(len(V))); keep = remap != 0xffffffff; inv = np.empty(used, np.int64); inv[remap[keep]] = np.nonzero(keep)[0]; V, T = V[inv], T[inv]; idx = remap[idx]; skin = None
        if S[0] is not None: s = np.concatenate(S)[inv]; skin = (s[:, :4], s[:, 4:])
        pieces = []
        for k, q in enumerate(self.pieces): mine = [idx[a:a + b] for a, b, _, pc in parts[lodRows[0][0]:lodRows[0][0] + lodRows[0][1]] if pc == k]; b = V[np.concatenate(mine), :3] if mine else np.zeros((1, 3)); pieces.append(dict(name=q['name'], parent=q['parent'], rest=pose(q['rest']), box=[round(float(x), 5) for x in (*b.min(0), *b.max(0))], first=per[k][0][0], count=per[k][0][1], lods=per[k]))
        f = Path(out) / 'model' / (self.name + '.lfm'); f.parent.mkdir(parents=True, exist_ok=True); tmp = f.with_suffix(f'.{os.getpid()}')
        lf.write_model(tmp, lf.vertices(V[:, :3], V[:, 3:6], V[:, 6:8], T, V[:, 8:12]), idx, [q[:3] for q in parts], self.mats, lodRows, skin, self.bones, self.points, pieces, self.clips, self.keys); os.replace(tmp, f); self.notes = dict(name=self.name, triangles=[sum(q[1] for q in parts[a:a + b]) // 3 for a, b, _ in lodRows], errors=[round(e, 5) for *_, e in lodRows], vertices=len(V), parts=lodRows[0][1], bytes=f.stat().st_size); return self.notes
    def simplify(self, n, share, size, level):
        v = n['v']; idx = n['idx']; want = min(len(idx), max(3 * 8, int(len(idx) * share) // 3 * 3)); pos = np.ascontiguousarray(v[:, :3], np.float32); attr = np.ascontiguousarray(np.concatenate([v[:, 3:6], v[:, 6:8], v[:, 8:9]], 1), np.float32); own = float(np.linalg.norm(pos.max(0) - pos.min(0)))
        if own < size * (0, .001, .004, .02, .05, .1)[level]: return idx[:0], 0.                    # smaller than what this level may be off by: gone
        w = np.array([.3] * 3 + [.06] * 2 + [.1], np.float32) * (1., 1., .7, .4, .3, .3)[level]; r = np.empty(len(idx), np.uint32); e = F(0); lim = min(.5, size * (0, .006, .02, .06, .15, .2)[level] / max(own, 1e-6))
        k = L().mesh_simplify(P(r), P(idx), Z(len(idx)), P(pos), Z(len(pos)), P(attr), P(w), Z(attr.shape[1]), None, Z(want), F(lim), 8 | (32 if level > 1 else 0), 0, ctypes.byref(e)); r = r[:k].copy()   # 8: loose bits that are too small may go, 32: across seams
        if k > want * 1.6 and level > 1:
            s = np.empty(len(idx), np.uint32); e2 = F(0); k2 = L().mesh_simplify(P(s), P(idx), Z(len(idx)), P(pos), Z(len(pos)), None, None, Z(0), None, Z(want), F(min(.4, lim)), 0, 1, ctypes.byref(e2))
            if 8 * 3 <= k2 < k * .8: r = s[:k2].copy()
        return r, e.value * own
