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
USED = ['drum', 'jerry', 'tyre', 'smallgen']   # what src/matter/shapes.cpp puts on; the farm builds the other things from parts (data/farm), so their models are no longer cooked: 45 MB less to load
def jug(out):
    """a gallon jug of milky plastic, two thirds full: square body with round corners, shoulders, a hollow handle at one side, a blue cap. The rules know it as a box of .15 x .28 x .15 m (src/matter/kinds.cpp); model/thing/<kind> is put on it by itself"""
    m = Model('thing/jug'); m.piece('body'); milk = material('thing.jug', tint=(.66, .69, .68, 1), rough=.42, metal=0., spec=.5); cap = material('thing.jug.cap', tint=(.035, .10, .32, 1), rough=.45, metal=0., spec=.5); note = material('thing.jug.label', tint=(.55, .50, .36, 1), rough=.8, metal=0.)
    for lv, seg in enumerate((36, 20, 12, 8)):
        prof = [(0, .001), (0, .060), (.004, .069), (.012, .073), (.060, .0745), (.064, .0725), (.070, .0725), (.074, .0745), (.150, .0745), (.175, .070), (.200, .056), (.222, .038), (.238, .024), (.246, .0205), (.256, .0205)]; prof = prof if lv < 2 else prof[1::3] + prof[-1:]; t = np.arange(seg + 1) / seg * 2 * np.pi; P = []
        for y, h in prof: k = 2 + 4 * np.clip((.225 - y) / .06, 0, 1); q = h * (np.abs(np.cos(t)) ** k + np.abs(np.sin(t)) ** k) ** (-1 / k); P.append(np.stack([q * np.cos(t), np.full(seg + 1, y - .14), q * np.sin(t)], 1))
        def skin(P, mm, closed=None):
            G = np.array(P, np.float32); a, b = G.shape[:2]; i = (np.arange(a - 1)[:, None] * b + np.arange(b - 1)).ravel(); f = np.stack([i, i + b, i + b + 1, i, i + b + 1, i + 1], 1).reshape(-1, 3); p = G.reshape(-1, 3); g = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); c = closed if closed is not None else np.zeros(3)
            if (g * (p[f].mean(1) - (c if closed is None else c[f].mean(1)))).sum() < 0: f = f[:, ::-1]; g = -g
            n = np.zeros_like(p); key = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].ravel(); N = np.zeros((key.max() + 1, 3)); [np.add.at(N, key[f[:, j]], g) for j in range(3)]; n = N[key]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); col = np.ones((len(p), 4), np.float32); col[:, 0] = np.where(p[:, 1] < .045, .80, 1.) if mm is milk else 1; m.add(p, n.astype(np.float32), p[:, [0, 1]] * 4, f.astype(np.uint32), mm, 0, col=col, level=lv)
        skin(P, milk); u = np.linspace(0, 2 * np.pi, (18, 12, 8, 6)[lv] + 1); C = [np.stack([h * np.cos(u), np.full(len(u), y - .14), h * np.sin(u)], 1) for y, h in ((.248, .0235), (.268, .0235), (.271, .021), (.271, .0005))]; skin(C, cap)
        if lv < 3:                                                      # the handle: a tube from the shoulder down to the side
            line = np.array([[.030, .228], [.052, .222], [.069, .200], [.0735, .170], [.0735, .140], [.066, .118]]); w = np.linspace(0, 2 * np.pi, (10, 7, 5)[lv] + 1); d = np.gradient(line, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); H = [np.stack([a[0] + .0105 * np.cos(w) * -e[1], a[1] - .14 + .0105 * np.cos(w) * e[0], .012 * np.sin(w)], 1) for a, e in zip(line, d)]; mid = np.repeat(np.column_stack([line[:, 0], line[:, 1] - .14, np.zeros(len(line))]), len(w), 0); skin(H, milk, mid)
        if lv < 2: skin([np.stack([np.linspace(-.05, .05, 5), np.full(5, y - .14), np.full(5, .0752)], 1) for y in (.088, .138)], note)
    return m.write(out, errors=[0, .002, .006, .02])
