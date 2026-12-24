"""People: 21 dressed bodies with heads, the player's pieces and faces, and how they walk.
Sources: data/people (from the first version by tools/export/people.mjs + people_pack.py) and ../assets/models (cloth pictures, walking clips). One shared skeleton of 57 bones; every bone's rest has no rotation, so bone pose = place + turn against the standing pose."""
import json, lzma, hashlib, io, struct, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
import lf, cooklib as cl, palms
INPUTS = ['assets/models/people*', 'assets/models/you/*', 'data/../tools/palms.py']
CUT, TWO, SKIN, HAIR, CLOTH, DETAIL = 1, 2, 8, 16, 32, 512
_S = None
def shapes(data):
    global _S
    if _S is None:
        b = lzma.decompress((Path(data) / 'people/people.xz').read_bytes()); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); _S = (H, memoryview(b)[4 + n:])
    return _S
def get(data, name):
    H, b = shapes(data); j = dict(H['things'][name]); A = {k: np.frombuffer(b, t, c, o) for k, (o, c, t) in j.pop('arrays').items()}; r = dict(pos=A['pos'].reshape(3, -1).T / 16000., nor=A['nor'].reshape(3, -1).T / 127., uv=A['uv'].reshape(2, -1).T / 65535., si=A['si'].reshape(4, -1).T, sw=A['sw'].reshape(4, -1).T, part=A['part'].reshape(4, -1).T); r['lods'] = [np.cumsum(A[f'lod{i}'].astype(np.int64)) for i in range(9) if f'lod{i}' in A]; return j, lit(r)
def pics(path):                                                                                   # colour and normal picture out of a piece's own file
    b = Path(path).read_bytes(); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); return H, [np.asarray(Image.open(io.BytesIO(b[4 + n + o:4 + n + o + l])).convert('RGB'), np.float32) / 255 for o, l in (H['color'], H['normal'])]
