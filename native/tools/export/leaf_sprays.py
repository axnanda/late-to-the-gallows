"""python3 tools/export/leaf_sprays.py ASSETS data/forest : seven sprays of maple, birch, oak and beech for the sheet of leaves (rows 2 and 3 of forest-leaves3.webp, 512 x 512 each), leaf by leaf:
   leaves of their true size (the old ones were twice too large, so a crown looked like a few big lumps), many of them, on fine twigs. Stays inside the outline the cards were cut to; the colours are picked out of the old sprays. Our own work.
   Writes leaves.webp (7 cells side by side, RGBA) and leaves-n.webp (half size, normals, y up)."""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import ConvexHull
A, OUT = sys.argv[1], sys.argv[2]; W, Z = 512, 4; g = np.random.default_rng(97)
def shape(kind, n=9):                                                      # half an outline: along the leaf 0..1, half width
    if kind == 'maple': return [(0, .03), (.05, .22), (.16, .30), (.12, .46), (.26, .40), (.36, .56), (.42, .40), (.50, .22), (.66, .30), (.74, .16), (.86, .14), (1, 0)]
    if kind == 'oak': return [(0, .02), (.12, .10), (.20, .24), (.28, .10), (.40, .32), (.48, .11), (.62, .34), (.70, .12), (.84, .20), (.90, .08), (1, 0)]
    f = (lambda t: .40 * np.sin(np.pi * t ** .62) ** .9) if kind == 'birch' else (lambda t: .27 * np.sin(np.pi * t ** .85) ** .8)
    return [(t, float(f(t)) + (.02 if i % 2 else 0)) for i, t in enumerate(np.linspace(0, 1, n))]
