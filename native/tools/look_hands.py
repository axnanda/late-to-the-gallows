#!/usr/bin/env python3
"""Pictures of the player's hands on his guns, without the game:  python3 tools/look_hands.py PACKS SHEETS OUT.jpg [--size=640x360] [--cols=3] [--fov=] [--cam=side|top|front|X:Y:Z:YAW:PITCH:DEG in the frame of the first thing (a car)] [--only=steer,shifter: of the first thing only these parts]
PACKS = guns.pack:people.pack; SHEETS = files that lf_tests "hands: sheets" wrote (tests/hands.cpp), in the order of the picture."""
import ctypes, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
H = Path(__file__).resolve().parent; sys.path.insert(0, str(H)); import lf, look, seetex
CACHE_ = {}
def model(dirs, n):
    if n not in CACHE_:
        m = look.load(dirs, n); p = next(Path(d) / f'model/{n}.lfm' for d in dirs if (Path(d) / f'model/{n}.lfm').exists()); r = lf.read_model(p); m['skn'] = np.frombuffer(r['SKN_'], 'u1').reshape(-1, 8) if 'SKN_' in r else None; CACHE_[n] = m
    return CACHE_[n]
class Pics:
    def __init__(s, dirs): s.dirs, s.at, s.all = dirs, {}, []
    def __call__(s, n):
        if not n: return -1
        if n not in s.at:
            p = next((Path(d) / f'tex/{n}.lft' for d in s.dirs if (Path(d) / f'tex/{n}.lft').exists()), None)
            if p is None: s.at[n] = -1; return -1
            x, _ = seetex.read(p); x = np.dstack([x] * 3) if x.ndim == 2 else x; x = np.dstack([x, np.full(x.shape[:2], 255, 'u1')]) if x.shape[2] == 3 else x; s.at[n] = len(s.all); s.all.append(np.ascontiguousarray(x))
        return s.at[n]
