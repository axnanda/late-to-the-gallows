"""merge.py base.bin new.bin out.bin   shapes of new.bin replace or join those of base.bin (both made by shapes.py)"""
import sys, json, numpy as np
def load(p): b = open(p, 'rb').read(); n = int(np.frombuffer(b, '<u4', 1)[0]); return json.loads(b[4:4 + n]), b[4 + n:]
A, B = load(sys.argv[1]), load(sys.argv[2]); out, blob, pos = {}, [], 0
for name in list(A[0]) + [k for k in B[0] if k not in A[0]]:
    J, D = B if name in B[0] else A; e = dict(J[name]); L = []
    for l in e['lod']: size = l['v'] * 20 + l['i'] * 2; size += -size % 4; L.append({**l, 'at': pos}); blob.append(D[l['at']:l['at'] + size].ljust(size, b'\0')); pos += size
    e['lod'] = L; out[name] = e
h = json.dumps(out, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(sys.argv[3], 'wb').write(np.uint32(len(h)).tobytes() + h + b''.join(blob)); print(len(out), 'shapes', pos + len(h))
