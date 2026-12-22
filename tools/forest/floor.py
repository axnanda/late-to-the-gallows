# Fills the lower strip of the ground sheet with single things that lie on the forest floor: 16 cells of 256 pixels (order: GROUND in src/forest-trees.js).
# python floor.py <scratch with leaf/ and lib/> <old ground sheet> <out sheet>
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
B, src, out = sys.argv[1:4]; S = 256; r = np.random.default_rng(12)
im = Image.open(src).convert('RGBA'); sheet = np.asarray(im).astype(np.float32) / 255; sheet[1536:] = 0
def leaf(n, k=(1, 1, 1), old=0):
    a = np.asarray(Image.open(f'{B}/leaf/{n}.png').resize((S - 12, S - 12), Image.LANCZOS)).astype(np.float32) / 255; o = np.zeros((S, S, 4), np.float32); o[6:-6, 6:-6] = a
    if old:                                    # last year's or trodden: grey-brown, blotched, holes
        l = (o[..., :3] @ [.3, .59, .11])[..., None]; n1 = gaussian_filter(r.normal(size=(S, S)), 14); n1 /= n1.std(); n2 = gaussian_filter(r.normal(size=(S, S)), 4); n2 /= n2.std(); c = np.array([.50, .385, .27]) * (l / l[o[..., 3] > .5].mean()) ** .8; o[..., :3] = (o[..., :3] * (1 - old) + c * old) * (1 + .12 * n1[..., None] + .06 * n2[..., None]); o[..., 3] *= n2 + n1 * .6 < 2.3
    o[..., :3] = np.clip(o[..., :3] * k, 0, 1); return o
def needles():                                 # white pine and hemlock needles, bits of twig: a loose scatter
    K = 4; p = Image.new('RGBA', (S * K, S * K), (0, 0, 0, 0)); d = ImageDraw.Draw(p)
    for i in range(520):
        a = r.random() * 6.283; q = np.sqrt(r.random()) * .47; x, y = (.5 + q * np.cos(a)) * S * K, (.5 + q * np.sin(a)) * S * K; b = r.random() * 6.283; L = r.uniform(.05, .16) * S * K; c = np.array([150, 98, 56]) * r.uniform(.55, 1.25) * [1, r.uniform(.9, 1.06), r.uniform(.8, 1.1)]; m = r.normal(0, .06) * L
        d.line([(x, y), (x + np.cos(b) * L / 2 - np.sin(b) * m, y + np.sin(b) * L / 2 + np.cos(b) * m), (x + np.cos(b) * L, y + np.sin(b) * L)], fill=tuple(np.clip(c, 0, 255).astype(int)) + (255,), width=int(r.integers(5, 8)))
    for i in range(9): a, q = r.random(2) * [6.283, .3]; x, y = (.5 + q * np.cos(a)) * S * K, (.5 + q * np.sin(a)) * S * K; b = r.random() * 6.283; L = r.uniform(.12, .3) * S * K; d.line([(x, y), (x + np.cos(b) * L, y + np.sin(b) * L)], fill=(92, 74, 60, 255), width=11)
    return np.asarray(p.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def sprigs():
    d = np.asarray(Image.open(f'{B}/lib/moss_01_Diffuse.jpg').convert('RGB')).astype(np.float32) / 255; a = np.asarray(Image.open(f'{B}/lib/moss_01_Alpha.png')).astype(np.float32); a /= a.max(); m = np.dstack([d, a]); k = 1024 / 700
    return [Image.fromarray((m[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)] * 255).astype(np.uint8), 'RGBA') for x0, y0, x1, y1 in ((186, 36, 250, 384), (296, 34, 360, 372), (30, 56, 110, 186), (440, 106, 552, 250), (582, 116, 658, 244), (36, 446, 148, 560), (184, 452, 300, 590), (340, 434, 426, 560), (490, 446, 610, 580))]
