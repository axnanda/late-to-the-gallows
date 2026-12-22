# Builds the leaf library (one picture per leaf, straight alpha) from Poly Haven leaf scans.
# Birch and beech are the scanned leaves; maple and red oak use scanned leaf tissue inside a drawn outline.
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, binary_opening
B = sys.argv[1]; S = 512                       # scratch folder with lib/, picture size
rng = np.random.default_rng(3)
def scan(n):
    d = Image.open(f'{B}/lib/{n}_Diffuse.jpg').convert('RGB'); a = Image.open(f'{B}/lib/{n}_Alpha.png')
    a = Image.fromarray((np.asarray(a).astype(np.float32) / 257).astype(np.uint8)) if a.mode.startswith('I') else a.convert('L')
    return np.dstack([np.asarray(d), np.asarray(a.resize(d.size))])
def crop(im, box, rot=0):                      # box in units of the sheet width
    w = im.shape[1]; x0, y0, x1, y1 = [int(v * w) for v in box]; p = Image.fromarray(im[y0:y1, x0:x1], 'RGBA').rotate(rot, expand=True, resample=Image.BICUBIC)
    q = np.asarray(p); ys, xs = np.where(q[..., 3] > 128)
    p = p.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); s = (S - 24) / max(p.size); p = p.resize((round(p.width * s), round(p.height * s)), Image.LANCZOS)
    o = Image.new('RGBA', (S, S)); o.paste(p, ((S - p.width) // 2, S - 12 - p.height)); o = np.asarray(o).astype(np.float32) / 255
    k = binary_opening(o[..., 3] > .4, np.ones((13, 13))); ys, xs = np.where(k); k[:, :] |= (np.abs(np.arange(S) - S / 2) < 60)[None, :]; o[..., 3] *= k; return o
def blur(a, r): return gaussian_filter(a.astype(np.float32), r)
def tissue(rgba):                              # leaf luminance divided by its broad shading: veins, folds, spots
    l = rgba[..., :3] @ [.3, .59, .11]; m = rgba[..., 3]; b = blur(l * m, 30) / np.maximum(blur(m, 30), 1e-3)
    return np.where(m > .5, np.clip(l / np.maximum(b, .02), .35, 1.9), 1)
def smooth(p, k=6):                            # outline resampled so it can be roughened
    p = np.array(p, float); o = []
    for i in range(len(p) - 1):
        b, c = p[i], p[i + 1]
        for t in np.arange(k) / k: o.append(b + (c - b) * (t * t * (3 - 2 * t) * .3 + t * .7))
    return np.array(o + [p[-1]])
MAPLE = [(0, .03), (.05, -.03), (.16, -.07), (.27, -.05), (.38, -.10), (.40, -.02), (.47, .03), (.40, .09), (.40, .15), (.31, .19), (.38, .24), (.49, .25), (.55, .31), (.68, .36), (.60, .43), (.62, .51), (.51, .50), (.46, .56), (.37, .50), (.25, .43), (.20, .45), (.22, .56), (.27, .65), (.31, .68), (.22, .75), (.20, .82), (.11, .85), (.06, .93), (0, 1.04)]
OAK = [(0, .0), (.04, .05), (.10, .10), (.16, .13), (.22, .12), (.19, .18), (.12, .21), (.09, .25), (.16, .29), (.26, .30), (.36, .34), (.30, .37), (.33, .43), (.22, .41), (.10, .42), (.08, .46), (.18, .53), (.28, .56), (.42, .63), (.33, .65), (.33, .72), (.22, .68), (.10, .66), (.11, .72), (.20, .79), (.29, .85), (.19, .86), (.13, .91), (.05, .91), (0, 1.0)]
def shape(half, veins, tis, asym, seed):       # outline + veins + tissue -> tone map and alpha
    r = np.random.default_rng(seed); L = smooth(half); R = L.copy(); j = lambda q: q + r.normal(0, .011, q.shape) * (np.abs(q[:, :1]) > .02)
    L, R = j(L), j(R); L[:, 0] *= -1 - asym; P = np.vstack([R, L[::-1]]); sx = S * .70; sy = S * .80; ox, oy = S / 2, S * .87
    f = lambda q: [(ox + x * sx, oy - y * sy) for x, y in q]
    K = 2; a = Image.new('L', (S * K, S * K)); d = ImageDraw.Draw(a); d.polygon([(x * K, y * K) for x, y in f(P)], fill=255)
    a = np.asarray(a.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    v = Image.new('L', (S, S)); d = ImageDraw.Draw(v)
    for (q, w) in veins:
        q = f([(x * (1 if x > 0 else 1 + asym), y) for x, y in q])
        for i in range(len(q) - 1): d.line([q[i], q[i + 1]], fill=255, width=max(1, round(w * (1 - i / len(q) * .5))))
    st = Image.new('L', (S, S)); ImageDraw.Draw(st).line([(ox, oy + 2), (ox + 6 * (1 - 2 * (seed % 2)), S - 4)], fill=255, width=6); st = np.asarray(st.filter(ImageFilter.GaussianBlur(.8))) / 255.
    v = np.asarray(v.filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32) / 255
    return np.maximum(a, st), v, tis, st
def lob(tips, w=5, mid=0):                     # palmate (maple) or pinnate (oak) veins with side veins
    out = [([(0, 0), (0, .5), (0, 1)], w)]
    for (x, y, y0) in tips:
        for s in (-1, 1):
            p0 = np.array([0, y0]); p1 = np.array([s * x, y]); out.append(([tuple(p0 + (p1 - p0) * t) for t in (0, .5, .95)], w * .7))
            n = np.array([-(p1 - p0)[1], (p1 - p0)[0]])
            for t in (.3, .45, .6, .75):
                for k in (-1, 1): q = p0 + (p1 - p0) * t; out.append(([tuple(q), tuple(q + (p1 - p0) * .16 + k * n * .15 * (1.2 - t))], 1.6))
    for t in (.25, .4, .55, .7, .85):
        for k in (-1, 1): out.append(([(0, t), (k * .13, t + .1)], 1.6))
    return out
s3, wp, s4 = scan('shrub_03'), scan('weed_plant_02'), scan('shrub_04')
q = lambda x, y, w, h: (x / 640, y / 640, (x + w) / 640, (y + h) / 640)
big = [crop(s3, q(18, 195, 184, 222)), crop(s3, q(302, 383, 180, 222)), crop(s3, q(30, 20, 142, 172)), crop(s3, q(292, 240, 88, 132))]
wt = [tissue(crop(wp, q(95, 315, 338, 182), 90)), tissue(crop(wp, q(222, 490, 356, 146), 90)), tissue(crop(wp, q(8, 78, 152, 292)))]
def patch(t):                                  # a square from the middle of the big leaf, mirrored out to full size
    p = np.asarray(Image.fromarray((t * 127).clip(0, 255).astype(np.uint8)).resize((S * 2, S * 2), Image.BICUBIC)).astype(np.float32) / 127
    y = int(S * 1.12); c = p[y:y + S // 2, S - S // 4:S + S // 4]; c = np.hstack([c, c[:, ::-1]]); return np.vstack([c, c[::-1]])
big5 = [patch(t) for t in wt]
def paint(tone, alpha, vein, cols, seed, spots=.25, dry=.0):
    # cols: base, edge, vein colour (sRGB 0..255); broad patches of colour like a turning leaf
    r = np.random.default_rng(seed); n = blur(r.normal(size=(S, S)), 45); n = (n - n.mean()) / n.std(); n2 = blur(r.normal(size=(S, S)), 9); n2 = (n2 - n2.mean()) / n2.std()
    inside = blur((alpha > .5).astype(np.float32), 26); e = np.clip((.93 - inside) * 2.2 + n * .22, 0, 1)[..., None]
    b, ed, ve = [np.array(c, float) / 255 for c in cols]; c = b * (1 - e) + ed * e
    c = c * (1 + n2[..., None] * .045) * (.35 + .65 * tone[..., None]); sp = np.clip((n2 - 1.5) * 1.5, 0, 1)[..., None] * spots; c = c * (1 - sp * .6)
    c = c * (1 - vein[..., None] * .75) + ve * vein[..., None] * .75
    if dry: c = c * (1 - dry * .35 * np.clip(n, 0, 1)[..., None])
    return np.dstack([np.clip(c, 0, 1), alpha])
out = {}; mv = lob([(.63, .37, .02), (.42, -.0, .0)], 5); ov = lob([(.20, .13, .06), (.34, .35, .18), (.40, .64, .42), (.28, .85, .66)], 4)
MC = [((214, 152, 72), (188, 108, 50), (228, 190, 120)), ((201, 122, 52), (160, 78, 38), (218, 166, 104)), ((218, 168, 84), (204, 138, 62), (232, 200, 132)), ((158, 66, 46), (118, 42, 34), (190, 120, 90))]
for i, c in enumerate(MC):
    a, v, t, st = shape(MAPLE, mv, big5[i % 3], [.03, -.05, .06, 0][i], 10 + i); o = paint(big5[i % 3], a, v, c, 20 + i); o[..., :3] = o[..., :3] * (1 - st[..., None]) + np.array([.55, .25, .15]) * st[..., None]; out[f'maple{i}'] = o
OC = [((158, 92, 48), (128, 66, 34), (188, 136, 86)), ((142, 78, 40), (112, 58, 32), (176, 120, 72)), ((172, 108, 58), (150, 82, 40), (200, 150, 98))]
for i, c in enumerate(OC): a, v, t, st = shape(OAK, ov, big5[(i + 1) % 3], [.05, -.04, 0][i], 40 + i); out[f'oak{i}'] = paint(big5[(i + 1) % 3], a, v, c, 50 + i, .5, .6)
BC = [((217, 176, 78), (190, 140, 62), (226, 200, 130)), ((210, 178, 84), (184, 146, 70), (222, 200, 132)), ((206, 156, 70), (166, 112, 58), (220, 186, 116)), ((190, 176, 92), (200, 162, 76), (214, 200, 134))]
for i, c in enumerate(BC): p = big[i]; out[f'birch{i}'] = paint(tissue(p), p[..., 3], np.zeros((S, S), np.float32), c, 60 + i, .5)
HC = [((204, 158, 104), (178, 122, 72), (220, 184, 136)), ((190, 140, 86), (160, 104, 58), (210, 170, 120)), ((214, 172, 120), (190, 138, 86), (226, 194, 150))]
for i, c in enumerate(HC):                     # beech: the toothed scan pressed to half its width
    p = Image.fromarray((big[i % 2] * 255).astype(np.uint8), 'RGBA').resize((round(S * .56), S), Image.LANCZOS); o = Image.new('RGBA', (S, S)); o.paste(p, ((S - p.width) // 2, 0)); p = np.asarray(o).astype(np.float32) / 255
    t = tissue(p); out[f'beech{i}'] = paint(1 + (t - 1) * 1.5, p[..., 3], np.zeros((S, S), np.float32), c, 70 + i, .3, .4)
# Shrubs of the middle storey: hobblebush (big heart-shaped leaves, maroon to tan), striped maple (goose foot, pale yellow), mountain laurel (leathery, evergreen), bramble, witch hazel
GOOSE = [(0, .02), (.05, -.02), (.18, -.03), (.30, .03), (.37, .10), (.42, .20), (.46, .34), (.50, .48), (.57, .66), (.44, .60), (.33, .55), (.27, .58), (.24, .68), (.17, .82), (.08, .94), (0, 1.08)]
for i, c in enumerate([((221, 208, 126), (206, 186, 100), (232, 222, 158)), ((206, 188, 110), (176, 146, 84), (222, 206, 142))]):
    a, v, t, st = shape(GOOSE, lob([(.50, .58, .02), (.30, .0, .0)], 4), big5[i], [.03, -.04][i], 90 + i); out[f'striped{i}'] = paint(big5[i], a, v, c, 90 + i, .5, .5)
def wide(im, k, h=1.):                         # the same scan pressed or stretched
    p = Image.fromarray((im * 255).clip(0, 255).astype(np.uint8), 'RGBA').resize((round(S * k), round(S * h)), Image.LANCZOS); o = Image.new('RGBA', (S, S)); o.paste(p, ((S - p.width) // 2, S - p.height)); return np.asarray(o).astype(np.float32) / 255
for i, c in enumerate([((132, 66, 72), (104, 46, 56), (170, 120, 104)), ((168, 118, 66), (132, 72, 58), (196, 156, 108)), ((146, 88, 70), (150, 110, 62), (186, 140, 104))]):
    p = wide(big[[0, 2, 0][i]], [1.0, .96, .92][i]); t = tissue(p); out[f'hobble{i}'] = paint(1 + (t - 1) * 1.6, p[..., 3], np.zeros((S, S), np.float32), c, 100 + i, .9, .5)
for i, c in enumerate([((66, 88, 50), (54, 72, 42), (112, 128, 84)), ((84, 100, 54), (62, 78, 44), (126, 136, 88))]):
    p = wide(big[1], .36); t = tissue(p); out[f'laurel{i}'] = paint(1 + (t - 1) * .7, p[..., 3], np.zeros((S, S), np.float32), c, 110 + i, .2)
for i, c in enumerate([((140, 60, 52), (106, 40, 40), (176, 110, 86)), ((158, 100, 62), (120, 60, 46), (190, 146, 100))]):
    p = wide(big[i], .62, .9); t = tissue(p); out[f'bramble{i}'] = paint(1 + (t - 1) * 1.6, p[..., 3], np.zeros((S, S), np.float32), c, 120 + i, .6, .4)
import os; os.makedirs(f'{B}/leaf', exist_ok=True)
for n, o in out.items():
    a = o[..., 3]; m = (a > .6).astype(np.float32); c = o[..., :3]          # bleed colour outward so mips never pick up black
    for r in (2, 6, 20):
        w = np.maximum(blur(m, r), 1e-4); fill = np.dstack([blur(c[..., k] * m, r) for k in range(3)]) / w[..., None]; k = (m < .5) & (w > .02); c = np.where(k[..., None], fill, c); m = np.maximum(m, k.astype(np.float32))
    Image.fromarray((np.dstack([np.clip(c, 0, 1), a]) * 255).astype(np.uint8), 'RGBA').save(f'{B}/leaf/{n}.png')
print(sorted(out))
