"""python3 tools/export/pine_spray.py ASSETS data/forest : two boughs of eastern white pine for the sheet of leaves (their places: column 1 and 2, second row of forest-leaves3.webp), drawn needle by needle: soft blue-green brushes of long thin
   needles at the ends of the shoots, bare twigs behind, a few brushes of last year's needles gone yellow and brown as they do in October. Stays inside the outline that the cards were cut to. Our own work.
   Writes pine.webp (1024 x 1024 RGBA) and pine-n.webp (512 x 512, normals, y up)."""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import ConvexHull
A, OUT = sys.argv[1], sys.argv[2]; W, H, Z = 512, 1024, 4; g = np.random.default_rng(77)
enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def bough(old):                                              # old: alpha of the bough that stood there; its hull is the card
    ys, xs = np.where(old > 110); P = np.stack([xs, ys], 1).astype(float); hull = ConvexHull(P).equations; room = lambda p: -(hull[:, :2] @ p + hull[:, 2]).max()      # pixels to the rim, inside positive
    top = ys.min() + 34; foot = np.array([xs[ys > H - 12].mean(), H - 1.]); lean = g.normal(0, 12); stem = lambda t: np.array([foot[0] + lean * np.sin(t * 2.6) + g.normal(0, .4), foot[1] + (top + 40 - foot[1]) * t])
    wood, shoots = [], []; T = np.linspace(0, 1, 40); S = [stem(t) for t in T]; [wood.append((S[i], S[i + 1], 8.5 * (1 - T[i]) + 2.2)) for i in range(39)]; shoots.append((S[-1], np.array([.05, -1.]), 30, 1.0, 0))
    def grow(p, a, n, wide, deep, back):                       # a twig: steps of 10 pixels that bend upward; side shoots; a brush at the end
        for i in range(n):
            a += (-np.pi / 2 - a) * .022 + g.normal(0, .07); q = p + 10 * np.array([np.cos(a), np.sin(a)])
            if room(q) < 26: break
            wood.append((p, q, max(1.3, wide * (1 - i / n) + 1.0))); p = q
            if deep and i > 1 and i % 2 == 0: s = 1 if (i // 2) % 2 else -1; grow(p, a + s * g.uniform(.45, .8), int(g.integers(2, 5) * (1.15 - .5 * i / n)) + 1, 1.4, deep - 1, back)
        old_ = g.random() < .045; shoots.append((p, np.array([np.cos(a), np.sin(a)]), g.uniform(20, 32), g.uniform(.75, 1.15), 2 if old_ else back))
    for k, t in enumerate(np.linspace(.20, .95, 17)):
        i = int(t * 39); s = 1 if k % 2 else -1; a = -np.pi / 2 + s * (1.24 - .55 * t + g.normal(0, .08)); grow(S[i], a, int((21 * np.sin(np.pi * min(1, .28 + .62 * (1 - t))) + 3) * g.uniform(.85, 1.1)), 3.4, 1, int(g.random() < .45))
    im = Image.new('RGBA', (W * Z, H * Z), (0, 0, 0, 0)); nm = Image.new('RGB', (W * Z, H * Z), (128, 128, 255)); d, e = ImageDraw.Draw(im), ImageDraw.Draw(nm); z = lambda p: (float(p[0] * Z), float(p[1] * Z)); col = lambda c: tuple(int(v) for v in np.clip(enc(np.asarray(c)) * 255, 0, 255)) + (255,)
    def brush(p, u, long, dense, how):
        base = {0: (.060, .098, .050), 1: (.036, .062, .034), 2: (.120, .082, .034)}[how]; n = int(62 * dense); w = np.array([-u[1], u[0]])
        for j in np.argsort(g.random(n)):
            f = g.random() ** .8; foot_ = p - u * (1 - f) * 26; side = np.clip(g.normal(0, .62), -1.25, 1.25); front = np.sqrt(max(.05, 1 - min(1, abs(side) / 1.3) ** 2)) * (1 if g.random() < .68 else -1); dirn = u * np.cos(side) + w * np.sin(side); L = long * g.uniform(.78, 1.12) * (.62 + .38 * abs(np.cos(side))); droop = np.array([0, 1.]) * L * .10
            a, b = foot_, foot_ + dirn * L * .55, ; c = foot_ + dirn * L + droop
            if room(c) < 2: continue
            tone = np.array(base) * (np.exp(g.normal(0, .20)) * (.62 if front < 0 else 1.0)); tip = tone * np.array([1.30, 1.22, 1.10]); nx = np.clip(np.sin(side) * w[0] * .75 + g.normal(0, .12), -.85, .85); ny = np.clip(-(np.sin(side) * w[1] * .75) + .15 + g.normal(0, .12), -.85, .85); nz = np.sqrt(max(.1, 1 - nx * nx - ny * ny)); N = (int(nx * 127 + 128), int(ny * 127 + 128), int(nz * 127 + 128)); wd = int(round(g.uniform(1.15, 1.5) * Z))
            d.line([z(a), z(b)], fill=col(tone), width=wd); d.line([z(b), z(c)], fill=col(tip), width=max(2, wd - 1)); e.line([z(a), z(b), z(c)], fill=N, width=wd)
    def twigs():
        for a, b, w in wood: d.line([z(a), z(b)], fill=col((.115, .078, .052)), width=int(w * Z * .72)); e.line([z(a), z(b)], fill=(128, 128, 255), width=int(w * Z * .72))
    [brush(*s) for s in shoots if s[4] == 1]; twigs(); [brush(*s) for s in shoots if s[4] == 2]; [brush(*s) for s in sorted((s for s in shoots if s[4] == 0), key=lambda s: g.random())]
    a = np.asarray(im, np.float32) / 255; al = a[..., 3:]; dn = lambda x: x.reshape(H, Z, W, Z, -1).mean((1, 3)); c = dn(a[..., :3] * al) / np.maximum(dn(al), 1e-4); n = np.asarray(nm, np.float32) / 255; n2 = np.asarray(Image.fromarray((dn(n) * 255).astype('u1')).resize((W // 2, H // 2), Image.BOX)); return np.dstack([c, np.clip(dn(al) * 1.12, 0, 1)]), n2
old = np.asarray(Image.open(f'{A}/tex/forest-leaves3.webp').convert('RGBA'))[1024:2048]; R = [bough(old[:, W * k:W * k + W, 3]) for k in (1, 2)]
s = np.hstack([r[0] for r in R]); Image.fromarray((s * 255 + .5).astype('u1'), 'RGBA').save(f'{OUT}/pine.webp', quality=92, alpha_quality=95, method=5); Image.fromarray(np.hstack([r[1] for r in R])).save(f'{OUT}/pine-n.webp', quality=88); print('share filled', [(r[0][..., 3] > .45).mean().round(3) for r in R])
