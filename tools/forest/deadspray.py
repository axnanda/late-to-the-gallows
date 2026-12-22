# Draws the dead conifer spray (cell dead0 of assets/tex/forest-leaves2*.webp) again: straight, forked, broken twigs, thick enough to stay lines when the picture gets small.
# python deadspray.py <tex folder with forest-leaves2.webp and -n.webp> <out folder>
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
A, O = sys.argv[1:3]; S = 4; W, H = 512 * S, 1024 * S; R = np.random.default_rng(11); L = []
def stroke(p, a, l, w, lev):                                      # a: angle from straight up; grows, bends a little, may be snapped off
    n = 7; q = [p]; b = (R.random() - .5) * .10 - np.sign(a) * (.035 if lev else 0); aa = a
    for i in range(n): aa += b + (R.random() - .5) * .07; q.append((q[-1][0] + np.sin(aa) * l / n, q[-1][1] - np.cos(aa) * l / n))
    L.append((lev, q, w, .80 + R.random() * .34)); 
    if lev >= 3: return
    N = {0: 11, 1: 6, 2: 3}[lev]; side = 1 if R.random() < .5 else -1
    for k in range(N):
        t = (.20 if lev == 0 else .30) + (.76 if lev == 0 else .66) * (k + R.random() * .7) / N; i = min(n - 1, int(t * n)); f = t * n - i; b0 = (q[i][0] + (q[i + 1][0] - q[i][0]) * f, q[i][1] + (q[i + 1][1] - q[i][1]) * f); side = -side
        ll = l * ((.46 - .26 * t) if lev == 0 else (.46 - .22 * t)) * (.55 + R.random() * .7); ll *= .35 if R.random() < .22 else 1      # some have broken off
        stroke(b0, aa * .5 + a * .5 + side * (.75 + R.random() * .35), ll, w * (.55 if lev == 0 else .62) * (1 - t * .3), lev + 1)
stroke((W * .5, H * .995), .01, H * .93, 15 * S / 1.7, 0)
col = Image.new('RGB', (W, H), (117, 109, 99)); al = Image.new('L', (W, H), 0); nor = Image.new('RGB', (W, H), (128, 128, 255)); dc, da, dn = ImageDraw.Draw(col), ImageDraw.Draw(al), ImageDraw.Draw(nor)
for lev, q, w, tone in sorted(L, key=lambda s: -s[0]):
    n = len(q) - 1
    for i in range(n):
        (x0, y0), (x1, y1) = q[i], q[i + 1]; g = max(2.5 * S, w * (1 - .62 * i / n)); d = np.hypot(x1 - x0, y1 - y0) or 1; nx, ny = (y1 - y0) / d, -(x1 - x0) / d; c = np.array([117, 109, 99]) * tone * (1 if lev else .93)
        for dr, m in ((da, 'a'), (dc, 'c'), (dn, 'n')):
            for k in ((0,) if m == 'a' else (-1, 0, 1)):
                e = k * g * .33; f = 255 if m == 'a' else tuple(int(v) for v in np.clip(c * (1 + .13 * k * (1 if nx > 0 else -1)), 0, 255)) if m == 'c' else (int(128 + nx * k * 88), int(128 - ny * k * 88), 214 if k else 255); ww = g if k == 0 else g * .40
                dr.line([(x0 + nx * e, y0 + ny * e), (x1 + nx * e, y1 + ny * e)], fill=f, width=max(1, int(round(ww))))
                if k == 0: r = g * .5; dr.ellipse([x1 - r, y1 - r, x1 + r, y1 + r], fill=f)
sm = lambda im, s: np.asarray(im.resize(s, Image.BOX)).astype(np.float32); a = sm(al, (512, 1024)) / 255; e = np.minimum.reduce([np.arange(512)[None] * np.ones((1024, 1)), np.arange(512)[::-1][None] * np.ones((1024, 1)), np.arange(1024)[:, None] * np.ones((1, 512))]); a *= np.clip((e - 3) / 6, 0, 1)
def bleed(c, base):
    m = (a > .6).astype(np.float32); o = np.where(m[..., None] > 0, c, base)
    for r in (1.5, 4, 12): g = gaussian_filter(m, r); f = np.dstack([gaussian_filter(c[..., i] * m, r) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; k = (m < .5) & (g > 2e-3) & (np.abs(o - base).sum(-1) < 1); o[k] = f[k]
    return o
c = bleed(sm(col, (512, 1024)), np.array([117., 109, 99])); n = bleed(sm(nor, (512, 1024)), np.array([128., 128, 255])); print('cover %.3f' % a.mean(), 'strokes', len(L))
T = Image.open(A + '/forest-leaves2.webp').convert('RGBA'); t = np.asarray(T).copy(); t[1024:2048, 1536:2048] = np.dstack([c, a * 255]).round().astype(np.uint8); Image.fromarray(t, 'RGBA').save(O + '/forest-leaves2.webp', quality=90, alpha_quality=88, method=6, exact=True)
N = np.asarray(Image.open(A + '/forest-leaves2-n.webp').convert('RGB')).copy(); s = N.shape[1] // 512; q = np.asarray(Image.fromarray(n.round().astype(np.uint8)).resize((512 // (2048 // N.shape[1]), 1024 // (2048 // N.shape[1])), Image.BOX)); y0 = 1024 * N.shape[1] // 2048; N[y0:y0 + q.shape[0], N.shape[1] * 3 // 4:] = q; Image.fromarray(N).save(O + '/forest-leaves2-n.webp', quality=88, method=6)
