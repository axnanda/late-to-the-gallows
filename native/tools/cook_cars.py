"""Everything with wheels: ../assets/models/vehicles/*.glb -> model/car/van pickup suv tractor atv trailer (origin on the ground in the middle, front -Z) with pieces named like the bones (doorL, hood, steer, glassL ...) and
hub0..3 (front left, front right, rear left, rear right). The paint of every car is baked once: rust, peeling, chalk, dust and salt from the car's own skin picture and the shared small surfaces, laid on from its five sides.
model/car/lamps carries the lit and dark lamp materials: car.lamp.<head red amber white drl led reflector bulb mirror screen warn beacon>.on / .off"""
import re
import numpy as np
from pathlib import Path
from cooklib import *
INPUTS = ['assets/models/vehicles/*', 'data/cars/surfaces.json', 'assets/surface/rustskin.webp']; EATEN = 4096      # flag of paint whose chips and rust are drawn in the game (shaders/scene_paint.hlsli): the baked picture only says how likely they are, so their edges stay sharp at any distance
LAYERS = ['paint', 'grain', 'vinyl', 'cloth', 'carpet', 'rubber', 'steel', 'rust', 'cast', 'mud', 'wood', 'tread']; DUST = np.array([.20, .155, .105])
STYLE = {'van': dict(paint=[0x9a917c, 0x4a3222, 0x857d6b], rust=.34, wear=.40, fade=.50, dirt=.32, mud=.24, salt=.30, coat=(0, .42, 0, .045)), 'pickup': dict(paint=[0x3f5a5c, 0xb9b3a2, 0x36484a], rust=.30, wear=.42, fade=.62, dirt=.42, mud=.38, salt=.35, coat=(.35, .46, .10, .05)), 'suv': dict(paint=[0x23272a, 0x8d9092, 0x1f2224], rust=.0, wear=.06, fade=.03, dirt=.17, mud=.12, salt=.12, coat=(.72, .42, .22, .010)),
         'tractor': dict(paint=[0x93301d, 0xb9b19a, 0x3e403d], rust=.42, wear=.55, fade=.75, dirt=.46, mud=.42, salt=0, coat=(0, .5, 0, .06)), 'atv': dict(paint=[0x3c4530, 0x8d9092, 0x2a2c2a], rust=.10, wear=.15, fade=.25, dirt=.40, mud=.42, salt=0, coat=(0, .46, 0, .02)), 'trailer': dict(paint=[0x27372f, 0x9c998f, 0x2f3230], rust=.60, wear=.50, fade=.60, dirt=.42, mud=.36, salt=.3, coat=(0, .5, 0, .06))}