def picture(dirs, sheet, w, h, pics, cam='', fov=0, ss=2, only=None):
    P, N, T, U, C, X, M, mats = [], [], [], [], [], [], [], []; at = 0; view = None; root = None
    lines = [l.split() for l in open(sheet)]; base = None; moved = {q[1]: np.array(q[2:], float) for q in lines if q and q[0] == 'part'}; first = True
    for q in lines:
        if q[0] == 'part': continue
        if q[0] == 'camera': f = float(q[1]); v = np.array(q[2:9], float); R = look.quat(v[3:7]); view = (R, v[:3], f); continue
        if q[0] == 'root': v = np.array(q[1:8], float); root = (look.quat(v[3:7]), v[:3]); continue
        try: m = model(dirs, q[1])
        except StopIteration: print('no model', q[1]); continue
        v = np.array(q[2:], float); idx, mat = m['idx'], m['mat']
        if q[0] == 'thing' and base is None:
            base = v
            if only: ok = np.zeros(len(m['pos']), bool); [ok.__setitem__(m['part'][o_][0], True) for o_ in only if o_ in m['part']]; u = ok[idx].all(1); mat = mat[u]; idx = idx[u]
        if q[0] == 'thing' and first and moved:   # the gun's moving parts where the hands have them: off its rest place, in the part's own frame
            first = False; m = dict(m, pos=m['pos'].copy(), nrm=m['nrm'].copy(), tan=m['tan'].copy())
            for n_, o in moved.items():
                if n_ in m['part']: u, r0, t0 = m['part'][n_]; D = r0 @ look.quat(o[3:7]) @ r0.T; m['pos'][u] = (m['pos'][u] - t0) @ D.T + r0 @ o[:3] + t0; m['nrm'][u] = m['nrm'][u] @ D.T; m['tan'][u, :3] = m['tan'][u, :3] @ D.T
        if q[0] == 'thing': R = look.quat(v[3:7]); p = m['pos'] @ R.T + v[:3]; n = m['nrm'] @ R.T; t = m['tan'][:, :3] @ R.T
        else:
            B = v.reshape(-1, 3, 4); k = m['skn']; W = (B[k[:, :4]] * (k[:, 4:, None, None] / 255.)).sum(1); p = np.einsum('nij,nj->ni', W[:, :, :3], m['pos']) + W[:, :, 3]; n = np.einsum('nij,nj->ni', W[:, :, :3], m['nrm']); t = np.einsum('nij,nj->ni', W[:, :, :3], m['tan'][:, :3]); R, o = root; p = p @ R.T + o; n = n @ R.T; t = t @ R.T; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        P.append(p); N.append(n); T.append(np.concatenate([t, m['tan'][:, 3:]], 1)); U.append(m['uv']); C.append(m['col']); X.append(idx.astype(np.int64) + at); M.append(mat + len(mats)); at += len(p); mats += m['mats']
    R, eye, f = view
    if (cam or '').startswith('man'):                                                    # the whole man, from outside: man (half from the front), manleft, manright
        r_, o_ = root; a_ = np.radians({'man': 200, 'manleft': -90, 'manright': 90}[cam]); c = o_ + np.array([0, 1.30, 0]); Y = np.array([[np.cos(a_), 0, np.sin(a_)], [0, 1, 0], [-np.sin(a_), 0, np.cos(a_)]]); R = r_ @ Y; eye = c + R @ np.array([0, 0, 2.3]); f = np.radians(30)
    elif cam and ':' in cam:
        c = [float(x) for x in cam.split(':')]; y, p = np.radians(c[3:5]); Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]]); X_ = np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]]); R0 = look.quat(base[3:7]); R = R0 @ Y @ X_; eye = base[:3] + R0 @ np.array(c[:3]); f = np.radians(c[5])
    elif cam:
        c = eye + R @ np.array([0, -.12, -.35]); a = {'side': (90, 5), 'left': (-90, 5), 'top': (0, 80), 'front': (180, 5), 'half': (50, 20)}[cam]; y, p = np.radians(a); Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]]); X_ = np.array([[1, 0, 0], [0, np.cos(-p), -np.sin(-p)], [0, np.sin(-p), np.cos(-p)]]); R = R @ Y @ X_; eye = c + R @ np.array([0, 0, 1.1]); f = np.radians(40)
    if fov: f = np.radians(fov)
    V = np.ascontiguousarray(np.concatenate([R.T, (-(R.T @ eye))[:, None]], 1), 'f4'); K = (look.Mat * len(mats))()
    for i, q in enumerate(mats): K[i] = look.Mat(pics(q.get('color')), pics(q.get('normal')), pics(q.get('surf')), pics(q.get('detail')), (ctypes.c_float * 4)(*q.get('tint', (1, 1, 1, 1))), q.get('rough', 1), q.get('metal', 0), q.get('spec', .5), q.get('uvScale') or 1, q.get('bump') or 1, q.get('detailScale', 0), q.get('cut', .5), q.get('flags', 0), q.get('glowPower', 0))
    W_, H_ = w * ss, h * ss; out = np.zeros((H_, W_, 3), 'f4'); out[:] = np.linspace(.30, .16, H_)[:, None, None]; F = lambda x: x.ctypes.data_as(ctypes.c_void_p); keep = [np.ascontiguousarray(np.concatenate(k), 'f4') for k in (P, N, T, U, C)]; A = pics.all; pp = (ctypes.c_void_p * max(1, len(A)))(*[p.ctypes.data for p in A]); sz = np.array([[p.shape[1], p.shape[0]] for p in A] or [[0, 0]], '<i4'); ix = np.ascontiguousarray(np.concatenate(X), '<u4'); tm = np.ascontiguousarray(np.concatenate(M), '<i4')
    look.lib().look(*[F(k) for k in keep], F(ix), F(tm), len(ix), K, pp, F(sz), len(A), F(V), ctypes.c_float(np.tan(f / 2)), W_, H_, F(out)); x = np.clip(out, 0, 1); x = x.reshape(h, ss, w, ss, 3).mean((1, 3)); x = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055); return Image.fromarray((x * 255 + .5).astype('u1'))
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; o = dict((x[2:].split('=', 1) + ['1'])[:2] for x in sys.argv[1:] if x.startswith('--')); dirs = [look.loose(d) for d in a[0].split(':')]; w, h = map(int, o.get('size', '640x360').split('x')); sheets, out = a[1:-1], a[-1]; cams = o.get('cam', '').split(',') if 'cam' in o else ['']; n = len(sheets) * len(cams); cols = int(o.get('cols', min(3, n))); im = Image.new('RGB', (w * cols, h * -(-n // cols))); pics = Pics(dirs); i = 0
    for s in sheets:
        for c in cams: x = picture(dirs, s, w, h, pics, c if c != 'eye' else '', float(o.get('fov', 0)), only=o['only'].split(',') if 'only' in o else None); d = ImageDraw.Draw(x); d.text((5, 4), Path(s).stem + ' ' + c, fill=(255, 230, 120)); d.line([(w // 2 - 6, h // 2), (w // 2 + 6, h // 2)], fill=(255, 80, 60)); im.paste(x, (i % cols * w, i // cols * h)); i += 1
    im.save(out, quality=90)
