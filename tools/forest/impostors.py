# Packs the far-tree pictures: python impostors.py <folder with i.json from impostors.html> <assets folder>
# -> tex/forest-far2.webp (4096 wide, colour + alpha), tex/forest-far2-n.webp (half size: normal x y, leaf share), models/forest-far2.json {var, tile, shape}
import sys, json, glob, base64, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
D, A = sys.argv[1:3]; N = len(glob.glob(D + '/v*.jpg')); V = [json.load(open(f'{D}/v{i}.jpg')) for i in range(N)]; AZ = 16; row = x = 0; tiles = []
for v in V:                                                         # half tiles of 128 x 256, 32 to a row; a variant may run over into the next row
    if v['w'] == 2 and x % 2: x += 1
    if x >= 32: x -= 32; row += 1
    tiles.append((x, v['w'], row)); x += AZ * v['w']; row += x // 32; x %= 32
R = row + (x > 0); H = 256 * R; print(N, 'variants', R, 'rows'); B8 = lambda q: (np.clip(q, 0, 1) * 255 + .5).astype(np.uint8); col = np.zeros((H, 4096, 4), np.uint8); nor = np.zeros((H, 4096, 3), np.uint8); nor[...] = (128, 128, 255); shapes = []
def bleed(rgb, a):
    w = np.clip(a, 1e-4, 1)[..., None]; o = rgb * w; m = w.copy(); out = np.where(a[..., None] > .02, rgb, 0); done = a > .02
    for r in (1.5, 4, 12, 40): g = gaussian_filter(w[..., 0] * (a > .02), r)[..., None]; f = np.dstack([gaussian_filter(rgb[..., i] * w[..., 0] * (a > .02), r) for i in range(3)]) / np.maximum(g, 1e-7); n = ~done & (g[..., 0] > 1e-5); out[n] = f[n]; done |= n
    return out
for i, (v, (tx, w, ty)) in enumerate(zip(V, tiles)):
    W = 128 * w; d = np.frombuffer(base64.b64decode(v.pop('data')), np.uint8).reshape(2, AZ, 256, W, 4).astype(np.float32) / 255; c = d[0]; n = d[1]; a = c[..., 3].copy(); a[:, :1] = a[:, -1:] = 0; a[:, :, :1] = a[:, :, -1:] = 0
    for k in range(AZ):
        X = tx + k * w; Y = ty + X // 32; X %= 32; s = np.s_[Y * 256:Y * 256 + 256, X * 128:X * 128 + W]; col[s] = B8(np.dstack([bleed(c[k, ..., :3], c[k, ..., 3]), a[k]])); nor[s] = B8(bleed(n[k, ..., :3], c[k, ..., 3]))
    m = a.max(0) > .06; yy, xx = np.nonzero(m); px = (xx + .5) / W * 2 - 1; py = 1 - (yy + .5) / 128; pad = 1.02; sh = []
    ext = {1: -py.min(), 3: px.max(), 5: py.max(), 7: -px.min()}; ext = {k: min(1, e * pad + .012) for k, e in ext.items()}; cor = {}
    for k, (sx, sy, mx, my) in {0: (-1, -1, 7, 1), 2: (1, -1, 3, 1), 4: (1, 1, 3, 5), 6: (-1, 1, 7, 5)}.items():
        q = (px * sx >= 0) & (py * sy >= 0); ax, ay = px[q] * sx, py[q] * sy; mX, mY = ext[mx], ext[my]
        for t in np.arange(.5, 1.001, .02):
            side = lambda x0, y0, x1, y1: (x1 - x0) * (ay - y0) - (y1 - y0) * (ax - x0)
            if (side(mX, 0, t, t) >= -.004).all() and (side(t, t, 0, mY) >= -.004).all(): break
        cor[k] = min(1, t + .01)
    shapes.append([round(float({**ext, **cor}[k]), 3) for k in range(8)]); area = 0; P = [(sx * shapes[-1][k], sy * shapes[-1][k]) for k, (sx, sy) in enumerate([(-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0)])]
    for k in range(8): x0, y0 = P[k]; x1, y1 = P[(k + 1) % 8]; area += (x0 * y1 - x1 * y0) / 2
    print(v['name'].ljust(10), 'w', w, 'outline', '%.0f%%' % (area * 25), 'filled', '%.0f%%' % (100 * (a[:8] > .5).mean()), 'mean', (c[a > .5][:, :3].mean(0) * 255).astype(int))
Image.fromarray(col, 'RGBA').save(A + '/tex/forest-far2.webp', quality=86, alpha_quality=88, method=4, exact=True)
Image.fromarray(nor).resize((2048, H // 2), Image.BOX).save(A + '/tex/forest-far2-n.webp', quality=86, method=4)
json.dump({'var': [v['var'] for v in V], 'tile': [[x, w, y, H] for x, w, y in tiles], 'shape': shapes, 'names': [v['name'] for v in V]}, open(A + '/models/forest-far2.json', 'w'))
del nor; s = Image.fromarray(col, 'RGBA'); g = Image.new('RGBA', s.size, (150, 160, 170, 255)); g.alpha_composite(s); g.convert('RGB').resize((2048, H // 2), Image.LANCZOS).save(D + '/sheet.jpg', quality=88)
