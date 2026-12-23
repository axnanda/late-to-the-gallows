#!/usr/bin/env python3
"""Look at a cooked picture:  python3 tools/seetex.py FILE.lft OUT.png [mip]      (or from Python: read(path, mip) -> numpy)"""
import struct, sys
import numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); import lf
from PIL import Image
def read(path, mip=0, layer=0):
    d = open(path, 'rb').read(); _, f, w, h, depth, mips, flags, size = struct.unpack_from('<4s7I', d, 0); name = list(lf.FMT)[f]; at = 32; block = {'BC4': 8, 'BC1': 8, 'BC1s': 8}.get(name, 16); raw = name.startswith('RGBA8'); sz = lambda m: max(1, w >> m) * max(1, h >> m) * 4 if raw else ((max(1, w >> m) + 3) // 4) * ((max(1, h >> m) + 3) // 4) * block
    at += layer * sum(sz(m) for m in range(mips)) + sum(sz(m) for m in range(mip)); W, H = max(1, w >> mip), max(1, h >> mip); b = d[at:at + sz(mip)]
    if raw: return np.frombuffer(b, np.uint8).reshape(H, W, 4), name
    n = {'BC7': 7, 'BC7s': 7, 'BC5': 5, 'BC4': 4, 'BC6H': 6, 'BC1': 1, 'BC1s': 1, 'BC3': 3, 'BC3s': 3}[name]; mode = {4: 'L', 5: 'RGB', 6: 'RGB'}.get(n, 'RGBA'); a = (n, 'BC6H') if n == 6 else (n,); im = Image.frombytes(mode, (W, H), b, 'bcn', a); return np.asarray(im), name
if __name__ == '__main__':
    a, name = read(sys.argv[1], int(sys.argv[3]) if len(sys.argv) > 3 else 0); print(name, a.shape); Image.fromarray(a[..., :3] if a.ndim == 3 else a).save(sys.argv[2])
