# throw.py W out   Four films of things thrown up, W points a picture, four pictures a row. The first three rows are drawn in the space of the speeds: a point of the picture is a direction and a speed,
# so between two pictures nothing moves; the shader only makes the picture larger (way = speed x time) and lets it fall. That is an exact movement between pictures.
# Row 0 clods and crumbs, row 1 dust in jets that swell to billows, row 2 water, row 3 a thread of smoke (endless upward).
# red: light from the right, green: light from above, blue: light from behind that comes through, alpha: cover
import sys, numpy as np
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
from PIL import Image
W = int(sys.argv[1]); out = sys.argv[2]; SS = 2; P = W * SS; rng = np.random.default_rng(5); f32 = np.float32; sheet = np.zeros((4 * W, 4 * W, 4), f32)
def put(row, i, im): a = im.reshape(W, SS, W, SS, 4); al = a[..., 3:].sum((1, 3)); c = (a[..., :3] * a[..., 3:]).sum((1, 3)) / np.maximum(al, 1e-4); sheet[row * W:(row + 1) * W, i * W:(i + 1) * W] = np.concatenate([c, al / SS**2], -1)
grow = [.22, .40, .68, 1.]                                                  # how far the picture has opened at the four moments
def fan(n, up, wide):                                                     # directions: most steep, some flat; speeds: few fast, many slow
    el = np.clip(rng.normal(up, wide, n), 8, 90) * np.pi / 180; az = rng.random(n) * 2 * np.pi; return np.stack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)], -1)
def blob(im, x, y, r, stretch, rot, kind, dark, seed):                    # a lump with broken sides (0) or a drop (1), painted over what is there
    R = r * max(stretch, 1); x0, x1, y0, y1 = [int(np.clip(q, 0, P)) for q in (x - R - 1, x + R + 2, y - R - 1, y + R + 2)]
    if x1 <= x0 or y1 <= y0: return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(f32); dx, dy = (xx - x) / r, -(yy - y) / r; c, s = np.cos(rot), np.sin(rot); a, b = (dx * c + dy * s) / stretch, -dx * s + dy * c; t = np.arctan2(b, a); q = np.hypot(a, b)
    if kind == 0:
        lim = 1 - .16 * np.abs(np.sin(t * 1.5 + seed * 9)) - .20 * np.maximum(0, np.cos(t * 2.5 + seed * 40)) ** 3 - .1 * np.sin(t * 5 + seed * 70); cov = np.clip((lim - q) * r * .8 + .5, 0, 1); nz = np.sqrt(np.clip(1 - np.minimum(q / lim, 1)**2, 0, 1)); nx, ny = np.clip(dx + .25 * np.sin(dy * 5 + seed * 20), -1, 1), np.clip(dy + .25 * np.sin(dx * 6 + seed * 31), -1, 1)
        col = np.stack([np.clip(nx * .85 + nz * .28, 0, 1), np.clip(ny * .55 + .45 + nz * .1, 0, 1), np.clip((q / lim) ** 6 * .25, 0, .25)], -1) * dark
    else:
        cov = np.clip((1 - q) * r * .8 + .5, 0, 1) * (.35 + .5 * np.clip(q, 0, 1)); g = np.exp(-((dx - .35)**2 + (dy - .4)**2) * 9); col = np.stack([.10 + g * .9, .35 + .55 * np.clip(-dy, 0, 1), .55 + .45 * np.clip(q, 0, 1)], -1)
    al = cov[..., None]; v = im[y0:y1, x0:x1]; na = al + v[..., 3:] * (1 - al); v[..., :3] = (col * al + v[..., :3] * v[..., 3:] * (1 - al)) / np.maximum(na, 1e-5); v[..., 3:] = na
def place(v): return P * (.5 + v[..., 0] * .46), P * (.985 - v[..., 1] * .94)
# ---- row 0: earth and stones
n = 1500; d = fan(n, 63, 14); sp = .06 + .92 * rng.random(n) ** 1.5; v = d * sp[:, None]; r0 = .0016 + .0095 * rng.random(n) ** 7 * (1.3 - sp); o = np.argsort(v[:, 2]); sd = rng.random(n); st = 1 + (rng.random(n) < .25) * rng.random(n) * 1.8; ro = rng.random(n) * 6.28; tw = (rng.random(n) - .5) * 5
for i, g in enumerate(grow):
    im = np.zeros((P, P, 4), f32); X, Y = place(v)
    for q in o: blob(im, X[q], Y[q], max(r0[q] / g ** .85 * P, .5), st[q], ro[q] + tw[q] * i, 0, .62 + .38 * sd[q], sd[q])
    put(0, i, im)
