#!/usr/bin/env python3
"""slim.py IN.glb OUT.glb : takes out of the yard's model file what nobody draws any more (the road pole is matter now, the fence panel is only measured for its mesh)."""
import sys, json, struct
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
name = {i: m['name'] for i, m in enumerate(j['materials'])}
for x in j['nodes']:
    if x.get('name') == 'fpanel': m = j['meshes'][x['mesh']]; m['primitives'] = [p for p in m['primitives'] if name[p['material']] == 'wire']
drop = {i for i, x in enumerate(j['nodes']) if x.get('name') == 'pole'}
def keep(key, used, refs):      # keeps the entries in use and renumbers those that point at them
    m = {o: k for k, o in enumerate(sorted(used))}; j[key] = [j[key][o] for o in sorted(used)]
    for d, k in refs: d[k] = m[d[k]]
for s in j['scenes']: s['nodes'] = [i for i in s['nodes'] if i not in drop]
keep('nodes', {i for i in range(len(j['nodes'])) if i not in drop}, []); m = {o: k for k, o in enumerate(i for i in range(len(j['nodes']) + len(drop)) if i not in drop)}
for s in j['scenes']: s['nodes'] = [m[i] for i in s['nodes']]
keep('meshes', {x['mesh'] for x in j['nodes']}, [(x, 'mesh') for x in j['nodes']]); P = [p for q in j['meshes'] for p in q['primitives']]
keep('materials', {p['material'] for p in P}, [(p, 'material') for p in P]); T = []
def walk(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k.endswith('Texture') and isinstance(v, dict) and 'index' in v: T.append((v, 'index'))
            walk(v)
    elif isinstance(o, list): [walk(v) for v in o]
walk(j['materials']); keep('textures', {d[k] for d, k in T}, T); S = [((t['extensions']['EXT_texture_webp'] if 'EXT_texture_webp' in t.get('extensions', {}) else t), 'source') for t in j['textures']]
keep('images', {d[k] for d, k in S}, S); A = [(d, k) for p in P for d in (p['attributes'],) for k in d] + [(p, 'indices') for p in P]; keep('accessors', {d[k] for d, k in A}, A)
V = [(a, 'bufferView') for a in j['accessors'] if 'bufferView' in a] + [(i, 'bufferView') for i in j['images']]; keep('bufferViews', {d[k] for d, k in V}, V); out = b''
for v in j['bufferViews']:
    q = v.get('extensions', {}).get('EXT_meshopt_compression', v); d = B[q.get('byteOffset', 0):q.get('byteOffset', 0) + q['byteLength']]; out += b'\0' * (-len(out) % 4); q['byteOffset'] = len(out); out += d
out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(sys.argv[2], 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(h) + len(out)) + struct.pack('<I', len(h)) + b'JSON' + h + struct.pack('<I', len(out)) + b'BIN\0' + out); print(len(b) // 1024, 'kB ->', (28 + len(h) + len(out)) // 1024, 'kB;', [i['name'] for i in j['images']])