def same(P, n): p = P / n; return p if p.exists() else P / n.replace('you.', '').replace('orrin2', 'orrin')   # who is in the game twice has one picture
lum = lambda a: (a[..., :3] * [.25, .62, .13]).sum(-1, keepdims=True)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
rgba = lambda c, a=None: (np.concatenate([np.clip(c, 0, 1), np.ones(c.shape[:2] + (1,)) if a is None else a], -1) * 255 + .5).astype(np.uint8)
def surface(out, name, rough, metal=0., thin=0., size=None, occ=1.): s = np.stack(np.broadcast_arrays(occ, rough, metal, thin), -1); cl.texture(out, name, (np.clip(s, 0, 1) * 255 + .5).astype(np.uint8), 'surf', size=size)
def noise(h, w, r, seed): g = np.random.default_rng(seed).random((max(2, h // r), max(2, w // r))); return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
# ---- pictures
PICS = Path(__file__).resolve().parent.parent / 'data/people'; FAR = ('wade', 'tully', 'carla', 'erik', 'cole', 'jun', 'luis', 'dana', 'fitch', 'beck', 'harlan', 'micah', 'thib', 'ruth', 'orrin')   # mostly seen from some metres
WOVEN = {}
SKINNY = np.array([.50, .335, .245]); BODY = np.array([.60, .40, .30])                            # the skin in the pictures of pieces and of whole bodies stands at these; the tone of each man is a tint on it
def fair(c):                                                                                      # skin is never as orange as those scans: red : green at most 1.62, green : blue at most 1.62 (light skin in daylight 1.45 to 1.75)
    c = np.asarray(c, float).copy(); a, b = c[..., 0] / np.maximum(c[..., 1], 1e-6), c[..., 1] / np.maximum(c[..., 2], 1e-6); c[..., 1] *= np.maximum(1, a / 1.62) ** .85; c[..., 2] *= np.maximum(1, a / 1.62) ** .85 * np.maximum(1, b / 1.62) ** .8
    g = lum(c); return c * np.minimum(1, (.172 / np.maximum(g, 1e-4)) ** .8)                         # and nobody who stands outside all autumn is as pale as in the studio: the light faces went white in the sun
def skin_mask(A, h, w, lod=0):                                                                    # where the picture is skin: painted from the triangles
    p = A['part']; t = A['lods'][lod].reshape(-1, 3); im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); uv = A['uv'] * [w, h]
    for x in t[(p[t, 0] > 127).sum(1) > 1]: d.polygon([tuple(q) for q in uv[x]], fill=255, outline=255)
    return np.asarray(im) > 0
def evened(L, m, goal):                                                                           # the skin part of a picture brought to the given middle colour, its own marks and shadows stay
    if not m.any(): return L
    from scipy.ndimage import gaussian_filter; k = gaussian_filter(m.astype(np.float32), 1.5)[..., None]; q = np.where(m, 1., 0.)[..., None]; k = np.maximum(k, q); return L * (1 - k) + np.minimum(L / np.median(L[m], 0) * goal, 1) * k
def lash_picture(out, data): c = np.asarray(Image.open(Path(data) / 'people/joy.face_c.webp').convert('RGBA')); c = c[c.shape[0] * 7 // 8:].copy(); c[..., :3] = [30, 24, 20]; c[:, :c.shape[1] // 4, 3] = 0; cl.texture(out, 'people/lash', c, 'color', cut=.35)
def lash_uv(A): uv = A['uv'].copy(); y = A['part'][:, 1]; m = (y > 190) & (y < 219) & (y != 205) & (y != 215); uv[m, 1] = (uv[m, 1] - .875) * 8; return uv
def cloth_pictures(out, assets, data, pid):
    H, (c, n) = pics(f'{assets}/models/you/{pid}.bin'); h, w = c.shape[:2]; bare = pid.startswith('hands-bare'); L = lin(c); mask = skin_mask(get(data, 'you.' + pid)[1], h, w); own = L
    if not bare: L = (lum(L) + (L - lum(L)) * .64) * [.72, .72, .73]                               # real work clothes are darker and greyer than their pictures
    wear = noise(h, w, max(w // 40, 2), 5) * .6 + noise(h, w, max(w // 160, 2), 6) * .4; L = L * (.86 + .28 * wear[..., None]); r = n[..., 2]
    if _CLOTH[0] and not bare and pid.split('-')[0] in ('top', 'legs', 'feet', 'pack', 'vest'):       # three weeks in the woods
        soil, rub = used(get(data, 'you.' + pid)[1], shapes(data)[0]['rig']['bind'], pid, h, w); m1 = noise(h, w, max(w // 24, 2), 51) * .5 + noise(h, w, max(w // 90, 2), 52) * .3 + noise(h, w, max(w // 400, 1), 53) * .2; q = np.clip((soil * 1.5 - m1) * 1.6, 0, 1)[..., None] * .36; earth = np.array([.075, .056, .038]); L = L * (1 - q) + (earth + L * .25) * q
        q = np.clip((rub * 1.35 - m1 * .9) * 1.5, 0, 1)[..., None] * (.06 if 'shell' in pid or 'cold' in pid else .15); L = L * (1 - q) + (lum(L) * 1.25 + .030) * [1, .98, .92] * q
    if not bare: L = np.where(mask[..., None], evened(own, mask, SKINNY), L)
    if bare: L = L / np.median(L[mask], 0) * SKINNY * (.93 + .14 * noise(h, w, max(w // 260, 1), 8)[..., None] * [1.0, 1.05, 1.05]); r = np.clip(r * (.9 + .25 * np.asarray(Image.fromarray((noise(h, w, max(w // 300, 1), 9) * 255).astype(np.uint8)).resize((r.shape[1], r.shape[0])), np.float32) / 255), .34, .8)
    near = pid.split('-')[0] == 'hands' or pid in ('top-wool', 'top-canvas', 'top-flannel'); big = lambda a, m=1024: (min(a.shape[1], m), min(a.shape[0], m)); cl.texture(out, f'people/{pid}', rgba(srgb(L)), 'color', size=big(c, 2048 if near else 1024)); cl.texture(out, f'people/{pid}_n', rgba(np.dstack([n[..., :2], np.ones_like(n[..., 0])])), 'normal', flip=True, size=big(n, 2048 if pid.startswith('hands') else 1024) if near else tuple(max(4, x // 2) for x in big(n)))   # sleeves and gloves lie at the eye all evening; what is finer comes from the weave
    metal = 0. if bare else ss(.42, .30, n[..., 2]) * .75; surface(out, f'people/{pid}_s', r, metal, .3 if bare else 0., size=(max(4, n.shape[1] // 2), max(4, n.shape[0] // 2)))
def body_pictures(out, assets, data, look):
    c = np.asarray(Image.open(f'{assets}/models/people-{look}_c.webp').convert('RGB'), np.float32) / 255; n = np.asarray(Image.open(f'{assets}/models/people-{look}_n.jpg').convert('RGB'), np.float32) / 255; who = next(k for k, j in shapes(data)[0]['things'].items() if k.endswith('.body') and j['kind'] == look); A = get(data, who)[1]; L = lin(c); m3 = skin_mask(A, *c.shape[:2], 3); far_ = skin_mask(A, *c.shape[:2], 2) & ~m3; L = evened(L, m3, BODY); L = evened(L, far_, BODY)
    if far_.any(): L = L.copy(); L[far_] = L[far_] * .4 + np.median(L[far_], 0) * .6   # the head of the coarsest level has a place of its own in the picture: it was left dark red
    cl.texture(out, f'people/{look}', rgba(srgb(L)), 'color', size=1024 if look == 'officer' else 2048); cl.texture(out, f'people/{look}_n', rgba(np.dstack([n[..., :2], np.ones_like(n[..., 0])])), 'normal', size=1024); surface(out, f'people/{look}_s', n[..., 2], ss(.42, .30, n[..., 2]) * .75, .3, size=1024)
# What stuff is made of, one thread at a time. number: (scan under models/you/cloth-*, metres one tile covers, how much fuzz stands on it 0..1, size of the picture, strength of its bends, of its light and dark, of its roughness)
STUFF = {0: ('canvas', .20, .22, 2048, 1.3, 1.0, .10), 1: ('wool', .27, .62, 2048, 1.25, .9, .08), 2: ('cordura', .13, .06, 1024, .9, .8, .16), 3: ('leather', .20, 0., 1024, .8, .5, .30), 4: ('shell', .16, .03, 1024, 3.2, 1.8, .14), 5: ('fleece', .24, 1., 1024, 2.8, 1.9, .05),
         6: ('nap', .22, .75, 1024, 2.4, 1.7, .06), 7: ('skin', .045, 0., 1024, 1., 1., 1.), 8: ('hard', .035, 0., 512, 1., 1., 1.), 9: ('knit', .24, .55, 1024, 1.2, .55, .08), 10: ('pores', .05, 0., 1024, 1., 1., 1.), 11: ('denim', .25, .16, 1024, 1.3, .8, .10), 12: ('strands', .06, 0., 512, 1., 1., 1.)}
def has_cloth(assets): return (Path(assets) / 'models/you/cloth-canvas_n.jpg').exists()
_CLOTH = [None]                                                                                   # set by one(): the scans are there. Without them the nine old small weaves are used
def stuff(q, uvm):                                                                                # detail picture, its scale for a picture that covers uvm metres, fuzz
    if not _CLOTH[0]: q = {9: 5, 10: 7, 11: 0}.get(q, q); return '' if q == 12 else f'people/weave{q}', uvm / .135, .3
    n, tile, fuzz = STUFF[q][:3]; return f'people/stuff-{n}', uvm / tile, fuzz
def folds(uvm): return dict(glow='people/folds', wrap=uvm / .34) if _CLOTH[0] else {}              # cloth never glows: its second picture are the creases, wrap says how often they lie on it
def bends(h, k):                                                                                  # normal (y up) of a height that goes on over the edges
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = 1 / np.sqrt(1 + gx * gx + gy * gy); return -gx * l, gy * l
def cells(s, n, seed, wide=1.):                                                                   # distance to the nearest and second nearest of n x n shaken points, over the edges
    from scipy.spatial import cKDTree; r = np.random.default_rng(seed); g = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + .5 + (r.random((n * n, 2)) - .5) * .95) / n; g = np.concatenate([g + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); g = g[((g > -.08) & (g < 1.08)).all(1)]
    x = (np.arange(s) + .5) / s; d, _ = cKDTree(g * [1, wide]).query(np.stack(np.meshgrid(x, x * wide), -1).reshape(-1, 2), k=2); return d.reshape(s, s, 2) * n
def round_noise(s, cut, seed): from scipy.ndimage import gaussian_filter; a = gaussian_filter(np.random.default_rng(seed).random((s, s)), cut, mode='wrap'); return (a - a.mean()) / a.std()
def skin_relief(s, face):                                                                         # the back of a hand: small shields between crossing furrows, finer ones on them. A face: pores of different depth, finest lines, a little uneven
    if face:
        d = cells(s, 58, 21); e = cells(s, 96, 22); deep = .35 + .65 * (.5 + .5 * np.tanh(round_noise(s, s / 14, 23))); pit = np.exp(-(d[..., 0] / .20) ** 2) * deep; fine = np.minimum((e[..., 1] - e[..., 0]) * 3, 1); h = -1.5 * pit + .32 * fine + .28 * round_noise(s, s / 70, 24); return h, 1 - .30 * pit
    d = cells(s, 64, 31, .72); e = cells(s, 150, 32, .8); f = np.minimum((d[..., 1] - d[..., 0]) * 2.6, 1); g = np.minimum((e[..., 1] - e[..., 0]) * 2.6, 1); h = 1.25 * f + .45 * g + .25 * round_noise(s, s / 90, 33); return h, .84 + .16 * f
def weave_pictures(out, assets):                                                                  # normal in rg, roughness b, light and dark a
    if not _CLOTH[0]:
        im = np.asarray(Image.open(f'{assets}/models/you/weave.avif').convert('RGB'), np.float32) / 255; s = im.shape[1]
        for i in range(im.shape[0] // s):
            t = im[i * s:(i + 1) * s]; cl.texture(out, f'people/weave{i}', (np.clip(np.dstack([t[..., 0], 1 - t[..., 1], np.full(t.shape[:2], .5), t[..., 2]]), 0, 1) * 255 + .5).astype(np.uint8), 'plain')
        return
    folds_picture(out)
    for q, (n, _, _, s, bend, light, rough) in STUFF.items():
        if n in ('skin', 'pores'): h, l = skin_relief(s, n == 'pores'); x, y = bends(h, .5 if n == 'pores' else .42); r = .5 - .10 * (h - h.mean()) / h.std(); a = l / l.mean() * .5
        elif n == 'strands': from scipy.ndimage import gaussian_filter; r_ = np.random.default_rng(71); h = sum(k * (lambda a: (a - a.mean()) / a.std())(gaussian_filter(r_.random((s, s)), (l, t), mode='wrap')) for l, t, k in ((60, .8, 1.), (90, 2.2, .9), (110, 6, .7))); x, y = bends(h, .16); r = .5 + .07 * np.clip(h / h.std(), -2, 2); a = np.clip(.5 + .17 * h / h.std(), .08, 1)   # hair beside hair, they run down the picture
        elif n == 'hard': h = round_noise(s, .9, 41) + .6 * round_noise(s, 2.2, 42); x, y = bends(h, .022); r = .5 + .05 * round_noise(s, 9, 43); a = np.full((s, s), .5)
        else:
            N, C = (np.asarray(Image.open(f'{assets}/models/you/cloth-{n}_{k}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255 for k in 'nc'); x, y = ((N[..., i] - N[..., i].mean()) * 2 * bend for i in (0, 1)); r = .5 + (C[..., 1] - C[..., 1].mean()) * rough * 2; a = np.maximum(1 + (C[..., 0] / C[..., 0].mean() - 1) * light, .1) * (.82 + .36 * C[..., 2]); a = a / a.mean() * .5
        cl.texture(out, f'people/stuff-{n}', (np.clip(np.dstack([x * .5 + .5, y * .5 + .5, r, a]), 0, 1) * 255 + .5).astype(np.uint8), 'plain')
def folds_picture(out):                                                                           # creases of cloth that is pushed together: ridges that cross, sharp above, wide below. rg normal, b light in them. Shown where a joint bends (shaders/scene_surf.hlsli)
    from scipy.ndimage import gaussian_filter; s = 512; h = 0
    for i, (long, thin, turn, k) in enumerate(((34, 7, 0, 1.), (30, 6, 1, .75), (17, 4, 0, .5), (12, 5, 1, .35))):
        a = gaussian_filter(np.random.default_rng(60 + i).random((s, s)), (thin, long), mode='wrap'); a = (a - a.mean()) / a.std(); r = np.exp(-abs(a) * 1.35); r = gaussian_filter(r, 1.1, mode='wrap')
        if turn: yy, xx = np.mgrid[0:s, 0:s]; r = r[(yy + xx * (1 if i == 1 else -1)) % s, xx]                  # sheared once round, so that it still goes on over the edges
        h = h + k * r
    x, y = bends(h, 6.); c = (h - h.min()) / np.ptp(h); cl.texture(out, 'people/folds', (np.clip(np.dstack([x * .5 + .5, y * .5 + .5, .30 + .55 * c]), 0, 1) * 255 + .5).astype(np.uint8), 'plain')
def painted(A, v, h, w, n=512):                                                                   # a value per point of a shape, painted into its picture
    from scipy.ndimage import distance_transform_edt, gaussian_filter; o = np.zeros((n, n), np.float32); on = np.zeros((n, n), bool); uv = A['uv'] * n
    for t in A['lods'][0].reshape(-1, 3):
        a, b, c = uv[t]; x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), n - 1); q = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(q) < 1e-9 or x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); l1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / q; l2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / q; k = (l1 > -.02) & (l2 > -.02) & (l1 + l2 < 1.02); yy, xx = Y[k].astype(int), X[k].astype(int); o[yy, xx] = v[t[0]] * (1 - l1[k] - l2[k]) + v[t[1]] * l1[k] + v[t[2]] * l2[k]; on[yy, xx] = True
    i = distance_transform_edt(~on, return_distances=False, return_indices=True); return np.asarray(Image.fromarray(gaussian_filter(o[i[0], i[1]], 1.2)).resize((w, h), Image.BICUBIC))
def used(A, bind, pid, h, w):                                                                     # soil where hands, ground and brush leave it, and where the cloth is rubbed pale: cuffs, elbows, hem, knees, seat
    P = A['pos']; b = np.asarray(bind).reshape(-1, 3); k = pid.split('-')[0]; near_ = lambda i, r: np.exp(-(np.linalg.norm(P - b[i], axis=1) / r) ** 2); L, R = (np.linalg.norm(P - b[i], axis=1) for i in (9, 13)); soil = np.zeros(len(P)); rub = soil.copy()
    if k == 'top':
        for f, ha in ((8, 9), (12, 13)): d = b[ha] - b[f]; t = ((P - b[f]) @ d) / (d @ d); r = np.linalg.norm(P - b[f] - np.clip(t, 0, 1.3)[:, None] * d, axis=1); arm = r < .14; soil = np.maximum(soil, arm * ss(.62, 1.04, t)); rub = np.maximum(rub, arm * ss(.93, 1.02, t)); rub = np.maximum(rub, near_(f, .085)); soil = np.maximum(soil, .45 * near_(f, .11))
        soil = np.maximum(soil, .5 * ss(1.02, .90, P[:, 1]) * (abs(P[:, 0]) < .3)); rub = np.maximum(rub, .6 * ss(1.40, 1.47, P[:, 1]) * (abs(P[:, 0]) < .25))
    elif k == 'legs':
        for i in (15, 19): kn = np.exp(-(np.linalg.norm((P - b[i] - [0, .02, -.05]) * [1, .8, 1], axis=1) / .10) ** 2); soil = np.maximum(soil, kn); rub = np.maximum(rub, .9 * kn)
        soil = np.maximum(soil, 1.1 * ss(.42, .10, P[:, 1])); rub = np.maximum(rub, .5 * ss(.05, .11, P[:, 2]) * ss(.75, .85, P[:, 1]) * ss(.98, .9, P[:, 1]))
    elif k == 'feet': soil = ss(.16, .02, P[:, 1])
    elif k in ('pack', 'vest'): soil = np.full(len(P), .22)
    return (painted(A, np.clip(q, 0, 1).astype(np.float32), h, w) for q in (soil, rub))
def uv_metres(A, tris):                                                                           # how many metres one whole width of the picture covers
    p, u = A['pos'][tris], A['uv'][tris]; a = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1); e, f = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; b = abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]); return float(np.sqrt(a.sum() / max(b.sum(), 1e-9)))
NEAR = ('ruth', 'reese', 'kay', 'joy')                                   # he talks with them: colour twice as fine
STUBBLE = dict(wade=.75, tully=.55, cole=.5, erik=.35, luis=.7, fitch=.9, beck=.25, jun=.25, harlan=.35, thib=.65, micah=.12, marcus=.45, orrin=.6, wes=.3, gil=.7)   # how much of a beard shadow stands on the shaved skin
OLD_ = dict(dale=.8, harlan=.9, orrin=1., tully=.45, ruth=.35, thib=.3, gil=.5)                     # spots and small veins of age and weather
def spot(ax, y, x0, y0, rx, ry): return np.exp(-((ax - x0) / rx) ** 2 - ((y - y0) / ry) ** 2)
def face_places(h, w, n=512):                                                                     # all heads are laid out alike: where things are in the picture (0..1), as soft masks
    y, x = (np.mgrid[0:n, 0:n] + .5) / n; ax = abs(x - .5); up = lambda m: np.asarray(Image.fromarray(np.clip(m, 0, 1).astype(np.float32)).resize((w, h), Image.BICUBIC)); ss_ = ss
    lips = spot(ax, y, 0, .585, .095, .021); jaw = (1 - ss_(.86, 1.10, np.hypot(ax / .27, (y - .625) / .125))) * ss_(.535, .56, y) * (1 - np.clip(lips * 1.6, 0, 1)); lip_up = spot(ax, y, .03, .553, .075, .014)
    return {k: up(v) for k, v in dict(nose=spot(ax, y, 0, .497, .040, .034) + .55 * spot(ax, y, .036, .512, .020, .020), cheek=spot(ax, y, .150, .475, .065, .055), ear=1 - ss_(.80, 1.05, np.hypot((ax - .352) / .048, (y - .50) / .115)), lips=lips, jaw=np.maximum(jaw, lip_up), under=spot(ax, y, .105, .425, .045, .014), front=spot(ax, y, 0, .30, .16, .06), eyes=spot(ax, y, .105, .39, .055, .024)).items()}
def grow_strokes(h, w, seed, long, thin, keep):                                                   # short hairs seen from the front: dark strokes that stand mostly downwards, 0..1
    from scipy.ndimage import gaussian_filter; r = np.random.default_rng(seed); a = (r.random((h, w)) < keep).astype(np.float32); o = gaussian_filter(a, (long, thin)) + .8 * np.roll(gaussian_filter((r.random((h, w)) < keep * .7).astype(np.float32), (long * .7, thin * 1.5)), 3, 1); return np.clip(o / np.percentile(o, 99.3), 0, 1)
def face_pictures(out, data, name, A, planes):
    from scipy.ndimage import gaussian_filter, maximum_filter
    P = Path(data) / 'people'; im = Image.open(same(P, f'{name}.face_c.webp')).convert('RGBA'); near = 2 if name in NEAR else 1; im = im if near == 1 else Image.merge('RGBA', [c.resize((im.width * near, im.height * near), Image.LANCZOS) for c in im.split()]); c = np.asarray(im, np.float32) / 255; n = np.asarray(Image.open(same(P, f'{name}.face_n.webp')).convert('RGB'), np.float32) / 255; h, w = c.shape[:2]; L = lin(c[..., :3]); yy, xx = np.mgrid[0:h, 0:w] / h
    face = yy < .875; f3 = np.where(face, 1., 0.)[..., None]; M = face_places(h, w); fine = noise(h, w, 2 * near, 11) * .6 + noise(h, w, near, 12) * .4; blot = noise(h, w, 34 * near, 13) * .6 + noise(h, w, 90 * near, 14) * .4; who = name.replace('you.', '')
    g = lum(L)[..., 0]; soft = gaussian_filter(g, 1.5 * near); crisp = np.clip((g + .004) / (soft + .004), .6, 1.6) ** (.75 if near == 2 else .45); L = L * np.where(f3 > 0, crisp[..., None], 1)      # what the squeezing of the scan took away
    q = (L[..., 0] > 1.25 * L[..., 1]) & (L[..., 1] > L[..., 2]) & (L[..., 0] > .08) & face; mid = np.median(L[q], 0); L = L * (1 + f3 * (fair(mid) / mid - 1)); mid = fair(mid); skin = np.clip(1.6 - abs(np.log((lum(L)[..., 0] + 1e-3) / lum(mid))) * 1.6, 0, 1) * face * (1 - np.clip(c[..., 3] * 1.5, 0, 1) * (yy < .5))   # not hair, brows, eyes
    pale = float(np.clip(lum(mid)[0] / .22, .25, 1.2)); cold = np.clip(.50 * M['nose'] + .50 * M['cheek'] * (.4 + blot) + .70 * M['ear'], 0, 1) * skin * (.55 + .9 * blot)                                 # an October evening: nose, ears and cheeks are red
    L = L * (1 + (cold * pale)[..., None] * [.12, -.20, -.15]) * (1 - (M['under'] * skin * .5)[..., None] * [.16, .24, .14]); L = L * (1 + (f3[..., 0] * skin)[..., None] * ((fine[..., None] - .5) * .10 + (blot[..., None] - .5) * [.10, .20, .22]))
    l1 = lum(L); green = np.clip((L[..., 1] / np.maximum(L[..., 0], 1e-4) - mid[1] / mid[0] - .02) * 7 + np.clip(mid[2] / mid[1] - L[..., 2] / np.maximum(L[..., 1], 1e-4) - .03, 0, 1) * 7, 0, 1) * M['jaw'] * face * .92; L = L * (1 - green[..., None]) + l1 * (mid / lum(mid)) * [1, .98, 1.0] * green[..., None]   # a fair beard in the photograph is yellow like mould: the jaw keeps its light and takes the hue of the skin
    k = (np.clip(M['jaw'] * 1.5, 0, 1) * np.clip(gaussian_filter(c[..., 3], 2. * near) * 2.2, 0, 1) * (1 - np.clip(M['lips'] * 1.4, 0, 1)) * face * ss(.05, .12, l1[..., 0]) * .9)[..., None]; L = L * (1 - k) + l1 * .74 * (mid / lum(mid) * .6 + np.array([1.38, .93, .60]) * .4) * k   # and under the hairs of a fair beard it is skin with a brown shadow
    st = STUBBLE.get(who, 0) * M['jaw'] * skin
    if st.max() > .02: s1 = grow_strokes(h, w, 21, 1.5 * near, .45 * near, .055 / near); k = st * (.18 + .62 * s1); grey = OLD_.get(who, 0) > .6; L = L * (1 - k[..., None]) + (np.array([.16, .155, .15]) if grey else np.minimum(mid * [.13, .16, .19], .05)) * k[..., None]
    if who in OLD_: age = OLD_[who]; sp = np.clip((noise(h, w, 9 * near, 31) - .74) * 7, 0, 1) * np.clip(noise(h, w, 60 * near, 32) * 2 - .7, 0, 1) * skin * (1 - M['lips']); L = L * (1 - (sp * age * .55)[..., None] * [.45, .60, .65]); vein = np.clip(1 - abs(noise(h, w, 7 * near, 33) - .5) * 14, 0, 1) * np.clip(M['cheek'] + M['nose'], 0, 1) * skin; L = L * (1 - (vein * age * .22)[..., None] * [.05, 1, .8])
    eye = (yy >= .875) & (xx < .125)                                                                 # the ball: blood and shadow at its rim, the white is never white
    if eye.any():
        r_ = np.hypot((xx - .0625) / .0625, (yy - .9375) / .0625); dn = (yy - .9375) / .0625; iris = 1 - ss(.55, .60, r_); hole = 1 - ss(.19, .22, r_); g1 = lum(L)[..., 0]; ring = ss(.40, .57, r_) * iris
        E = L * (1 - iris * .30)[..., None] + (g1 * iris * .30)[..., None] * [1.05, 1, .92]; E = E * (1 + iris * (1 - hole) * (-.34 + .62 * np.clip(dn * 1.6, -.6, .8)) - .45 * ring)[..., None]             # the cornea bends light into the far side of the iris: bright below, dark above; its rim is dark
        E = E * (1 - .55 * ss(.42, 1.0, r_))[..., None] * np.stack([np.ones_like(r_), 1 - .12 * ss(.55, .95, r_), 1 - .15 * ss(.55, .95, r_)], -1) * (1 - .62 * ss(.10, -.62, dn))[..., None]              # blood at the edge, and the shadow of the lid and its lashes
        L = np.where(eye[..., None], E, L)
    cl.texture(out, f'people/{name}_face', rgba(srgb(np.clip(L, 0, 1))), 'color')
    H, W_ = n.shape[:2]; small = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((W_, H), Image.BOX)); face1, blot1, fine1, st1 = small(face * 1.) > .5, small(blot), small(fine), small(st); m1 = {k: small(v) for k, v in M.items()}
    N = np.dstack([n[..., :2], np.ones((H, W_))]); gy, gx = np.gradient(fine1); N[..., 0] = np.where(face1, N[..., 0] - gx * .10, N[..., 0]); N[..., 1] = np.where(face1, N[..., 1] - gy * .10, N[..., 1]); cl.texture(out, f'people/{name}_face_n', rgba(N), 'normal', flip=True, size=512 if name in FAR and name not in NEAR else 1024)
    thin = np.zeros((128, 128)); p = A['part']; q = (p[:, 1] == 0) & (p[:, 3] > 0); np.maximum.at(thin, (np.clip((A['uv'][q, 1] * 128).astype(int), 0, 127), np.clip((A['uv'][q, 0] * 128).astype(int), 0, 127)), p[q, 3] / 255.)
    thin = np.asarray(Image.fromarray((np.clip(gaussian_filter(maximum_filter(thin, 5), 2), 0, 1) * 255).astype(np.uint8)).resize((W_, H), Image.BILINEAR), np.float32) / 255; thin = np.maximum(thin, .45 * np.clip(m1['nose'], 0, 1))
    r = n[..., 2] * (1.02 - .12 * blot1) + (fine1 - .5) * .06 - .06 * m1['front'] - .07 * np.clip(m1['nose'], 0, 1) + .05 * m1['cheek'] + .10 * st1 - .08 * m1['lips'] - .10 * m1['eyes']; r = np.where(face1, np.clip(r, .32, .95), .55); hollow = np.where(face1, 1 - .30 * np.clip(m1['eyes'], 0, 1), 1); surface(out, f'people/{name}_face_s', r, 0., .25 + .75 * thin, size=512, occ=hollow)
    if ((p[:, 1] > 45) & (p[:, 1] < 190)).any() or planes:                                        # hair that stands on the skin: strands that end at different heights
        h2, w2 = n.shape[:2]; st = np.random.default_rng(3).random((h2, w2)); st = gaussian_filter(st, (4, .55)); st = (st - st.min()) / np.ptp(st); st = np.clip((st - .5) * 2.4 + .5, 0, 1); big = np.random.default_rng(4).random((h2, w2)); big = gaussian_filter(big, (30, 3)); big = (big - big.min()) / np.ptp(big); up = small(c[..., 3]); a = np.clip(up * (.45 + 1.1 * st), 0, 1); own = np.dstack([small(L[..., i]) for i in range(3)]); wide = np.dstack([gaussian_filter(own[..., i] * up, 26) for i in range(3)]) / np.maximum(gaussian_filter(up, 26), 1e-3)[..., None]; hair = (own * .30 + wide * .70) * ((.50 + .80 * st) * (.66 + .68 * big))[..., None]; bl = lum(hair)[..., 0]; k = (np.clip(m1['jaw'] * 1.6, 0, 1) * ss(.035, .09, bl) * .85)[..., None]; hair = hair * (1 - k) + bl[..., None] * .72 * np.array([1.38, .93, .60]) * k; cl.texture(out, f'people/{name}_shell', rgba(srgb(np.clip(hair, 0, 1)), a[..., None]), 'color', cut=.4, size=512 if name in FAR else 1024)   # single hairs in locks of different lightness
    if planes: q = np.asarray(Image.open(same(P, f'{name}.hair_c.webp')).convert('RGBA'), np.float32) / 255; k = lin(q[..., :3]); on = q[..., 3] > .5; mean = np.median(k[on & (lum(k)[..., 0] > .004)], 0); cl.texture(out, f'people/{name}_hair', rgba(srgb((k * .45 + mean * .55) * (.78 + .44 * noise(*k.shape[:2], 3, 41))[..., None]), q[..., 3:]), 'color', cut=.36)   # a plait of one colour, without the long smears of the scan
def open_to_sky(P, N, T, few=80, cell=.005):                                                       # how much of the half room in front of each point is open, 0..1: sockets of the eyes, the skin under a brim, chin on neck, cloth under a vest. From many sides the nearest surface is kept in a map; who lies behind it is hidden
    r = np.random.default_rng(5); a = P[T]; w = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1); k = r.choice(len(T), 420000, p=w / w.sum()); u, v = r.random((2, len(k))); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; S = np.concatenate([a[k, 0] * (1 - u - v)[:, None] + a[k, 1] * u[:, None] + a[k, 2] * v[:, None], P[np.unique(T)]]); Q = P + N * .004; got = np.zeros(len(P)); all_ = np.zeros(len(P))
    for i in range(few):
        y = 1 - 2 * (i + .5) / few; q = i * 2.39996323; h = np.sqrt(1 - y * y); d = np.array([h * np.cos(q), y, h * np.sin(q)]); e = np.cross(d, [0, 1, 0] if abs(y) < .9 else [1, 0, 0]); e /= np.linalg.norm(e); g = np.cross(d, e); at = lambda X: ((np.floor(X @ e / cell).astype(int) + 512) & 1023) * 1024 + ((np.floor(X @ g / cell).astype(int) + 512) & 1023)
        z = np.full(1 << 20, -9.); np.maximum.at(z, at(S), S @ d); c = np.maximum(N @ d, 0); all_ += c; got += c * (Q @ d + .007 > z[at(Q)])
    return got / np.maximum(all_, 1e-6)
# ---- shapes: collects triangles by material into levels
class Shape:
    def __init__(self, bones): self.v = []; self.n = 0; self.mats = []; self.at = {}; self.tris = []; self.bones = bones
    def mat(self, **m):
        d = dict(name='', color='', normal='', surf='', glow='', detail='', tint=[1, 1, 1, 1], rough=1., metal=0., spec=.5, flags=0, detailScale=0., bump=1., glowPower=0., uvScale=1., cut=.5, wrap=0.); d.update(m); d['tint'] = [float(x) for x in d['tint']]; k = json.dumps(d); self.at.setdefault(k, len(self.at))
        if self.at[k] == len(self.mats): self.mats.append(d)
        return self.at[k]
    def add(self, A, uv, col=None): o = self.n; self.v.append((A['pos'], A['nor'], uv, A['si'], A['sw'], np.ones((len(uv), 4)) if col is None else col)); self.n += len(uv); return o
    def put(self, lod, idx, mat):                                                                 # mat: per triangle
        for m in np.unique(mat): self.tris.append((lod, int(m), idx.reshape(-1, 3)[mat == m]))
    def write(self, path, rig, errors, points=(), shade=False):
        P, N, U, B, W, C = (np.concatenate(x) for x in zip(*self.v)); idx, parts, lods = [], [], []; at = 0
        if shade:
            thick_ = [t for l, m, t in self.tris if l == 0 and not self.mats[m]['flags'] & CUT and not self.mats[m]['name'].startswith('glass')]; skin = np.zeros(len(P), bool); skin[np.concatenate([t for l, m, t in self.tris if self.mats[m]['name'] in ('face', 'skin')] or [np.zeros(0, int)]).ravel()] = True; o = open_to_sky(P, norm(N), np.concatenate(thick_)); first_ = np.zeros(len(P), bool); first_[np.concatenate([t for l, m, t in self.tris if l == 0]).ravel()] = True
            from scipy.spatial import cKDTree; a_, b_ = np.flatnonzero(first_), np.flatnonzero(~first_); n_ = norm(N)
            if len(b_): d_, i_ = cKDTree(P[a_]).query(P[b_], k=12); w_ = (np.maximum((n_[a_][i_] * n_[b_][:, None]).sum(2), 0) ** 2 + 1e-4) / (d_ + .004); o[b_] = (o[a_][i_] * w_).sum(1) / w_.sum(1)   # points of the coarser levels lie inside the finest one: they take the shade of its skin
            C = C.copy(); C[:, 0] = np.where(skin, np.clip(.16 + 1.0 * o, .22, 1), np.clip(.30 + .85 * o, .42, 1))
        all_ = np.concatenate([t[2] for t in self.tris]); used = np.unique(all_); new = np.full(self.n, -1); new[used] = np.arange(len(used)); T = lf.tangents(P, norm(N), U, all_)
        for l in range(max(t[0] for t in self.tris) + 1):
            first = len(parts)
            for m in range(len(self.mats)):
                t = [x[2] for x in self.tris if x[0] == l and x[1] == m]
                if t: t = np.concatenate(t); parts.append((at, t.size, m)); idx.append(new[t].ravel()); at += t.size
            lods.append((first, len(parts) - first, float(errors[l])))
        b = np.asarray(self.bones).reshape(-1, 3); par = rig['parents']; bones = [dict(name=nm, parent=par[i], rest=[*map(float, b[i] - (b[par[i]] if par[i] >= 0 else 0)), 0, 0, 0, 1], toBone=[1, 0, 0, -float(b[i][0]), 0, 1, 0, -float(b[i][1]), 0, 0, 1, -float(b[i][2])]) for i, nm in enumerate(rig['bones'])]
        path.parent.mkdir(parents=True, exist_ok=True); lf.write_model(path, lf.vertices(P[used], norm(N[used]), U[used], T[used], C[used]), np.concatenate(idx), parts, self.mats, lods, (B[used], W[used] / 255.), bones, points); return len(used), [sum(p[1] for p in parts[a:a + n]) // 3 for a, n, _ in lods]
norm = lambda n: n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
CELLW = dict(top=2048, hands=2048, legs=1024, pack=1024, vest=1024, feet=512, face=1024, head=512, more=512)
# Colours of the guards' clothes (linear, on the pieces' own): no two alike, and none of them black: worn black cloth is dark grey
WORN = dict(tully=dict(head=[.62, .50, .42], vest=[.80, .74, .62]), beck=dict(top=[.92, .84, .95], vest=[.42, .42, .46], head=[.50, .50, .55]), dana=dict(head=[.40, .40, .44], vest=[.92, .84, .66]), luis=dict(more=[.85, .85, .85]), jun=dict(top=[.62, .66, .86], head=[.42, .42, .46]), marcus=dict(top=[.86, .80, .66], head=[.80, .80, .70]),
            fitch=dict(top=[.62, .74, .80], vest=[.50, .46, .42], head=[.75, .62, .50]), cole=dict(top=[.46, .42, .42], vest=[.42, .42, .46], legs=[.8, .8, .9]), carla=dict(top=[.70, .72, .95], vest=[.46, .46, .50], head=[.72, .46, .42]), orrin=dict(top=[.72, .76, .80], head=[.86, .80, .70]), harlan=dict(top=[.50, .50, .62], legs=[.70, .70, .85]))
def piece_materials(S, pid, cell, A, tone, idx, dye=(1, 1, 1), far=False):                                                  # by weave, one weave tile is 13.5 cm
    p = A['part']; z = p[:, 2].astype(int); skin = p[:, 0] > 127; key = np.where(skin, 100, z); t = idx.reshape(-1, 3); k = np.sort(key[t], 1)[:, 1]; m = np.zeros(len(t), int); k = np.where(k == 100, 100, np.bincount(k[k != 100]).argmax()) if far and (k != 100).any() else k   # far away one kind of cloth per piece: a third of the draws
    two = TWO if pid.split('-')[0] in ('top', 'legs', 'hood', 'under', 'pack', 'vest', 'head') else 0
    for q in np.unique(k):
        w = p[key == q, 3].mean() if (key == q).any() else 72.; skinny = q == 100; d, sc, fuzz = stuff(7 if skinny else {('hands-wool', 1): 6, ('head-beanie', 5): 9, ('under', 5): 9}.get((pid, int(q)), min(int(q), 8)), float(CELLW[cell] / max(w * 20., 20.)))
        m[k == q] = S.mat(name=f'{pid}{"-skin" if skinny else ""}', color=f'people/{pid}', normal=f'people/{pid}_n', surf=f'people/{pid}_s', tint=[*(tone if skinny else dye), 1], flags=(SKIN | DETAIL) if skinny else CLOTH | DETAIL | two, detail=d, detailScale=sc, spec=.36 if skinny else fuzz, bump=1., **({} if skinny else folds(float(CELLW[cell] / max(w * 20., 20.)))))
    return m
FULL = dict(ruth=.011, reese=.010, joy=.006)
def fuller(A, data, name, pic):                                                                   # hair that is tied back lies thicker than a shaved skull: the outer shells go further out, not at the hairline
    k = FULL.get(name.replace('you.', '').replace('.hat', ''), 0) * (.3 if '.hat' in name else 1)
    if not k: return A
    from scipy.ndimage import gaussian_filter; c = np.asarray(Image.open(same(Path(data) / 'people', f'{pic}.face_c.webp')).convert('RGBA'), np.float32)[..., 3] / 255; h, w = c.shape; a = ss(.45, .97, gaussian_filter(c, h / 48.)); y = A['part'][:, 1].astype(int); m = (y > 40) & (y < 190); g = a[np.clip((A['uv'][:, 1] * h).astype(int), 0, h - 1), np.clip((A['uv'][:, 0] * w).astype(int), 0, w - 1)]; B = dict(A); B['pos'] = A['pos'] + A['nor'] * (m * g * k * (y - 30) / 150.)[:, None]; return B
def outward(A, t, y):                                                                             # planes of hair came with a second copy wound the other way: two-sided cloth of hair then fights with itself and half of it turns black. All are wound outwards, doubles go
    k = y[t].max(1); hair = ((k >= 30) & (k <= 190)) | ((k >= 219) & (k < 230)); P = A['pos']; g = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); turn = hair & ((g * A['nor'][t].sum(1)).sum(1) < 0); t = t.copy(); t[turn] = t[turn][:, [0, 2, 1]]
    q = np.sort(np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)[t], 1); first = np.zeros(len(t), bool); first[np.unique(q, axis=0, return_index=True)[1]] = True; return t[first | ~hair]
def snug(P, neck, wide=False, head=False):                                                                    # the standing collar of the shell jacket was cut like a boat round a neck of 7 cm: everything near the neck draws in towards it, one smooth map for all layers, so that none comes through another. wide: the laid-over collars of canvas, wool and flannel, which stood off like a plate
    d = P - neck; r = np.hypot(d[:, 0], d[:, 2]) + 1e-9; k = ss(-.115, -.03, d[:, 1]) * ss(.26, .15, r) * .66 if wide else ss(-.065, .005, d[:, 1]) * ss(.12, .10, d[:, 1]) * ss(.21, .13, r) * .60; k = k * ss(.05, .02, d[:, 1]) if head else k; rn = .082; q = np.where(r > rn, (rn + (r - rn) * (1 - k)) / r, 1); o = P.copy(); o[:, 0] = neck[0] + d[:, 0] * q; o[:, 2] = neck[2] + d[:, 2] * q; return o
def lit(A):                                                                                       # points that only the coarser levels use came without a normal: black ragged holes on every sleeve from ten metres on. They get the one of their triangles, bent to that of the cloth beside them
    N = A['nor']; bad = np.linalg.norm(N, axis=1) < .5
    if not bad.any(): return A
    from scipy.spatial import cKDTree; P = A['pos']; g = np.zeros_like(P)
    for q in A['lods']: t = q.reshape(-1, 3); t = t[bad[t].any(1)]; f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); [np.add.at(g, t[:, i], f) for i in range(3)]
    g = norm(g); at, ok = np.flatnonzero(bad), np.flatnonzero(~bad); d, i = cKDTree(P[ok]).query(P[at], k=8); m = N[ok[i]]; w = np.maximum((m * g[at][:, None]).sum(2), 0) / (d + .003); o = (m * w[..., None]).sum(1) / np.maximum(w.sum(1), 1e-9)[:, None]; N = N.copy(); N[at] = norm(g[at] * .5 + o + 1e-12); return dict(A, nor=N)
def armpit(A, m, bones, arms=(7, 11)):                                                            # under the arms the cloth of the sleeve was crumpled into itself, which looked like a hole with a rag in it: there it is drawn smooth
    P, T = A['pos'], A['lods'][0].reshape(-1, 3); T = T[m[T].all(1)]; at = np.flatnonzero(m); _, w = np.unique(np.round(P[at] / 2e-4).astype(int), axis=0, return_inverse=True); w = w.reshape(-1); n = w.max() + 1; ix = np.full(len(P), -1); ix[at] = w; X = np.zeros((n, 3)); X[w] = P[at]; t = ix[T]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0); e = e[e[:, 0] != e[:, 1]]; k = np.zeros(n)
    for a in arms: d = X - bones[a]; side = np.sign(bones[a][0]); k = np.maximum(k, ss(.19, .12, np.linalg.norm(d - [side * .05, -.09, 0], axis=1)) * ss(.0, -.05, d[:, 1]))
    have = np.bincount(e[:, 0], minlength=n) > 0; k = k * have; c = np.maximum(np.bincount(e[:, 0], minlength=n), 1); Y = X.copy()
    for _ in range(40): Y += (np.stack([np.bincount(e[:, 0], Y[e[:, 1], q], n) for q in range(3)], 1) / c[:, None] - Y) * (k * .6)[:, None]
    f = np.cross(Y[t[:, 1]] - Y[t[:, 0]], Y[t[:, 2]] - Y[t[:, 0]]); g = np.zeros((n, 3)); [np.add.at(g, t[:, q], f) for q in range(3)]; g = norm(g + 1e-12); from scipy.spatial import cKDTree; near = np.flatnonzero(have)[cKDTree(X[have]).query(X[~have])[1]] if (~have).any() else np.zeros(0, int); Y[~have] += Y[near] - X[near]; g[~have] = g[near]; k[~have] = k[near]; A['pos'] = P.copy(); A['pos'][at] = Y[w]; A['nor'] = A['nor'].copy(); h = k[w][:, None]; A['nor'][at] = norm(A['nor'][at] * (1 - h) + g[w] * h); return A
def thick(P, N, m, gap=.007):                                                                     # collar and straps have an outer and an inner face a millimetre apart, of few and unlike triangles, so that corners of the inner one looked out as dark patches: here they stand apart
    from scipy.spatial import cKDTree; at = np.flatnonzero(m); o = P.copy()
    if len(at) < 20: return o
    for _ in range(2):
        g, i = cKDTree(o[at]).query(o[at], k=min(24, len(at)), distance_upper_bound=.03); ok = np.isfinite(g); i = np.where(ok, i, 0); q = at[i]; u = np.where(ok & ((N[at][:, None] * N[q]).sum(2) < -.4), 1 / (np.where(ok, g, 1) + .003), 0); w = u.sum(1); has = w > 0; u = u / np.maximum(w, 1e-9)[:, None]; n = norm((N[q] * u[..., None]).sum(1) + 1e-9); h = (((o[at][:, None] - o[q]) * n[:, None]).sum(2) * u).sum(1); o[at] += n * (np.minimum(0, -gap - h) * .5 * has).clip(-.006, 0)[:, None]
    return o
def brightness(assets, pid, uv, m):                                                               # how light the picture is on a triangle against the middle of its piece: what lay hidden in the scan is nearly black in it
    c = pics(f'{assets}/models/you/{pid}.bin')[1][0]; L = lum(lin(c)).reshape(c.shape[:2]); h, w = L.shape; at = lambda q: L[(q[..., 1] % 1 * h).astype(int) % h, (q[..., 0] % 1 * w).astype(int) % w]; mid = np.median(at(uv[m])); return lambda t: at(uv[t].mean(1)) / max(mid, 1e-6)
def poke(P, N, q, inner, cover, mid, deep, least, turned, light=None):                                                # triangles of an inner layer that came to lie outside of what covers them go: the dark underside of collars and straps, the seam of the coat through its own collar. least: how many of seven places of a triangle must be outside
    t = q.reshape(-1, 3); o = cover[t].all(1); axis = lambda x: norm(np.stack([x[:, 0] - mid[0], np.full(len(x), .06), x[:, 2] - mid[2]], 1)); look = (N[t].mean(1) * axis(P[t].mean(1))).sum(1); co = np.flatnonzero(o & (look > .1)); li = np.zeros(len(t)) if light is None else light(t); a = np.flatnonzero(inner[t].all(1) & (look > .1 if light is not None else look < .1 if turned else look < 9)); w = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [1, 1, .1], [1, .1, 1], [.1, 1, 1]]); w = w / w.sum(1, keepdims=True); hit = np.zeros(len(a), int)
    if not len(a) or not len(co): return q
    v = P[t[co]]; e, f = v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]; c = v.mean(1); far = np.linalg.norm(v - c[:, None], axis=2).max(1)
    for n, k in enumerate(a):
        x = w @ P[t[k]]; m = np.flatnonzero(np.linalg.norm(c - x[0], axis=1) < far + deep + .05)
        if not len(m): continue
        d = -axis(x); h = np.cross(d[:, None], f[m][None]); det = (h * e[m]).sum(2); det = np.where(np.abs(det) < 1e-12, 1e-12, det); r = x[:, None] - v[m, 0][None]; g = np.cross(r, e[m][None]); u = (r * h).sum(2) / det; vv = (g * d[:, None]).sum(2) / det; z = (g * f[m]).sum(2) / det; hit[n] = ((u >= 0) & (vv >= 0) & (u + vv <= 1) & (z > (2e-4 if light is None else -.0015)) & (z < deep) & (True if light is None else (li[co[m]] > li[k] * 1.3) & (li[co[m]] > .45))).any(1).sum()
    if light is not None: go = np.unique(t[a[hit >= least]]); o = P.copy(); o[go] -= axis(P[go]) * .006; return o   # dark, but wanted as backing: it steps back behind the light one
    bad = np.zeros(len(t), bool); bad[a[hit >= least]] = True; return t[~bad].reshape(-1)
def tuck(P, N, vest, collar, neck):                                                               # the straps of the vest ran up the side of the neck through the collar and rags of them looked out on both sides: they go under it. Gives the places and what of the straps nobody can see any more
    from scipy.spatial import cKDTree; n = 48; d = P - neck; r = np.hypot(d[:, 0], d[:, 2]) + 1e-9; out = np.stack([d[:, 0] / r, np.full(len(r), .35), d[:, 2] / r], 1); face = np.flatnonzero(collar & ((N * out).sum(1) > .15)); at = np.flatnonzero(vest & (d[:, 1] > -.17)); gone = np.zeros(len(P), bool)
    if not len(face) or not len(at): return P, gone
    b = np.floor((np.arctan2(d[:, 0], -d[:, 2]) / (2 * np.pi) + .5) * n).astype(int) % n; top = np.full(n, .10); low = np.full(n, 0.)
    for i in range(n):
        m = collar & (np.minimum((b - i) % n, (i - b) % n) <= 1)
        if m.any(): top[i] = np.percentile(r[m], 85); low[i] = d[m, 1].min()
    o = P.copy(); g, i = cKDTree(P[face]).query(o[at], k=6); u = 1 / (g + .003); u = u / u.sum(1, keepdims=True); m = norm((N[face][i] * u[..., None]).sum(1)); h = (((o[at][:, None] - P[face][i]) * m[:, None]).sum(2) * u).sum(1); k = ss(.075, .05, g[:, 0]) * ss(-.012, .004, d[at, 1] - low[b[at]]); o[at] += m * (np.minimum(0, -.007 - h) * k)[:, None]
    gone[at] = (d[at, 1] > low[b[at]] + .02) & (r[at] < top[b[at]] - .004); return o, gone
def loose_parts(P, t):                                                                             # which connected part of the surface every point lies in, and how many triangles the part has
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; w = np.unique(np.round(P * 1e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1); T = w[t]; n = w.max() + 1
    l = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), shape=(n, n)), directed=False)[1][w]; return l, np.bincount(l[t[:, 0]], minlength=l.max() + 1)
def lift(P, N, up, base, least, deep=.045):                                                       # what is worn over something lies over it: points of the outer layer that sank into the cloth beneath come up to `least` metres above it
    from scipy.spatial import cKDTree; up = np.flatnonzero(up); base = np.flatnonzero(base)
    if not len(up) or not len(base): return P
    r, q = cKDTree(P[base]).query(P[up], k=6); w = 1 / (r + .004); w = w / w.sum(1, keepdims=True); n = norm((N[base][q] * w[..., None]).sum(1)); d = ((P[up][:, None] - P[base][q]) * N[base][q]).sum(2); d = (d * w).sum(1); out = (N[up] * n).sum(1) > .15; go = out & (d < least) & (d > -deep) & (r[:, 0] < .06); o = P.copy(); o[up] += n * np.where(go, least - d, 0)[:, None]; return o
def torn(pid, A):                                                                                 # the thigh pockets of the soft trousers sank into the leg when they were fitted, white rents in their place: they go. True = this point's triangles are not drawn
    if pid != 'legs-softshell': return np.zeros(len(A['pos']), bool)
    bad = np.zeros(len(A['pos']), bool)
    for q in A['lods'][:3]:                                                                       # every level by itself: each has points of its own, by the finest alone they all passed for loose and the trousers were gone from 4 m on
        t = np.asarray(q).reshape(-1, 3)
        if len(t): l, n = loose_parts(A['pos'], t); u = np.unique(t); b = u[(l[u] != n.argmax()) & (A['part'][u, 2] == 4)]; bad[b] = True; assert np.isin(t, b).any(1).mean() < .45, 'the pockets take the trousers with them'
    return bad
def flip_up(A, b):                                                                                # the night glass of the uniform hung before the eye in the middle of the day: it is turned up over the brow, so one sees whom one has before him
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; P = A['pos']; eye = (b[23] + b[24]) / 2; w = np.unique(np.round(P * 1e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1); n = w.max() + 1; m = np.zeros(len(P), bool)
    for q in A['lods'][2:5]:
        t = w[q.reshape(-1, 3)]; l = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), shape=(n, n)), directed=False)[1][w]; on = np.zeros(len(P), bool); on[q] = True; lo, hi = np.full((l.max() + 1, 3), 9.), np.full((l.max() + 1, 3), -9.); np.minimum.at(lo, l[on], P[on]); np.maximum.at(hi, l[on], P[on]); mid = (lo + hi) / 2
        m |= on & ((mid[:, 2] < eye[2] - .033) & (mid[:, 1] < eye[1] + .085) & (mid[:, 1] > eye[1] - .045) & (hi[:, 1] - lo[:, 1] < .085) & (lo[:, 2] < eye[2] - .060) & ~((lo[:, 1] > eye[1] + .015) & (hi[:, 2] > eye[2] - .044)))[l]
    a = np.radians(112); at = np.array([0, eye[1] + .078, eye[2] - .070]); R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); B = dict(A); B['pos'] = np.where(m[:, None], (P - at) @ R.T + at, P); B['nor'] = np.where(m[:, None], A['nor'] @ R.T, A['nor'])
    if m.any():                                                                                   # its arm must reach the helmet: it hung in the air two fingers before it
        from scipy.spatial import cKDTree; near_ = ~m & (P[:, 1] > eye[1] + .03) & (P[:, 2] < eye[2] + .06) & (abs(P[:, 0]) < .05); g, i = cKDTree(P[near_]).query(B['pos'][m]); k = g.argmin(); step = P[near_][i[k]] - B['pos'][m][k]; far_ = np.linalg.norm(step); B['pos'] = np.where(m[:, None], B['pos'] + step * (1 + .006 / max(far_, 1e-4)), B['pos']); print(f'night glass: {far_ * 1000:.0f} mm nearer the helmet')
    return B
def head_parts(S, data, name, pic, lodMap, planes, fit=None):
    j, A = get(data, name + '.head'); A = dict(A, pos=fit(A['pos'])) if fit else A; p = A['part']; y = p[:, 1].astype(int); A = fuller(A, data, name, pic); o = S.add(A, lash_uv(A)); T = f'people/{pic}_face'; kinds = {}; q = A['lods'][next(iter(lodMap.values()))].reshape(-1, 3); q = q[(y[q] == 0).all(1)]; pore = stuff(10, uv_metres(A, q)); lock = stuff(12, uv_metres(A, q))
    def mat(k):
        if k == 0: return S.mat(name='face', color=T, normal=T + '_n', surf=T + '_s', flags=SKIN | DETAIL, detail=pore[0], detailScale=pore[1], spec=.36, bump=1.)
        if k > 229: return S.mat(name='eye', color=T, rough=.07, spec=.5, tint=[.9, .9, .9, 1])
        if k in (205, 215): return S.mat(name='glasses' if k == 205 else 'glass-dark', tint=[.016, .016, .016, 1] if k == 205 else [.006, .006, .006, 1], rough=.34 if k == 205 else .05)
        if k >= 219: return S.mat(name='strands', color=f'people/{pic}_hair', rough=.52, spec=.3, flags=HAIR | CUT | TWO, cut=.36)
        if k > 190: return S.mat(name='lashes', color='people/lash', rough=.8, spec=.2, flags=HAIR | CUT | TWO, cut=.35)
        f = (k - 40) / 140.; f = min(max(round(f * 5) / 5, .2), 1.); return S.mat(name=f'hair{int(f * 5)}', color=f'people/{pic}_shell', rough=.58, spec=.3, flags=HAIR | CUT | TWO | (DETAIL if lock[0] else 0), detail=lock[0], detailScale=lock[1], bump=.6, cut=float(min(.95, .06 + .72 * f)), tint=[*([.42 + .75 * f] * 3), 1])
    for lod, src in lodMap.items():
        t = outward(A, A['lods'][src].reshape(-1, 3), y); k = y[t].max(1); m = np.array([kinds.setdefault(int(q), mat(int(q))) for q in np.unique(k)])[np.searchsorted(np.unique(k), k)]; S.put(lod, t + o, m)
    return j
def person(out, assets, data, name):
    H, _ = shapes(data); j, A = get(data, name + '.body'); bones = np.asarray(j['bones']).reshape(-1, 3); A = flip_up(A, bones) if j['kind'].startswith('guard') else A; jh, Ah = get(data, name + '.head'); S = Shape(j['bones']); look = j['kind']; dressed = bool(j.get('got'))
    if not dressed:
        o = S.add(A, A['uv']); p = A['part']; tone = fair(j['tone']) / BODY; T = f'people/{look}'; um = uv_metres(A, A['lods'][3].reshape(-1, 3)); sk = stuff(7, um); cv = stuff(1 if look == 'officer' else 0, um); web = stuff(8, um)
        skin = S.mat(name='skin', color=T, normal=T + '_n', surf=T + '_s', tint=[*np.minimum(tone * .87, 1), 1], flags=SKIN | DETAIL, detail=sk[0], detailScale=sk[1], spec=.36); cloth = S.mat(name='cloth', color=T, normal=T + '_n', surf=T + '_s', tint=[.74, .66, .66, 1], flags=CLOTH | DETAIL | TWO, detail=cv[0], detailScale=cv[1], spec=cv[2], **folds(um)); hard = S.mat(name='gear', color=T, normal=T + '_n', surf=T + '_s', tint=[.74, .66, .66, 1], flags=CLOTH | DETAIL, detail=web[0], detailScale=web[1], spec=web[2])
        for lod, src in {0: 3, 1: 4, 2: 2}.items(): t = A['lods'][src].reshape(-1, 3); m = np.where((p[t, 0] > 127).sum(1) > 1, skin, np.where((p[t, 2] <= 1).sum(1) > 1, cloth, hard)); S.put(lod, t + o, m)
        head_parts(S, data, name, face_of(name), {0: 0, 1: 1}, jh['planes'])
    else:
        tone = np.minimum(fair(j['tone']) / SKINNY, 1); uv = np.zeros_like(A['uv']); own = np.full(len(uv), -1); G = j['got']; top = next((x[1] for x in G if x[0] == 'top'), ''); wide = top in ('top-canvas', 'top-wool', 'top-flannel')
        for q, (cell, pid, o, n) in enumerate(G): _, src = get(data, 'you.' + pid); uv[o:o + n] = src['uv']; own[o:o + n] = q; A['pos'][o:o + n] = snug(A['pos'][o:o + n], bones[4], wide) if cell in ('top', 'face', 'vest', 'pack') and top != 'top-cold' else A['pos'][o:o + n]
        at = {x[0]: slice(x[2], x[2] + x[3]) for x in G}
        if 'legs' in at: s = at['legs']; t = [q.reshape(-1, 3) for q in A['lods'][:3]]; t = [q[own[q[:, 0]] == own[s.start]] - s.start for q in t]; bad = np.zeros(len(own), bool); bad[s] = torn([x[1] for x in G if x[0] == 'legs'][0], dict(pos=A['pos'][s], part=A['part'][s], lods=t)); A['lods'] = [q[~bad[q.reshape(-1, 3)].any(1).repeat(3)] for q in A['lods']]
        if top == 'top-flannel': A = armpit(A, own == own[at['top'].start], bones)
        if 'top' in at and wide: t = own == own[at['top'].start]; A['pos'] = lift(A['pos'], A['nor'], t & (A['part'][:, 1] == 100), t & (A['part'][:, 1] != 100), .008, .04)   # the shoulder seam of the coat came through its own collar
        if 'vest' in at and 'top' in at: q = np.arange(len(own)); A['pos'] = lift(A['pos'], A['nor'], (own == own[at['vest'].start]) & (A['pos'][:, 1] > bones[3][1] - .05), (own == own[at['top'].start]) & (A['part'][:, 1] != 100), .011)   # the straps over the coat
        if 'vest' in at and 'top' in at and top != 'top-cold': A['pos'], hid = tuck(A['pos'], A['nor'], own == own[at['vest'].start], (own == own[at['top'].start]) & (A['part'][:, 1] == 100), bones[4]); A['lods'] = [q[~hid[q.reshape(-1, 3)].all(1).repeat(3)] for q in A['lods']]
        if 'top' in at: A['pos'] = thick(A['pos'], A['nor'], (own == own[at['top'].start]) & (A['part'][:, 1] == 100))
        if 'vest' in at: A['pos'] = thick(A['pos'], A['nor'], (own == own[at['vest'].start]) & (A['pos'][:, 1] > bones[3][1] + .02))
        P, N, up = A['pos'], A['nor'], A['pos'][:, 1] > bones[3][1] - .02; topp = own == own[at['top'].start] if 'top' in at else up & False; col = topp & (A['part'][:, 1] == 100); vest = own == own[at['vest'].start] if 'vest' in at else up & False
        for inner, cover, deep, least in ((col, col, .02, 1), (topp & ~col & up, col, .025, 3), (vest & up, vest, .02, 1)): A['lods'] = [poke(P, N, q, inner, cover, bones[4], deep, least, inner[cover].any()) for q in A['lods']]
        for layer, cell in ((col, 'top'), (vest & up, 'vest')):
            if layer.any(): li = brightness(assets, [x[1] for x in G if x[0] == cell][0], uv, layer); P = A['pos'] = poke(P, N, A['lods'][0], layer, layer, bones[4], .010, 1, False, li)
        S.add(A, uv); see = {0: 0, 1: 1, 2: 2}
        for lod, src in see.items():
            t = A['lods'][src].reshape(-1, 3)
            for q, (cell, pid, o, n) in enumerate(G):
                u = t[own[t[:, 0]] == q]
                if len(u): sub = {k: (v[o:o + n] if k != 'lods' else v) for k, v in A.items()}; S.put(lod, u, piece_materials(S, pid, cell, sub, tone, u - o, WORN.get(name, {}).get(cell, (1, 1, 1)), lod == 2))
        head_parts(S, data, name, face_of(name), {0: 0, 1: 1, 2: 2}, jh['planes'], (lambda P: snug(P, bones[4], wide, True)) if top != 'top-cold' else None)
    v, t = S.write(Path(out) / f'model/people/{name}.lfm', H['rig'], [0, .0035, .013], shade=True); return f'{name}: {v} points, triangles {t}, {len(S.mats)} materials'
def face_of(n): q = n.replace('you.', '').replace('orrin2', 'orrin'); return n if q == n or (PICS / f'{n}.face_c.webp').exists() else q   # who is there twice has one set of pictures
def piece(out, data, pid, own=False):                                                             # own: the new hands are there, and all pieces share their joints
    if own and pid.startswith('hands-'): return palms.piece(sys.modules[__name__], out, data, pid)
    H, _ = shapes(data); j, A = get(data, 'you.' + pid); bind = palms.bind(H['rig']['bind'], data) if own else np.asarray(H['rig']['bind']); S = Shape(bind); z = A['pos'][:, 2]; A['pos'] = A['pos'] - np.outer(ss(.10, .15, z) * (.018 if j['cell'] == 'pack' else 0), [0, 0, 1])   # the pack leans on the back: there was light between the two
    bad = torn(pid, A); A['lods'] = [q[~bad[q.reshape(-1, 3)].any(1).repeat(3)] for q in A['lods']]; A = armpit(A, np.ones(len(A['pos']), bool), bind) if pid == 'top-flannel' else A; o = S.add(A, A['uv'])
    for lod in range(min(3, len(A['lods']))): t = A['lods'][lod]; S.put(lod, t.reshape(-1, 3), piece_materials(S, pid, j['cell'], A, [.95, .9, .87], t))
    r = [S.write(Path(out) / f'model/people/{pid}.lfm', H['rig'], [0, .003, .012])]
    if pid in ('hands-bare', 'hands-wool'):                                                       # the fingers of darker faces
        for nm, k in (('mid', [.76, .70, .66]), ('dark', [.30, .24, .21])):
            S = Shape(bind); o = S.add(A, A['uv'])
            for lod in range(min(3, len(A['lods']))): t = A['lods'][lod]; S.put(lod, t.reshape(-1, 3), piece_materials(S, pid, j['cell'], A, np.array([.95, .9, .87]) * k, t))
            r.append(S.write(Path(out) / f'model/people/{pid}.{nm}.lfm', H['rig'], [0, .003, .012]))
    if j['cell'] == 'top':                                                                        # first person: sleeves are drawn with the hands, the rest with the world; no collar, no back
        si, sw, p = A['si'], A['sw'] / 255., A['pos']; arm = np.isin(si, [7, 8, 9, 11, 12, 13, *range(27, 57)]); a = (arm * sw).sum(1); t = A['lods'][0].reshape(-1, 3); isarm = a[t].mean(1) > .5; gone = ((A['part'][:, 1] == 100) | (p[:, 1] > 1.485) & (abs(p[:, 0]) < .135))[t].any(1) | ((p[:, 2] > .055) & (abs(p[:, 0]) < .19))[t].all(1)
        for nm, k in (('arms', isarm), ('trunk', ~isarm & ~gone)): S = Shape(bind); A_, t_ = palms.sleeves(A, t[k], bind, pid[4:]) if nm == 'arms' else (A, t[k]); S.add(A_, A_['uv']); S.put(0, t_, piece_materials(S, pid, 'top', A_, [.95, .9, .87], t_)); r.append(S.write(Path(out) / f'model/people/{pid}.{nm}.lfm', H['rig'], [0]))
    return f'{pid}: {r}'
def face(out, data, name): H, _ = shapes(data); S = Shape(np.asarray(H['rig']['bind'])); j, A = get(data, name + '.head'); pic = face_of(j['picture']); head_parts(S, data, name, pic, {0: 0, 1: 1, 2: 2}, j['planes']); return f'{name}: {S.write(Path(out) / f"model/people/{name}.lfm", H["rig"], [0, .003, .012])}'
def moves(out, assets):                                                                           # data/people-moves: text line per clip, then 22 quaternions (int16) a frame and the hip's place (float)
    b = Path(f'{assets}/models/people.bin').read_bytes(); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); base = 4 + n + H['clipBase']; t = f"{len(H['clips'])} {H['hip']}\n"; d = b''
    for k, c in H['clips'].items(): con = [x if x else '1' * c['frames'] for x in c['con']]; con = [''.join(map(str, x)) if isinstance(x, list) else x for x in con]; t += f"{k} {c['frames']} {int(c['loop'])} {c['dist']} {c['speed']} {len(d)} {con[0] or '-'} {con[1] or '-'}\n"; d += b[base + c['q']:base + c['q'] + c['frames'] * 176] + b[base + c['p']:base + c['p'] + c['frames'] * 12]
    p = Path(out) / 'data'; p.mkdir(parents=True, exist_ok=True); e = t.encode(); (p / 'people-moves').write_bytes(struct.pack('<I', len(e)) + e + b'\0' * (-(len(e) + 4) % 4) + d)
