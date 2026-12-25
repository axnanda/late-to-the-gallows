"""Files of the native game, written with numpy. Used by tools/cook.py and by the exporters.
MODEL  <name>.lfm  (little endian, read by src/render/res.cpp)
  head   '4s I' "LFM1", number of blocks; then per block '4s I' tag and size (padded to 16); then the blocks in that order
  BALL   10 floats: box lo, hi, middle and radius of the ball, everything at rest in model space (optional: without it the game reads all points at the start)
  VTX_   n x 28 bytes: 3f place | 2h normal, octahedral | u32 tangent 15+15 octahedral + side bit | 2 half floats uv | 4 bytes colour (r baked occlusion, g wear, b sway, a free)
  SKN_   n x 8 bytes: 4 bone numbers, 4 weights (sum 255); only with bones
  IDX_   u32 per corner, counter-clockwise from outside
  LODS   per level '2I f': first part, parts, error in metres (0 for the finest)
  PART   per part '3I': first index, indices, material (number in MATS)
  MATS / BONE / PNTS / CLIP / PIEC   json (utf-8); CLIP keys lie in KEYS as 7f per frame and bone (place, quaternion xyzw), parent space
    MATS [{name,color,normal,surf,glow,detail: texture names or "", tint:[r,g,b,a], rough,metal,spec,flags,detailScale,bump,glowPower,uvScale,cut,wrap}]
    BONE [{name,parent,rest:[7],toBone:[12] three rows}]  PNTS [{name,bone,at:[7]}]  PIEC [{name,parent,rest:[7],box:[6],first,count}]  CLIP [{name,seconds,fps,loop,frames,at (first float in KEYS)}]
TEXTURE <name>.lft : '4s 7I' "LFT1", format (number in gpu::Fmt), w, h, d, mips, flags (1 cube, 2 volume, 4 layers in d), bytes; then all mips of layer 0, all mips of layer 1 ...; rows packed tightly
"""
import json, os, struct, numpy as np
FMT = {k: i for i, k in enumerate('None R8 RG8 RGBA8 RGBA8s BGRA8 RGB10A2 R11G11B10 RGB9E5 R16f RG16f RGBA16f R16 RG16 RG16s RGBA16 R32f RG32f RGBA32f R32u RG32u RGBA32u R8u R16u BC1 BC1s BC3 BC3s BC4 BC5 BC6H BC7 BC7s D16 D32 D24S8'.split())}
def oct_encode(n):
    n = np.asarray(n, np.float64); n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-12); xy = n[:, :2].copy(); neg = n[:, 2] < 0; s = np.where(xy >= 0, 1.0, -1.0); w = (1 - np.abs(xy[:, ::-1])) * s; xy[neg] = w[neg]; return xy
def vertices(pos, nrm, uv=None, tan=None, col=None):
    """pos n3, nrm n3, uv n2, tan n4 (w = side), col n4 0..1 -> bytes for VTX_"""
    n = len(pos); v = np.zeros(n, np.dtype([('p', '<f4', 3), ('n', '<i2', 2), ('t', '<u4'), ('uv', '<f2', 2), ('c', 'u1', 4)])); assert v.itemsize == 28
    v['p'] = pos; v['n'] = np.round(oct_encode(nrm) * 32767); t = np.asarray(tan if tan is not None else default_tangents(np.asarray(nrm, np.float64)), np.float64); e = np.round((oct_encode(t[:, :3]) * .5 + .5) * 32767).astype(np.uint32); v['t'] = e[:, 0] | e[:, 1] << 15 | (t[:, 3] < 0).astype(np.uint32) << 31
    if uv is not None: v['uv'] = uv
    v['c'] = 255 if col is None else np.clip(np.round(np.asarray(col) * 255), 0, 255); return v.tobytes()
def default_tangents(n):
    a = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]); t = np.cross(a, n); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); return np.concatenate([t, np.ones((len(n), 1))], 1)
def tangents(pos, nrm, uv, idx):
    pos, nrm, uv = (np.asarray(x, np.float64) for x in (pos, nrm, uv)); f = np.asarray(idx).reshape(-1, 3); a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]; ua, ub, uc = uv[f[:, 0]], uv[f[:, 1]], uv[f[:, 2]]; e1, e2, d1, d2 = b - a, c - a, ub - ua, uc - ua; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-12, 0, 1 / np.where(r == 0, 1, r))[:, None]
    T, B = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * r, (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) * r; t, bt = np.zeros_like(pos), np.zeros_like(pos)
    for k in range(3): np.add.at(t, f[:, k], T); np.add.at(bt, f[:, k], B)
    t -= nrm * (t * nrm).sum(1, keepdims=True); l = np.linalg.norm(t, axis=1, keepdims=True); t = np.where(l > 1e-9, t / np.maximum(l, 1e-9), default_tangents(nrm)[:, :3]); return np.concatenate([t, np.where((np.cross(nrm, t) * bt).sum(1, keepdims=True) < 0, -1.0, 1.0)], 1)
