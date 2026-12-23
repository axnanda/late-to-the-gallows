#!/usr/bin/env python3
"""scans.py SOURCE OUT ASSETS : the scanned things of the yard (Poly Haven, CC0; list and authors in assets/CREDITS-farm.md).
SOURCE holds one folder per model with its glTF (1k). Every model gets one field of 512 in a 4 x 4 picture: ASSETS/farm/scans_c.webp (colour, roughness in alpha) and
scans_n.webp (normal x, y). Raw triangles go to OUT/*.bin; then: node tools/farm/scans.mjs OUT ASSETS simplifies and packs them."""
import sys, json, os, numpy as np
from PIL import Image, ImageFilter
SRC, OUT, A = sys.argv[1:4]; N = 2048; F = 512; G = 6
# name, model, only these materials / nodes, turn to upright (x y z axes), colour: factor or ('grey', mean), roughness factor
def axes(*r): return np.array(r, float)
UP = np.eye(3); LIE = axes([1, 0, 0], [0, 0, 1], [0, -1, 0])      # the tyre's axle runs along z in the scan: lay it down (y up)
L = [('drum', 'barrel_03', None, None, UP, ('grey', .42), 1), ('cement', 'cement_bag', None, None, UP, (.80, .74, .66), 1), ('hose', 'garden_hose_wall_mounted_01', None, None, UP, (.62, .72, .60), 1), ('jerry', 'metal_jerrycan_green', None, None, UP, (1.5, 1.5, 1.4), 1),
     ('dustbin', 'metal_trash_can', [1, 2], ['!lid'], UP, (.92, .92, .92), 1), ('dustlid', 'metal_trash_can', [1, 2], ['lid', 'as made'], UP, (.92, .92, .92), 1), ('case', 'old_military_crate', None, ['_a'], UP, (.95, .95, .92), 1), ('tyre', 'old_tyre', None, None, LIE, (1.5, 1.46, 1.38), 1), ('chair', 'plastic_monobloc_chair_01', None, None, UP, (.66, .65, .60), 1),
     ('gas', 'propane_tank', None, None, UP, ('grey', .52), 1), ('boots', 'rubber_boots', [1], None, UP, (.9, .9, .9), 1), ('spade', 'rusted_spade_01', None, None, UP, (.72, .70, .66), 1), ('rim', 'rusted_wheel_rim_01', None, None, LIE, (.8, .8, .8), 1), ('sack', 'trashbag', None, None, UP, (1.3, 1.3, 1.3), 1),
     ('can', 'watering_can_metal_01', None, None, UP, (.62, .62, .60), 1), ('axe', 'wooden_axe_03', None, None, UP, (.8, .8, .78), 1), ('pail', 'wooden_bucket_01', None, None, UP, (.8, .8, .78), 1)]
