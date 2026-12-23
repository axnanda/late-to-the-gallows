"""Makes what tools/export/people.mjs wrote small:  python3 tools/export/people_pack.py WORK/out data/people     -> people.xz (all shapes; what several share is kept once) and the painted faces as webp"""
import sys, json, lzma, hashlib, re, os, numpy as np
from pathlib import Path
from PIL import Image
I, O = Path(sys.argv[1]), Path(sys.argv[2]); O.mkdir(parents=True, exist_ok=True); DT = {'Float32Array': '<f4', 'Int8Array': 'i1', 'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Uint32Array': '<u4'}
blob = []; at = {}; end = 0
def put(a):
    global end; b = a.tobytes(); h = hashlib.sha1(b).hexdigest() + a.dtype.str
    if h not in at: at[h] = [end, a.size, a.dtype.str]; blob.append(b); end += len(b)
    return at[h]
H = {'rig': json.load(open(I / 'rig.json')), 'things': {}}
for f in sorted(I.glob('*.json')):
    if f.stem in ('rig', 'index'): continue
    j = json.load(open(f)); raw = open(f.with_suffix('.bin'), 'rb').read(); A = {k: np.frombuffer(raw, DT[t], c, o) for k, (o, c, t) in j.pop('arrays').items()}; n = len(A['pos']) // 3
    A['pos'] = np.round(A['pos'].reshape(-1, 3).T * 16000).astype('<i2')                       # x's, then y's, then z's: packs better
    for k in ('nor', 'si', 'sw', 'part'): A[k] = A[k].reshape(n, 4).T.copy()
    A['nor'] = A['nor'][:3].copy(); A['uv'] = A['uv'].reshape(n, 2).T.copy()
    for k in list(A):
        if k.startswith('lod'):
            q = A[k].astype(np.int64); A[k] = np.diff(q, prepend=0).astype('<i4') if q.max() > 65535 else np.diff(q, prepend=0).astype('<i2')
    j['arrays'] = {k: put(a) for k, a in A.items()}; j.pop('style', None); H['things'][f.stem] = j
head = json.dumps(H, separators=(',', ':')).encode(); data = len(head).to_bytes(4, 'little') + head + b''.join(blob); x = lzma.compress(data, format=lzma.FORMAT_XZ, filters=[{'id': lzma.FILTER_LZMA2, 'preset': 6, 'dict_size': 1 << 26}]); (O / 'people.xz').write_bytes(x); print('shapes', len(data) / 1e6, '->', len(x) / 1e6, 'MB')
s = 0
for f in I.glob('*.rgba'):
    m = re.match(r'(.*)_(\d+)x(\d+)$', f.stem); w, h = int(m[2]), int(m[3]); a = np.fromfile(f, 'u1').reshape(h, w, 4); hair = '.hair' in m[1]; im = Image.fromarray(a if not m[1].endswith('_n') else a[..., :3])
    if m[1].endswith('_n') and hair: continue                                                  # flat
    p = O / (m[1] + '.webp'); im.save(p, 'WEBP', quality=88 if m[1].endswith('_n') else 90, alpha_quality=80, method=4, exact=True); s += p.stat().st_size
for p in sorted(O.glob('*.webp')):                                                                  # who is there twice needs his pictures once
    q = O / p.name.replace('you.', '').replace('orrin2', 'orrin')
    if q != p and q.exists() and q.read_bytes() == p.read_bytes(): s -= p.stat().st_size; p.unlink()
print('pictures', s / 1e6, 'MB')
