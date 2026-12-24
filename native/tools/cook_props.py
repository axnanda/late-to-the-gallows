"""Things that stand about: ../assets/models/site-props.glb -> model/prop/<barrier camera covered crate crate2 drum drum2 floodstand floodwall jerry ladder rack smallgen tyre utility>, site.glb -> model/prop/<genset server desk pallets spool woodpile bale fueltank tarp>,
vehicles/van_bay.glb -> model/car/van_bay (what is inside the van: shelves, tools, the map on the wall; same frame as car/van)"""
import numpy as np
from PIL import Image
from pathlib import Path
from cooklib import *
from cook_guns import textured
INPUTS = ['assets/surface/props/*.webp', 'assets/models/site-props.glb', 'assets/models/site.glb', 'assets/models/vehicles/van_bay.glb', 'assets/models/robots/grain*.webp']
SITE = ['genset', 'server', 'desk', 'pallets', 'spool', 'woodpile', 'bale', 'fueltank', 'tarp']
# the same scans at 2048 (the glb holds 1024 or 512 of them): material -> scan under assets/surface/props; without them the glb's own stay
FINER = {'drum_Barrel_01': 'Barrel_01', 'jerry_metal_jerrycan_green': 'metal_jerrycan_green', 'smallgen_portable_generator': 'portable_generator', 'tyre_old_tyre': 'old_tyre'}   # those the game puts into the world (src/matter/shapes.cpp: worn)
# what they are made of, for the grain that comes in close by (grain.pack, detail/car_*, detail/g_*): material -> picture, its tile in metres
GRAIN = {'barrier_': ('g_concrete', .30), 'crate_': ('g_oldwood', .16), 'crate2_': ('g_oldpaint', .16), 'drum': ('g_oldpaint', .16), 'jerry': ('g_oldpaint', .16), 'ladder': ('g_oldwood', .16), 'rack': ('g_oldpaint', .16), 'smallgen': ('g_oldpaint', .16), 'tyre': ('rubber', .034), 'utility': ('g_oldpaint', .16), 'flood_lights': ('g_oldpaint', .16), 'paint': ('g_oldpaint', .16), 'steel': ('g_tin', .30), 'iron': ('g_tin', .30), 'timber': ('g_oldwood', .16), 'granite': ('g_rock', .40), 'canvas': ('web', .036), 'tarp': ('web', .036), 'covered': ('web', .036)}
def finer(g, mt, A):
    f = A / 'surface/props' / (FINER.get(mt.get('name'), '-') + '_c.webp')
    if not f.exists(): return
    p = mt['pbrMetallicRoughness']; old = g.picture
    new = {t['index']: str(f)[:-6] + k + '.webp' for t, k in ((p.get('baseColorTexture'), 'c'), (mt.get('normalTexture'), 'n'), (p.get('metallicRoughnessTexture'), 's')) if t}
    g.picture = lambda i: Image.open(new[i]) if i in new else old(i)
def size(g, nodes):
    """how many metres one picture covers, for every material"""
    w = {}
    for o in nodes:
        for d in g.prims(o) if o.mesh is not None else ():
            if d.get('uv') is None: continue
            p = transform(o.world, d['pos'])[d['idx'].reshape(-1, 3)]; q = d['uv'][d['idx'].reshape(-1, 3)]; a, b = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; k = w.setdefault(d['matId'], [0., 0.]); k[0] += np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum(); k[1] += np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum()
    return {k: float((v[0] / v[1]) ** .5) for k, v in w.items() if v[1] > 1e-9}
def surface(out, g, mt, pre, most, A=None, mpu=0.):
    n = mt.get('name', 'x'); p = mt.get('pbrMetallicRoughness', {}); f = p.get('baseColorFactor', (1, 1, 1, 1))
    if n.endswith('_glass') or n in ('glass',): return material(pre + 'glass', tint=(.35, .37, .36, .2), rough=.06, spec=.6, flags=GLASS)
    if n.startswith('led'): return material(pre + n, tint=(*np.clip(f[:3], 0, 1), 1), rough=.3, flags=GLOW, glowPower=6.)
    if n == 'screen': return material(pre + n, tint=(.01, .012, .014, 1), rough=.12, spec=.5)
    if not {'baseColorTexture', 'metallicRoughnessTexture'} & set(p) and 'normalTexture' not in mt: return material(pre + n, tint=(*np.clip(f[:3], 0, 1), 1), rough=p.get('roughnessFactor', 1), metal=p.get('metallicFactor', 0))
    if A is not None and FINER.get(n): finer(g, mt, A); most = max(most, 2048) if (A / 'surface/props' / (FINER[n] + '_c.webp')).exists() else most
    m = textured(out, g, n, mt, pre, most); m['name'] = pre + n; m['detail'] = ''; m['detailScale'] = 0.; m['flags'] = 0
    fine = next((v for k, v in GRAIN.items() if n.startswith(k)), None)
    if fine and mpu > 0: m['detail'] = 'detail/' + fine[0]; m['detailScale'] = mpu / fine[1]; m['flags'] |= DETAIL
    if mt.get('alphaMode') in ('MASK', 'BLEND'): m['flags'] |= CUT; m['cut'] = .4
    if n in ('hay', 'tarp', 'canvas', 'wire', 'iron', 'decal') or n.startswith('crate_'): m['flags'] |= TWOSIDED
    if n in ('tarp', 'canvas', 'rope', 'hay'): m['flags'] |= CLOTH
    return m
def model(out, g, target, nodes, pre, most=1024, A=None, center=True, lods=(1, .45, .16, .05), pieces=False):
    m = Model(target); m.piece('body'); mats = {}; wide = size(g, nodes); P_ = np.concatenate([transform(o.world, d['pos']) for o in nodes if o.mesh is not None for d in g.prims(o)]); lo, hi = P_.min(0), P_.max(0); off = np.eye(4)
    if center: off[:3, 3] = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2]
    for o in nodes:
        if o.mesh is None: continue
        for d in g.prims(o):
            k = d['matId']; mm = mats.get(k) or mats.setdefault(k, surface(out, g, d['mat'] or {}, pre, most, A, wide.get(k, 0.))); W = off @ o.world; pc = 0
            if pieces and 'door' in o.name: H = off @ g.nodes[o.parent].world if o.parent >= 0 else np.eye(4); pc = m.piece(o.name, H, 0); W = np.linalg.inv(H) @ W
            p, n = transform(W, d['pos'], d.get('nrm', normals_of(d['pos'], d['idx']))); c = d.get('col'); col = np.ones((len(p), 4), np.float32)
            if c is not None and c.shape[1] >= 3: col[:, 0] = np.clip(c[:, :3].mean(1) ** .8, .1, 1)
            m.add(p, n, d.get('uv'), d['idx'], mm, pc, col=col)
    s = float(np.linalg.norm(hi - lo)); m.occlusion(reach=float(np.clip(s * .12, .02, .3)), rays=32, power=.8); return m.write(out, lods)
def jobs(A): return ['site-props', 'site', 'van_bay']
def one(job, out, assets, data):
    A = Path(assets) / 'models'
    if job == 'van_bay': g = glb(A / 'vehicles/van_bay.glb'); return model(out, g, 'car/van_bay', g.nodes, 'car/bay/', 2048, center=False, pieces=True)
    g = glb(A / f'{job}.glb'); return [model(out, g, 'prop/' + o.name, [o], 'prop/', 1024, Path(assets)) for o in g.nodes if o.mesh is not None and (job == 'site-props' or o.name in SITE)]
