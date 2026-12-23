"""python3 tools/export/land_litter.py ASSETS data/land/tex 2|0 : a floor of leaves as it lies in New Hampshire at the end of October, laid leaf by leaf from the cut-out leaves of our own sheet
   (tex/forest-ground3.webp: red and sugar maple, red oak, beech, birch, last year's black ones): every leaf rests on what lies there already, curls, throws a little shade. A tile is 2.0 m, one texel 1 mm; it repeats.
   Writes NN_c.webp and NN_m.webp in the same form as land_tex.py."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
S = 2048; MM = 2000 / S; g = np.random.default_rng(1031 + (int(sys.argv[3]) if len(sys.argv) > 3 else 2))
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - .055)
def cells(assets):
    a = np.asarray(Image.open(f'{assets}/tex/forest-ground3.webp').convert('RGBA'), np.float32) / 255; o = []
    for k in range(12): y, x = 1536 + 256 * (k // 8), 256 * (k % 8); q = a[y:y + 256, x:x + 256].copy(); q[..., :3] = lin(q[..., :3]); o.append(q)
    return o
def noise(cut): f = np.fft.fftfreq(S) * S; k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1; a = np.fft.ifft2(np.fft.fft2(g.normal(size=(S, S))) * k ** -1.3 * np.exp(-(k / cut) ** 2)).real; return (a / a.std()).astype(np.float32)
# species: cells, size in mm (blade), colour of the dry upper side in light, how much of the photograph's own hue is kept
KIND = [((0, 1, 3), (55, 105), (.180, .100, .046)), ((2,), (70, 115), (.250, .165, .070)), ((4, 5), (85, 150), (.150, .088, .045)), ((6, 7), (60, 105), (.215, .150, .085)), ((8, 9), (45, 75), (.240, .175, .065)), ((10, 11), (60, 110), (.060, .044, .032))]
SHARE = {2: (.30, .07, .25, .20, .05, .13), 0: (.08, .02, .42, .34, .03, .11)}   # layer 2 under maples, layer 0 under oaks and beeches
def lay(assets, layer, count=4600):
    C = cells(assets); h = noise(60) * 3 + noise(300) * .8; h -= h.min(); col = np.array([.030, .021, .014], np.float32) * np.exp(noise(500) * .35)[..., None]; age = np.zeros((S, S), np.float32); p = np.cumsum(SHARE[layer]); p /= p[-1]
    for i in range(count):
        late = i / count; k = KIND[int(np.searchsorted(p, g.random()))]; leaf = C[k[0][g.integers(len(k[0]))]]; mm = g.uniform(*k[1]) * 1.25; n = int(mm / MM); t = g.uniform(0, 2 * np.pi); m = int(n * 1.45) | 1; r = np.arange(m) - m // 2; X, Y = np.meshgrid(r, r)
        c, s = np.cos(t), np.sin(t); u, v = (c * X + s * Y) / n, (-s * X + c * Y) / n; sx = g.uniform(.72, 1.0) * (1 if g.random() < .5 else -1); bend = g.normal(0, .25); u2 = u / sx + bend * v * v; q = [(v + .5) * 255, (u2 + .5) * 255]
        a = map_coordinates(leaf[..., 3], q, order=1, cval=0); a[(np.abs(v) > .5) | (np.abs(u2) > .5)] = 0; on = a > .5
        if on.sum() < 200: continue
        rgb = np.stack([map_coordinates(leaf[..., j], q, order=1, mode='nearest') for j in range(3)], -1)
        l = rgb @ np.array([.2126, .7152, .0722], np.float32); ml = l[on].mean(); base = np.array(k[2], np.float32); hue = rgb / max(ml, 1e-3) * (base @ np.array([.2126, .7152, .0722], np.float32)); tone = np.exp(g.normal(0, .26)) * (.42 + .58 * late ** .6); grey = g.beta(1.4, 2.6)
        cc = (.45 * hue + .55 * base * (l / ml)[..., None] ** 1.25) * tone; cl = cc @ np.array([.2126, .7152, .0722], np.float32); cc = cc * (1 - grey) + cl[..., None] * np.array([1.24, .96, .66], np.float32) * grey * .9
        # shape: cupped or turned over, edges up, a fold along the middle rib; millimetres
        cup = g.normal(3.0, 5.5) * (mm / 100); roll = g.normal(0, 5) * (mm / 100); hh = cup * (u2 ** 2 * 4 + v ** 2 * 2.2) + roll * u2 * v * 4 + 2.0 * np.abs(u2) * g.uniform(-2, 3) + X * MM * g.normal(0, .035) + Y * MM * g.normal(0, .035) + np.sin(v * g.uniform(8, 16) + u2 * 6 + g.uniform(0, 6)) * g.uniform(.2, 1.1)
        x0, y0 = g.integers(S), g.integers(S); iy, ix = np.ix_((y0 + r) % S, (x0 + r) % S); old = h[iy, ix]; hh = hh + np.percentile((old - hh)[on], 72); see = on & (hh > old - .2)
        old2 = old.copy(); old2[see] = hh[see]; h[iy, ix] = old2; cur = col[iy, ix]; w = np.clip((a - .4) * 5, 0, 1)[..., None] * see[..., None]; col[iy, ix] = cur * (1 - w) + cc * w
    return h, col
def main(assets, out, k):
    h, col = lay(assets, k); blur = lambda a, s: gaussian_filter(a, s, mode='wrap'); deep = np.clip((blur(h, 14) - h) / 9, 0, 1) * .55 + np.clip((blur(h, 45) - h) / 16, 0, 1) * .35; col = col * (1 - .75 * deep)[..., None]; low = blur(col.mean(-1), 170); col *= (low.mean() / low)[..., None] ** .7
    want = .098; col *= want / (col @ np.array([.2126, .7152, .0722])).mean(); hs = blur(h, .8); nx = (np.roll(hs, 1, 1) - np.roll(hs, -1, 1)) / (2 * MM); ny = (np.roll(hs, -1, 0) - np.roll(hs, 1, 0)) / (2 * MM); f = .9; z = 1 / np.sqrt(1 + (f * nx) ** 2 + (f * ny) ** 2); hq = h - blur(h, 160); lo, hi = np.percentile(hq, [1, 99.3]); hq = np.clip((hq - lo) / (hi - lo), 0, 1)
    u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype('u1'); Image.fromarray(u8(enc(col))).save(f'{out}/{k:02d}_c.webp', quality=84, method=5); r = np.full((S, S), .88) + noise(200) * .03
    Image.fromarray(u8(np.block([[nx * f * z * .5 + .5, ny * f * z * .5 + .5], [hq, r]]))).save(f'{out}/{k:02d}_m.webp', quality=70, method=4); print('mean colour', col.mean((0, 1)).round(3), 'spread', (col.mean(-1).std() / col.mean()).round(2))
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2)