# ---- row 2: a splash: a thin torn crown, a column in the middle, drops
n = 1700; d = fan(n, 68, 12); sp = .08 + .90 * rng.random(n) ** 1.6; crown = rng.random(n) < .55; az = rng.random(n) * 6.28; el = np.radians(rng.normal(57, 4, n)); d[crown] = np.stack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)], -1)[crown]; sp[crown] = np.clip(rng.normal(.60, .15, crown.sum()), .3, .98); v = d * sp[:, None]; r1 = .0009 + .0036 * rng.random(n) ** 5; o = np.argsort(v[:, 2]); nz = sum(zoom(rng.random((a_, b_)).astype(f32), (P / a_, P / b_), order=1)[:P, :P] * k_ for a_, b_, k_ in ((3, 14, .45), (6, 40, .35), (24, 60, .2)))
for i, g in enumerate(grow):
    im = np.zeros((P, P, 4), f32); X, Y = place(v); k = 0
    if k:                                                                  # the skin of water between the drops, thick at the foot, torn into fingers at the rim
        yy, xx = np.mgrid[0:P, 0:P].astype(f32); ux, uy = (xx / P - .5) / .46, (.985 - yy / P) / .94; h = np.clip(uy / .52, 0, 2); half1 = .10 + .28 * h ** 1.25; e = np.abs(ux) / half1; rim = np.clip((.35 + 1.0 * nz - h) * 5, 0, 1); a = (e < 1) * np.clip((1 - e) * 14, 0, 1) * rim * (.12 + .55 * np.clip(e, 0, 1) ** 5) * k * (.3 + 1.4 * nz) * (uy > 0)
        im[..., 3] = np.clip(a, 0, .85); im[..., 0] = np.clip(.05 + (nz - .45) * 2.2, .03, 1); im[..., 1] = .40 + .4 * nz; im[..., 2] = .55 + .4 * nz
    for q in o: blob(im, X[q], Y[q], max(r1[q] / g ** .85 * P, .5), 1 + 1.6 * sp[q] * (1.2 - .25 * i), np.arctan2(v[q, 1], v[q, 0] + 1e-6), 1, 1, 0)
    put(2, i, im)