STYLE['truck'] = dict(paint=[0x4b4d40, 0x8d9092, 0x2b2d28], rust=.10, wear=.30, fade=.35, dirt=.45, mud=.60, salt=.30, coat=(0, .62, 0, .03))       # their armoured one: the suv's body in flat green-grey, years on dirt roads, a push bar before the grille
LIKE = {'truck': 'suv'}
SKIN = {'truck': 'suv', 'van': 'van', 'pickup': 'pickup', 'suv': 'suv', 'tractor': 'small', 'atv': 'small', 'trailer': 'small'}
# half axle lines, half tracks, radii (front, rear)
WHEELS = {'truck': ((-1.45, 1.45), (.855, .855), (.395, .395)), 'van': ((-1.60, 1.60), (.865, .865), (.375, .375)), 'pickup': ((-1.68, 1.68), (.855, .855), (.375, .375)), 'suv': ((-1.45, 1.45), (.855, .855), (.395, .395)), 'tractor': ((-1.08, .96), (.70, .78), (.36, .70)), 'atv': ((-.64, .64), (.46, .46), (.315, .315)), 'trailer': ((.08,), (.80,), (.33,))}
LAMPS = {0: ('head', (.62, .64, .64), .10, 14), 1: ('red', (.26, .008, .006), .14, 5), 2: ('amber', (.50, .14, .008), .14, 7), 3: ('white', (.60, .60, .57), .14, 8), 4: ('drl', (.70, .74, .76), .12, 8), 5: ('led', (.60, .58, .52), .4, 6), 6: ('reflector', (.86, .86, .86), .10, 12), 7: ('bulb', (.7, .7, .66), .2, 30), 8: ('mirror', (.86, .88, .89), .09, 0), 9: ('screen', (.010, .013, .015), .12, .6), 10: ('warn', (.05, .012, .01), .3, 3), 11: ('warn2', (.05, .03, .005), .3, 3), 12: ('warn3', (.01, .03, .01), .3, 3), 13: ('warn4', (.05, .012, .01), .3, 3), 14: ('warn5', (.01, .02, .05), .3, 3), 15: ('beacon', (.45, .10, .01), .16, 20)}
def lin(h): c = np.array([h >> 16, h >> 8 & 255, h & 255]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, t: a + (b - a) * t; ex = lambda a: a[..., None]
def tables(A): t = json.loads((HERE.parent / 'data/cars/surfaces.json').read_text()); return [tuple(x) for x in t['mats']], t['views']          # mats: r g b (linear) rough metal layer tiles/m bump lacquer rust dirt chip; views: side -> picture
def strips(A, f): im = np.asarray(Image.open(A / 'models/vehicles' / f).convert('RGB')); h = im.shape[0] // len(LAYERS); return [im[i * h:(i + 1) * h] for i in range(len(LAYERS))]
def at(tile, u, v):
    """a tile read at u, v (in tiles), smooth"""
    h, w = tile.shape[:2]; x = (u % 1) * w - .5; y = (v % 1) * h - .5; x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = ex((x - x0).astype(np.float32)); fy = ex((y - y0).astype(np.float32)); t = lambda a, b: tile[a % h, b % w]; return (t(y0, x0) * (1 - fx) + t(y0, x0 + 1) * fx) * (1 - fy) + (t(y0 + 1, x0) * (1 - fx) + t(y0 + 1, x0 + 1) * fx) * fy
def surfaces(out, A):
    C, N = strips(A, 'surf_c.webp'), strips(A, 'surf_n.webp')
    for i, l in enumerate(LAYERS):
        c = C[i].astype(np.float32) / 255 * 2; top = float(np.percentile(c, 99.5)); g = np.clip(c / max(top, 1), 0, 1)                       # relief for colour: 1 = the material's own
        texture(out, f'car/{l}_c', np.where(g <= .0031308, g * 12.92, 1.055 * g ** (1 / 2.4) - .055), 'color'); n = N[i]; texture(out, f'car/{l}_n', np.dstack([n[..., 0], 255 - n[..., 1], n[..., 2]]), 'normal'); r = (.84 + .32 * (n[..., 2] / 255.)); texture(out, f'car/{l}_s', np.dstack([np.full_like(r, 1), r / 1.16, np.ones_like(r), n[..., 2] / 255.]), 'surf', normals=n)
        texture(out, f'detail/car_{l}', fine(np.dstack([n[..., 0], 255 - n[..., 1], n[..., 2]]), *dict(paint=(.12, .4, .06), steel=(.8, .5, .12), mud=(1., .5, .5))[l]), 'plain') if l in ('paint', 'mud', 'steel') else 0
    rc = C[7].astype(np.float32) / 255; rn = N[7]; u, v = np.meshgrid(np.arange(1024) / 1024, np.arange(1024) / 1024); a = at(rc, u, v) ** 2; b = at(rc, u * 3, v * 3) ** 2; c = mix(a, b, .45) * [.80, .74, .70]; n = at(rn.astype(np.float32) / 255, u, v); c = mix(c, DUST, .12 * ex(n[..., 2])); texture(out, 'car/rusty_c', np.clip(c, 0, 1) ** (1 / 2.2), 'color'); texture(out, 'car/rusty_n', np.dstack([n[..., 0], 1 - n[..., 1], n[..., 2]]), 'normal'); texture(out, 'car/rusty_s', np.dstack([.7 + .3 * n[..., 2], .86 + .12 * (1 - n[..., 2]), np.ones_like(n[..., 2]), n[..., 2]]), 'surf')
    d = Image.open(A / 'models/vehicles/decals.webp').convert('RGBA').resize((2048, 1024), Image.LANCZOS); texture(out, 'car/decals', d, 'color', cut=.5); g = np.asarray(d).astype(np.float32) / 255; e = g[..., :3] ** 2 * [.55, 1., .50] * g[..., 3:]; texture(out, 'car/dash_g', np.clip(e, 0, 1) ** (1 / 2.2), 'color', size=(1024, 512))
    if skinned(A): texture(out, 'car/rustskin', Image.open(A / 'surface/rustskin.webp').convert('RGBA'), 'color')
    digits(out); m = Model('car/lamps'); p = np.array([[0, 0, 0], [.001, 0, 0], [0, .001, 0]], np.float32)
    for k in LAMPS:
        for on in (0, 1): m.add(p + [k * .002, on * .002, 0], None, None, [0, 1, 2], lamp(k, on), 0, keep=True)
    for on in (0, 1): m.add(p + [on * .002, .009, 0], None, None, [0, 1, 2], dash(on), 0, keep=True)
    for k in range(11): m.add(p + [k * .002, .006, 0], None, None, [0, 1, 2], digit(k), 0, keep=True)
    return m.write(out, lods=(1,))
def dash(on=0): return material('car.dash' + ('.on' if on else ''), color='car/decals', rough=.5, flags=CUT | DECAL | GLOW, glow='car/dash_g', glowPower=1.1 * on)      # dials and buttons; .on: lit from behind when the lamps burn
def skinned(A): return (Path(A) / 'surface/rustskin.webp').exists()
def digit(k): return material(f'car.digit.{k if k < 10 else "none"}', color=f'car/digit_{k}', tint=(1, 1, 1, 1), rough=.12, spec=.5, flags=GLOW, glow=f'car/digit_{k}', glowPower=1.6)
def digits(out):
    SEG = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 0]; A, B, C, D, E, F = (-.26, .62), (.26, .62), (.26, 0.), (.26, -.62), (-.26, -.62), (-.26, 0.); L = [(A, B), (B, C), (C, D), (D, E), (E, F), (F, A), (F, C)]; y, x = np.mgrid[0:128, 0:128]; px = (x + .5) / 128 - .5; py = (.5 - (y + .5) / 128) * 1.7
    for k, s in enumerate(SEG):
        r = np.full(px.shape, 9.)
        for i, (a, b) in enumerate(L):
            if s >> i & 1: dx, dy = b[0] - a[0], b[1] - a[1]; h = np.clip(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy), 0, 1); r = np.minimum(r, np.hypot(px - a[0] - dx * h, py - a[1] - dy * h))
        f = S(.10, .06, r)[..., None]; texture(out, f'car/digit_{k}', np.array([.10, .115, .125]) * (1 - f) + np.array([.80, .87, .90]) * f, 'color')