def spray(old, kind, size, want):
    al = old[..., 3]; ys, xs = np.where(al > 110); P = np.stack([xs, ys], 1).astype(float); hull = ConvexHull(P).equations; room = lambda p: -(hull[:, :2] @ p + hull[:, 2]).max()
    px = old[al > 230][:, :3].astype(float); px = px[(px.max(1) - px.min(1)) > 50]; foot = np.array([xs[ys > ys.max() - 8].mean(), ys.max()]); top = P[np.argmin(P[:, 1])] + np.array([0, 14.]); q = lambda t: foot * (1 - t) + top * t + np.array([np.sin(t * 5) * 6, 0])
    im = Image.new('RGBA', (W * Z, W * Z), (0, 0, 0, 0)); nm = Image.new('RGB', (W * Z, W * Z), (128, 128, 255)); d, e = ImageDraw.Draw(im), ImageDraw.Draw(nm); z = lambda p: (float(p[0] * Z), float(p[1] * Z)); knots = []; bark = (92, 82, 74, 255) if kind != 'birch' else (78, 62, 54, 255)
    def line(a, b, w): d.line([z(a), z(b)], fill=bark, width=max(3, int(w * Z)))
    def grow(p, a, length, wide, depth):
        n = max(3, int(length / 7))
        for i in range(n):
            a += g.normal(0, .07); v = p + 7 * np.array([np.cos(a), np.sin(a)])
            if room(v) < 5: break
            line(p, v, wide * (1 - i / n) + .7); p = v
            if depth or i > 2: knots.append((p, a))
            if depth < 2 and i % (3 if depth else 2) == 1: s = 1 if (i // 2) % 2 else -1; grow(p, a + s * g.uniform(.5, .95), length * g.uniform(.34, .55) * (1 - .5 * i / n), wide * .55, depth + 1)
    S = [q(t) for t in np.linspace(0, 1, 60)]
    for i in range(59): line(S[i], S[i + 1], 4.2 * (1 - i / 59) + .9)
    for k in range(13):
        t = .16 + .80 * k / 12 + g.normal(0, .012); i = min(58, int(t * 59)); dr = S[i + 1] - S[i]; grow(S[i], np.arctan2(dr[1], dr[0]) + (1 if k % 2 else -1) * g.uniform(.65, 1.0), (60 + 130 * (1 - t)) * g.uniform(.8, 1.15), 1.6, 0)
    knots += [(S[i], -np.pi / 2) for i in range(30, 60)]; H = shape(kind); lit = 0; tries = 0; clump = {}
    while lit < want and tries < 60:                                       # leaves until as much is covered as asked; whole twigs have already let go
        for j in g.permutation(len(knots))[:60]:
            c = clump.setdefault(int(j) // 5, g.random()); 
            if c < .34: continue
            p, a = knots[j]; a = a + g.choice([-1, 1]) * g.uniform(.3, 1.5); a += (np.pi / 2 - a) * g.uniform(0, .45); L = size * g.uniform(.62, 1.2); squeeze = g.uniform(.45, 1); b = p + np.array([np.cos(a), np.sin(a)]) * size * .28; u = np.array([np.cos(a), np.sin(a)]); w = np.array([-u[1], u[0]])
            if room(b + u * L) < 2 or room(b) < 2: continue
            line(p, b, .5); R = [b + u * L * t + w * L * h * squeeze for t, h in H]; Q = [b + u * L * t - w * L * h * squeeze for t, h in H][::-1]; C = px[g.integers(len(px))] * np.exp(g.normal(0, .13)); mid = [b + u * L * t for t in (0, .5, 1)]; col = lambda k: tuple(int(v) for v in np.clip(C * k, 0, 255)) + (255,); side = g.uniform(.80, .95)
            d.polygon([z(v) for v in R + mid[::-1]], fill=col(1)); d.polygon([z(v) for v in mid + Q], fill=col(side)); d.line([z(mid[0]), z(mid[2])], fill=col(.78), width=max(1, Z // 2)); tx, ty = g.normal(0, .3, 2)
            for poly, s in ((R + mid[::-1], 1), (mid + Q, -1)): nx, ny = np.clip([tx + s * w[0] * .3, -(ty + s * w[1] * .3)], -.7, .7); e.polygon([z(v) for v in poly], fill=(int(nx * 127 + 128), int(ny * 127 + 128), int(np.sqrt(max(.1, 1 - nx * nx - ny * ny)) * 127 + 128)))
        tries += 1; lit = (np.asarray(im.resize((W, W), Image.BOX))[..., 3] > 115).mean()
    a = np.asarray(im, np.float32) / 255; al = a[..., 3:]; dn = lambda x: x.reshape(W, Z, W, Z, -1).mean((1, 3)); c = dn(a[..., :3] * al) / np.maximum(dn(al), 1e-4); n = np.asarray(nm, np.float32) / 255
    print(kind, 'covered', round(float(lit), 3), 'before', round(float((old[..., 3] > 115).mean()), 3)); return np.dstack([c, np.clip(dn(al) * 1.1, 0, 1)]), np.asarray(Image.fromarray((dn(n) * 255).astype('u1')).resize((W // 2, W // 2), Image.BOX))
if __name__ == '__main__':
    sheet = np.asarray(Image.open(f'{A}/tex/forest-leaves3.webp').convert('RGBA')); K = [(2, 0, 'maple', 20), (2, 1, 'maple', 19), (2, 2, 'birch', 15), (2, 3, 'birch', 15), (3, 0, 'oak', 21), (3, 1, 'beech', 19), (3, 2, 'beech', 19)]; R = []
    for r, c, kind, size in K: old = sheet[2048 + (r - 2) * 512:2560 + (r - 2) * 512, c * 512:c * 512 + 512]; R.append(spray(old, kind, size, float((old[..., 3] > 115).mean()) * .70))
    Image.fromarray((np.hstack([r[0] for r in R]) * 255 + .5).astype('u1'), 'RGBA').save(f'{OUT}/leaves.webp', quality=88, alpha_quality=92, method=5); Image.fromarray(np.hstack([r[1] for r in R])).save(f'{OUT}/leaves-n.webp', quality=86)