def cast(out, data):
    H, _ = shapes(data); J = {k[:-5]: v for k, v in H['things'].items() if k.endswith('.body')}; mid = np.asarray(H['rig']['bind']); leg = lambda b: np.linalg.norm(b[14] - b[15]) + np.linalg.norm(b[15] - b[16]); t = ''
    kind = lambda n, j: 'officer' if j['look'] == 'officer' else 'guard' if j['look'].startswith('guard') else 'farmer' if n in ('ruth', 'orrin2') else 'rider'
    first = 'tully wade beck cole luis jun erik marcus fitch orrin dana carla'.split()   # in this order src/mind/men.cpp takes them: gate, house, wall, inside, inside, technician, watch, lookout, dam, dam, truck, truck
    for n, j in sorted(J.items(), key=lambda x: (first.index(x[0]) if x[0] in first else 99, x[0])): g = j['gait']; b = np.asarray(j['bones']).reshape(-1, 3); s = j['shape']; t += f"{n} {kind(n, j)} {j['height']} {leg(b) / leg(mid):.4f} {1 + .22 * s['weight'] + .15 * s.get('belly', 0):.3f} {1 + .15 * s['weight'] + .1 * s['muscle']:.3f} {s['age']} " + ' '.join(str(g.get(k, 0)) for k in ('stride', 'sway', 'bounce', 'toe', 'wide', 'slump', 'arms', 'chin', 'limp')) + f" {max([dict(plates=.075, rig=.03).get(x[1][5:], 0) for x in j.get('got') or [] if x[0] == 'vest'] + [0])}\n"
    (Path(out) / 'data').mkdir(parents=True, exist_ok=True); (Path(out) / 'data/people-cast').write_text(t)
