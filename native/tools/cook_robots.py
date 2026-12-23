"""Machines and drones: ../assets/models/robots/machines.bin (shapes: see assets/CREDITS-robots.md), drones.glb -> model/robot/hand dog mule sentry hunter thread bird dock chair.
Skinned with ONE bone per corner (names as in the first version: pelvis, thigh_R, hip_FR, wheel_FL, turret, gun, rot0..3, head, whip, pack ...), at rest without any turning. The picture of a surface is a tile
laid on from the three sides, in metres."""
import gzip
import numpy as np
from pathlib import Path
from cooklib import *
INPUTS = ['assets/models/robots/*', 'assets/models/drones.glb']
LAYER = ['paint', 'primer', 'metal', 'plastic', 'carbon', 'rubber', 'cloth', 'wear', 'drops']; TILES = [5., 4., 4., 6., 25., 20., 20., 20., 20.]
LIVERY = {'olive': (0x6f7558, 0x3d4138), 'white': (0xbdbcb3, 0x4c5053), 'grey': (0x868a8c, 0x35383b), 'tan': (0xa08c68, 0x50483a), 'hunter': (0x4a5a40, 0x2c2f2a)}
def lin(h): c = np.array([h >> 16, h >> 8 & 255, h & 255]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def pack(A):
    d = (A / 'models/robots/machines.bin').read_bytes(); d = gzip.decompress(d) if d[:2] == b'\x1f\x8b' else d; n = struct.unpack_from('<I', d, 0)[0]; return json.loads(d[4:4 + n]), d, 4 + n
SPAN = .6                                                                                          # metres one tile of dirt and wear covers
def surfaces(out, A):
    """fine grain per kind, and a tile of .6 m: blotches, scuffs, runs of dirt, dust. Grey, so that the tint gives the colour"""
    R = A / 'models/robots'; g = [np.asarray(Image.open(R / f'grain{i}.webp').convert('RGB')).astype(np.float32) / 255 for i in range(9)]
    for i in range(7): texture(out, 'detail/robot_' + LAYER[i], fine(g[i] * 255, 1., .5, .5 if i == 6 else .15), 'plain')
    m = g[7]; big = np.roll(np.asarray(Image.fromarray((m[..., 0] * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255, 200, 0); big = np.tile(big, (2, 2)); rng = np.random.default_rng(5); N = 1024
    scr = np.zeros((N, N), np.float32); im = Image.new('L', (N, N)); from PIL import ImageDraw; dr = ImageDraw.Draw(im)
    for _ in range(420): x, y = rng.random(2) * N; a = rng.normal(0, .5) + (np.pi / 2 if rng.random() < .3 else 0); l = rng.exponential(38) + 6; dr.line([x, y, x + np.cos(a) * l, y + np.sin(a) * l], fill=int(rng.integers(50, 220)), width=1)
    scr = np.asarray(im).astype(np.float32) / 255; S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); rub = S(.72, .95, m[..., 2] * .7 + big * .5) ; dust = S(.35, .85, big * .6 + m[..., 0] * .5)
    for name, grain, dusty in (('hard', 1., .22), ('soft', .8, .34), ('metal', .7, .16)):
        v = .84 * (1 + (m[..., 0] - .5) * .24 * grain) * (1 + (big - .5) * .16); v = v * (1 + .30 * rub * (name != 'soft')) + scr * (.30 if name == 'metal' else .22) * (name != 'soft'); c = np.stack([v] * 3, 2); tint = np.array([1.0, .93, .82]); c = c * (1 - dusty * dust[..., None]) + tint * .92 * dusty * dust[..., None]
        r = np.clip(.80 + .16 * dust + (m[..., 1] - .4) * .10 - rub * .16 - scr * .10, .3, 1); texture(out, f'robot/{name}_c', np.clip(c, 0, 1) ** (1 / 2.2), 'color'); texture(out, f'robot/{name}_s', np.dstack([np.ones_like(r), r, 1 - dusty * dust * .8, m[..., 0]]), 'surf')
    # the sheet of warning labels: r = where there is a label, g = how light, b = which colour
    im = np.asarray(Image.open(R / 'labels.webp').convert('RGB').resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255; t = im; q = t[..., 1] ** 2; k = S(.15, .45, t[..., 2])[..., None]; col = np.where(t[..., 2:3] < .75, np.stack([q * 1.02, q * .66, q * .045], 2), np.stack([q, q * .10, q * .06], 2)); c = (np.stack([q] * 3, 2) * (1 - k) + col * k) * .72
    wear = np.tile(m[..., 0], (1, 2)); c *= (.74 + .4 * wear)[..., None]; texture(out, 'robot/labels_c', np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), np.clip((t[..., 0] - .06) / .6, 0, 1)]), 'color', cut=.5)
    k = S(.2, .45, t[..., 2])[..., None]; e = np.stack([.74 * q, q, .88 * q], 2) * (1 - k) + np.where(t[..., 2:3] < .75, np.stack([q, .6 * q, .08 * q], 2), np.stack([q, .12 * q, .05 * q], 2)) * k; texture(out, 'robot/screen_g', np.clip(e, 0, 1) ** (1 / 2.2), 'color')
    y, x = np.mgrid[0:256, 0:256]; r = np.hypot(x - 127.5, y - 127.5) / 128; c = np.where(r[..., None] > .57, [.012, .013, .015], [.0012] * 3) + .05 * S(.05, 0, np.abs(r - .80))[..., None] + .03 * S(.035, 0, np.abs(r - .60))[..., None] + S(.75, .1, r)[..., None] * np.where(r[..., None] < .35, [.012, .05, .035], [.05, .012, .06]); texture(out, 'robot/lens_c', np.clip(c, 0, 1) ** (1 / 2.2), 'color')
    pal = np.stack(np.meshgrid(np.arange(16), np.arange(16), np.arange(16), indexing='ij'), 3).reshape(64, 64, 3) * 17; texture(out, 'robot/palette', pal.astype(np.uint8), 'rawcolor', mips=False)
    num = np.asarray(Image.open(R / 'names.webp').convert('L').resize((1024, 1024), Image.LANCZOS)); texture(out, 'robot/digits_c', np.dstack([np.full((1024, 1024, 3), 170, np.uint8), num]), 'color', cut=.4)
def box_uv(pos, nrm, idx):
    """lays a tile on from the side that a triangle faces most; corners where two sides meet are doubled"""
    f = idx.reshape(-1, 3); a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]; g = np.abs(np.cross(b - a, c - a)); g /= np.maximum(g.sum(1, keepdims=True), 1e-12); n = np.abs(nrm[f]).mean(1); ax = (g + n * .5).argmax(1); v = f.ravel(); axes = np.repeat(ax, 3); key = v.astype(np.int64) * 3 + axes; u, inv = np.unique(key, return_inverse=True); src = u // 3; side = u % 3; p = pos[src]
    uv = np.where((side == 0)[:, None], p[:, [2, 1]], np.where((side == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) * [1, -1]; return src, uv.astype(np.float32), inv.astype(np.uint32)
def materials(H, livery):
    a, b = LIVERY[livery]; r = []
    for A_, B_ in zip(*H['mats'][:2]):
        l = int(B_[0]); c = np.array(A_[:3]); c = lin(b) if A_[3] > 1.5 else lin(a) if A_[3] > .5 else c; metal = B_[2]; name = 'metal' if metal > .5 else 'soft' if l in (5, 6) else 'hard'; plain = B_[3] < .05; d = LAYER[min(l, 8)]
        r.append(material(f'robot.{d}.{len(r)}', color='' if plain else f'robot/{name}_c', surf='' if plain else f'robot/{name}_s', tint=(*np.clip(c * (1 if plain else 1.15), 0, 1), 1), rough=min(1, B_[1] * (1 if plain else 1.12)), metal=metal, detail='' if l > 6 else 'detail/robot_' + d, detailScale=TILES[l] * SPAN, bump=.7 * B_[3] + .1, flags=(DETAIL if l <= 6 else 0) | (CLOTH if l == 6 else 0)))
    return r
SPECIAL = {1: material('robot.lamp', tint=(.02, .05, .03, 1), rough=.25, flags=GLOW, glowPower=2.2), 2: material('robot.headlamp', tint=(.5, .5, .48, 1), rough=.12, flags=GLOW, glowPower=0.), 9: material('robot.tail', tint=(.25, .01, .008, 1), rough=.2, flags=GLOW, glowPower=.5), 3: material('robot.screen', tint=(.006, .006, .006, 1), rough=.14, glow='robot/screen_g', glowPower=2.6, flags=GLOW), 4: material('robot.wires', color='robot/palette', rough=.5), 5: material('robot.blur', tint=(.016, .016, .017, .22), rough=.5, flags=GLASS | TWOSIDED), 10: material('robot.lens', color='robot/lens_c', rough=.04, spec=.9), 11: material('robot.labels', color='robot/labels_c', rough=.55, flags=CUT | DECAL), 7: material('robot.digits', color='robot/digits_c', rough=.55, flags=CUT | DECAL)}
WHAT = {'hand': ('biped', 'grey', {0, 1, 2, 4}, ()), 'dog': ('hound', 'olive', {0, 1, 3, 4}, ()), 'mule': ('mule', 'tan', {0, 1}, ('turret', 'gun')), 'sentry': ('mule', 'olive', {0, 1}, ()), 'hunter': ('hunter', 'hunter', {0, 1}, ()), 'thread': ('fibre', 'grey', {0, 1}, ()), 'dock': ('dock', 'grey', {0, 1}, ()), 'chair': ('rig', 'grey', {0, 1}, ())}
def machine(out, A, name):
    H, d, base = pack(A); kind, livery, dress, without = WHAT[name]; t = H['types'][kind]; m = Model('robot/' + name); M = [m.mat(x) if False else x for x in materials(H, livery)]; names = [b[0] for b in t['bones']]; gone = {names.index(x) for x in without}; at = np.array([b[2:5] for b in t['bones']], float)
    for i, b in enumerate(t['bones']): pr = at[b[1]] if b[1] >= 0 else np.zeros(3); tb = np.eye(4); tb[:3, 3] = -at[i]; m.bones.append(dict(name=b[0], parent=b[1], rest=[*np.round(at[i] - pr, 6).tolist(), 0, 0, 0, 1], toBone=np.round(tb[:3].ravel(), 6).tolist()))
    kin = [set() for _ in names]
    lv = [0, 2, 3]                                                                                 # three levels made by hand; between the first two one is made here
    for k, l in enumerate(t['lods']):
        n = l['verts']; g = lambda o, dt, w: np.frombuffer(d, dt, n * w, base + l[o]).reshape(n, w); pos = (g('p', '<i2', 4)[:, :3] / 32767 * t['e'] + t['c']).astype(np.float32); nrm = g('n', 'i1', 4)[:, :3].astype(np.float32); nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6); bone = g('b', 'u1', 4); su = g('u', 'u1', 4); idx = np.frombuffer(d, '<u2', l['tris'] * 3, base + l['i']).astype(np.uint32).reshape(-1, 3)
        f0 = idx[:, 0]; F_ = bone[f0, 3] & 15; dr = bone[f0, 3] >> 4; ok = np.isin(dr, list(dress)) & (F_ != 6) & ~np.isin(bone[f0, 0], list(gone)); mat = su[f0, 0]
        for kind_ in np.unique(F_[ok]):
            for mi in (np.unique(mat[ok & (F_ == 0)]) if kind_ == 0 else [-1]):
                s = ok & (F_ == kind_) & ((mat == mi) if kind_ == 0 else True); tri = idx[s]; u, inv = np.unique(tri, return_inverse=True); p, q, sf, bn = pos[u], nrm[u], su[u].astype(np.float32), bone[u, 0]; inv = inv.reshape(-1).astype(np.uint32); col = np.ones((len(u), 4), np.float32)
                if kind_ == 0: col[:, 0] = .12 + .88 * (sf[:, 1] / 255) ** .8; col[:, 1] = 1 - .5 * sf[:, 2] / 255; col[:, 3] = .84 + .16 * sf[:, 3] / 255; src, uv, inv = box_uv(p, q, inv); uv = uv / SPAN; p, q, col, bn = p[src], q[src], col[src], bn[src]; mm = M[mi]
                elif kind_ in (3, 11): uv = (sf[:, 1:3] if kind_ == 3 else sf[:, :2]) * 8 / [2048., 1344.]
                elif kind_ == 4: c = np.round(np.clip((sf[:, :3] / 255), 0, 1) * 15).astype(int); i = c[:, 0] * 256 + c[:, 1] * 16 + c[:, 2]; uv = np.stack([(i % 64 + .5) / 64, (i // 64 + .5) / 64], 1)
                elif kind_ == 7: dn = np.floor(sf[:, 0] / 255 * 2 - 1e-6).clip(0, 1); v = np.where(dn < .5, 3, 7); uv = np.stack([(v * 102 + 2 + np.where(dn < .5, sf[:, 0] / 255 * 2, sf[:, 0] / 255 * 2 - 1) * 98) / 1024, (790 + sf[:, 2 - 1] / 255 * 212) / 1024], 1)
                elif kind_ == 10: uv = sf[:, 1:3] / 255
                else: uv = p[:, :2]
                if kind_: mm = SPECIAL.get(int(kind_), SPECIAL[4])
                j = np.zeros((len(p), 4)); j[:, 0] = bn; w = np.zeros((len(p), 4)); w[:, 0] = 1; m.add(p, q, uv, inv, mm, col=col, joints=j, weights=w, level=lv[k])
                if k == 0 and kind_ == 0: m.nets.append(dict(m.nets[-1], level=1, half=True))
                elif k == 0: m.nets.append(dict(m.nets[-1], level=1))
    # the level in between: the finest one, thinned
    for n in [n for n in m.nets if n.get('half')]: thin(n, .38, t['e'])
    m.points.append(dict(name='eye', bone=names.index('head') if 'head' in names else 0, at=[*at[names.index('head') if 'head' in names else 0].round(5).tolist(), 0, 0, 0, 1]))
    if 'gun' in names and 'gun' not in without:
        p = np.concatenate([n['pos'][n['joints'][:, 0] == names.index('gun')] for n in m.nets if n['level'] == 0]); z = p[p[:, 2].argmin()]; mz = p[p[:, 2] < p[:, 2].min() + .02].mean(0); m.points.append(dict(name='muzzle', bone=names.index('gun'), at=[float(mz[0]), float(mz[1]), float(z[2]), 0, 0, 0, 1]))
    e = t['e'] * 2; return m.write(out, errors=[0, e * .0012, e * .004, e * .016])
def thin(n, share, size):
    pos = np.ascontiguousarray(n['pos'], np.float32); idx = np.ascontiguousarray(n['idx'], np.uint32); key = np.ascontiguousarray(np.concatenate([n['pos'], n['nrm'], n['uv'], n['joints'][:, :1]], 1).astype(np.float32)); r = np.empty(len(pos), np.uint32); k = L().mesh_weld(P(r), P(idx), Z(len(idx)), P(key), Z(len(pos)), Z(key.shape[1] * 4)); first = np.zeros(k, np.int64); ok = r != 0xffffffff; first[r[ok]] = np.nonzero(ok)[0]; idx = np.ascontiguousarray(r[idx])
    for q in ('pos', 'nrm', 'uv', 'col', 'joints', 'weights'): n[q] = n[q][first]
    pos = np.ascontiguousarray(n['pos'], np.float32); own = float(np.linalg.norm(pos.max(0) - pos.min(0))); at = np.ascontiguousarray(np.concatenate([n['nrm'], n['uv'] * .2, n['joints'][:, :1] * .5], 1), np.float32); w = np.array([.3, .3, .3, .05, .05, 1.], np.float32); o = np.empty(len(idx), np.uint32); e = F(0)
    c = L().mesh_simplify(P(o), P(idx), Z(len(idx)), P(pos), Z(len(pos)), P(at), P(w), Z(6), None, Z(int(len(idx) * share) // 3 * 3), F(min(.3, size * .008 / own)), 8 | 32, 0, ctypes.byref(e)); n['idx'] = o[:c].copy()
def drone(out, A, name, parts, scale=1.):
    """drones.glb: body, gimbal and propellers as pieces"""
    g = glb(A / 'models/drones.glb'); m = Model('robot/' + name); by = {o.name: o for o in g.nodes}; done = {}
    def mat(mt):
        p = mt.get('pbrMetallicRoughness', {}); n = mt['name']; f = p.get('baseColorFactor', (1, 1, 1, 1))
        if n.startswith('led'): return material('robot.' + n, tint=(*np.clip(f[:3], 0, 1), 1), rough=.3, flags=GLOW, glowPower=6.)
        if n == 'lens': return material('robot.eye', tint=(.004, .004, .006, 1), rough=.05, spec=.9)
        l, d = {'steel': ('metal', 'metal'), 'rubber': ('soft', 'rubber'), 'carbon': ('hard', 'carbon'), 'poly': ('hard', 'plastic')}.get(n, ('hard', 'paint'))
        if n == 'decal': return None
        c = np.clip(np.array(f[:3]) if 'baseColorTexture' not in p else np.array({'steel': [.35, .35, .34], 'poly': [.10, .105, .10], 'paint': [.20, .22, .17]}.get(n, [.3, .3, .3])), 0, 1); return material('robot.d.' + n, color=f'robot/{l}_c', surf=f'robot/{l}_s', tint=(*c, 1), rough={'steel': .45, 'poly': .62}.get(n, p.get('roughnessFactor', .6)), metal=float(n == 'steel'), detail='detail/robot_' + d, detailScale=TILES[LAYER.index(d)] * SPAN, flags=DETAIL, bump=.6)
    for i, (piece, node, at, turn) in enumerate(parts):
        o = by[node]; q = trs(at, turn); pc = m.piece(piece, q, None if i == 0 else 0)
        for d in g.prims(o):
            mm = mat(d['mat'])
            if mm is None: continue
            W = o.world.copy(); W[:3, 3] = 0 if i else W[:3, 3]; p, n = transform(W, d['pos'], d['nrm']); src, uv, inv = box_uv(p, n, d['idx']); m.add(p[src], n[src], uv / SPAN, inv, mm, pc)
    m.point('eye', trs(parts[1][2]), 1); m.occlusion(reach=.1, rays=40); return m.write(out)
def jobs(A): return ['surfaces', *WHAT, 'bird']
def one(job, out, assets, data):
    A = Path(assets)
    if job == 'surfaces': return surfaces(out, A)
    if job == 'bird': return drone(out, A, 'bird', [('body', 'uav_body', (0, 0, 0), (0, 0, 0, 1)), ('head', 'uav_gimbal', (0, -.09, -.42), (0, 0, 0, 1)), ('prop', 'uav_prop', (0, .02, .62), (.7071068, 0, 0, .7071068))])
    return machine(out, A, job)