# makers' marks painted over with the paint beside them: model -> [x0, y0, x1, y1, from this much lower], shares of the picture
MARKS = {'propane_tank': [(.25, .47, .41, .60, .15)], 'rubber_boots': [(.42, .03, .52, .09, .08), (.63, .37, .73, .43, .08)]}
T = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}; W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
C = np.zeros((N, N, 3), np.float32); M = np.zeros((N, N, 3), np.float32); M[..., :2] = .5; M[..., 2] = .8; cells = {}; meta = []
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
def qm(q): x, y, z, w = q; return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
for name, mid, mats, nodes, turn, tone, rk in L:
    d = f'{SRC}/{mid}'; g = json.load(open(f'{d}/{mid}.gltf')); B = [open(os.path.join(d, b['uri']), 'rb').read() for b in g['buffers']]
    def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = W[a['type']]; t = T[a['componentType']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0); assert not s or s == n * np.dtype(t).itemsize; return np.frombuffer(B[v['buffer']], t, a['count'] * n, o).reshape(-1, n)
    P, Nn, U, I = [], [], [], []; base = 0; used = None
    def walk(k, R, t):
        global base, used
        n = g['nodes'][k]; r = R @ qm(n['rotation']) if 'rotation' in n else R; s = np.array(n.get('scale', [1, 1, 1])); o = R @ np.array(n.get('translation', [0, 0, 0]), float) + t
        if 'mesh' in n and (not nodes or any((q[1:] not in n['name']) if q[0] == '!' else q in n['name'] for q in nodes)):
            if nodes and 'as made' in nodes: r, o = np.eye(3), np.zeros(3)
            for p in g['meshes'][n['mesh']]['primitives']:
                if mats and p.get('material', 0) not in mats: continue
                a = acc(p['attributes']['POSITION']); P.append((a * s) @ r.T + o); Nn.append(acc(p['attributes']['NORMAL']) @ r.T); U.append(acc(p['attributes']['TEXCOORD_0'])); I.append(acc(p['indices']).ravel().astype(np.uint32) + base); base += len(a); used = p.get('material', 0)
        for c in n.get('children', []): walk(c, r * s, o)
    for k in g['scenes'][g.get('scene', 0)]['nodes']: walk(k, np.eye(3), np.zeros(3))
    p, n, u, i = np.concatenate(P) @ turn.T, np.concatenate(Nn) @ turn.T, np.concatenate(U).copy(), np.concatenate(I); lo, hi = p.min(0), p.max(0); p = p - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; u -= np.floor(u.min(0) + 1e-4)
    key = (mid, g['images'][g['textures'][g['materials'][used]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['uri'])
    if key not in cells:
        k = len(cells); cells[key] = k; x0, y0 = (k % 4) * F, (k // 4) * F; m = g['materials'][used]; im = lambda t: Image.open(os.path.join(d, g['images'][g['textures'][t['index']]['source']]['uri'])).convert('RGB').resize((F - 2 * G,) * 2, Image.LANCZOS)
        c = np.asarray(im(m['pbrMetallicRoughness']['baseColorTexture']), np.float32) / 255; ar = np.asarray(im(m['pbrMetallicRoughness']['metallicRoughnessTexture']), np.float32) / 255; nm = np.asarray(im(m['normalTexture']), np.float32) / 255; c = lin(c).copy()
        for x1, y1, x2, y2, dy in MARKS.get(mid, []): X1, Y1, X2, Y2, D_ = [int(v * len(c)) for v in (x1, y1, x2, y2, dy)]; c[Y1:Y2, X1:X2] = c[Y1 + D_:Y2 + D_, X1:X2]
        if tone[0] == 'grey': l = c @ [.21, .72, .07]; c = np.repeat((l * tone[1] / np.median(l))[..., None], 3, 2)      # painted steel: the colour comes from the copy
        else: c = c * np.array(tone)
        c = c * (.35 + .65 * ar[..., :1]); q = np.concatenate([nm[..., :2], np.clip(ar[..., 1:2] * rk, 0, 1)], 2); pad = lambda a: np.pad(a, ((G, G), (G, G), (0, 0)), 'edge'); C[y0:y0 + F, x0:x0 + F] = pad(srgb(np.clip(c, 0, 1))); M[y0:y0 + F, x0:x0 + F] = pad(q)
    k = cells[key]; u = (np.array([(k % 4) * F + G, (k // 4) * F + G]) + np.clip(u, 0, 1) * (F - 2 * G)) / N; os.makedirs(OUT, exist_ok=True)
    np.concatenate([p, n, u], 1).astype(np.float32).tofile(f'{OUT}/{name}.v'); i.astype(np.uint32).tofile(f'{OUT}/{name}.i'); meta.append(dict(name=name, size=[round(float(v), 4) for v in hi - lo], tris=len(i) // 3, cell=k)); print(meta[-1])
json.dump(meta, open(f'{OUT}/meta.json', 'w')); print(len(cells), 'fields')
R = (np.clip(M[..., 2:], .08, 1) * 255 + .5).astype(np.uint8); M[..., 2] = 1
Image.fromarray(np.concatenate([(C * 255 + .5).astype(np.uint8), R], 2), 'RGBA').save(f'{A}/farm/scans_c.webp', quality=84, alpha_quality=25, method=6); Image.fromarray((np.clip(M, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{A}/farm/scans_n.webp', quality=90, method=6)
