# Packs photo-scanned ground materials (Poly Haven, CC0) for the terrain shader, and paints the far forest canopy layer.
# Usage: python tools/ground.py <folder with id_d.jpg id_n.jpg id_r.jpg id_h.jpg|png>
# Per layer: gN_c.jpg colour, gN_n.jpg normal x, normal y, height; and rough_K.jpg roughness of three layers each.
import sys, os, numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
src, out = sys.argv[1], os.environ.get('GROUND_OUT', 'assets/tex/'); only = sys.argv[2:]
SIDE = int(os.environ.get('GROUND_SIDE', 0))                                        # CONSOLE: colour and normals of every layer at this size (tools/ship/big.py)
# id, colour size, normal size, gain rgb, saturation, contrast
L = [('dry_decay_leaves', 1536, 1024, (.92, 1.02, 1.05), .74, 1.18), ('forest_leaves_04', 1536, 1024, (.74, .76, .72), .74, 1.08), ('leaves_forest_ground', 1536, 1024, (.92, .82, .66), .85, 1.),
     ('withered_grass', 1536, 1024, (.86, .84, .72), .95, 1.1), ('grass_ground', 1024, 1024, (1.02, .97, .8), .8, 1.1), ('grass_path_3', 1536, 1024, (1, 1, 1), 1, 1),
     ('stony_dirt_path', 1536, 1024, (1.45, 1.5, 1.5), .78, .95), ('brown_mud_03', 1024, 1024, (.72, .66, .58), 1., 1.), ('rock_boulder_dry', 1536, 1024, (.42, .43, .43), .8, 1.1)]
if SIDE: L = [(i, SIDE, SIDE, *r) for i, _, _, *r in L]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
im = lambda p, s, m='RGB': np.asarray(Image.open(p).convert(m).resize((s, s), Image.LANCZOS), np.float32) / 255
def hmap(i, s):
    import os; p = f'{src}/{i}_h.jpg'; p = p if os.path.exists(p) else p[:-3] + 'png'; a = np.asarray(Image.open(p)).astype(np.float32); a = a[..., 0] if a.ndim == 3 else a
    a = np.asarray(Image.fromarray(a).resize((s, s), Image.BICUBIC)); lo, hi = np.percentile(a, [1, 99]); return np.clip((a - lo) / (hi - lo), 0, 1)
save = lambda a, p, q, ss=2: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(out + p, quality=q, subsampling=ss, optimize=True, progressive=True)
def canopy(s=1536, size=230., seed=5):
    r = np.random.default_rng(seed); px = s / size; Hm = np.zeros((s, s), np.float32); C = np.zeros((s, s, 3), np.float32); C[:] = (.035, .028, .02); n = 47
    wrap = lambda sig, k: (lambda a: a / a.std())(gaussian_filter(np.random.default_rng(k).normal(size=(s, s)).astype(np.float32), sig, mode='wrap'))
    leaf, clump, patch = wrap(1.1, 1), wrap(4.5, 2), wrap(130, 3)
    pal = [((.05, .058, .028), 1), ((.042, .052, .031), 1), ((.215, .093, .032), 0), ((.17, .064, .027), 0), ((.24, .145, .045), 0), ((.155, .083, .042), 0), ((.135, .105, .078), 2), ((.12, .098, .078), 2)]   # linear colour, 1 conifer, 2 nearly bare
    q = [(i, k) for i in range(n) for k in range(n)]; r.shuffle(q)
    for i, k in q:
        x, y = ((np.array([i, k]) + r.uniform(-.1, 1.1, 2)) / n * s); pt = patch[int(y) % s, int(x) % s]; p = np.array([2.3, 1.9, 1.1, 1., .6, 1.9, 1.7, 1.4]) * np.where(np.arange(8) < 2, np.exp(pt * .9), np.exp(-pt * .25)); t = r.choice(8, p=p / p.sum()); c, kind = pal[t]
        R = (r.uniform(2.8, 4.4) if kind == 1 else r.uniform(3.4, 5.8)) * px; top = r.uniform(.72, 1) if kind == 1 else r.uniform(.6, .92); m = int(R * 1.3) + 1; ox, oy = int(x), int(y); gy, gx = np.mgrid[-m:m + 1, -m:m + 1]; Y, X = (gy + oy) % s, (gx + ox) % s
        d = np.hypot(gx, gy) / R * (1 + .13 * clump[Y, X]); h = top * (1 - d ** 1.15 * .85 if kind == 1 else np.sqrt(np.clip(1 - d * d, 0, 1)) * .55 + .45); h = h + (.05 * clump[Y, X] + .05 * leaf[Y, X]) * (2.2 if kind == 2 else 1.); h[d > 1] = 0
        if kind == 2: h = np.where(leaf[Y, X] + clump[Y, X] * .5 > -.3, h * .92, h * .35)
        u = h > Hm[Y, X]; v = np.array(c) * r.uniform(.75, 1.25) * (1 + np.array([.06, .0, -.05]) * r.normal()); col = v[None, None] * np.clip(1 + .16 * leaf[Y, X] + .16 * clump[Y, X], .4, 1.8)[..., None] * (.45 + .55 * np.clip(h / top, 0, 1))[..., None]
        C[Y[u], X[u]] = col[u]; Hm[Y[u], X[u]] = h[u]
    occ = np.clip(1 + (Hm - gaussian_filter(Hm, 2.2 * px, mode='wrap')) * 1.5, .3, 1.25); C *= occ[..., None]; S = gaussian_filter(Hm, .8, mode='wrap') * 14 * px * .5; gx = (np.roll(S, -1, 1) - np.roll(S, 1, 1)) / 2; gy = (np.roll(S, -1, 0) - np.roll(S, 1, 0)) / 2
    N = np.dstack([-gx, gy, np.ones_like(gx)]); N /= np.linalg.norm(N, axis=2, keepdims=True); return C, N, Hm
rough = []
for k, (i, cs, ns, gain, sat, con) in enumerate(L):
    rough.append(im(f'{src}/{i}_r.jpg', 512, 'L'))
    if only and str(k) not in only: continue
    c = lin(im(f'{src}/{i}_d.jpg', cs)) * np.array(gain); l = c @ np.array([.2126, .7152, .0722]); c = l[..., None] + (c - l[..., None]) * sat; m = c.mean((0, 1)); low = gaussian_filter(l, cs / 7, mode='wrap'); c = c * (l.mean() / low)[..., None] ** .6; c = m * (np.maximum(c, 1e-4) / m) ** con   # even out large blotches so tiles do not show
    n = im(f'{src}/{i}_n.jpg', ns) ; h = hmap(i, ns); save(enc(c), f'g{k}_c.jpg', 80); save(np.dstack([n[..., 0], n[..., 1], h]), f'g{k}_n.jpg', 80, 0); print(k, i, 'mean linear colour', np.round(c.mean((0, 1)), 3), 'rough', round(float(rough[-1].mean()), 2))
if not only or '9' in only:
    C, N, H = canopy(); save(enc(C), 'g9_c.jpg', 82); sm = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((1024, 1024), Image.BICUBIC)); save(np.dstack([sm(N[..., 0]) * .5 + .5, sm(N[..., 1]) * .5 + .5, sm(H)]), 'g9_n.jpg', 82, 0); print('canopy', C.mean((0, 1)), H.mean())
for k in range(0, 9, 3): save(np.dstack(rough[k:k + 3]), f'rough_{k // 3}.jpg', 78, 0)
if not only or '5' in only: import subprocess; subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ground-road.py'), src, out], check=True)      # SURFACE: layer 5, the gravel, has its own recipe
