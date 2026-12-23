# under.py: the shirt that fills the neck of every jacket: a knitted collar made to the measure of the neck, and the shoulders under it. Weights from the old face piece (work/face_L.npz) -> work/under_L.npz, _c.png, _n.png; then: export.py under
import sys, os, numpy as np; from PIL import Image; import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.spatial import cKDTree
R = os.environ['WORK']; W = R + '/hero/work'; d = dict(np.load(f'{W}/face_L.npz')); q = np.load(f'{R}/hero/heads/net/cole.npz'); neck = BVHTree.FromPolygons([Vector(p) for p in q['v']], q['f1'].tolist()); A = 44
def r_at(a, z):  # radius of the neck round its own axis at that height; below its edge the last one
    for dz in (0, .01, .02, .03, .04, .06, .08):
        c = Vector((0, .008 - .25 * (z + dz - 1.55), z + dz)); h = neck.ray_cast(c + Vector((np.sin(a), np.cos(a), 0)) * .015, Vector((np.sin(a), np.cos(a), 0)), .12)
        if h[0] is not None: return (h[0] - c).length
    return .06
rows = [(.0005, 0), (.0028, .0012), (.0044, -.004), (.0046, -.012), (.0040, -.018), (.0028, -.0195), (.0060, -.026), (.016, -.034), (.030, -.045), (.042, -.062), (.048, -.085), (.050, -.115)]; ang = np.arange(A) / A * 2 * np.pi; rad = np.array([[r_at(a, 1.548 - .030 * np.cos(a) + dy) for a in ang] for _, dy in rows]); rad = np.minimum(rad, .085)
for _ in range(2): rad = (np.roll(rad, 1, 1) + rad * 2 + np.roll(rad, -1, 1)) / 4
rad = np.maximum(rad, rad[0] * .97); V = []; T = []
for i, (o, dy) in enumerate(rows):
    for j, a in enumerate(ang):
        z = 1.548 - .030 * np.cos(a) + dy; f = 1 if o < .01 else (1.25 if abs(np.sin(a)) > .7 else .92); r = rad[min(i, 5), j] + o * f; V.append((np.sin(a) * r, .008 - .25 * (min(z, 1.56) - 1.55) + np.cos(a) * r, z)); T.append((j / A, i / len(rows)))
V = np.array(V); F = np.array([t for i in range(len(rows) - 1) for j in range(A) for t in ((i * A + j, (i + 1) * A + j, i * A + (j + 1) % A), (i * A + (j + 1) % A, (i + 1) * A + j, (i + 1) * A + (j + 1) % A))]); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); m = V[F].mean(1) - [0, 0, 1.45]
if (fn * m).sum() < 0: F = F[:, ::-1]; fn = -fn
N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True); k = (d['skin'] < .5) | (d['v'][:, 2] < 1.60); dd, ii = cKDTree(d['v'][k]).query(V, k=4); g = 1 / (dd + 1e-3); w = (d['w'][k][ii] * g[..., None]).sum(1); w /= w.sum(1, keepdims=True); n = len(V); s = np.where((d['detail'] == 5) & (d['skin'] < .5))[0][0]
np.savez(f'{W}/under_L.npz', v=V.astype(np.float32), n=N.astype(np.float32), w=w.astype(np.float32), uv=np.array(T, np.float32), detail=np.full(n, d['detail'][s]), skin=np.zeros(n, d['skin'].dtype), flag=np.full(n, d['flag'][s]), dens=np.full(n, d['dens'][s]), lod0=F.astype(np.uint32), lod1=F.astype(np.uint32), lod2=F[(F < A * 12).all(1) & (F >= A * 5).all(1)].astype(np.uint32), size=np.array([1024, 512]), hrange=d['hrange']); print(n, len(F), 'neck radius', rad[0].min().round(3), rad[0].max().round(3))
c = np.tile(np.array([66, 66, 60], np.float32), (64, 64, 1)); c[:27] *= (1 + .10 * np.sin(np.arange(64) / 64 * 2 * np.pi * 16))[None, :, None]; Image.fromarray(c.clip(0, 255).astype(np.uint8)).save(f'{W}/under_c.png'); Image.fromarray(np.tile(np.array([128, 128, 235], np.uint8), (64, 64, 1))).save(f'{W}/under_n.png')
