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
def round_blur(a, s): from scipy.ndimage import gaussian_filter; return gaussian_filter(a, s, mode='wrap')
def unit(a): a = a - a.mean(); return a / max(float(a.std()), 1e-9)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bends(h, k):                                                                                   # heights in pixels -> the picture of normals, y up
    x = -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k; y = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k; q = np.sqrt(1 + x * x + y * y); return np.clip(np.dstack([x / q, y / q, np.zeros_like(x)]) * .5 + .5, 0, 1)
def lines(N, rng, n, long, spread, wide):                                                          # scratches that go on over the edge of the tile
    from PIL import ImageDraw; im = Image.new('L', (N * 2, N * 2)); dr = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = rng.random(2) * N + N // 2; a = rng.normal(0, spread) + (np.pi / 2 if rng.random() < .3 else 0); l = min(rng.exponential(long) + 5, N * .45); q = int(rng.integers(40, 255)); w = 1 if rng.random() > wide else 2; bow = rng.normal(0, .12); p = [(x + np.cos(a + bow * t) * l * t, y + np.sin(a + bow * t) * l * t) for t in (0, .33, .66, 1)]
        dr.line(p, fill=q, width=w)
    a = np.asarray(im).astype(np.float32) / 255; return np.maximum(np.maximum(a[:N, :N], a[N:, N:]), np.maximum(a[:N, N:], a[N:, :N]))
