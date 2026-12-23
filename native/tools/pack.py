#!/usr/bin/env python3
"""Puts a folder into one pack file (src/core/pack.h):  python3 tools/pack.py OUT.pack FOLDER [FOLDER...] [--lz4]
   The name of a file is its path inside the folder. Pictures and sound are packed already, so only what gets a fifth smaller is stored compressed."""
import sys, os, struct
def h(s):
    x = 0xcbf29ce484222325
    for b in s.encode(): x = ((x ^ b) * 0x100000001b3) & 0xffffffffffffffff
    return x
args = [a for a in sys.argv[1:] if not a.startswith('--')]; out, dirs = args[0], args[1:]; lz = None
if '--lz4' in sys.argv:                                                      # our own maker of LZ4 blocks (tools/meshc.cpp), so no module is needed
    import ctypes; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from cooklib import L; lz4_ = L().lz4_pack; lz4_.restype = ctypes.c_int64
    def lz(b): o = ctypes.create_string_buffer(len(b)); n = lz4_(o, ctypes.c_size_t(len(b)), b, ctypes.c_size_t(len(b)), 24); return o.raw[:n] if n > 0 else b
files = {}
for d in dirs:
    for r, _, fs in os.walk(d):
        for f in fs:
            p = os.path.join(r, f); n = os.path.relpath(p, d).replace(os.sep, '/')
            if not n.startswith('stamps/'): files[n] = p
names = sorted(files); hashes = {}
for n in names:
    assert h(n) not in hashes, (n, hashes[h(n)]); hashes[h(n)] = n
text = b''.join(n.encode() + b'\0' for n in names); at = 32 + 32 * len(names); namesAt = at; at += len(text); rows = []; pos = 0; seen = {}; tmp = out + '.new'; os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
with open(tmp, 'wb') as o:
    o.write(b'\0' * at)
    for n in names:
        b = open(files[n], 'rb').read(); s, how = b, 0; k = (len(b), hash(b))
        if len(b) > 256 and k in seen and open(files[seen[k][0]], 'rb').read() == b: rows.append(struct.pack('<QQIIII', h(n), seen[k][1], len(b), seen[k][2], pos, seen[k][3])); pos += len(n.encode()) + 1; continue       # the same thing under two names lies there once
        if lz and len(b) > 4096 and n.endswith('.lfm'):
            c = lz(b)
            if len(c) < len(b) * .8: s, how = c, 1
        o.write(b'\0' * (-at % 256 if len(b) > 65536 else -at % 16)); at = o.tell(); seen[k] = (n, at, len(s), how); rows.append(struct.pack('<QQIIII', h(n), at, len(b), len(s), pos, how)); pos += len(n.encode()) + 1; o.write(s); at += len(s)
    o.seek(0); o.write(struct.pack('<4sIIIQ', b'LFP1', 1, len(names), len(text), namesAt)); o.seek(32); o.write(b''.join(rows)); o.write(text)
os.replace(tmp, out); print(f'pack: {len(names)} files, {at / 1048576:.1f} MB -> {out}')