# ---- row 1: dust. A box of small cells: threads that run outward from the foot (fine in angle, long in way), which swell and turn to billows; lit by adding up what lies between
M = min(P, 256); D = M // 2; lin = lambda n, a, b: np.linspace(a, b, n, dtype=f32); X, Y, Z = np.meshgrid(lin(M, -1, 1) / .92, lin(M, -.016, 1.048), lin(D, -1, 1) / .92, indexing='ij'); r = np.sqrt(X**2 + Y**2 + Z**2) + 1e-4; ux, uy, uz = X / r, np.clip(Y, 0, 9) / r, Z / r; vol3 = rng.random((32, 32, 32)).astype(f32); vol3 = zoom(np.pad(vol3, 2, mode='wrap'), 3, order=3)[6:102, 6:102, 6:102]
nz = lambda a, b, c: map_coordinates(vol3, [a * 3 % 96, b * 3 % 96, c * 3 % 96], order=1, mode='grid-wrap').astype(f32)
def ray(f, l, s): q = r * l + s; return nz(ux * f + 40 + s, uz * f + 40, uy * f + q)
el = np.degrees(np.arcsin(np.clip(uy, 0, 1))); long = .55 + .45 * np.clip((nz(ux * 5 + 9, uz * 5 + 9, uy * 5 + 3) - .30) * 2.2, 0, 1)
for i, g in enumerate(grow):
    sw = .02 * i; jets = .5 * ray(9 - 1.2 * i, 2.0, 0) + .32 * ray(20 - 3.5 * i, 3.5, 7) + .18 * ray(38 - 7 * i, 6, 3); f0 = 4 + 1.2 * i; wx, wy, wz = [nz(X * 3 + 11 * k, Y * 3 + 5 * k, Z * 3 + 17 + i * .15) - .5 for k in (1, 2, 3)]; bil = .55 * nz(X * f0 + 20 + wx * 2, Y * f0 + wy * 2, Z * f0 + 20 + wz * 2) + .30 * nz(X * f0 * 2.3 + 30 + wx * 3, Y * f0 * 2.3 + 9 + wy * 3, Z * f0 * 2.3 + 30) + .15 * nz(X * f0 * 5 + 4, Y * f0 * 5 + 8, Z * f0 * 5 + 40)
    mixb = [.12, .38, .66, .85][i]; tex = jets * (1 - mixb) + bil * mixb; cone = np.clip((el - (24 - 5 * i)) / 26, 0, 1) * np.clip(1.2 - r / long * 1.0, 0, 1) ** .8; skirt = np.exp(-(np.clip(Y, 0, 9) / (.09 + .05 * i))**2) * np.clip(1.15 - r / (.34 + .09 * i), 0, 1); e = cone * (1 - .55 * r) + skirt * .75
    dd = np.clip(tex + (e - 1) * .52 - .335, 0, 1) ** 1.25 * [75, 48, 30, 19][i] * (Y > -.004) * (128 / D) * .16; dd *= np.clip(e * 9, 0, 1) * np.clip((1 - np.abs(X) * .92) * 9, 0, 1) * np.clip((1.05 - Y) * 8, 0, 1) * np.clip((1 - np.abs(Z) * .92) * 9, 0, 1); dd = dd.astype(f32)
    def tr(ax, rev, k): c = np.cumsum(np.flip(dd, ax) if rev else dd, axis=ax); c = np.flip(c, ax) if rev else c; return np.exp(-c * k) * .82 + np.exp(-c * k * .22) * .18
    view = np.exp(-(np.cumsum(dd[:, :, ::-1], 2)[:, :, ::-1] - dd)); al = 1 - np.exp(-dd.sum(2)); w = dd * view; tot = w.sum(2) + 1e-6; ch = [(w * tr(0, True, .55)).sum(2) / tot, (w * tr(1, True, .45)).sum(2) / tot, (w * tr(2, False, .55)).sum(2) / tot, al]; im = np.stack([zoom(c[:, ::-1].T, P / M, order=1) for c in ch], -1); put(1, i, np.clip(im, 0, 1)); print('dust', i, 'cover', round(float((al > .1).mean()), 2), 'most', round(float(al.max()), 2), 'middle', round(float(np.median(al[al > .05])), 2), flush=True)
# ---- row 3: a thread of smoke, four of them, each endless upward: a ribbon, brighter along its two edges, led and folded by slow eddies
for i in range(4):
    n = 260000; u = rng.random(n); x = np.zeros(n); wd = np.zeros(n)
    for k in range(1, 6): x += [.055, .045, .035, .02, .012][k - 1] * np.sin(2 * np.pi * k * u + rng.random() * 6.28); wd += [.030, .028, .020, .012, .008][k - 1] * np.sin(2 * np.pi * k * u + rng.random() * 6.28)
    t = rng.beta(.35, .35, n) * 2 - 1; X, Y = x + t * (wd + .012), u + .02 * t * np.sin(2 * np.pi * 2 * u + i)
    for k in (2, 3, 5): ph = rng.random(4) * 6.28; X, Y = X + .055 / k * np.sin(2 * np.pi * k * Y + 9 * X + ph[0]), Y + .045 / k * np.sin(2 * np.pi * k * Y + ph[1] + 7 * X) * np.cos(11 * X + ph[2])
    X = X + rng.normal(0, .0022, n); X -= X.mean(); H, _, _ = np.histogram2d(np.mod(Y, 1), X, bins=(P, P), range=((0, 1), (-.5, .5))); s = P / 512; H = gaussian_filter(H, (1.5 * s, 1.2 * s), mode=('wrap', 'constant')); H = H + .30 * gaussian_filter(H, (9 * s, 8 * s), mode=('wrap', 'constant')); a = 1 - np.exp(-H / np.percentile(H, 99.3) * 1.8); G = gaussian_filter(H, 3 * s); gx = np.clip(.62 + np.gradient(G, axis=1) / (G.max() + 1e-6) * P / 40, .3, 1); im = np.stack([gx, np.full_like(a, .8), 1 - .35 * a, a], -1)[::-1]; put(3, i, im.astype(f32))
Image.fromarray((np.clip(sheet, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/throw_{W}.png'); v = sheet[..., 3:]; Image.fromarray((np.clip(np.concatenate([sheet[..., :3] * v + .12 * (1 - v), np.repeat(v, 3, -1)], 1), 0, 1) ** .7 * 255).astype(np.uint8)).save(f'{out}/throw_{W}_look.jpg', quality=88)
