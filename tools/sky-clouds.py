# Takes the clouds out of photographed skies (Poly Haven, CC0) so that the game can light them at any hour.
# Usage: python tools/sky-clouds.py OUT.jpg <kloppenheim_06_puresky.hdr> <evening_road_01_puresky.hdr> <rocky_ridge_puresky.hdr> <mud_road_puresky.hdr | an earlier picture made by this tool>   (4k)
# assets/sky/evening.jpg, 4096 x 2048, every photograph turned until its sun stands in the middle:
#   upper half  R heaped cloud, how thick (thin rims low, cores high), G its light, B broken high cloud, how thick;   lower half  R light of the high cloud, G a closed grey sky, B ice cloud and three trails of airliners (drawn, not photographed)
# Light is written in stops against the light of the whole sky on the ground, less what F gives for the angle to the sun: value = (stops + 3) / 5.4.  F stands in src/gfx.glsl.js too (fw).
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
W, H = 4096, 1024; mix = lambda a, b, t: a + (b - a) * t; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
wrap = lambda a, s: gaussian_filter(a, s, mode=('nearest', 'wrap')); EL = (1 - (np.arange(H, dtype=np.float32) + .5) / H)[:, None] * np.pi / 2; AZ = (np.arange(W, dtype=np.float32) + .5)[None] / W * 2 * np.pi; DEG = np.degrees(EL)
F = lambda ang: (lambda c: 1.12 + .42 * np.maximum(-c, 0) ** 2 + 2.3 * np.maximum(c, 0) ** 3 + 3 * np.maximum(c, 0) ** 40)(np.cos(np.radians(ang)))
def low(x, p, size, s, step=8):                                                          # a low share of what stands around each place: the clear sky, or the darkest cloud
    q = x[::step, ::step]; e = size[1] // 2 + 1; q = np.concatenate([q[:, -e:], q, q[:, :e]], 1); q = percentile_filter(q, p, size=size, mode='nearest')[:, e:-e]; return zoom(wrap(q, s), step, order=1)[:H, :W]