def jobs(assets):
    OLD = not (Path(assets) / 'models/folk').exists()                                             # the people of the farm come from tools/cook_folk.py now: then only the player and what he wears are cooked here
    H, _ = shapes(Path(__file__).resolve().parent.parent / 'data'); T = H['things']; r = ['moves', 'cast', 'weave', 'lash'] + sorted({'look ' + j['kind'] for k, j in T.items() if OLD and k.endswith('.body') and j['kind'] != 'operator'}); faces = {}
    for k, j in T.items():
        if OLD and k.endswith('.body'): r.append('person ' + k[:-5])
        if k.endswith('.head') and (OLD or k.startswith('you.')): r += ['face ' + k[:-5]] if k.startswith('you.') else []; q = face_of(j.get('picture') or k[:-5]); faces[q] = k if q not in faces or '.hat' in faces[q] else faces[q]
        if j.get('piece'): r += ['piece ' + j['piece'], 'cloth ' + j['piece']]
    if palms.ready(assets, Path(__file__).resolve().parent.parent / 'data'): r += ['palm ' + k for k in palms.KINDS]
    return r + [f'paint {p} {k}' for p, k in faces.items()]
def one(name, out, assets, data):
    _CLOTH[0] = has_cloth(assets)
    w, *a = name.split()
    if w == 'moves': return moves(out, assets)
    if w == 'cast': return cast(out, data)
    if w == 'lash': return lash_picture(out, data)
    if w == 'weave': return weave_pictures(out, assets)
    if w == 'look': return body_pictures(out, assets, data, a[0])
    if w == 'person': return person(out, assets, data, a[0])
    own = palms.ready(assets, data)
    if w == 'piece': return piece(out, data, a[0], own)
    if w == 'palm': return palms.pictures(sys.modules[__name__], out, assets, a[0])
    if w == 'cloth': return cloth_pictures(out, assets, data, a[0])
    if w == 'face': return face(out, data, a[0])
    j, A = get(data, a[1]); return face_pictures(out, data, a[0], A, j['planes'])