SP = sprigs()
def moss():                                    # a cushion seen from above: many feather-moss sprigs laid over each other, ragged at the rim
    p = Image.new('RGBA', (S * 2, S * 2), (0, 0, 0, 0)); L = []
    for i in range(420): a = r.random() * 6.283; q = np.sqrt(r.random()) * .43 * (1 + .16 * np.sin(a * 3 + 1) + .1 * np.sin(a * 7)); L.append((q, a))
    L.sort(reverse=True)
    for q, a in L:
        s = SP[2 + r.integers(7)]; h = r.uniform(.12, .2) * S * 2; w = s.width / s.height * h; t = s.resize((max(4, int(w)), int(h)), Image.LANCZOS).rotate(np.degrees(-a) - 90 + r.normal(0, 40), expand=True, resample=Image.BICUBIC); t = np.asarray(t).astype(np.float32); t[..., :3] *= np.array([.80, .84, .70]) * r.uniform(.62, 1.1) * (1.08 - q * .7); t[..., 3] = np.clip(t[..., 3] * 1.7, 0, 255); t = Image.fromarray(np.clip(t, 0, 255).astype(np.uint8), 'RGBA')
        p.alpha_composite(t, (int(np.clip((.5 + q * np.cos(a)) * S * 2 - t.width / 2, 0, S * 2 - t.width)), int(np.clip((.5 + q * np.sin(a)) * S * 2 - t.height / 2, 0, S * 2 - t.height))))
    return np.asarray(p.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def club():                                    # two upright sprigs side by side: ground pine, haircap moss
    p = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    for i in (0, 1): t = SP[i]; w = int(t.width * 248 / t.height * 1.5); t = t.resize((min(w, 120), 248), Image.LANCZOS); p.alpha_composite(t, (i * 128 + (128 - t.width) // 2, 4))
    o = np.asarray(p).astype(np.float32) / 255; o = o.copy(); o[..., :3] = np.clip(o[..., :3] * [.95, 1.12, .8] * 1.25, 0, 1); return o
def cap():                                     # plain skin for mushrooms and acorns: tan, fine streaks, specks
    n = gaussian_filter(r.normal(size=(S, S)), (1, 9)); n /= n.std(); m = gaussian_filter(r.normal(size=(S, S)), 12); m /= m.std(); v = 1 + .05 * n + .08 * m; o = np.ones((S, S, 4), np.float32); o[..., :3] = np.clip(np.array([.72, .60, .46]) * v[..., None], 0, 1); return o
cells = [leaf('maple0'), leaf('maple1'), leaf('maple2'), leaf('maple3'), leaf('oak0'), leaf('oak2'), leaf('beech0'), leaf('beech2'), leaf('birch0'), leaf('birch2'), leaf('maple1', old=.85), leaf('beech1', old=.7), needles(), moss(), club(), cap()]
def bleed(c, w):
    k = w > .55; o = np.where(k[..., None], c, 0); m = k.astype(np.float32)
    for q in (1.2, 3, 8, 24, 80): g = gaussian_filter(m, q); f = np.dstack([gaussian_filter(o[..., i] * m, q) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; n = (m < .5) & (g > 1e-3); o = np.where(n[..., None], f, o); m = np.maximum(m, n)
    return o
for i, c in enumerate(cells): x, y = i % 8 * S, 1536 + i // 8 * S; sheet[y:y + S, x:x + S, :3] = bleed(c[..., :3], c[..., 3]); sheet[y:y + S, x:x + S, 3] = c[..., 3]
# Six handfuls of leaf litter seen from above (CLUMPS in src/forest-floor.js), laid into free places of the sheet: many leaves over each other with the shadow of each on the ones below.
def clump(px, names, seed):
    q = np.random.default_rng(seed); K = 3; N = px * K; out = np.zeros((N, N, 4), np.float32); per = N / .38                                  # the picture is 38 cm wide
    L = sorted([(np.sqrt(q.random()) * .5, q.random() * 6.283) for _ in range(78)], reverse=True); order = q.permutation(len(L))
    for t, j in enumerate(order):
        rad, a = L[j]; n = names[q.integers(len(names))]; sz = {'m': .105, 'o': .118, 'b': .082}[n[0]] * q.uniform(.72, 1.15) * (.72 if n.startswith('birch') else 1); w = int(sz * per); old = q.random() < .52; c = Image.open(f'{B}/leaf/{n}.png').convert('RGBA')
        im1 = c.resize((w, int(w * q.uniform(.62, 1))), Image.LANCZOS).rotate(q.uniform(0, 360), expand=True, resample=Image.BICUBIC); A = np.asarray(im1).astype(np.float32) / 255; h, w1 = A.shape[:2]; x = int((.5 + rad * np.cos(a) * .80) * N - w1 / 2); y = int((.5 + rad * np.sin(a) * .80) * N - h / 2)
        x0, y0 = max(0, x), max(0, y); x1, y1 = min(N, x + w1), min(N, y + h); A = A[y0 - y:y1 - y, x0 - x:x1 - x]; k = A[..., 3:]; lum = (A[..., :3] @ [.3, .59, .11])[..., None]; mean = (lum * k).sum() / max(k.sum(), 1); det = np.clip(lum / max(mean, .05), .3, 1.8) ** 1.15
        own = (A[..., :3] * k).sum((0, 1)) / max(k.sum(), 1); own = own / max(own @ [.3, .59, .11], .05) * .46; tan = np.array([[.53, .445, .355], [.47, .375, .285], [.58, .50, .41], [.42, .345, .275]][q.integers(4)]); col = (tan if old else own * .36 + tan * .64) * q.uniform(.78, 1.12)
        g = np.linspace(0, 1, A.shape[1])[None, :, None] * np.cos(q.random() * 6.283) + np.linspace(0, 1, A.shape[0])[:, None, None] * np.sin(q.random() * 6.283); rgb = np.clip(col * det * (1 + .28 * (g - g.mean())), 0, 1)
        sh = gaussian_filter(np.pad(k[..., 0], 24), 9)[24 + 7:, 24 + 7:][:k.shape[0], :k.shape[1]]; sh = np.pad(sh, ((0, k.shape[0] - sh.shape[0]), (0, k.shape[1] - sh.shape[1]))); D = out[y0:y1, x0:x1]; D[..., :3] *= (1 - .50 * sh * (1 - k[..., 0]))[..., None]; D[..., :3] = D[..., :3] * (1 - k) + rgb * k; D[..., 3:] = np.maximum(D[..., 3:], k)
    return np.asarray(Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((px, px), Image.LANCZOS)).astype(np.float32) / 255
MA, OB, BI = ['maple0', 'maple1', 'maple2', 'maple0', 'maple3', 'beech0', 'birch0'], ['oak0', 'oak2', 'beech0', 'beech2', 'beech1', 'oak0', 'maple1'], ['birch0', 'birch2', 'beech0', 'maple2', 'birch0', 'maple1', 'beech2']
for q, (x, y, px, nm) in enumerate([(1080, 1000, 272, MA), (1336, 0, 224, MA), (840, 0, 232, OB), (224, 784, 208, OB), (840, 760, 216, BI), (856, 232, 200, BI)]):
    c = clump(px - 4, nm, 40 + q); a = c[..., 3]; x += 2; y += 2; p = px - 4; sheet[y:y + p, x:x + p, :3] = bleed(c[..., :3], a); sheet[y:y + p, x:x + p, 3] = a; m = c[..., :3][a > .5]; print('clump', q, 'cover %.2f' % (a > .5).mean(), 'linear mean', (np.where(m <= .04045, m / 12.92, ((m + .055) / 1.055) ** 2.4)).mean(0).round(3))
sheet[1536:1792, :, :3] = (lambda r_: np.clip((r_ @ np.array([.3, .59, .11]))[..., None] * .30 + r_ * .70, 0, 1) * .94)(sheet[1536:1792, :, :3])            # single leaves: duller than the scans
sheet[1792:2048, :1024, :3] = (lambda r_: np.clip((r_ @ np.array([.3, .59, .11]))[..., None] * .30 + r_ * .70, 0, 1) * .94)(sheet[1792:2048, :1024, :3])
Image.fromarray((np.clip(sheet, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(out, quality=88, alpha_quality=84, method=6, exact=True)
s = Image.fromarray((np.clip(sheet[1536:], 0, 1) * 255).astype(np.uint8), 'RGBA'); g = Image.new('RGBA', s.size, (108, 116, 124, 255)); g.alpha_composite(s); g.convert('RGB').save(out.rsplit('/', 1)[0] + '/../../../' + 'dev/null' if False else f'{B}/floor.jpg')
