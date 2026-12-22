# Draws the ends of the two pine sprays (rectangles tuft0, tuft1 of src/forest-trees.js) again: single shoots with long loose needles and air between them, so that a bough of white pine is a brush and not a cushion.
# python pinetuft.py <tex folder with forest-leaves3.webp and -n.webp> <out folder>
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
A, O = sys.argv[1:3]; S = 5; T = Image.open(A + '/forest-leaves3.webp').convert('RGBA'); t = np.asarray(T).copy(); N = np.asarray(Image.open(A + '/forest-leaves3-n.webp').convert('RGB')).copy(); q = 2048 // N.shape[1]
def tuft(w, h, seed, shoots):
    R = np.random.default_rng(seed); W, H = w * S, h * S; col = Image.new('RGB', (W, H), (74, 88, 52)); al = Image.new('L', (W, H), 0); nor = Image.new('RGB', (W, H), (128, 128, 255)); dc, da, dn = ImageDraw.Draw(col), ImageDraw.Draw(al), ImageDraw.Draw(nor); mm = S / 1.66
    J = []; base = (W * .5, H * 1.0)
    for i in range(shoots): a = (-1 + 2 * (i + .5) / shoots) * .95 + R.normal() * .08; J.append((a, (.86 - .30 * abs(a)) * H * (.72 + .28 * R.random()), R.random()))
    J.sort(key=lambda j: j[2])
    for a, L, dep in J:
        n = 16; p = [base]; aa = a * 1.25
        for k in range(n): aa += (-aa * .55 + R.normal() * .25) / n * 1.6; p.append((p[-1][0] + np.sin(aa) * L / n, p[-1][1] - np.cos(aa) * L / n))
        tone = .62 + .46 * dep; f = lambda c, m=1.: tuple(int(v) for v in np.clip(np.array(c, float) * m, 0, 255))
        for k in range(n): wd = max(1.4 * S, (5 - 3 * k / n) * mm); dc.line([p[k], p[k + 1]], fill=f((104, 82, 58), tone), width=int(wd)); da.line([p[k], p[k + 1]], fill=255, width=int(wd))
        M = int(118 * L / H)                                              # needles, in five
        for m in range(M):
            u = (.26 + .74 * (m / M) ** .8); k = min(n - 1, int(u * n)); g = u * n - k; x, y = p[k][0] + (p[k + 1][0] - p[k][0]) * g, p[k][1] + (p[k + 1][1] - p[k][1]) * g; d0 = np.arctan2(p[k + 1][0] - p[k][0], p[k][1] - p[k + 1][1]); sd = 1 if m % 2 else -1
            for e in range(3):
                b = d0 + sd * (.24 + .62 * (1 - u * .55) * R.random() + .10 * e); l = (62 + 38 * R.random()) * mm * (1 - .28 * u); x1, y1 = x + np.sin(b) * l * .55, y - np.cos(b) * l * .55; b2 = b + sd * (.10 + .22 * R.random()); x2, y2 = x1 + np.sin(b2) * l * .45, y1 - np.cos(b2) * l * .45
                r = R.random(); c = (92, 112, 62) if r < .62 else (112, 128, 74) if r < .88 else (70, 90, 58) if r < .975 else (150, 122, 70); ww = int(1.55 * S * (1 - .15 * e)); mid = tone * (.80 + .34 * R.random())
                dc.line([(x, y), (x1, y1), (x2, y2)], fill=f(c, mid), width=ww); da.line([(x, y), (x1, y1), (x2, y2)], fill=255, width=ww); dn.line([(x, y), (x1, y1), (x2, y2)], fill=(int(128 + 70 * np.sin(b)), int(128 + 46 * np.cos(b)), 226), width=ww)
    B = lambda im: np.asarray(im.resize((w, h), Image.BOX)).astype(np.float32); m = np.asarray(al).astype(np.float32)[..., None] / 255; C = np.asarray(col).astype(np.float32); bx = lambda z: z.reshape(h, S, w, S, -1).mean((1, 3)); a = B(al) / 255; c = bx(C * m) / np.maximum(bx(m), 1e-3); nn = bx(np.asarray(nor).astype(np.float32) * m) / np.maximum(bx(m), 1e-3)
    e = np.minimum.reduce([np.arange(w)[None] * np.ones((h, 1)), np.arange(w)[::-1][None] * np.ones((h, 1)), np.arange(h)[:, None] * np.ones((1, w))]); a = a * np.clip((e - 3) / 6, 0, 1); ok = a > .3
    def bleed(z, bs):
        o = np.where(ok[..., None], z, bs); d = ok.copy()
        for r in (1.2, 3, 9): g = gaussian_filter(ok.astype(np.float32), r); fz = np.dstack([gaussian_filter(np.where(ok, z[..., i], 0), r) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; k = ~d & (g > 2e-3); o[k] = fz[k]; d |= k
        return o
    return bleed(c, np.array([88., 104, 60])), bleed(nn, np.array([128., 128, 255])), a
for (x, y, w, h), seed, k in (((619, 1131, 333, 307), 3, 6), ((1079, 1091, 333, 373), 8, 7)):
    c, n, a = tuft(w, h, seed, k); cx, cy = (512 if x < 1024 else 1024), 1024; YY, XX = np.mgrid[0:1024, 0:512]; d = np.maximum.reduce([x - cx - XX, XX - (x - cx + w - 1), y - cy - YY, YY - (y - cy + h - 1)]).astype(np.float32); rn = gaussian_filter(np.random.default_rng(seed).random((1024, 512)).astype(np.float32), 2.2); rn = (rn - rn.mean()) / rn.std() * 6; stem = np.abs(XX - (x - cx + w * .5)) < 14; f = np.where(stem & (YY > y - cy + h - 2), 1, np.clip((d - 9 + rn) / 5, 0, 1)); z = t[cy:cy + 1024, cx:cx + 512, 3]; t[cy:cy + 1024, cx:cx + 512, 3] = (z * f).astype(np.uint8)      # the old spray round the place frays out instead of being cut
    print('cover %.2f' % (a > .5).mean(), 'mean', c[a > .5].mean(0).round()); t[y:y + h, x:x + w] = np.dstack([c, a * 255]).round().clip(0, 255).astype(np.uint8); s = np.asarray(Image.fromarray(n.round().clip(0, 255).astype(np.uint8)).resize((w // q, h // q), Image.BOX)); N[y // q:y // q + s.shape[0], x // q:x // q + s.shape[1]] = s
Image.fromarray(t, 'RGBA').save(O + '/forest-leaves3.webp', quality=90, alpha_quality=88, method=6, exact=True); Image.fromarray(N).save(O + '/forest-leaves3-n.webp', quality=88, method=6)