SKIN = {'paint': (.46, .10), 'primer': (.46, .10), 'cast': (.70, .10), 'mill': (.74, .10), 'plastic': (.62, .10), 'rubber': (.62, .10), 'carbon': (.55, .10)}   # how light the picture is in the middle: the tint is divided by it
def skins(out):
    """what each thing is made of, on a tile of .6 m: lacquer with chips down to the metal, cast metal with pits, anodised metal with the marks of the mill, moulded plastic, rubber with bloom, carbon weave.
    _c colour (grey, the tint colours it), _s occlusion, roughness, metal, _n normals"""
    N = 1024; rng = np.random.default_rng(77); R = lambda s: unit(round_blur(rng.random((N, N), np.float32), s)); big, mid, small, dots = R(70), R(18), R(4), R(1.1); big2 = R(110); dust = step(-.4, 2.0, big * .7 + mid * .5); runs = unit(round_blur(rng.random((N, N), np.float32), (120, 3))) * .6 + unit(round_blur(rng.random((N, N), np.float32), (60, 9))) * .5; runs = step(.6, 2.2, runs + .5 * big2)
    fine_ = lines(N, rng, 520, 34, .5, .05); deep = lines(N, rng, 60, 60, .5, .7); one_ = np.ones((N, N), np.float32)
    def put(n, v, r, metal, h, k, dusty, occ=one_, warm=None):
        c = np.dstack([v] * 3) if warm is None else np.dstack([v] * 3) * warm; d = (np.clip(dusty * dust + .6 * dusty * runs, 0, .6))[..., None]; c = c * (1 - d) + np.array([.50, .455, .385]) * d
        texture(out, f'robot/{n}_c', np.clip(c, 0, 1) ** (1 / 2.2), 'color', size=N if n in ('paint', 'cast', 'mill', 'plastic') else 512); texture(out, f'robot/{n}_s', np.clip(np.dstack([occ, r + .20 * d[..., 0], metal * (1 - d[..., 0]), one_]), 0, 1), 'surf', size=N if n in ('paint', 'cast', 'mill', 'plastic') else 512); texture(out, f'robot/{n}_n', bends(h, k), 'normal', size=N if n in ('paint', 'cast', 'mill', 'plastic') else 512)
    # lacquer: sprayed on, a skin like that of an orange; chips where things strike, primer at their rim
    where = step(.2, 1.7, big * .8 + mid * .6); chip = small * .75 + dots * .35 + where * 1.5; bare = step(2.75, 2.95, chip); rim = step(2.45, 2.65, chip) - bare; scr = np.clip(fine_ * .55 + deep * .9, 0, 1); v = .46 * (1 + .035 * big + .03 * mid); v = v * (1 + .30 * scr) * (1 - .32 * rim); v = v * (1 - bare) + .88 * bare
    put('paint', v, .90 + .035 * mid + .05 * scr - .22 * bare - .10 * step(.5, 2, big2), step(.35, .9, bare + deep * deep * .55), R(2.6) * .055 - 1.0 * round_blur(bare, .7) - .5 * round_blur(rim, .7) - .35 * fine_ - .8 * deep, .55, .20, 1 - .35 * rim)
    # cast: sand grain, pits, oil that stays in them
    pit = step(1.5, 2.6, R(2.2)); g = R(1.4) * .5 + small * .5; put('cast', .70 * (1 + .06 * mid + .05 * g) * (1 - .45 * pit) * (1 - .22 * step(.3, 2, big)) * (1 + .25 * fine_), .86 + .06 * mid + .05 * pit - .10 * scr, one_ * (1 - .35 * step(.8, 2.2, big + mid * .5)), g * .45 - 1.6 * pit - .5 * deep, .55, .14, 1 - .4 * pit, np.array([1.0, .975, .94]))
    # anodised: marks of the tool in one direction, scuffs that show bright metal
    mark = unit(round_blur(rng.random((N, N), np.float32), (.7, 90))) * .6 + unit(round_blur(rng.random((N, N), np.float32), (3.5, 200))) * .6; put('mill', .74 * (1 + .045 * mark + .04 * big) * (1 + .42 * scr), .80 + .05 * mark + .05 * mid - .12 * scr + .07 * step(.4, 2, big2), one_, mark * .16 - .4 * fine_ - .8 * deep, .5, .10)
    # moulded: etched grain of the mould, pale scuffs that are only matt
    put('plastic', .62 * (1 + .03 * big + .025 * g) * (1 + .38 * fine_ + .55 * deep), .94 + .04 * mid + .10 * scr - .12 * step(.6, 2, big2), one_ * 0, R(1.6) * .16 - .30 * fine_ - .7 * deep, .5, .22)
    # rubber: grey bloom, small cracks, dirt pressed into it
    crack = np.exp(-(R(5) / .05) ** 2) * step(.3, 1.6, big + .4 * mid); put('rubber', .62 * (1 + .30 * step(-.5, 2, big + .5 * mid) + .06 * g) * (1 - .45 * crack), .92 + .06 * mid - .10 * step(.8, 2.2, big2), one_ * 0, R(3) * .18 + dots * .12 - 1.2 * crack, .5, .34, 1 - .4 * crack)
    # carbon: threads over two, under two, .0047 m wide
    y, x = np.mgrid[0:N, 0:N]; w = 8; a, b = x // w, y // w; over = ((a + b) % 4) < 2; u, t = (x % w + .5) / w - .5, (y % w + .5) / w - .5; h = np.where(over, 1 - 4 * u * u, 1 - 4 * t * t) * .9; put('carbon', .55 * np.where(over, 1.18, .82) * (1 + .03 * big) * (1 + .3 * fine_), .82 + .10 * np.where(over, 0, 1.) + .08 * scr, one_ * 0, h - .5 * fine_, .32, .12)