def lamp(k, on=0):
    n, c, r, g = LAMPS[k]; lens = k in (1, 2, 3, 15)
    return material(f'car.lamp.{n}.{"on" if on else "off"}', tint=(*(np.array(c) * (1 if on or not lens else .8)), 1), rough=r, metal={6: .82, 8: 1.}.get(k, 0.), spec=.6, normal='car/steel_n' if lens else '', uvScale=30 if lens else 1, bump=.6 if lens else 1, flags=GLOW if g else 0, glowPower=float(g) * on)
def bake(out, A, name, mats, views, tris):
    """tris: (corners' places n3x3, side per triangle, paint number, edge, dirt, ao, rank): one picture of 2048 for the whole paint"""
    st = STYLE[name]; T = 2048; sk = np.asarray(Image.open(A / f'models/vehicles/skin_{SKIN[name]}.webp').convert('RGBA').resize((T, T), Image.BICUBIC)).astype(np.float32) / 255; from PIL import ImageDraw; from scipy import ndimage as nd
    layers = {}; mi = Image.new('L', (T, T), 0); edge = Image.new('L', (T, T), 0); dirt = Image.new('L', (T, T), 128); up = Image.new('L', (T, T), 0); have = Image.new('L', (T, T), 0); D = [ImageDraw.Draw(x) for x in (mi, edge, dirt, up, have)]; uv, m, e, di, u, rank = tris
    for i in np.argsort(rank):
        q = [tuple(x) for x in uv[i] * T]
        for d, val in zip(D, (int(m[i]) * 100, int(e[i] * 255), int(di[i] * 255), int(max(0, u[i]) * 255), 255)): d.polygon(q, fill=val, outline=val)
    hv = np.asarray(have) > 0; near_ = nd.distance_transform_edt(~hv, return_distances=False, return_indices=True); fill = lambda im: np.asarray(im)[near_[0], near_[1]].astype(np.float32) / 255
    mi = np.round(np.asarray(mi)[near_[0], near_[1]] / 100).astype(int); edge = nd.gaussian_filter(fill(edge), 1.2); dirt = nd.gaussian_filter(fill(dirt), 5); up = nd.gaussian_filter(fill(up), 3)
    # where is this dot on the car, in metres: from the view it belongs to
    px, py = np.meshgrid((np.arange(T) + .5) / T, (np.arange(T) + .5) / T); own = np.zeros((T, T), int); cx = np.zeros((T, T), np.float32); cy = np.zeros((T, T), np.float32); im = Image.new('L', (T, T), 0); dr = ImageDraw.Draw(im)
    side = tris[6] if len(tris) > 6 else None; order = np.argsort(rank); s_ = SIDES[name]
    for i in order: dr.polygon([tuple(x) for x in uv[i] * T], fill=int(s_[i]) + 1)
    sd = np.asarray(im)[near_[0], near_[1]].astype(int) - 1; V = np.array(views); cx = ((px - V[sd, 2]) / V[sd, 0]).astype(np.float32); cy = ((py - V[sd, 3]) / V[sd, 1]).astype(np.float32); high = np.where(sd == 2, 1.4, cy); C = [x.astype(np.float32) / 255 for x in strips(A, 'surf_c.webp')]; N = [x.astype(np.float32) / 255 for x in strips(A, 'surf_n.webp')]
    tx, ty = cx, -cy; dt = at(N[0], tx * 1.7, ty * 1.7); dc = at(C[0], tx * 1.7, ty * 1.7) * 2; rs = at(N[7], tx * 1.55 + .37, ty * 1.55 + .37); md = at(N[9], tx * 1.5 + .13, ty * 1.5 + .13); big = at(N[0], tx * .36 + .7, ty * .36 + .7); coat = st['coat']; P_ = np.stack([lin(h) for h in st['paint']]); col = P_[mi].astype(np.float32); rough = np.array([mats[k][1][3] for k in range(3)])[mi]; gc = np.array([mats[k][1][8] for k in range(3)])[mi]; metal = np.full((T, T), coat[0], np.float32)
    col = col * mix(1, dc, .55); rough = rough * (.84 + .32 * dt[..., 2]) if not coat[0] else np.full_like(rough, coat[1]); chalk = st['fade'] * np.clip(.30 + up * .85 + (big[..., 2] - .5) * .30, 0, 1); lum = ex(col @ np.array([.3, .6, .1], np.float32)); col = mix(col, mix(lum, col, .74) * 1.13 + .012, ex(chalk)); rough = mix(rough, .70, chalk * .8); gc = gc * (1 - chalk * .8)
    pe = S(.0, .10, sk[..., 2] + (rs[..., 2] - .5) * .30 - .52); lum = ex(col @ np.array([.3, .6, .1], np.float32)); col = mix(col, mix(lum, col, .55) * 1.28 + .035, ex(pe)); rough = mix(rough, .78, pe); gc = gc * (1 - pe); metal = metal * (1 - pe * .6); col = mix(col, col * [.80, .56, .36], ex(np.clip(sk[..., 1] * (.45 + st['rust']) * 1.1 * (.55 + .9 * dt[..., 2]), 0, .85)))
    eat = skinned(A); likely = S(.30, .95, edge * .92 * (.50 + st['wear'])) * .85
    wear = (0 if eat else 1) * S(.62, .74, edge * .92 * (.50 + st['wear']) + (rs[..., 2] - .5) * .62); under = mix(np.array([.17, .165, .16]), np.array([.10, .045, .022]), ex(S(.35, .6, big[..., 2] + st['rust'] * .2))); col = mix(col, under, ex(wear)); gc *= 1 - wear; rough = mix(rough, .72, wear); metal = mix(metal, .15, wear)
    ra = sk[..., 0] * (.40 + st['rust']) + edge * st['rust'] * .16; ru = S(0, 1, (rs[..., 2] + .02 - (1 - ra - .06)) / .12) * (ra > .02) * (0 if eat else 1); halo = (0 if eat else 1) * S(0, 1, (rs[..., 2] - (1 - ra * 1.5 - .26)) / (ra * .5 + .31)) * (1 - ru) * np.minimum(ra * 3, 1); rc = at(C[7], tx * 1.55 + .37, ty * 1.55 + .37) ** 2; rc2 = at(C[7], tx * 5.3, ty * 5.3) ** 2; rc = mix(rc, rc2, .45) * [.80, .74, .70]; col = mix(col, col * [.80, .55, .36], ex(halo * .75)); col = mix(col, rc, ex(ru)); rough = mix(rough, .94, np.maximum(ru, halo * .4)); metal *= 1 - ru; gc *= 1 - np.maximum(ru, halo * .7)
    film = np.clip(st['dirt'] * (dirt * .95 + .08) * (.55 + .25 * big[..., 2] + .6 * md[..., 2]) * sk[..., 3] * 2, 0, .90) * (1 - ru * .4); low = S(.62, .28, high + (md[..., 2] - .5) * .35) * st['mud'] * 1.3; film = np.clip(np.maximum(film, low), 0, .92); col = mix(col, DUST * ex(.75 + .5 * md[..., 2]), ex(film)); rough = mix(rough, .94, film); metal *= 1 - film; gc *= 1 - np.minimum(1, film * 1.7)
    if st['salt']: sa = st['salt'] * S(.95, .45, high) * S(.45, .75, sk[..., 3] + (md[..., 2] - .5) * .5); col = mix(col, np.array([.46, .45, .43]), ex(sa * .55)); rough = mix(rough, .8, sa)
    rough = mix(rough, .14, np.clip(gc, 0, 1) * .62)                                               # the lacquer on top: one shine for two
    nr = (dt[..., :2] * 2 - 1) * .10; nr = mix(nr, (rs[..., :2] * 2 - 1), ex(ru)); wave = (big[..., :2] * 2 - 1) * coat[3]; nr = nr + wave; step = nd.gaussian_filter(ru + film * .25, .8); nr[..., 0] += np.gradient(step, axis=1) * .35; nr[..., 1] += np.gradient(step, axis=0) * .35; n = np.dstack([nr[..., 0], -nr[..., 1], np.ones((T, T))]); n /= np.linalg.norm(n, axis=2, keepdims=True); n = n * .5 + .5
    c = np.clip(col, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); c = np.dstack([c, np.clip((nd.gaussian_filter(ra, 1.5) - .16) / .84, 0, 1)]) if eat else c; texture(out, f'car/{name}_c', c, 'color', size=2048 if name in ('van', 'pickup', 'suv') else 1024); texture(out, f'car/{name}_n', n, 'normal', size=1024); texture(out, f'car/{name}_s', np.dstack([np.ones((T, T)), np.clip(rough, .08, 1), np.clip(metal, 0, 1), likely if eat else rs[..., 2]]), 'surf', size=1024 if name in ('van', 'pickup', 'suv') else 512, normals=n)
