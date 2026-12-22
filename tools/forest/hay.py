# Paints the grass of the open field (four cards, 512 x 512 each, at 0,1024 of forest-ground*.webp): fine stems, seed heads, green at the foot, thin towards both sides so that no clump has an edge.
# python hay.py <ground sheet in> <ground sheet out>      cells: 0 uncut hay, 1 taller, with open plumes, 2 (lower half) aftermath of the mowing, 3 goldenrod and asters gone to seed
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
IN, OUT = sys.argv[1:3]; S = 4; R = np.random.default_rng(5)
STRAW, PALE, TAN, OLIVE, GREEN, COPPER, BROWN, FLUFF = (np.array(c, float) for c in ((186, 171, 126), (208, 197, 160), (164, 148, 106), (126, 124, 76), (104, 116, 58), (160, 118, 78), (112, 86, 62), (188, 178, 156)))
def pick(w): k = list(w); p = np.array([w[i][1] for i in range(len(w))]); return w[R.choice(len(w), p=p / p.sum())][0]
class Card:
    def __init__(s, w, h): s.w, s.h = w * S, h * S; s.c = Image.new('RGB', (s.w, s.h), (150, 138, 100)); s.a = Image.new('L', (s.w, s.h), 0); s.dc, s.da = ImageDraw.Draw(s.c), ImageDraw.Draw(s.a)
    def blade(s, x, L, lean, droop, wd, foot, top, depth, sy=1., n=9):          # lengths and widths in final pixels; depth 0 back .. 1 front
        p = [(x * S, s.h + 2 * S)]; a = lean
        for i in range(n): a += droop / n * (.4 + 1.6 * i / n) + (R.random() - .5) * .05; p.append((p[-1][0] + np.sin(a) * L * S / n, p[-1][1] - np.cos(a) * L * S / n * sy))
        for i in range(n):
            t = i / n; c = (foot + (top - foot) * min(1, t * 1.7)) * (.58 + .42 * min(1, t * 1.5 + depth * .35)) * (.80 + .24 * depth); w = max(.75, wd * (1 - .75 * t)) * S; f = tuple(int(v) for v in np.clip(c, 0, 255))
            s.dc.line([p[i], p[i + 1]], fill=f, width=int(round(w))); s.da.line([p[i], p[i + 1]], fill=255, width=int(round(w)))
        return p
    def dab(s, x, y, r, c, e=1., al=255): f = tuple(int(v) for v in np.clip(c, 0, 255)); b = [x - r * S, y - r * e * S, x + r * S, y + r * e * S]; s.dc.ellipse(b, fill=f); s.da.ellipse(b, fill=al)
    def done(s):
        k = (s.w // S, s.h // S); a = np.asarray(s.a.resize(k, Image.BOX)).astype(float) / 255; m = np.asarray(s.a).astype(float)[..., None] / 255; C = np.asarray(s.c).astype(float); box = lambda q: q.reshape(k[1], S, k[0], S, -1).mean((1, 3)); c = box(C * m) / np.maximum(box(m), 1e-3)
        e = np.minimum(np.arange(k[0]), np.arange(k[0])[::-1])[None]; a *= np.clip((e - 2) / 14, 0, 1); a *= np.clip(np.arange(k[1])[:, None] / 6, 0, 1); ok = a > .25; o = np.where(ok[..., None], c, 0); d = ok.copy()
        for r in (1.2, 3, 9, 30, 90): g = gaussian_filter(ok.astype(float), r); f = np.dstack([gaussian_filter(np.where(ok, c[..., i], 0), r) for i in range(3)]) / np.maximum(g, 1e-7)[..., None]; n = ~d & (g > 1e-4); o[n] = f[n]; d |= n
        return np.dstack([o, a * 255]).round().clip(0, 255).astype(np.uint8)
def base(W, sp=.21): return W * (.5 + np.clip(R.normal() * sp, -.46, .46))
def hay(H, stems, green, plume):
    s = Card(512, 512); N = 330
    for i in range(N):                                                        # the leaves: a fine mat, mostly low
        d = i / N; x = base(512); o = (x / 512 - .5) * 2; L = H * (.22 + .50 * R.random() ** 1.3) * (1 - .35 * o * o); c = pick([(STRAW, 5.5), (TAN, 5), (PALE, 2.5), (OLIVE, .6 + green), (COPPER, 1.2), (GREEN, green * .5)]); s.blade(x, L, o * .35 + R.normal() * .16, R.normal() * .9, 1.5 + R.random() * 1.5, OLIVE * .85 if R.random() < .25 else TAN * .82, c * (.90 + R.random() * .22), d)
    for i in range(stems):                                                    # the stalks with their seed
        d = .3 + .7 * i / stems; x = base(512, .19); o = (x / 512 - .5) * 2; L = H * (.66 + .34 * R.random()) * (1 - .25 * o * o); col = pick([(PALE, 3), (STRAW, 5), (TAN, 2), (COPPER, 1.5)]); p = s.blade(x, L, o * .20 + R.normal() * .07, R.normal() * .28 + np.sign(o) * .12, 1.35, TAN * .85, col, d, n=12)
        if plume:                                                             # open plumes
            for k in range(110): t = R.random(); f = t * 3.6; j = int(f); q, q2 = p[-1 - j], p[-2 - j]; g = f - j; X = q[0] + (q2[0] - q[0]) * g; Y = q[1] + (q2[1] - q[1]) * g; ln = (1.2 + 11 * t * (1.25 - t)) * S * R.random() ** .6; sd = 1 if R.random() < .5 else -1; s.dab(X + sd * ln, Y - ln * .5, .55 + R.random() * .45, col * (.84 + R.random() * .26), 1.9)
        else:                                                                 # tight heads, like timothy
            for k in range(46): t = R.random(); a, b = p[-1], p[-3]; s.dab(a[0] + (b[0] - a[0]) * t + R.normal() * .8 * S * np.sin(.4 + t * 2.4), a[1] + (b[1] - a[1]) * t, .8 + .5 * R.random(), col * (.80 + R.random() * .26), 1.5)
    return s.done()
def short():
    s = Card(512, 256); N = 520
    for i in range(N): d = i / N; x = 512 * (.03 + .94 * R.random()); o = (x / 512 - .5) * 2; L = 210 * (.16 + .62 * R.random() ** 1.7) * (1 - .55 * o ** 4); c = pick([(STRAW, 5), (PALE, 2.2), (TAN, 4.5), (OLIVE, 3), (GREEN, 2.6)]); s.blade(x, L * .62, R.normal() * .42, R.normal() * 1.0, 1.3 + R.random() * 1.2, OLIVE * .85 if R.random() < .55 else TAN * .85, c * (.88 + R.random() * .22), d, 1.75)
    return s.done()
def weeds():
    s = Card(512, 512)
    for i in range(120): x = base(512, .22); s.blade(x, 60 + 110 * R.random(), R.normal() * .25, R.normal() * .8, 1.6, OLIVE * .7, pick([(TAN, 3), (STRAW, 2), (OLIVE, 2), (BROWN, 2)]) * (.9 + R.random() * .2), .2 + .5 * R.random())
    for i in range(15):
        d = .35 + .65 * i / 15; x = base(512, .20); o = (x / 512 - .5) * 2; L = 480 * (.60 + .34 * R.random()); gold = R.random() < .3; p = s.blade(x, L, o * .12 + R.normal() * .05, R.normal() * .22, 2.6, BROWN * .8, BROWN * (1.05 + R.random() * .3), d, n=14)
        for k in range(34): t = .25 + .6 * R.random(); q = p[int(t * 13)]; sd = 1 if R.random() < .5 else -1; ln = (10 + 9 * R.random()) * S; s.dc.line([q, (q[0] + sd * ln, q[1] + (.2 + R.random()) * ln * .7)], fill=tuple(int(v) for v in np.clip((TAN if gold else BROWN) * (.75 + R.random() * .4), 0, 255)), width=int(1.7 * S)); s.da.line([q, (q[0] + sd * ln, q[1] + (.2 + R.random()) * ln * .5)], fill=255, width=int(1.7 * S))      # leaves, withered
        for b in range(13):                                                    # arching plumes, white with fluff or still a little gold
            t = .66 + .33 * b / 13; f = t * 13.9; j = min(12, int(f)); q = tuple(p[j][m] + (p[j + 1][m] - p[j][m]) * (f - j) for m in (0, 1)); sd = 1 if b % 2 else -1; ln = (34 - 26 * (t - .66) / .33) * S * (.7 + R.random() * .5)
            for k in range(44): u = R.random(); s.dab(q[0] + sd * ln * u + R.normal() * 1.2 * S, q[1] - ln * .55 * np.sin(u * 2.6) - abs(R.normal()) * 2.2 * S, .7 + R.random() * .8, (np.array((158., 126, 70)) if gold else FLUFF) * (.68 + R.random() * .34))
    return s.done()
im = Image.open(IN).convert('RGBA'); a = np.asarray(im).copy(); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
b = a[0:1024, 1024:2048, :3].astype(float) / 255; hsv = b.max(-1) - b.min(-1); blade = np.ones(b.shape[:2], bool); blade[0:230, 300:560] = False                    # the photographed blades: a cooler, greyer straw
q = enc(lin(b) * np.array([.86, 1.06, 1.28])); q[~blade] = b[~blade]; a[0:1024, 1024:2048, :3] = (np.clip(q, 0, 1) * 255).round()
a[1024:1536, 0:512] = hay(430, 34, .6, 0); a[1024:1536, 512:1024] = hay(480, 30, .2, 1); a[1280:1536, 1024:1536] = short(); a[1024:1536, 1536:2048] = weeds()
for n, (x, y, w, h) in {'blades': (1024, 0, 1024, 1024), 'A': (0, 1024, 512, 512), 'B': (512, 1024, 512, 512), 'C': (1024, 1280, 512, 256), 'D': (1536, 1024, 512, 512)}.items(): c = a[y:y + h, x:x + w].astype(float) / 255; m = c[..., 3] > .5; l = lin(c[m][:, :3]).mean(0); print(n, 'cover %.2f' % m.mean(), 'lin', l.round(3), 'r/g %.2f b/g %.2f' % (l[0] / l[1], l[2] / l[1]))
Image.fromarray(a, 'RGBA').save(OUT, quality=88, alpha_quality=88, method=6, exact=True)
