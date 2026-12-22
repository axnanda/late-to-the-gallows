# Puts the baked twig pictures together into the foliage sheet: colour + alpha, and normal (R,G) at half size.
# python atlas.py <scratch with cells/> <out folder> <src/forest-trees.js> [old cells to fall back on]. The layout is the ATLAS table of forest-trees.js.
import sys, re, os, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
B, O, SRC = sys.argv[1:4]; OLD = sys.argv[4] if len(sys.argv) > 4 else None; W, H = 2048, 4096; src = open(SRC).read()
def noise(h, w, r, seed):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal((h, w)).astype(np.float32), r); return n / n.std()
def carve(n, c):
    """Conifer sprays: nothing may stop in a straight line at the cell's edge, and a hemlock spray is a feather of side twigs with air between them, not a closed sheet."""
    a = np.clip(c[..., 3], 0, 1); h, w = a.shape; k = w / 512; seed = sum(map(ord, n)); Y, X = np.mgrid[0:h, 0:w].astype(np.float32); nz = noise(h, w, 9 * k, seed) * 7 * k + noise(h, w, 2.5 * k, seed + 1) * 3 * k
    brown = (c[..., 0] > c[..., 1] * 1.05) & (a > .7); ys, xs = np.nonzero(brown); keep = gaussian_filter(brown.astype(np.float32), 2 * k)[ys, xs] > .55; ys, xs = ys[keep], xs[keep]; p = np.polyfit(ys / h, xs / w, 3)
    for _ in range(4): d = np.abs(np.polyval(p, ys / h) - xs / w); q = d < max(.02, np.quantile(d, .8)); ys, xs = ys[q], xs[q]; p = np.polyfit(ys / h, xs / w, 3)
    stem = lambda y: np.polyval(p, y / h) * w
    top = np.argmax((a > .5).sum(1) > 4); t = np.clip((Y - top) / (h * .93 - top), 0, 1); sx = stem(np.clip(Y, top, h)); rng = np.random.default_rng(seed)
    side = np.minimum(sx, w - sx) * .97 if n.startswith('hem') else None
    env = np.minimum(X, w - 1 - X) - 14 * k + nz * 1.3 - np.maximum(0, noise(h, w, 34 * k, seed + 2)) * 26 * k                                                   # ragged margin instead of the cut
    if not n.startswith('hem'): return a * np.clip(env / (2 * k) + .5, 0, 1)
    best = np.full((h, w), -1e3, np.float32); y = top + 6 * k; sgn = 1; best = np.maximum(best, 9 * k * (1 + t * .4) - np.abs(X - sx))
    while y < h * .90:
        f = (y - top) / (h * .93 - top); room = (stem(y) if sgn < 0 else w - stem(y)) - 10 * k; L = min(room * 1.12, w * (.10 + .62 * min(1, f * 1.5) ** .8) * (1 if f < .72 else 1 - (f - .72) * 1.6)) * rng.uniform(.82, 1.08); th = np.radians(rng.uniform(50, 62)); bx, by = stem(y), y
        dx, dy = X - bx, Y - by; ux, uy = sgn * np.sin(th), -np.cos(th); s = dx * ux + dy * uy; v = -dx * uy + dy * ux; r = np.clip(s / L, 0, 1); v = v * sgn - .16 * L * r * r * -1                       # bends back towards the tip
        half = (19 + 15 * f) * k * np.sqrt(np.clip(1 - r ** 2.2, 0, 1)) * np.clip(.45 + r * 2.5, 0, 1); best = np.maximum(best, np.where((s > -4) & (s < L), half - np.abs(v), -1e3)); y += rng.uniform(25, 36) * k * (.8 + .5 * f); sgn = -sgn
    m = np.clip((best + nz * .55) / (2.2 * k) + .5, 0, 1); st = np.abs(X - sx) < 5 * k; m = np.where(st, 1, m); return a * m * np.clip(env / (2 * k) + .5, 0, 1)
TONE = {'hobble0': (.92, 1.02, .70)}          # wine red, not magenta
cells = {n: tuple(map(int, v)) for n, *v in re.findall(r'(\w+): C\((\d+), (\d+), (\d+), (\d+),', src) if not n.startswith('tuft')}
col = np.zeros((H, W, 4), np.float32); nor = np.zeros((H, W, 3), np.float32); nor[...] = (.5, .5, 1); mean = {}
def bleed(c, w):                               # push colour out past the edges so smaller mips never darken
    k = w > .55; out = np.where(k[..., None], c, 0); m = k.astype(np.float32)
    for r in (1.2, 3, 8, 24, 80):
        g = gaussian_filter(m, r); f = np.dstack([gaussian_filter(out[..., i] * m, r) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; n = (m < .5) & (g > 1e-3); out = np.where(n[..., None], f, out); m = np.maximum(m, n)
    return out
for n, (x, y, w, h) in cells.items():
    d = f'{B}/cells/{n}'
    if not os.path.exists(d + '_nor.npy'): d = f'{OLD}/{n}'; print('OLD', n); assert os.path.exists(d + '_nor.npy'), n
    c = np.load(d + '_col.npy'); q = np.load(d + '_nor.npy'); a = np.clip(c[..., 3], 0, 1)
    if n[:3] in ('hem', 'fir', 'pin') and n != 'firdead': a = carve(n, c)
    c[..., :3] *= TONE.get(n, (1, 1, 1))
    e = np.minimum.reduce([np.arange(w)[None] * np.ones((h, 1)), np.arange(w)[::-1][None] * np.ones((h, 1)), np.arange(h)[:, None] * np.ones((1, w))]); a = a * np.clip((e - 3) / 6, 0, 1)   # nothing touches the cell border
    rgb = c[..., :3] / np.maximum(c[..., 3:], 1e-3); mean[n] = [round(float(v), 4) for v in rgb[a > .5].mean(0)]; rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055); nn = q[..., :3] / np.maximum(q[..., 3:], 1e-3)
    col[y:y + h, x:x + w] = np.dstack([bleed(np.clip(rgb, 0, 1), a), a]); nor[y:y + h, x:x + w] = bleed(np.clip(nn, 0, 1), a) + (~(gaussian_filter((a > .5).astype(np.float32), 60) > 1e-3))[..., None] * np.array([.5, .5, 1])
    s = np.array(mean[n]); s = np.where(s <= .0031308, s * 12.92, 1.055 * s ** (1 / 2.4) - .055); print(n.ljust(9), 'cover %.2f' % (a > .5).mean(), 'mean #%02X%02X%02X' % tuple((s * 255 + .5).astype(int)))
Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{O}/forest-leaves2.webp', quality=86, alpha_quality=80, method=6, exact=True)
Image.fromarray((np.clip(nor, 0, 1) * 255 + .5).astype(np.uint8)).resize((W // 2, H // 2), Image.BOX).save(f'{O}/forest-leaves2-n.webp', quality=84, method=6)
s = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8), 'RGBA'); g = Image.new('RGBA', s.size, (108, 116, 124, 255)); g.alpha_composite(s); g.convert('RGB').resize((1024, 2048), Image.LANCZOS).save(f'{B}/sheet.jpg', quality=88)
