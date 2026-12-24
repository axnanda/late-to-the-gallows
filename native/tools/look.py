#!/usr/bin/env python3
"""Look at cooked models without the game:  python3 tools/look.py FOLDER MODEL[,MODEL...] OUT.png [--near=M] [--aim=POINT|x,y,z] [--turn=DEG,TILT] [--size=1200x800] [--lod=N] [--fov=34]
FOLDER is a pack or what cook.py leaves in packs/loose/<part> with --keep (several: a:b). Many models: a sheet. A name that ends with / means all that begin so."""
import ctypes, json, os, struct, subprocess, sys, hashlib
import numpy as np
from pathlib import Path
from PIL import Image
H = Path(__file__).resolve().parent; sys.path.insert(0, str(H)); import lf, seetex
from cooklib import CACHE
def lib():
    s = H / 'look.cpp'; so = CACHE / f'look-{hashlib.sha1(s.read_bytes()).hexdigest()[:10]}.so'
    if not so.exists(): CACHE.mkdir(parents=True, exist_ok=True); subprocess.run(['g++', '-std=c++20', '-O2', '-march=x86-64-v3', '-ffast-math', '-fPIC', '-shared', '-o', str(so), str(s)], check=True)
    return ctypes.CDLL(str(so))
def unpack(b, size): from cooklib import L; o = ctypes.create_string_buffer(size); f = L().lz4_open; f.restype = ctypes.c_int64; assert f(o, ctypes.c_size_t(size), b, ctypes.c_size_t(len(b))) == size; return o.raw
def loose(p):
    """a pack laid out as a folder beside our cache, once"""
    if not p.endswith('.pack'): return p
    s = os.stat(p); d = CACHE / f'look-{Path(p).stem}'; mark = d / 'of'; key = f'{s.st_size} {s.st_mtime_ns}'
    if mark.exists() and mark.read_text() == key: return str(d)
    import shutil; shutil.rmtree(d, ignore_errors=True); b = open(p, 'rb').read(); n = struct.unpack_from('<I', b, 8)[0]; names = 32 + 32 * n
    for i in range(n):
        _, at, size, stored, nm, how = struct.unpack_from('<QQIIII', b, 32 + 32 * i); e = b.index(b'\0', names + nm); f = d / b[names + nm:e].decode()
        q = b[at:at + (stored if how else size)]; f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(unpack(q, size) if how else q)
    mark.write_text(key); return str(d)
