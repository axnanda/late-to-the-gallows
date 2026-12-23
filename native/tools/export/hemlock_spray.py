"""python3 tools/export/hemlock_spray.py ASSETS data/forest : two boughs of eastern hemlock for the sheet of leaves (their places in forest-leaves3.webp: column 3 of the first row, column 0 of the second), drawn needle by needle:
   flat, lacy sprays, short needles in two ranks along every twig, air between the twigs, tips that hang. Stays inside the outline that the cards were cut to. Our own work.
   Writes hemlock.webp (1024 x 1024 RGBA) and hemlock-n.webp (512 x 512, normals, y up)."""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import ConvexHull
A, OUT = sys.argv[1], sys.argv[2]; W, H, Z = 512, 1024, 4; g = np.random.default_rng(41)
enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def bough(old):
    ys, xs = np.where(old > 110); P = np.stack([xs, ys], 1).astype(float); hull = ConvexHull(P).equations; room = lambda p: -(hull[:, :2] @ p + hull[:, 2]).max()
    # the stem runs from the foot to the highest point, as the old one did
    foot = np.array([xs[ys > H - 12].mean(), H - 1.]); tip = P[np.argmin(P[:, 1])] + np.array([0, 26.]); mid = np.array([xs[(ys > 480) & (ys < 540)].mean(), 520.]); q = lambda t: foot * (1 - t) ** 2 + 2 * t * (1 - t) * (2 * mid - (foot + tip) / 2) + tip * t * t
    wood, twigs = [], []
    def run(p, a, n, wide, fall, room_=6):                     # steps of 6 pixels; the end hangs
        L = [p]
        for i in range(n):
            a = a + g.normal(0, .035) + fall * i / n * .05 * np.cos(a); v = p + 6 * np.array([np.cos(a), np.sin(a)])
            if room(v) < room_: break
            wood.append((p, v, max(1.0, wide * (1 - i / n) + .8))); p = v; L.append(p)
        return L
    S = [q(t) for t in np.linspace(0, 1, 70)]; [wood.append((S[i], S[i + 1], 7.5 * (1 - i / 69) + 1.6)) for i in range(69)]; twigs.append(S[40:])
    for k in range(30):                                        # side branches, left and right by turns, longest a third of the way up
        t = .16 + .82 * k / 29 + g.normal(0, .008); s = 1 if k % 2 else -1; i = min(68, int(t * 69)); d = S[i + 1] - S[i]; up = np.arctan2(d[1], d[0]); a = up + s * (1.12 - .35 * t + g.normal(0, .07)); n = int((8 + 66 * np.sin(np.pi * min(1, .25 + .72 * (1 - t))) ** 1.2) * g.uniform(.78, 1.08))
        L = run(S[i], a, n, 2.4, 1); twigs.append(L)
        for j in range(3, len(L) - 1, 4):                      # and theirs: lacy, shorter to the end
            s2 = 1 if (j // 4) % 2 else -1; b = np.arctan2(*(L[j + 1] - L[j])[::-1]); m = int((3 + 12 * (1 - j / len(L))) * g.uniform(.6, 1.15)); M = run(L[j], b + s2 * g.uniform(.62, .9), m, 1.0, 1); twigs.append(M)
    im = Image.new('RGBA', (W * Z, H * Z), (0, 0, 0, 0)); nm = Image.new('RGB', (W * Z, H * Z), (128, 128, 255)); d, e = ImageDraw.Draw(im), ImageDraw.Draw(nm); z = lambda p: (float(p[0] * Z), float(p[1] * Z)); col = lambda c: tuple(int(v) for v in np.clip(enc(np.asarray(c)) * 255, 0, 255)) + (255,)
    for a, b, w in wood: d.line([z(a), z(b)], fill=col((.10, .068, .045)), width=max(2, int(w * Z * .7)))
    order = g.permutation(len(twigs))
    for o in order:
        L = twigs[o]
        if len(L) < 2: continue
        tone_ = np.array((.052, .080, .030)) * np.exp(g.normal(0, .22)) * (.55 if g.random() < .35 else 1); old_ = g.random() < .008
        if old_: tone_ = np.array((.14, .085, .035))
        for i in range(len(L) - 1):
            u = (L[i + 1] - L[i]) / max(1e-6, np.linalg.norm(L[i + 1] - L[i])); w = np.array([-u[1], u[0]]); end = i / (len(L) - 1)
            for f in np.arange(0, 1, .42):
                if g.random() < .16: continue
                p = L[i] + (L[i + 1] - L[i]) * f
                for s in (-1, 1):
                    k = g.uniform(.85, 1.15) * (8.6 - 3.0 * end); an = g.uniform(1.0, 1.35); v = p + k * (u * np.cos(an) + s * w * np.sin(an))
                    if room(v) < 1: continue
                    tone = tone_ * np.exp(g.normal(0, .16)) * (1 + .45 * end * (g.random() < .6)); nx = np.clip(s * w[0] * .28 + g.normal(0, .14), -.7, .7); ny = np.clip(-(s * w[1] * .28) + .12 + g.normal(0, .14), -.7, .7); N = (int(nx * 127 + 128), int(ny * 127 + 128), int(np.sqrt(max(.1, 1 - nx * nx - ny * ny)) * 127 + 128)); wd = int(round(g.uniform(1.5, 2.0) * Z)); d.line([z(p), z(v)], fill=col(tone), width=wd); e.line([z(p), z(v)], fill=N, width=wd)
    a = np.asarray(im, np.float32) / 255; al = a[..., 3:]; dn = lambda x: x.reshape(H, Z, W, Z, -1).mean((1, 3)); c = dn(a[..., :3] * al) / np.maximum(dn(al), 1e-4); n = np.asarray(nm, np.float32) / 255; n2 = np.asarray(Image.fromarray((dn(n) * 255).astype('u1')).resize((W // 2, H // 2), Image.BOX)); return np.dstack([c, np.clip(dn(al) * 1.1, 0, 1)]), n2
sheet = np.asarray(Image.open(f'{A}/tex/forest-leaves3.webp').convert('RGBA')); olds = [sheet[0:1024, 1536:2048, 3], sheet[1024:2048, 0:512, 3]]; R = [bough(o) for o in olds]
s = np.hstack([r[0] for r in R]); Image.fromarray((s * 255 + .5).astype('u1'), 'RGBA').save(f'{OUT}/hemlock.webp', quality=90, alpha_quality=92, method=5); Image.fromarray(np.hstack([r[1] for r in R])).save(f'{OUT}/hemlock-n.webp', quality=86)
print('share filled', [(r[0][..., 3] > .45).mean().round(3) for r in R], 'before', [(o > 115).mean().round(3) for o in olds])
