"""Puts single people into data/people/people.xz in place of the old ones, everything else stays:  python3 tools/export/people_add.py WORK/out data/people     (WORK from: WHAT=cast ONLY=tully,beck node tools/export/people.mjs OLD WORK)"""
import sys, json, lzma, hashlib, numpy as np
from pathlib import Path
I, O = Path(sys.argv[1]), Path(sys.argv[2]); DT = {'Float32Array': '<f4', 'Int8Array': 'i1', 'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Uint32Array': '<u4'}
b = lzma.decompress((O / 'people.xz').read_bytes()); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); old = memoryview(b)[4 + n:]; blob = []; at = {}; end = 0
def put(a):
    global end; b = a.tobytes(); h = hashlib.sha1(b).hexdigest() + a.dtype.str
    if h not in at: at[h] = [end, a.size, a.dtype.str]; blob.append(b); end += len(b)
    return at[h]
new = {}
for f in sorted(I.glob('*.json')):
    if f.stem in ('rig', 'index'): continue
    j = json.load(open(f)); raw = f.with_suffix('.bin').read_bytes(); A = {k: np.frombuffer(raw, DT[t], c, o) for k, (o, c, t) in j.pop('arrays').items()}; n = len(A['pos']) // 3; A['pos'] = np.round(A['pos'].reshape(-1, 3).T * 16000).astype('<i2')
    for k in ('nor', 'si', 'sw', 'part'): A[k] = A[k].reshape(n, 4).T.copy()
    A['nor'] = A['nor'][:3].copy(); A['uv'] = A['uv'].reshape(n, 2).T.copy()
    for k in list(A):
        if k.startswith('lod'): q = A[k].astype(np.int64); A[k] = np.diff(q, prepend=0).astype('<i4') if q.max() > 65535 else np.diff(q, prepend=0).astype('<i2')
    j.pop('style', None); new[f.stem] = (j, A)
for k in sorted(set(H['things']) | set(new)):
    if k in new: j, A = new[k]
    else: j = H['things'][k]; A = {q: np.frombuffer(old, t, c, o) for q, (o, c, t) in j['arrays'].items()}
    j['arrays'] = {q: put(a) for q, a in A.items()}; H['things'][k] = j
head = json.dumps(H, separators=(',', ':')).encode(); x = lzma.compress(len(head).to_bytes(4, 'little') + head + b''.join(blob), format=lzma.FORMAT_XZ, filters=[{'id': lzma.FILTER_LZMA2, 'preset': 6, 'dict_size': 1 << 26}]); (O / 'people.xz').write_bytes(x); print(len(new), 'new,', len(x) / 1e6, 'MB')