SIDES = {}; out_A = ['']; LINED = {'pickup': ((-.90, .52, -.10), (.90, 1.80, 1.05))}; PANES = {'windshield', 'glassL', 'glassR', 'glassL2', 'glassR2', 'glassBL', 'glassBR'}; PANE_DIRT = {'van': .85, 'pickup': 1., 'suv': .35, 'truck': .75}
def car(out, A, name):
    out_A[0] = A; mats, V = tables(A); g = glb(A / f'models/vehicles/{LIKE.get(name, name)}.glb'); views = V[LIKE.get(name, name)]; st = STYLE[name]; m = Model('car/' + name); m.piece('body'); bones = []; idxOf = {}
    for o in g.nodes:
        if o.name.startswith('bone'): b = o.name.split(':')[1]; e = o.extras; W = np.eye(4); W[:3, :3] = np.array(e['R']).reshape(3, 3); W[:3, 3] = e['at']; idxOf[b] = len(bones); bones.append((b, W, e.get('up') or None, e.get('tag')))
    for b, W, up, tag in bones:
        if tag == 'hand': m.point('hand.' + b.replace('hand_', ''), W, up or -1)
        elif b != 'body': m.piece(b, W, up or 'body')
    z, tr, rad = WHEELS[name]; spots = []
    if 'hub0' not in idxOf:
        for i in range(len(z) * 2): sd = -1 if i % 2 == 0 else 1; a = i // 2; spots.append((f'hub{i}', trs((sd * tr[a], rad[a], z[a])), sd)); m.piece(*spots[-1][:2], 'body')
    names = [b[0] for b in bones]; rust = st['rust']; paint = []; used = {}
    def solid(d, level, pc, W, wheel=0):
        M_ = d['joints'][:, 1].astype(int); f = d['idx'].reshape(-1, 3); mk = d['col']; mk = np.concatenate([mk, np.zeros((len(mk), 1))], 1) if mk.shape[1] == 3 else mk
        B = d['joints'][:, 0].astype(int)[f[:, 0]]; mat = M_[f[:, 0]]; fm = mk[f].mean(1)
        for b in np.unique(B):
            for k in np.unique(mat[B == b]):
                s = (B == b) & (mat == k); key, r = mats[k]; painted = k < 3 or min(r[0], r[1]) > .99; piece = pc if pc is not None else m.piece(names[b]) if names[b] != 'body' else 0; Wi = np.linalg.inv(m.pieces[piece]['rest']) if pc is None else np.eye(4)
                ra = fm[:, 3] * r[9] * (.45 + rust) + fm[:, 1] * r[9] * rust * .16; parts = [(s, 0)] if painted else [(s & (ra <= .42), 0), (s & (ra > .42), 1)]
                for sel, rusty in parts:
                    if not sel.any(): continue
                    tri = f[sel]; u, inv = np.unique(tri, return_inverse=True); inv = inv.reshape(-1, 3); p, n = d['pos'][u], d['nrm'][u]; msk = mk[u]; col = np.ones((len(u), 4), np.float32); col[:, 0] = np.clip(msk[:, 0], .06, 1); col[:, 1] = 1 - .6 * msk[:, 1] * (0 if painted else 1); uv = d['uv'][u]
                    if painted and not wheel:
                        gn = np.cross(p[inv[:, 1]] - p[inv[:, 0]], p[inv[:, 2]] - p[inv[:, 0]]); gn /= np.maximum(np.linalg.norm(gn, axis=1, keepdims=True), 1e-12); a = np.abs(gn); sd = np.where(a[:, 1] > np.maximum(a[:, 0], a[:, 2]), 2, np.where(a[:, 0] > a[:, 2], np.where(gn[:, 0] < 0, 0, 1), np.where(gn[:, 2] < 0, 3, 4)))
                        key2 = inv.ravel().astype(np.int64) * 5 + np.repeat(sd, 3); w, inv2 = np.unique(key2, return_inverse=True); src = w // 5; sid = w % 5; R = np.array(views)[sid]; q = p[src]; c2 = np.where((sid < 2)[:, None], q[:, [2, 1]], np.where((sid == 2)[:, None], q[:, [2, 0]], q[:, [0, 1]])); uv = c2 * R[:, :2] + R[:, 2:]; p, n, col, msk = p[src], n[src], col[src], msk[src]; inv = inv2.reshape(-1, 3).astype(np.uint32)
                        c = p[inv].mean(1); rank = np.where(sd == 0, -c[:, 0], np.where(sd == 1, c[:, 0], np.where(sd == 2, c[:, 1], np.where(sd == 3, -c[:, 2], c[:, 2])))); 
                        if level == 0: paint.append((uv[inv], np.full(len(inv), min(k, 2) if k < 3 else 0), msk[inv, 1].mean(1), msk[inv, 2].mean(1), gn[:, 1], rank, sd))
                        mm = material(f'car.{name}.paint', color=f'car/{name}_c', normal=f'car/{name}_n', surf=f'car/{name}_s', detail='detail/car_paint', detailScale=24., bump=1., flags=DETAIL | (EATEN if skinned(out_A[0]) else 0), glow='car/rustskin' if skinned(out_A[0]) else '')
                    elif rusty: mm = material('car.rusty', color='car/rusty_c', normal='car/rusty_n', surf='car/rusty_s', uvScale=1.55, metal=0.)
                    else:
                        l = LAYERS[int(r[5])]; film = float(np.clip(st['dirt'] * r[10] * (fm[sel, 2].mean() * .95 + .08) * .95 * S(.0, .55, fm[sel, 0].mean()), 0, .8)); film = round(film * 8) / 8; t = np.array(r[:3]) if k > 2 else lin(st['paint'][k]); t = t * (1 - film) + DUST * film; norm = LAYNORM[int(r[5])]
                        mm = material(f'car.{key}', color=f'car/{l}_c', normal=f'car/{l}_n', surf=f'car/{l}_s', tint=(*np.clip(t * norm, 0, 1), 1), rough=min(1, mix(r[3], .94, film) * 1.16), metal=r[4] * (1 - film), uvScale=r[6], bump=max(.3, r[7]), flags=CLOTH if l in ('cloth', 'carpet') else 0)
                    if painted and not wheel and pc is None and names[b] == 'body' and name in LINED:           # the sheet metal is one skin, seen from outside only: behind the seats it gets a lining, or one looks through the wall
                        lo, hi = np.array(LINED[name]); q = p[inv].mean(1); t2 = np.all((q > lo) & (q < hi), 1) & ((gn[:, 2] > .45) | (np.abs(gn[:, 0]) > .5) | (gn[:, 1] > .5))
                        if t2.any(): u2, i2 = np.unique(inv[t2], return_inverse=True); q = p[u2] - n[u2] * .009; w2 = np.where(np.abs(n[u2]).argmax(1)[:, None] == 0, q[:, [2, 1]], np.where(np.abs(n[u2]).argmax(1)[:, None] == 1, q[:, [2, 0]], q[:, [0, 1]])); r2 = mats[22][1]; m.add(q, -n[u2], w2, i2.reshape(-1, 3)[:, ::-1].copy(), material('car.lining', color='car/cloth_c', normal='car/cloth_n', surf='car/cloth_s', tint=(.16, .135, .10, 1), rough=1., uvScale=r2[6], bump=.8, flags=CLOTH), 0, col=np.tile(np.array([[.42, 1, 1, 1]], np.float32), (len(u2), 1)), level=level)
                    if pc is None: p, n = transform(Wi, p, n)
                    if wheel: p, n = transform(W, p, n)
                    m.add(p, n, uv, inv, mm, piece, col=col, level=level)
    def rest(d, kind, level, pc, W):
        f = d['idx'].reshape(-1, 3); j = d['joints'].astype(int); B = j[f[:, 0], 0]; Y = j[f[:, 0], 1] if kind == 'lamp' else np.zeros(len(f), int); Q = j[f[:, 0], 2]
        for b in np.unique(B):
            piece = pc if pc is not None else m.piece(names[b]) if names[b] != 'body' else 0; Wi = np.linalg.inv(m.pieces[piece]['rest']) if pc is None else W
            for y in np.unique(Y[B == b]):
                for q in np.unique(Q[(B == b) & (Y == y)]):
                    s = (B == b) & (Y == y) & (Q == q); u, inv = np.unique(f[s], return_inverse=True); p, n = transform(Wi, d['pos'][u], d['nrm'][u]); uv = d['uv'][u]
                    if kind == 'lamp': mm = lamp(int(y))
                    elif kind == 'print' and q == 2:                                       # the speed in figures: three cells (hundreds, tens, ones), each a part with a material of its own, to be changed for car.digit.0 .. 9 or .none
                        lo, hi = uv.min(0), uv.max(0); fit = np.linalg.lstsq(np.c_[(uv - lo) / (hi - lo), np.ones(len(uv))], p, rcond=None)[0]          # one flat sheet in the source: a place for every point of it
                        for cell in range(3):
                            t = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32); at_ = np.c_[(t[:, 0] + cell) / 3, t[:, 1], np.ones(4)] @ fit; i2 = np.array([0, 1, 2, 0, 2, 3]); i2 = i2 if np.dot(np.cross(at_[1] - at_[0], at_[2] - at_[0]), n[0]) > 0 else i2[::-1].copy()
                            m.add(at_.astype(np.float32), np.repeat(n[:1], 4, 0), np.stack([t[:, 0], 1 - t[:, 1]], 1), i2, dict(digit(0 if cell == 2 else 10), name=f'car.speed.{cell}'), piece, level=level, keep=True)
                        continue
                    elif kind == 'print': uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1); mm = dash() if q else material('car.print', color='car/decals', rough=.5, flags=CUT | DECAL)
                    else: q = q % 8; mm = {2: material('car.glass.dark', tint=(.02, .022, .022, .55), rough=.05, spec=.6, flags=GLASS), 3: material('car.glass.plastic', tint=(.35, .35, .33, .25), rough=.2, spec=.5, flags=GLASS), 4: material('car.glass.lens', tint=(.75, .78, .78, .12), rough=.04, spec=.6, flags=GLASS), 1: material('car.glass.dial', tint=(.6, .6, .6, .06), rough=.04, spec=.05, flags=GLASS)}.get(int(q), material('car.glass', tint=(.045, .06, .05, .16), rough=.04, spec=.6, flags=GLASS))
                    m.add(p, n, uv, inv, mm, piece, level=level, keep=True, col=film(names[b], d['pos'][u]) if kind == 'glass' and names[b] in PANES else None)
    def film(b, p):
        "how dirty a window is at every corner (the shader makes specks and streaks of it): what the wipers do not reach, the lower edge, everything at the back"
        lo, hi = p[:, 1].min(), p[:, 1].max(); low = 1 - (p[:, 1] - lo) / max(hi - lo, 1e-3)
        if b == 'windshield':
            clean = np.zeros(len(p))
            for w in ('wiperL', 'wiperR'):
                if w not in idxOf: continue
                q = transform(np.linalg.inv(bones[idxOf[w]][1]), p); r = np.hypot(q[:, 0], q[:, 1]); a = np.arctan2(q[:, 1], q[:, 0]); clean = np.maximum(clean, S(.13, .20, r) * S(.67, .60, r) * S(-.10, .05, a) * S(1.86, 1.70, a))
            k = .92 - .74 * clean
        else: k = (.70 if b in ('glassBL', 'glassBR') else .34) + .30 * low ** 2
        c = np.ones((len(p), 4), np.float32); c[:, 1] = 0; c[:, 2] = 1 - np.clip(k * PANE_DIRT.get(name, .7), .01, 1); return c
    done = set()
    for o in g.nodes:
        if o.mesh is None: continue
        part, kind = o.name.split(':')[0], o.name.split(':')[-1]; l = int(part[-1])
        for lv in ([l] if l == 0 else [l + 1]):                                                    # levels: 0 fine, 1 made here between the first two, 2 and 3 by hand
            for d in g.prims(o):
                d['nrm'] = d['nrm'] / np.maximum(np.linalg.norm(d['nrm'], axis=1, keepdims=True), 1e-6)
                if name == 'van' and 'slide' in idxOf and not part.startswith('wheel'):   # the sliding door was a hand's breadth short: its front edge goes to the cab door, a finger away as on the other side
                    w = np.where(d['joints'][:, 0].astype(int) == idxOf['slide'], 1 - np.clip(d['pos'][:, 2] / .13, 0, 1), 0); d['pos'] = d['pos'].copy(); d['pos'][:, 2] -= (.088 * w).astype(d['pos'].dtype)
                    if 'cab' in idxOf: x = d['pos'][:, 0]; w = (d['joints'][:, 0].astype(int) == idxOf['cab']) & (np.abs(x) > .74) & (d['pos'][:, 2] > -.14) & (d['pos'][:, 2] < .20) & (d['pos'][:, 1] > 1.0); d['pos'][:, 0] = np.where(w, x - np.sign(x) * .085, x)      # the belts and their reels stood out through the pillar
                if name == 'van' and not part.startswith('wheel'):                         # the outer corner of the mud flaps stood out through the arch as a small black triangle
                    x, y, z_ = d['pos'].T; w = (np.abs(x) > .72) & (y < .49) & (z_ > 2.07) & (z_ < 2.13) & (d['joints'][:, 0].astype(int) == idxOf.get('body', 0)); d['pos'] = d['pos'].copy(); d['pos'][w, 0] -= np.sign(x[w]) * .045
                    x, y, z_ = d['pos'].T; w = (np.abs(x) > .77) & (y > 1.862) & (y < 1.8865) & (z_ > 2.15) & (z_ < 2.58) & (d['joints'][:, 0].astype(int) == idxOf.get('body', 0)); d['pos'][w, 0] -= np.sign(x[w]) * .034     # torn leaves of the drip rail go behind the strip
                    if kind == 'car' and part[0] != 'w' and not (part, 'eaves') in done: done.add((part, 'eaves')); d = eaves(d, idxOf.get('body', 0), g if l == 0 else None)
                if part.startswith('wheel'):
                    for n_, W, sd in spots:
                        R = np.diag([sd, 1., sd, 1.]); (solid(d, lv, m.names[n_], R, 1) if kind == 'car' else rest(d, kind, lv, m.names[n_], R))
                else: solid(d, lv, None, None) if kind == 'car' else rest(d, kind, lv, None, None)
    if name == 'truck': bars(m)
    if paint: SIDES[name] = np.concatenate([p[6] for p in paint]); bake(out, A, name, mats, views, [np.concatenate([p[i] for p in paint]) for i in range(6)])
    from cook_robots import thin
    for n in [n for n in m.nets if n['level'] == 0]:
        q = dict(n, level=1, joints=np.zeros((len(n['pos']), 4)), weights=np.zeros((len(n['pos']), 4)))
        if len(q['idx']) > 90: thin(q, .42, 5.)
        q['joints'] = q['weights'] = None
        if len(q['idx']): m.nets.append(q)
    size = 5. if name != 'atv' else 2.; return m.write(out, errors=[0, .004, .012, .05])
