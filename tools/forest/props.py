# Rocks, logs, stumps, sticks, ferns: decimates the Poly Haven scans to two sizes, packs their pictures into two atlases, writes one binary.
# Also bakes grass tuft cards from scanned blades. python props.py <scratch> <repo>
import bpy, sys, os, json, struct, subprocess, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
B, R = sys.argv[1:3]; sys.path.insert(0, B + '/py'); import gl
def pic(i, key, res='2k', mode='RGB'):
    f = f'{B}/lib/{i}_{key}_{res}'; u = json.load(open(f'{B}/api/{i}.json'))[key][res]; e = 'png' if key == 'Alpha' else 'jpg'; f += '.' + e
    if not os.path.exists(f): subprocess.run(['curl', '-sf', u[e]['url'], '-o', f], check=True)
    im = Image.open(f); return Image.fromarray((np.asarray(im).astype(np.float32) / 257).astype(np.uint8)) if im.mode.startswith('I') else im.convert(mode)
AW, AH = 2048, 4096
# model: atlas rectangle x, y, w, h ; part of the source sheet used (0..1 height)
SHEET = {'rock_moss_set_01': (0, 0, 2048, 1364, .666), 'rock_moss_set_02': (0, 1364, 1364, 1364, 1), 'dry_branches_medium_01': (1364, 1364, 684, 682, 1), 'dead_tree_trunk': (1364, 2046, 684, 682, 1), 'dead_tree_trunk_02': (0, 2728, 1024, 1368, 1), 'tree_stump_01': (1024, 2728, 1024, 684, 1), 'tree_stump_02': (1024, 3412, 1024, 684, 1)}
GRADE = {'rock_moss_set_01': ((118, 114, 106), .62), 'rock_moss_set_02': ((128, 128, 122), .7), 'dry_branches_medium_01': ((120, 110, 100), .7), 'dead_tree_trunk': None, 'dead_tree_trunk_02': ((116, 100, 84), .75), 'tree_stump_01': ((104, 90, 72), .9), 'tree_stump_02': ((104, 90, 72), .9)}
if 'pic' not in sys.argv[3:] and True:
    col = np.zeros((AH, AW, 3), np.uint8); nor = np.zeros((AH, AW, 3), np.uint8); nor[...] = (128, 128, 255)
    for n, (x, y, w, h, part) in SHEET.items():
        for key, dst in (('Diffuse', col), ('nor_gl', nor)):
            im = pic(n, key); im = im.crop((0, 0, im.width, round(im.height * part))).resize((w, h), Image.LANCZOS); a = np.asarray(im).astype(np.float32)
            if key == 'Diffuse' and GRADE[n]:
                m, s = GRADE[n]; l = (a @ [.3, .59, .11])[..., None]; a = l + (a - l) * s; k = a[(l[..., 0] > 12)]; a = a / k.mean(0) * np.array(m)
            dst[y:y + h, x:x + w] = np.clip(a, 0, 255)
    Image.fromarray(col).save(f'{R}/assets/tex/forest-props.webp', quality=82, method=6); Image.fromarray(nor).resize((AW // 2, AH // 2), Image.LANCZOS).save(f'{R}/assets/tex/forest-props-n.webp', quality=82, method=6)
def decimate(pos, tri, uv, target):
    me = bpy.data.meshes.new('m'); me.from_pydata(pos.tolist(), [], tri.tolist()); u = me.uv_layers.new(name='u'); u.data.foreach_set('uv', uv[tri.ravel()].astype(np.float32).ravel()); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-5
    if len(tri) > target: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = target / len(tri); d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); L = len(q.loop_triangles)
    vi = np.empty(L * 3, np.int32); q.loop_triangles.foreach_get('vertices', vi); li = np.empty(L * 3, np.int32); q.loop_triangles.foreach_get('loops', li); p = np.empty(len(q.vertices) * 3, np.float32); q.vertices.foreach_get('co', p); nn = np.empty(len(q.vertices) * 3, np.float32); q.vertices.foreach_get('normal', nn); uu = np.empty(len(q.loops) * 2, np.float32); q.uv_layers[0].data.foreach_get('uv', uu)
    e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); p = p.reshape(-1, 3)[vi]; nn = nn.reshape(-1, 3)[vi]; uu = uu.reshape(-1, 2)[li]
    key = np.c_[np.round(p * 1e4), np.round(uu * 4096)].astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return p[first], nn[first], uu[first], inv.ravel().reshape(-1, 3)
items = []; blob = bytearray()
def put(name, lod, p, n, uv, t):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(p.astype('<f4').tobytes()); blob.extend(np.c_[np.round(n * 127), np.full(len(n), 127)].astype(np.int8).tobytes()); blob.extend(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes()); blob.extend(t.astype('<u2').tobytes())
    items.append(dict(name=name, lod=lod, at=o, verts=len(p), tris=len(t), min=[round(float(v), 3) for v in p.min(0)], max=[round(float(v), 3) for v in p.max(0)])); print(name, lod, len(t), items[-1]['min'], items[-1]['max'], flush=True)
JOB = [('rock_moss_set_01', 'rockA', (1500, 260, 80)), ('rock_moss_set_02', 'rockB', (1100, 180, 54)), ('dead_tree_trunk_02', 'log', (1800, 260)), ('dead_tree_trunk', 'logB', (1300, 200)), ('tree_stump_01', 'stumpA', (1500, 220)), ('tree_stump_02', 'stumpB', (1500, 220)), ('dry_branches_medium_01', 'stick', (420, 90)), ('fern_02', 'fern', (900, 240))]
for src, name, T in JOB:
    M = [m for m in gl.load(f'{B}/dl/{src}', src)]
    if not M: continue
    for k, m in enumerate(sorted(M, key=lambda m: m['node'])):
        p = m['pos'].copy()
        if m['rot']:
            x, y, z, w = m['rot']; Q = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]); p = p @ Q.T
        c = (p.min(0) + p.max(0)) / 2; p[:, 0] -= c[0]; p[:, 2] -= c[2]; uv = m['uv'].astype(np.float64)
        if src in SHEET: x, y, w, h, part = SHEET[src]; uv = np.c_[(x + uv[:, 0] * w) / AW, 1 - (y + np.clip(uv[:, 1] / part, 0, 1) * h) / AH]
        else: uv = np.c_[uv[:, 0] * .5, 1 - uv[:, 1] * .5]     # ferns live in the top left quarter of the ground atlas
        for lod, t in enumerate(T): q = decimate(p, m['tri'], uv, t); put(f'{name}{k}', lod, *q)
hd = json.dumps(items, separators=(',', ':')).encode(); hd += b' ' * (-len(hd) % 4)
open(f'{R}/assets/models/forest-props.bin', 'wb').write(struct.pack('<I', len(hd)) + hd + bytes(blob)); print('bytes', len(blob))