SKINS = {0: 'paint', 1: 'primer', 2: 'cast', 3: 'plastic', 4: 'carbon', 5: 'rubber'}
def surfaces(out, A):
    """fine grain per kind, and a tile of .6 m: blotches, scuffs, runs of dirt, dust. Grey, so that the tint gives the colour"""
    R = A / 'models/robots'; g = [np.asarray(Image.open(R / f'grain{i}.webp').convert('RGB')).astype(np.float32) / 255 for i in range(9)]
    for i in range(7): texture(out, 'detail/robot_' + LAYER[i], fine(g[i] * 255, 1., .5, .5 if i == 6 else .15), 'plain')
    m = g[7]; big = np.roll(np.asarray(Image.fromarray((m[..., 0] * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255, 200, 0); big = np.tile(big, (2, 2)); rng = np.random.default_rng(5); N = 1024
    S = step; skins(out)
    # the sheet of warning labels: r = where there is a label, g = how light, b = which colour
    im = np.asarray(Image.open(R / 'labels.webp').convert('RGB').resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255; t = im; q = t[..., 1] ** 2; k = S(.15, .45, t[..., 2])[..., None]; col = np.where(t[..., 2:3] < .75, np.stack([q * 1.02, q * .66, q * .045], 2), np.stack([q, q * .10, q * .06], 2)); c = (np.stack([q] * 3, 2) * (1 - k) + col * k) * .72
    wear = np.tile(m[..., 0], (1, 2)); c *= (.74 + .4 * wear)[..., None]; texture(out, 'robot/labels_c', np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), np.clip((t[..., 0] - .06) / .6, 0, 1)]), 'color', cut=.5)
    k = S(.2, .45, t[..., 2])[..., None]; e = np.stack([.74 * q, q, .88 * q], 2) * (1 - k) + np.where(t[..., 2:3] < .75, np.stack([q, .6 * q, .08 * q], 2), np.stack([q, .12 * q, .05 * q], 2)) * k; texture(out, 'robot/screen_g', np.clip(e, 0, 1) ** (1 / 2.2), 'color')
    y, x = np.mgrid[0:512, 0:512]; x, y = (x - 255.5) / 256, (y - 255.5) / 256; r = np.hypot(x, y); ring = lambda a, w, k: k * step(w, 0, np.abs(r - a))[..., None]                     # a lens: ribbed barrel, steps of black rings, glass with a coating that shines green and violet in two places, and the dark hole behind it
    c = np.where(r[..., None] > .57, [.012, .013, .015], [.0010] * 3) + ring(.80, .03, .05) + ring(.60, .02, .035) + ring(.70, .012, .02) + ring(.47, .010, .012) + ring(.36, .008, .008) + ((r > .60) & (r < .79) & (np.sin(r * 260) > .2))[..., None] * .008; g1 = np.exp(-(((x + .17) / .20) ** 2 + ((y + .20) / .11) ** 2)); g2 = np.exp(-(((x - .15) / .13) ** 2 + ((y - .19) / .08) ** 2)); in_ = step(.56, .50, r); c = c + (in_ * g1)[..., None] * [.020, .075, .055] + (in_ * g2)[..., None] * [.075, .020, .085] + (in_ * step(.30, .52, r))[..., None] * [.006, .004, .018]
    texture(out, 'robot/lens_c', np.clip(c, 0, 1) ** (1 / 2.2), 'color')
    pal = np.stack(np.meshgrid(np.arange(16), np.arange(16), np.arange(16), indexing='ij'), 3).reshape(64, 64, 3) * 17; texture(out, 'robot/palette', pal.astype(np.uint8), 'rawcolor', mips=False)
    num = np.asarray(Image.open(R / 'names.webp').convert('L').resize((1024, 1024), Image.LANCZOS)); texture(out, 'robot/digits_c', np.dstack([np.full((1024, 1024, 3), 170, np.uint8), num]), 'color', cut=.4)
def box_uv(pos, nrm, idx):
    """lays a tile on from the side that a triangle faces most; corners where two sides meet are doubled"""
    f = idx.reshape(-1, 3); a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]; g = np.abs(np.cross(b - a, c - a)); g /= np.maximum(g.sum(1, keepdims=True), 1e-12); n = np.abs(nrm[f]).mean(1); ax = (g + n * .5).argmax(1); v = f.ravel(); axes = np.repeat(ax, 3); key = v.astype(np.int64) * 3 + axes; u, inv = np.unique(key, return_inverse=True); src = u // 3; side = u % 3; p = pos[src]
    uv = np.where((side == 0)[:, None], p[:, [2, 1]], np.where((side == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) * [1, -1]; return src, uv.astype(np.float32), inv.astype(np.uint32)
def made_of(l, metal, rough):                                                                      # which picture, and what the material gets
    n = SKINS.get(l, 'plastic') if metal < .5 else 'mill' if rough < .42 else 'cast'; return 'paint' if n == 'primer' else n
def materials(H, livery):
    a, b = LIVERY[livery]; r = []
    for A_, B_ in zip(*H['mats'][:2]):
        l = int(B_[0]); c = np.array(A_[:3]); c = lin(b) if A_[3] > 1.5 else lin(a) if A_[3] > .5 else c; metal = B_[2]; plain = B_[3] < .05; d = LAYER[min(l, 8)]
        if l == 6: r.append(material(f'robot.{d}.{len(r)}', color='robot/rubber_c', tint=(*np.clip(c * 1.5, 0, 1), 1), rough=min(1, B_[1] * 1.12), detail='detail/robot_cloth', detailScale=TILES[6] * SPAN, bump=.9, spec=.35, flags=DETAIL | CLOTH)); continue
        if plain or l > 6: r.append(material(f'robot.{d}.{len(r)}', tint=(*np.clip(c, 0, 1), 1), rough=B_[1], metal=metal)); continue
        n = made_of(l, metal, B_[1]); mid = SKIN[n][0]; r.append(material(f'robot.{d}.{len(r)}', color=f'robot/{n}_c', surf=f'robot/{n}_s', normal=f'robot/{n}_n', tint=(*np.clip(c / mid * .80, 0, 1), 1), rough=min(1, B_[1] * 1.22), metal=1. if n == 'paint' else metal, detail='detail/robot_' + d, detailScale=TILES[l] * SPAN, bump=.35 + .4 * B_[3], flags=DETAIL))
    return r
SPECIAL = {1: material('robot.lamp', tint=(.02, .05, .03, 1), rough=.25, flags=GLOW, glowPower=2.2), 2: material('robot.headlamp', tint=(.5, .5, .48, 1), rough=.12, flags=GLOW, glowPower=0.), 9: material('robot.tail', tint=(.25, .01, .008, 1), rough=.2, flags=GLOW, glowPower=.5), 3: material('robot.screen', tint=(.006, .006, .006, 1), rough=.14, glow='robot/screen_g', glowPower=2.6, flags=GLOW), 4: material('robot.wires', color='robot/palette', rough=.5), 5: material('robot.blur', tint=(.016, .016, .017, .22), rough=.5, flags=GLASS | TWOSIDED), 10: material('robot.lens', color='robot/lens_c', rough=.04, spec=.9), 11: material('robot.labels', color='robot/labels_c', rough=.55, flags=CUT | DECAL), 7: material('robot.digits', color='robot/digits_c', rough=.55, flags=CUT | DECAL)}
WHAT = {'hand': ('biped', 'grey', {0, 1, 2, 4}, ()), 'dog': ('hound', 'olive', {0, 1, 3, 4}, ()), 'mule': ('mule', 'tan', {0, 1}, ('turret', 'gun')), 'sentry': ('mule', 'olive', {0, 1}, ()), 'hunter': ('hunter', 'hunter', {0, 1}, ()), 'thread': ('fibre', 'grey', {0, 1}, ()), 'dock': ('dock', 'grey', {0, 1}, ()), 'chair': ('rig', 'grey', {0, 1}, ())}
# height up to which earth sticks to feet and wheels
DIRTY = {'hand': .20, 'dog': .20, 'mule': .34, 'sentry': .34, 'hunter': .24, 'thread': .10, 'dock': .06, 'chair': .03}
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
                if kind_ == 0: col[:, 0] = .12 + .88 * (sf[:, 1] / 255) ** .8; col[:, 1] = 1 - .5 * sf[:, 2] / 255; col[:, 3] = .84 + .16 * sf[:, 3] / 255; col[:, 2] = 1 - .72 * step(DIRTY.get(name, .22), .0, p[:, 1]) - .10 * step(.9, .2, p[:, 1]); src, uv, inv = box_uv(p, q, inv); uv = uv / SPAN; p, q, col, bn = p[src], q[src], col[src], bn[src]; mm = M[mi]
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
        l, d = {'steel': ('mill', 'metal'), 'rubber': ('rubber', 'rubber'), 'carbon': ('carbon', 'carbon'), 'poly': ('plastic', 'plastic')}.get(n, ('paint', 'paint'))
        if n == 'decal': return None
        c = np.clip(np.array(f[:3]) if 'baseColorTexture' not in p else np.array({'steel': [.35, .35, .34], 'poly': [.10, .105, .10], 'paint': [.20, .22, .17]}.get(n, [.3, .3, .3])), 0, 1); return material('robot.d.' + n, color=f'robot/{l}_c', surf=f'robot/{l}_s', normal=f'robot/{l}_n', tint=(*np.clip(c / SKIN[l][0] * .85, 0, 1), 1), rough={'steel': .45, 'poly': .62}.get(n, p.get('roughnessFactor', .6)), metal=float(l in ('mill', 'paint')), detail='detail/robot_' + d, detailScale=TILES[LAYER.index(d)] * SPAN, flags=DETAIL, bump=.6)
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
