#!/usr/bin/env python3
"""python3 tools/guns/forge/make.py NAME OUT.glb [--size=2048]   one thing out of the smithy; the things stand in arms.py and tools.py"""
import io, json, struct, sys, time, numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); from forge import Forge; import paint, arms
def write(f, uv, pics, path, mpu, more=()):
    j = dict(asset=dict(version='2.0', generator='the smithy'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987)], accessors=[], bufferViews=[], buffers=[{}], extensionsUsed=['EXT_texture_webp']); out = bytearray()
    def view(b, **k): out.extend(b'\0' * (-len(out) % 4)); j['bufferViews'].append(dict(buffer=0, byteOffset=len(out), byteLength=len(b), **k)); out.extend(b); return len(j['bufferViews']) - 1
    def acc(a, typ, comp, **k): j['accessors'].append(dict(bufferView=view(a.tobytes()), componentType=comp, count=len(a), type=typ, **k)); return len(j['accessors']) - 1
    for im, q in zip(pics, (93, 92, 90)): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=4); j['images'].append(dict(mimeType='image/webp', bufferView=view(b.getvalue()))); j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(j['images']) - 1))))
    j['materials'].append(dict(name=f.name, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=2), metallicFactor=1, roughnessFactor=1), normalTexture=dict(index=1), occlusionTexture=dict(index=2), extras=dict(mpu=mpu)))
    k = 0; by = {}
    for c in f.charts: by.setdefault(c['piece'], []).append((c, k)); k += len(c['P'])
    num = {}
    def mesh(name, prims): j['meshes'].append(dict(name=name, primitives=prims)); return len(j['meshes']) - 1
    def prim(P, N, UV, F, mat): P = P.astype('<f4'); return dict(attributes=dict(POSITION=acc(P, 'VEC3', 5126, min=P.min(0).tolist(), max=P.max(0).tolist()), NORMAL=acc(N.astype('<f4'), 'VEC3', 5126), TEXCOORD_0=acc(UV.astype('<f4'), 'VEC2', 5126)), indices=acc(F.astype('<u4').ravel(), 'SCALAR', 5125), material=mat)
    for name in f.pieces:
        if name not in by: continue
        P = np.concatenate([c['P'] for c, _ in by[name]]) - f.pieces[name]; N = np.concatenate([c['N'] for c, _ in by[name]]); U = np.concatenate([uv[a:a + len(c['P'])] for c, a in by[name]]); F = []; b = 0
        for c, _ in by[name]: F.append(c['F'] + b); b += len(c['P'])
        num[name] = len(j['nodes']); j['nodes'].append(dict(name=name, mesh=mesh(name, [prim(P, N, U, np.concatenate(F), 0)]), translation=f.pieces[name].tolist()))
    for name, P, N, F, mat, piece in f.extra:                                                         # glass and lamps, with a name the cook knows (x_lens, x_dot)
        j['materials'].append(dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[*mat, 1]))); num[name] = len(j['nodes']); j['nodes'].append(dict(name=name, mesh=mesh(name, [prim(P - f.pieces[piece], N, P[:, :2] * 10, F, len(j['materials']) - 1)]))); j['nodes'][num[piece]].setdefault('children', []).append(num[name])
    kids = {c for q in j['nodes'] for c in q.get('children', [])}
    for name, up in f.up.items():
        if up and name in num: a, b = num[up], num[name]; j['nodes'][a].setdefault('children', []).append(b); kids.add(b); j['nodes'][b]['translation'] = (f.pieces[name] - f.pieces[up]).tolist()
    for name, (at, look, piece) in f.points.items(): q = dict(name=name, translation=(at - f.pieces[piece] * (piece != 'body')).tolist()); (q.update(rotation=list(look)) if look is not None else 0); j['nodes'].append(q); i = len(j['nodes']) - 1; (j['nodes'][num[piece]].setdefault('children', []).append(i), kids.add(i)) if piece != 'body' else None
    j['scenes'][0]['nodes'] = [i for i in range(len(j['nodes'])) if i not in kids]; out.extend(b'\0' * (-len(out) % 4)); j['buffers'][0]['byteLength'] = len(out); h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(out)) + struct.pack('<I4s', len(h), b'JSON') + h + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)); print(path, len(out) >> 10, 'KB')
if __name__ == '__main__':
    o = dict((a[2:].split('=', 1) + ['1'])[:2] for a in sys.argv[1:] if a.startswith('--')); a = [x for x in sys.argv[1:] if not x.startswith('--')]; size = int(o.get('size', 2048)); t = time.time(); f = getattr(arms, a[0])(); print(a[0], f'{time.time() - t:.0f} s'); uv, c, n, s, sc = paint.paint(f, size, sum(map(ord, a[0]))); write(f, uv, (c, n, s), a[1], size / sc); print(f'{time.time() - t:.0f} s')