def split(path, thr=(.06, .9), white=.80):                                               # opacity by how white a pixel is against the clear sky beside it, light with the sky behind taken off
    a = read_hdr(path)[:H]; assert a.shape == (H, W, 3), 'a 4k sky is needed'; l = lum(a); s = np.unravel_index(np.argmax(wrap(l, 2)), l.shape); se = float(EL[s[0], 0]); a = np.roll(a, W // 2 - s[1], 1); l = lum(a)
    ang = np.degrees(np.arccos(np.clip(np.sin(EL) * np.sin(se) + np.cos(EL) * np.cos(se) * np.cos(AZ - np.pi), -1, 1))); E = (l * np.sin(EL) * np.cos(EL))[ang > 6].sum() / (np.sin(EL) * np.cos(EL)).sum() / W
    rb = a[..., 0] / np.maximum(a[..., 2], 1e-6); rc = low(rb, 8, (9, 97), (4, 14)); al = (rb - rc) / (np.maximum(white, rc * 1.9) - rc); al = np.clip((al - thr[0]) / (thr[1] - thr[0]), 0, 1); S = np.minimum(low(l, 20, (9, 97), (4, 14)), l + 1e9)
    al = al * sm(9, 21, ang); t = np.log2(np.maximum(np.maximum((l - (1 - al) * S) / np.maximum(al, .15), l * .75) / E, 1e-4)); dark = np.log2(np.maximum(low(l, 25, (9, 97), (4, 14)) / np.maximum(l, 1e-6), 1e-3)); return al, t, dark, ang
def layer(path, solid, **k):
    al, t, dark, ang = split(path, **k); al = np.maximum(al, sm(.2, .9, dark) * sm(3, 9, DEG) * sm(25, 40, ang)) * sm(.6, 3.2, DEG)                       # and grey undersides, darker than the sky beside them
    r = t - np.log2(F(ang)); full = sm(.5, .95, al); f = lambda s: wrap(r * full, s) / (wrap(full, s) + 1e-4); k = sm(.02, .3, wrap(full, 4)); r = r * full + (1 - full) * (f(4) * k + f(20) * (1 - k))                           # rims are mixed with sky: their light comes from the cloud beside them
    d = np.clip(al * (solid + (1 - solid) * np.clip(.55 * wrap(al, 9) + .75 * wrap(al, 26), 0, 1)), 0, 1); print(path.split('/')[-1], 'cover %.2f' % al.mean(), 'light', np.percentile(r[al > .6], [5, 25, 50, 75, 95]).round(2)); return d, np.clip(r, -1.15 - (1 - sm(14, 40, ang)), 2.4), ang
out, K, V, R, M = sys.argv[1:6]; rng = np.random.default_rng(3); kd, kt, ka = layer(K, .42); ed, et, ea = layer(V, .6, white=.86); ice, _, _, ang = split(R, thr=(.03, 1.)); ice = wrap(ice, .8) * sm(5, 14, ang) * sm(1.2, 5, DEG)
def fbm(h, w, f, s):
    o = np.zeros((h, w), np.float32); a = .5
    for i in range(5): n = rng.random((f * 2 ** i + 2, s * 2 ** i + 2)).astype(np.float32); o += a * zoom(n, (h / (f * 2 ** i) + 1e-6, w / (s * 2 ** i)), order=1)[:h, :w]; a *= .55
    return o / 1.06
# The photographs' own suns left a round hole in the clouds, and its rim stood as a circle in the game's sky. The hole gets the clouds of the same height from another side of the same picture; round the path of the game's sun a gap with a ragged edge stays free
# (the sun is as strong as before at every hour: light.js reads the same picture).
def fill(d, t, ang, shift, r0, r1, thin=1.):
    n = wrap(fbm(1024, 4096, 14, 40), 2) - .5; hole = 1 - sm(r0, r1, ang + n * 9); d = d * (1 - hole) + np.roll(d, shift, 1) * hole; t = None if t is None else t * (1 - hole) + np.roll(t, shift, 1) * hole; big = wrap(fbm(1024, 4096, 9, 30), 6) - .5; m = fbm(1024, 4096, 60, 220) - .5
    az = np.degrees((AZ - np.pi) * np.cos(EL)); lane = (1 - sm(1.5, 11, np.abs(az + big * 16))) * hole; free = (1 - sm(3., 8., np.abs(az) + big * 4 + m * 3)) * hole; return np.clip(d - lane * thin * (1.05 - .55 * wrap(d, 2.5) + m * .9), 0, 1) * (1 - free * thin), t
kd, kt = fill(kd, kt, ka, 700, 9, 22); ed, et = fill(ed, et, ea, -820, 10, 24); ice, _ = fill(ice, None, ang, 760, 8, 24, 0.)
el = np.maximum(EL, .03); X = 10 * np.cos(el) * np.sin(AZ) / np.sin(el); Z = -10 * np.cos(el) * np.cos(AZ) / np.sin(el); N = fbm(1024, 1024, 60, 60)
def trail(p, a, w0, w1, L0, L1, op, rag):                                                # a straight line ten kilometres up (km): w0 to w1 wide, rag = how far the wind has combed it
    ca, sa = np.cos(np.radians(a)), np.sin(np.radians(a)); s = (X - p[0]) * ca + (Z - p[1]) * sa; q = -(X - p[0]) * sa + (Z - p[1]) * ca; w = w0 + (w1 - w0) * np.clip((s - L0) / (L1 - L0), 0, 1); g = lambda u, v: map_coordinates(N, [(v * 31) % 1023, (u * 23) % 1023], order=1)
    q = q + rag * w * (g(s * .35, q * .1) - .5) * 2.2; c = np.exp(-(q / w) ** 2 * 1.4) * (1 - rag * .75 * sm(.35, .75, g(s * 1.1, q * 2.5 + 7))); c = np.where(q < 0, c * .9, c); return op * c * sm(L0 - .2, L0 + .4, s) * (1 - sm(L1 * .75, L1, s))
ice = np.clip(ice * .9 + (trail((-9, 17), -24, .045, .12, -30, 46, .95, .25) + trail((14, -12), 38, .25, 1.3, -60, 70, .55, .95) + trail((-30, -26), -52, .2, .8, -70, 60, .5, .8)) * sm(3, 9, DEG), 0, 1)
if M.endswith('.hdr'):                                                                   # the closed grey sky: its own unevenness, flattened over wide areas
    l = np.log(np.maximum(lum(read_hdr(M)[:H]), 1e-5)); d = l - wrap(l, (90, 140)); deck = np.clip(.5 + d / d.std() * .22, 0, 1)
else: deck = np.asarray(Image.open(M).convert('RGB'))[H:, :, 1].astype(np.float32) / 255
enc = lambda t: np.clip((t + 3) / 5.4, 0, 1); im = np.concatenate([np.stack([kd, enc(kt), ed], -1), np.stack([enc(et), deck, ice], -1)], 0); im = np.clip(im * 255 + rng.uniform(0, 1, im.shape), 0, 255).astype('u1')
Image.fromarray(im).save(out, quality=88, subsampling=0, optimize=True, progressive=True); print(im.shape)