EAVES = []
def eaves(d, body, first):
    """the van stood open by a finger: along the drip rail over the sides, round the corners and over the back doors. A strip of sheet behind the edges closes it; its line is measured at the finest level"""
    if first is not None or not EAVES:
        EAVES.clear(); f = d['idx'].reshape(-1, 3); t = d['pos'][f]; t = t[(t[..., 1].max(1) > 1.8) & (t[..., 0].min(1) > .6)]; st = []
        for z in np.linspace(-1.02, 2.58, 25):
            e = t[(t[..., 2].min(1) < z) & (t[..., 2].max(1) > z)]; q = []
            for i in range(3):
                a, b = e[:, i], e[:, (i + 1) % 3]; k = (a[:, 2] - z) * (b[:, 2] - z) < 0; q.append(a[k] + (b[k] - a[k]) * ((z - a[k, 2]) / (b[k, 2] - a[k, 2]))[:, None])
            q = np.concatenate(q); lo, hi = (q[(q[:, 1] > y0) & (q[:, 1] < y1), 0] for y0, y1 in ((1.835, 1.862), (1.875, 1.905)))
            if len(lo) and len(hi): st.append((lo.max() - .009, hi.max() - .005, z))
        s = np.array(st); s[1:-1, :2] = (s[:-2, :2] + 2 * s[1:-1, :2] + s[2:, :2]) / 4; b_, t_, _ = s[-1]; EAVES.extend([(b, 1.838, t, 1.896, z) for b, t, z in s] + [(b_, 1.835, t_, 1.900, 2.635), (b_ - .006, 1.832, t_ - .004, 1.905, 2.668), (b_ - .022, 1.830, t_ - .018, 1.910, 2.684), (b_ - .05, 1.828, t_ - .05, 1.915, 2.687), (.0, 1.828, .0, 1.915, 2.687)])
    L = np.array(EAVES, np.float32); n = len(L); P = np.concatenate([np.stack([L[:, 0], L[:, 1], L[:, 4]], 1), np.stack([L[:, 2], L[:, 3], L[:, 4]], 1)]); g = np.gradient(L[:, [0, 4]], axis=0); m = np.stack([g[:, 1], 0 * g[:, 0], -g[:, 0]], 1); m /= np.linalg.norm(m, axis=1, keepdims=True); m = np.concatenate([m, m]); i = np.arange(n - 1); I_ = np.concatenate([np.stack([i, i + n, i + 1], 1), np.stack([i + 1, i + n, i + n + 1], 1)]); parts = []
    for sx in (1, -1):
        for out_ in (1, -1):
            Q = (P - m * (.0015 * (out_ < 0))) * [sx, 1, 1]; N = m * [sx, 1, 1] * out_; c = np.cross(Q[I_[0, 1]] - Q[I_[0, 0]], Q[I_[0, 2]] - Q[I_[0, 0]]) @ N[I_[0, 0]]; parts.append((Q, N, I_ if c > 0 else I_[:, ::-1]))
    base = len(d['pos']); add = {k: [] for k in ('pos', 'nrm')}; ix = []; at_ = base
    for Q, N, J in parts: add['pos'].append(Q); add['nrm'].append(N); ix.append(J + at_); at_ += len(Q)
    c = at_ - base; e = dict(d); full = dict(col=[.75, .12, .35, .10], uv=[0, 0])
    for k in ('pos', 'nrm'): e[k] = np.concatenate([d[k], np.concatenate(add[k]).astype(d[k].dtype)])
    for k in ('col', 'uv'): w = d[k].shape[1]; e[k] = np.concatenate([d[k], np.tile(np.array((full[k] + [0, 0])[:w], d[k].dtype), (c, 1))])
    j = np.zeros((c, d['joints'].shape[1]), d['joints'].dtype); j[:, 0] = body; e['joints'] = np.concatenate([d['joints'], j]); e['idx'] = np.concatenate([d['idx'].ravel(), np.concatenate(ix).ravel().astype(d['idx'].dtype)]); return e