class Mat(ctypes.Structure): _fields_ = [('color', ctypes.c_int), ('normal', ctypes.c_int), ('surf', ctypes.c_int), ('detail', ctypes.c_int), ('tint', ctypes.c_float * 4), ('rough', ctypes.c_float), ('metal', ctypes.c_float), ('spec', ctypes.c_float), ('uv', ctypes.c_float), ('bump', ctypes.c_float), ('detailScale', ctypes.c_float), ('cut', ctypes.c_float), ('flags', ctypes.c_uint32), ('glow', ctypes.c_float)]
def quat(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def octa(a, bits):
    v = np.stack([a & ((1 << bits) - 1), a >> bits & ((1 << bits) - 1)], 1).astype(np.int64); v = np.where(v >= 1 << (bits - 1), v - (1 << bits), v) / ((1 << (bits - 1)) - 1); z = 1 - np.abs(v).sum(1); t = np.clip(-z, 0, 1)[:, None]; v = v + np.where(v >= 0, -t, t); n = np.concatenate([v, z[:, None]], 1); return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def load(dirs, name, lod=0):
    p = next(Path(d) / f'model/{name}.lfm' for d in dirs if (Path(d) / f'model/{name}.lfm').exists()); r = lf.read_model(p); v = np.frombuffer(r['VTX_'], np.uint8).reshape(-1, 28); f = lambda a, b, t: np.ascontiguousarray(v[:, a:b]).view(t)
    m = dict(pos=f(0, 12, '<f4').copy(), nrm=octa(f(12, 16, '<u4')[:, 0], 16), uv=f(20, 24, '<f2').astype(np.float32), col=v[:, 24:28] / 255.); t = f(16, 20, '<u4')[:, 0]; m['tan'] = np.concatenate([octa(t & 0x3fffffff, 15), np.where(t >> 31, -1., 1.)[:, None]], 1); idx = np.frombuffer(r['IDX_'], '<u4'); parts = np.frombuffer(r['PART'], '<u4').reshape(-1, 3); lods = [struct.unpack_from('<2If', r['LODS'], i * 12) for i in range(len(r['LODS']) // 12)]; m['lods'] = lods; a, n, _ = lods[min(lod, len(lods) - 1)]
    pieces = json.loads(r['PIEC']) if 'PIEC' in r else []; m['points'] = {q['name']: q for q in json.loads(r.get('PNTS', b'[]'))}
    m['part'] = {}
    for q in pieces:
        s = q['lods'][min(lod, len(lods) - 1)] if 'lods' in q else (q['first'], q['count']); W = np.array(q['rest'] if 'rest' in q else [0] * 7, float).ravel(); R = quat(W[3:7]) if len(W) >= 7 else np.eye(3); u = [idx[parts[k][0]:parts[k][0] + parts[k][1]] for k in range(s[0], s[0] + s[1])]
        if not u: continue
        u = np.unique(np.concatenate(u)); m['pos'][u] = m['pos'][u] @ R.T + W[:3]; m['nrm'][u] = m['nrm'][u] @ R.T; m['tan'][u, :3] = m['tan'][u, :3] @ R.T; m['part'][q.get('name', '')] = (u, R, W[:3])
    m['idx'] = np.concatenate([idx[p[0]:p[0] + p[1]] for p in parts[a:a + n]]).reshape(-1, 3); m['mat'] = np.concatenate([np.full(p[1] // 3, p[2]) for p in parts[a:a + n]]); m['mats'] = json.loads(r['MATS']); return m
def render(dirs, name, w, h, near=0, aim='', turn=(100, 12), lod=0, fov=34, ss=2):
    m = load(dirs, name, lod); used = m['pos'][np.unique(m['idx'])]; lo, hi = used.min(0), used.max(0); c = (lo + hi) / 2
    if aim in m['points']: c = np.array((m['points'][aim].get('at') or m['points'][aim].get('p'))[:3], float)
    elif ',' in aim: c = np.array([float(x) for x in aim.split(',')])
    a, t = np.radians(turn); Ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); Rx = np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); R = Rx @ Ry; tanY = np.tan(np.radians(fov) / 2)
    if not near: q = (used - c) @ R.T; need = np.maximum(np.abs(q[:, 1]) / tanY, np.abs(q[:, 0]) / (tanY * w / h)) + q[:, 2]; near = float(need.max()) * 1.04
    V = np.concatenate([R, (-(R @ c) + [0, 0, -near])[:, None]], 1).astype('f4'); pics, idx = [], {}
    def pic(n):
        if not n: return -1
        if n not in idx:
            p = next((Path(d) / f'tex/{n}.lft' for d in dirs if (Path(d) / f'tex/{n}.lft').exists()), None)
            if p is None: print('missing picture', n); idx[n] = -1; return -1
            x, _ = seetex.read(p); x = np.dstack([x] * 3) if x.ndim == 2 else x; x = np.dstack([x, np.full(x.shape[:2], 255, 'u1')]) if x.shape[2] == 3 else x; idx[n] = len(pics); pics.append(np.ascontiguousarray(x))
        return idx[n]
    M = (Mat * len(m['mats']))()
    for i, q in enumerate(m['mats']): d = Mat(pic(q.get('color')), pic(q.get('normal')), pic(q.get('surf')), pic(q.get('detail')), (ctypes.c_float * 4)(*q.get('tint', (1, 1, 1, 1))), q.get('rough', 1), q.get('metal', 0), q.get('spec', .5), q.get('uvScale') or 1, q.get('bump') or 1, q.get('detailScale', 0), q.get('cut', .5), q.get('flags', 0), q.get('glowPower', 0)); M[i] = d
    W, H_ = w * ss, h * ss; out = np.zeros((H_, W, 3), 'f4'); out[:] = np.linspace(.30, .16, H_)[:, None, None]; F = lambda x: np.ascontiguousarray(x, 'f4').ctypes.data_as(ctypes.c_void_p); keep = [np.ascontiguousarray(m[k], 'f4') for k in ('pos', 'nrm', 'tan', 'uv', 'col')]; pp = (ctypes.c_void_p * max(1, len(pics)))(*[p.ctypes.data for p in pics]); sz = np.array([[p.shape[1], p.shape[0]] for p in pics] or [[0, 0]], '<i4'); ix = np.ascontiguousarray(m['idx'], '<u4'); tm = np.ascontiguousarray(m['mat'], '<i4')
    lib().look(*[k.ctypes.data_as(ctypes.c_void_p) for k in keep], ix.ctypes.data_as(ctypes.c_void_p), tm.ctypes.data_as(ctypes.c_void_p), len(ix), M, pp, sz.ctypes.data_as(ctypes.c_void_p), len(pics), V.ctypes.data_as(ctypes.c_void_p), ctypes.c_float(tanY), W, H_, out.ctypes.data_as(ctypes.c_void_p))
    x = out * .95; x = np.clip(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0, 1); x = x.reshape(h, ss, w, ss, 3).mean((1, 3)); x = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055); return Image.fromarray((x * 255 + .5).astype('u1')), m
if __name__ == '__main__':
    from PIL import ImageDraw
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; o = dict((x[2:].split('=', 1) + ['1'])[:2] for x in sys.argv[1:] if x.startswith('--')); dirs = [loose(d) for d in a[0].split(':')]; names = []
    for n in a[1].split(','): names += sorted({str(p.relative_to(Path(d) / 'model'))[:-4] for d in dirs for p in (Path(d) / 'model').rglob('*.lfm') if str(p.relative_to(Path(d) / 'model')).startswith(n)}) if n.endswith('/') else [n]
    W, H_ = map(int, o.get('size', '1400x900').split('x')); kw = dict(near=float(o.get('near', 0)), aim=o.get('aim', ''), turn=tuple(map(float, o.get('turn', '100,12').split(','))), lod=int(o.get('lod', 0)), fov=float(o.get('fov', 34)))
    if len(names) == 1: im, m = render(dirs, names[0], W, H_, **kw); im.save(a[2]); print(names[0], 'triangles', len(m['idx']), 'materials', len(m['mats']), 'points', *m['points'])
    else:
        cols = int(o.get('cols', np.ceil(np.sqrt(len(names) * 1.3)))); rows = -(-len(names) // cols); w, h = W // cols, H_ // rows; im = Image.new('RGB', (w * cols, h * rows)); dr = ImageDraw.Draw(im)
        for i, n in enumerate(names):
            try: im.paste(render(dirs, n, w, h, **kw, ss=2)[0], (i % cols * w, i // cols * h)); dr.text((i % cols * w + 6, i // cols * h + 4), n, fill=(255, 230, 120))
            except Exception as e: dr.text((i % cols * w + 6, i // cols * h + 4), f'{n}: {e!r}'[:80], fill=(255, 80, 60)); print(n, repr(e))
        im.save(a[2]); print(len(names), 'models')
