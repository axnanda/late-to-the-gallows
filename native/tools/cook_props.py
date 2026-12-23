"""Things that stand about: ../assets/models/site-props.glb -> model/prop/<barrier camera covered crate crate2 drum drum2 floodstand floodwall jerry ladder rack smallgen tyre utility>, site.glb -> model/prop/<genset server desk pallets spool woodpile bale fueltank tarp>,
vehicles/van_bay.glb -> model/car/van_bay (what is inside the van: shelves, tools, the map on the wall; same frame as car/van)"""
import numpy as np
from pathlib import Path
from cooklib import *
from cook_guns import textured
INPUTS = ['assets/models/site-props.glb', 'assets/models/site.glb', 'assets/models/vehicles/van_bay.glb', 'assets/models/robots/grain*.webp']
SITE = ['genset', 'server', 'desk', 'pallets', 'spool', 'woodpile', 'bale', 'fueltank', 'tarp']
def surface(out, g, mt, pre, most):
    n = mt.get('name', 'x'); p = mt.get('pbrMetallicRoughness', {}); f = p.get('baseColorFactor', (1, 1, 1, 1))
    if n.endswith('_glass') or n in ('glass',): return material(pre + 'glass', tint=(.35, .37, .36, .2), rough=.06, spec=.6, flags=GLASS)
    if n.startswith('led'): return material(pre + n, tint=(*np.clip(f[:3], 0, 1), 1), rough=.3, flags=GLOW, glowPower=6.)
    if n == 'screen': return material(pre + n, tint=(.01, .012, .014, 1), rough=.12, spec=.5)
    if not {'baseColorTexture', 'metallicRoughnessTexture'} & set(p) and 'normalTexture' not in mt: return material(pre + n, tint=(*np.clip(f[:3], 0, 1), 1), rough=p.get('roughnessFactor', 1), metal=p.get('metallicFactor', 0))
    m = textured(out, g, n, mt, pre, most); m['name'] = pre + n; m['detail'] = ''; m['detailScale'] = 0.; m['flags'] = 0
    if mt.get('alphaMode') in ('MASK', 'BLEND'): m['flags'] |= CUT; m['cut'] = .4
    if n in ('hay', 'tarp', 'canvas', 'wire', 'iron', 'decal') or n.startswith('crate_'): m['flags'] |= TWOSIDED
    if n in ('tarp', 'canvas', 'rope', 'hay'): m['flags'] |= CLOTH
    return m
def model(out, g, target, nodes, pre, most=1024, center=True, lods=(1, .45, .16, .05), pieces=False):
    m = Model(target); m.piece('body'); mats = {}; P_ = np.concatenate([transform(o.world, d['pos']) for o in nodes if o.mesh is not None for d in g.prims(o)]); lo, hi = P_.min(0), P_.max(0); off = np.eye(4)
    if center: off[:3, 3] = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2]
    for o in nodes:
        if o.mesh is None: continue
        for d in g.prims(o):
            k = d['matId']; mm = mats.get(k) or mats.setdefault(k, surface(out, g, d['mat'] or {}, pre, most)); W = off @ o.world; pc = 0
            if pieces and 'door' in o.name: H = off @ g.nodes[o.parent].world if o.parent >= 0 else np.eye(4); pc = m.piece(o.name, H, 0); W = np.linalg.inv(H) @ W
            p, n = transform(W, d['pos'], d.get('nrm', normals_of(d['pos'], d['idx']))); c = d.get('col'); col = np.ones((len(p), 4), np.float32)
            if c is not None and c.shape[1] >= 3: col[:, 0] = np.clip(c[:, :3].mean(1) ** .8, .1, 1)
            m.add(p, n, d.get('uv'), d['idx'], mm, pc, col=col)
    s = float(np.linalg.norm(hi - lo)); m.occlusion(reach=float(np.clip(s * .12, .02, .3)), rays=32, power=.8); return m.write(out, lods)
def jobs(A): return ['site-props', 'site', 'van_bay']
def one(job, out, assets, data):
    A = Path(assets) / 'models'
    if job == 'van_bay': g = glb(A / 'vehicles/van_bay.glb'); return model(out, g, 'car/van_bay', g.nodes, 'car/bay/', 2048, center=False, pieces=True)
    g = glb(A / f'{job}.glb'); return [model(out, g, 'prop/' + o.name, [o], 'prop/', 1024) for o in g.nodes if o.mesh is not None and (job == 'site-props' or o.name in SITE)]