def tube(a, b, r, n=14):
    a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); x = np.cross(d, [0, 1, .1]); x /= np.linalg.norm(x); y = np.cross(d, x); t = np.linspace(0, 2 * np.pi, n + 1); q = np.cos(t)[:, None] * x + np.sin(t)[:, None] * y; L = np.linalg.norm(b - a); P_ = [a + q * r, b + q * r]; N_ = [q, q]; U = [np.stack([t / 6.283 * r * 6.283, np.full(n + 1, h)], 1) for h in (0, L)]; I_ = [(i, n + 1 + i, i + 1) for i in range(n)] + [(i + 1, n + 1 + i, n + 2 + i) for i in range(n)]; k = 2 * n + 2
    for e, c, s in ((0, a, -1), (1, b, 1)): P_ += [c[None], c + q * r]; N_ += [d[None] * s, np.repeat(d[None] * s, n + 1, 0)]; U += [np.zeros((1, 2)), q[:, :2] * r]; I_ += [(k, k + 1 + i, k + 2 + i) if s < 0 else (k, k + 2 + i, k + 1 + i) for i in range(n)]; k += n + 2
    P_, N_, I_ = np.concatenate(P_), np.concatenate(N_), np.array(I_); g = np.cross(P_[I_[:, 1]] - P_[I_[:, 0]], P_[I_[:, 2]] - P_[I_[:, 0]]); f = (g * N_[I_].mean(1)).sum(1) < 0; I_[f] = I_[f][:, ::-1]; return P_, N_, np.concatenate(U), I_
