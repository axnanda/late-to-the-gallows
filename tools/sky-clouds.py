# Takes the clouds out of three photographed skies (Poly Haven, CC0) so that the game can light them anew at any hour.
# Usage: python tools/sky-clouds.py <kloofendal_48d_partly_cloudy_puresky.hdr> <table_mountain_1_puresky.hdr> <mud_road_puresky.hdr>   (4k)
# assets/sky/clouds.jpg, 4096 x 2048: upper half R opacity of heaped clouds, G their light and shade, B opacity of high thin cloud; lower half R light and shade of the thin cloud, G of a closed grey sky.
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, percentile_filter, zoom, map_coordinates
def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, h, _, w = b[i:j].split(); h, w = int(h), int(w); B = b[j + 1:]; o = np.zeros((h, w, 4), np.uint8); p = 0
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = o[y, :, c]
            while x < w:
                n = B[p]; p += 1
                if n > 128: row[x:x + n - 128] = B[p]; p += 1; x += n - 128
                else: row[x:x + n] = np.frombuffer(B[p:p + n], np.uint8); p += n; x += n
    return o[..., :3].astype(np.float32) * np.exp2(o[..., 3:].astype(np.float32) - 136)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
wrap = lambda a, s: gaussian_filter(a, s, mode=('nearest', 'wrap'))
def half(p): a = read_hdr(p); return a[:a.shape[0] // 2]
def matte(a, lo, hi, far):                                                                # how white a pixel is against the clear sky at its height
    r = a[..., 0] / np.maximum(a[..., 2], 1e-6); H, W = r.shape; s = r[::8, ::8]; s = np.concatenate([s[:, -64:], s, s[:, :64]], 1); clear = percentile_filter(s, 12, size=(9, 129), mode='nearest')[:, 64:-64]; clear = zoom(wrap(clear, (4, 24)), 8, order=1)[:H, :W]
    k = (r - clear) / np.maximum(.93 - clear, .12); el = 1 - (np.arange(H) + .5) / H; return sm(lo, hi, k) * sm(0, far, el)[:, None]
def shade(a, m, s):                                                                      # brightness inside the cloud, flattened over wide areas so that the photograph's own sun is gone
    l = np.log(np.maximum(lum(a), 1e-5)); w = m + 1e-3; mean = wrap(l * w, s) / wrap(w, s); d = l - mean; sd = np.sqrt((d * d * m).sum() / m.sum()); return np.clip(.5 + d / sd * .22, 0, 1)
K, T, M = half(sys.argv[1]), half(sys.argv[2]), half(sys.argv[3]); R = matte(K, .14, .62, .02); R = np.maximum(R, sm(.35, .75, wrap(R, 14)) * sm(.0, .3, R)); G = shade(K, R, (40, 60)); B = matte(T, .18, 1.10, .05); B2 = shade(T, B, (50, 80))
def nosun(a, m, r):                                                                      # paint the photograph's own sun away
    s = np.unravel_index(np.argmax(wrap(lum(a), 3)), m.shape); y, x = np.mgrid[:m.shape[0], :m.shape[1]]; dx = (x - s[1] + 2048) % 4096 - 2048; d = np.hypot(dx * np.cos(np.pi / 2 * (1 - y / 1024)) , y - s[0]) * 90 / 1024; return sm(r * .4, r, d), s
q, _ = nosun(T, B, 16); B2 = B2 * q + .55 * (1 - q); B = B * (.35 + .65 * q); q, _ = nosun(K, R, 11); R = R * q
full = sm(.55, .95, R); fill = lambda s: (wrap(G * full, s) + .5e-4) / (wrap(full, s) + 1e-4); near, wide = fill(5), fill(22); k = sm(.02, .3, wrap(full, 5)); G = G * full + (near * k + wide * (1 - k)) * (1 - full)                 # rims are mixed with blue sky in the photograph: take their shade from the cloud beside them
C2 = shade(M, np.ones(M.shape[:2], np.float32), (90, 140))
sun = np.unravel_index(np.argmax(wrap(lum(K), 3)), R.shape); print('sun of the photograph', sun, 'cover', R.mean(), B.mean())
up = np.stack([R, G * sm(0, .02, R) + .5 * (1 - sm(0, .02, R)), B], -1); lo = np.stack([B2, C2, np.zeros_like(B2)], -1); im = np.concatenate([up, lo], 0); im = np.clip(im * 255 + np.random.default_rng(1).uniform(0, 1, im.shape), 0, 255).astype('u1')
Image.fromarray(im).save('assets/sky/clouds.jpg', quality=88, subsampling=0, optimize=True, progressive=True); print(im.shape)