def breadtin(out):
    """a bread tin of enamelled sheet: cream body, green lid that laps over it, rolled edges where the enamel is gone, a wire handle. The rules know it as a box of .30 x .16 x .20 m"""
    m = Model('thing/foodtin'); m.piece('body'); cream = material('thing.tin', tint=(.36, .30, .19, 1), rough=.38, metal=0., spec=.5); green = material('thing.tin.lid', tint=(.022, .055, .034, 1), rough=.40, metal=0., spec=.5); bare = material('thing.tin.edge', tint=(.10, .075, .055, 1), rough=.62, metal=.4)
    def ring(hx, hz, r, y, n): return np.array([[sx * (hx - r) + r * np.cos(a), y, sz * (hz - r) + r * np.sin(a)] for q, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))) for a in (q + np.arange(n + 1) / n) * np.pi / 2] + [[hx, y, hz - r]])
    def skin(G, mm, lv, mid=None):
        G = np.array(G, np.float64); a, b = G.shape[:2]; i = (np.arange(a - 1)[:, None] * b + np.arange(b - 1)).ravel(); f = np.stack([i, i + b, i + b + 1, i, i + b + 1, i + 1], 1).reshape(-1, 3); p = G.reshape(-1, 3); g = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); c = np.zeros(3) if mid is None else mid[f].mean(1)
        if (g * (p[f].mean(1) - c)).sum() < 0: f = f[:, ::-1]; g = -g
        key = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].ravel(); N = np.zeros((key.max() + 1, 3)); [np.add.at(N, key[f[:, j]], g) for j in range(3)]; n = N[key]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); m.add(p.astype(np.float32), n.astype(np.float32), p[:, [0, 1]].astype(np.float32) * 4, f.astype(np.uint32), mm, 0, level=lv)
    for lv, n in enumerate((6, 3, 2, 1)):
        R = lambda rows: [ring(.148 + d, .098 + d, max(.022 + d * .5, .0004), y - .08, n) for d, y in rows]
        skin(R([(-.147 + .05, .0005), (-.006, .0005), (-.001, .004), (-.001, .118)]), cream, lv); skin(R([(.0015, .112), (.002, .116), (.002, .142), (-.002, .149), (-.012, .153), (-.040, .156), (-.0975, .157)]), green, lv)
        if lv < 2: skin(R([(.0010, .112), (.0032, .1095), (.0034, .1125), (.0018, .1145)]), bare, lv); skin(R([(-.004, .0005), (.0006, .0015), (.0008, .005), (-.0008, .0062)]), bare, lv)
        if lv < 3:                                                      # the handle on the lid: a bow of wire
            t = np.linspace(0, np.pi, (12, 8, 5)[lv]); line = np.stack([.042 * np.cos(t), .074 + .017 * np.sin(t) ** .6, 0 * t], 1); d = np.gradient(line, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); w = np.linspace(0, 2 * np.pi, (8, 6, 4)[lv] + 1); skin([np.stack([a[0] - .0028 * np.cos(w) * e[1], a[1] + .0028 * np.cos(w) * e[0], .0028 * np.sin(w)], 1) for a, e in zip(line, d)], bare, lv, np.repeat(line, len(w), 0))
    return m.write(out, errors=[0, .002, .006, .02])
def jobs(A): return ['site-props', 'van_bay', 'things']
def one(job, out, assets, data):
    A = Path(assets) / 'models'
    if job == 'things': jug(out); return breadtin(out)
    if job == 'van_bay': g = glb(A / 'vehicles/van_bay.glb'); return model(out, g, 'car/van_bay', g.nodes, 'car/bay/', 2048, center=False, pieces=True)
    g = glb(A / f'{job}.glb'); return [model(out, g, 'prop/' + o.name, [o], 'prop/', 1024, Path(assets)) for o in g.nodes if o.mesh is not None and (o.name in USED if job == 'site-props' else o.name in SITE)]