def bars(m):
    "a push bar of steel tube before the grille"
    v = np.concatenate([n['pos'] for n in m.nets if n['level'] == 0 and n['piece'] in (0, m.names.get('bumperF', 0), m.names.get('hood', 0))]) if 'pos' in m.nets[0] else None; z = float(v[:, 2].min()) - .06 if v is not None else -2.52; mt = material('car.blacksteel', color='car/cast_c', normal='car/cast_n', surf='car/cast_s', tint=(.05, .05, .05, 1), rough=.62, metal=.2, uvScale=3., bump=.6)
    for a, b, r in [((-.42, .34, z), (-.42, 1.02, z), .030), ((.42, .34, z), (.42, 1.02, z), .030), ((-.70, .46, z + .02), (.70, .46, z + .02), .030), ((-.70, .96, z + .06), (.70, .96, z + .06), .030), ((-.42, .70, z), (.42, .70, z), .024), ((-.70, .46, z + .02), (-.70, .96, z + .06), .030), ((.70, .46, z + .02), (.70, .96, z + .06), .030), ((-.42, .40, z), (-.42, .42, z + .35), .034), ((.42, .40, z), (.42, .42, z + .35), .034)]:
        P_, N_, U, I_ = tube(a, b, r); [m.add(P_, N_, U, I_, mt, 0, level=l) for l in (0, 2, 3)]
LAYNORM = None
def norms(A):
    global LAYNORM
    LAYNORM = [max(1., float(np.percentile(c.astype(np.float32) / 255 * 2, 99.5))) for c in strips(A, 'surf_c.webp')]
def jobs(A): return ['surfaces', *STYLE]
def one(job, out, assets, data):
    A = Path(assets); norms(A); return surfaces(out, A) if job == 'surfaces' else car(out, A, job)