def bounds(vtx, idx, parts, pieces):
    p = np.frombuffer(vtx, np.dtype([('p', '<f4', 3), ('r', 'u1', 16)]))['p'].astype(np.float64)
    if len(pieces):
        out = []; ix = np.asarray(idx).reshape(-1)
        for q in pieces:
            r = q.get('rest') or [0, 0, 0, 0, 0, 0, 1]; ls = q.get('lods') or [[q.get('first', 0), q.get('count', 0)]]
            for a, n in ls:
                for f, c, _ in parts[a:a + n]:
                    v = p[np.unique(ix[f:f + c])]; u = np.array(r[3:6], np.float64); t = 2 * np.cross(np.broadcast_to(u, v.shape), v); out.append(v + t * r[6] + np.cross(np.broadcast_to(u, v.shape), t) + np.array(r[:3], np.float64))
        if out: p = np.concatenate(out)
    lo, hi = p.min(0), p.max(0); m = (lo + hi) / 2; return struct.pack('<10f', *lo, *hi, *m, float(np.sqrt(((p - m) ** 2).sum(1).max())))
def write_model(path, vtx, idx, parts, mats, lods=None, skin=None, bones=(), points=(), pieces=(), clips=(), keys=None):
    """vtx: bytes of vertices(); idx: numbers; parts [(first,count,mat)]; lods [(firstPart,parts,error)]; skin: (n4 bones, n4 weights 0..1); keys: float array"""
    blocks = [('VTX_', vtx), ('IDX_', np.asarray(idx, '<u4').tobytes()), ('PART', b''.join(struct.pack('<3I', *p) for p in parts)), ('LODS', b''.join(struct.pack('<2If', *l) for l in (lods or [(0, len(parts), 0.0)]))), ('MATS', json.dumps(list(mats)).encode())]
    if skin is not None:
        b, w = skin; w = np.asarray(w, np.float64); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9); q = np.floor(w * 255).astype(int); q[np.arange(len(q)), w.argmax(1)] += 255 - q.sum(1); blocks.append(('SKN_', np.concatenate([np.asarray(b, 'u1'), q.astype('u1')], 1).tobytes()))
    for t, x in (('BONE', bones), ('PNTS', points), ('PIEC', pieces), ('CLIP', clips)):
        if len(x): blocks.append((t, json.dumps(list(x)).encode()))
    blocks.append(('BALL', bounds(vtx, idx, parts, pieces)))
    if keys is not None: blocks.append(('KEYS', np.asarray(keys, '<f4').tobytes()))
    pad = lambda b: b + b'\0' * (-len(b) % 16)
    if os.path.exists(path): os.remove(path)                           # it may be linked into the folder of another cook
    with open(path, 'wb') as f:
        f.write(pad(struct.pack('<4sI', b'LFM1', len(blocks)) + b''.join(struct.pack('<4sI', t.encode(), len(b)) for t, b in blocks)))
        for _, b in blocks: f.write(pad(b))
def read_model(path):
    d = open(path, 'rb').read(); n = struct.unpack_from('<I', d, 4)[0]; at = (8 + 8 * n + 15) & ~15; r = {}
    for i in range(n): t, s = struct.unpack_from('<4sI', d, 8 + 8 * i); r[t.decode()] = d[at:at + s]; at += (s + 15) & ~15
    return r
def write_texture(path, fmt, w, h, data, d=1, mips=1, flags=0):
    with open(path, 'wb') as f: f.write(struct.pack('<4s7I', b'LFT1', FMT[fmt], w, h, d, mips, flags, len(data))); f.write(data)
def mip_chain(img, srgb=False, keep_alpha=None):
    """img h,w,c floats 0..1, sizes a power of two; -> list. srgb: averaged as light. keep_alpha: cut value whose covered share stays the same (leaves)"""
    a = np.asarray(img, np.float32); out = [a]; lin = a.copy()
    if srgb: lin[..., :3] = np.where(a[..., :3] <= .04045, a[..., :3] / 12.92, ((a[..., :3] + .055) / 1.055) ** 2.4)
    share = (a[..., 3] > keep_alpha).mean() if keep_alpha is not None else 0
    while max(lin.shape[:2]) > 1:
        h, w = lin.shape[:2]; h2, w2 = max(1, h // 2), max(1, w // 2); lin = lin[:h2 * 2 if h > 1 else 1, :w2 * 2 if w > 1 else 1]; lin = lin.reshape(h2, 2 if h > 1 else 1, w2, 2 if w > 1 else 1, -1).mean((1, 3)); o = lin.copy()
        if srgb: o[..., :3] = np.where(lin[..., :3] <= .0031308, lin[..., :3] * 12.92, 1.055 * np.maximum(lin[..., :3], 0) ** (1 / 2.4) - .055)
        if keep_alpha is not None and share > 0:
            q = np.quantile(o[..., 3], 1 - share); o[..., 3] = np.clip(o[..., 3] * (keep_alpha / max(q, 1e-3)), 0, 1)
        out.append(o)
    return out
