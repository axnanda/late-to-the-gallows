# Paper topographic map of the valley, drawn from the game's own terrain: contours, woods, roads, pencil marks, folds.
import json, sys, numpy as np, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, zoom
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')) + '/'; T = json.load(open(R + 'assets/terrain/terrain.json')); n = T['n']
h = np.fromfile(R + 'assets/terrain/height.bin', '<u2').reshape(n, n) / 65535 * (T['max'] - T['min']) + T['min']; m = np.fromfile(R + 'assets/terrain/mask.bin', np.uint8).reshape(n, n, 2)
W = 2048; cr = 712; c0 = (n - cr) // 2; c1 = c0 + 40; sub = lambda a: a[c1:c1 + cr, c0:c0 + cr]                       # crop holding start and site
H = zoom(gaussian_filter(sub(h), 1.6), W / cr, order=3)[:W, :W] * 3.28084; O = zoom(sub(m[:, :, 1]).astype(float), W / cr, order=1)[:W, :W] / 255
rng = np.random.default_rng(3); paper = np.ones((W, W, 3)) * np.array([238, 231, 212]) / 255; wood = np.array([206, 220, 178]) / 255; k = np.clip((.55 - gaussian_filter(O, 5)) * 6, 0, 1)[..., None]; img = paper * (1 - k) + wood * k
gy, gx = np.gradient(H); g = np.hypot(gx, gy) + 1e-4
def line(step, w): d = np.abs((H / step + .5) % 1 - .5) * step / g; return np.clip(1.2 + w - d, 0, 1)[..., None]
brown = np.array([158, 108, 66]) / 255; a = line(20, .1) * .62; img = img * (1 - a) + brown * a; a = line(100, .9) * .8; img = img * (1 - a) + brown * a
im = Image.fromarray((img * 255).astype(np.uint8)); d = ImageDraw.Draw(im); px = lambda p: (((p[0] + T['half']) / T['cell'] - c0) * W / cr, ((p[1] + T['half']) / T['cell'] - c1) * W / cr)
def font(s, b=False):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSerif%s.ttf' % ('-Bold' if b else ''), '/usr/share/fonts/truetype/liberation/LiberationSerif-%s.ttf' % ('Bold' if b else 'Regular')):
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default(s)
for g_ in range(0, W, 256): d.line([(g_, 0), (g_, W)], fill=(120, 130, 150), width=1); d.line([(0, g_), (W, g_)], fill=(120, 130, 150), width=1)
for r in T['roads']:
    p = [px(q) for q in r]; d.line(p, fill=(70, 60, 55), width=9, joint='curve'); d.line(p, fill=(238, 232, 215), width=5, joint='curve')
lo = [(c1 + i, c0 + j) for i in range(20, cr - 20, 1) for j in range(20, cr - 20, 1) if 0]
for (x, z, s) in ((-300, -420, 'FOREST'), (330, 120, 'STATE  LAND')): d.text(px((x, z)), s, font=font(44), fill=(90, 110, 80), anchor='mm')
sx, sy = px(T['site']); vx, vy = px(T['start']); d.text((vx + 34, vy - 60), '%d' % round(h[int((T['start'][1] + 1024) / 2), int((T['start'][0] + 1024) / 2)] * 3.28), font=font(34), fill=(120, 80, 50)); d.rectangle([sx - 14, sy - 9, sx + 10, sy + 9], fill=(30, 30, 30)); d.rectangle([sx + 26, sy + 16, sx + 40, sy + 30], fill=(30, 30, 30)); d.text((sx + 60, sy + 36), 'Tilton Farm (aband.)', font=font(34), fill=(40, 40, 40))
# grease pencil and pen
def scrawl(pts, col, w): 
    p = [(x + rng.normal(0, 1.6), y + rng.normal(0, 1.6)) for x, y in pts]; d.line(p, fill=col, width=w, joint='curve')
red = (176, 34, 26); blue = (28, 48, 118)
for q in range(2): scrawl([(sx + (112 + q * 9 + 6 * np.sin(t * 2)) * np.cos(t + q), sy + (92 + q * 7) * np.sin(t + q)) for t in np.linspace(0, 6.7, 60)], red, 8)
d.line([(vx - 16, vy - 16), (vx + 16, vy + 16)], fill=blue, width=8); d.line([(vx - 16, vy + 16), (vx + 16, vy - 16)], fill=blue, width=8)
hf = None
for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf',): hf = ImageFont.truetype(f, 46) if os.path.exists(f) else font(46)
for s, x, y, c, r in (('VAN', vx - 150, vy - 40, blue, 6), ('WARDEN', sx - 330, sy - 130, red, -7), ('UAV loops 4 min', sx - 420, sy + 130, red, -4), ('gate?', sx + 140, sy - 90, blue, 8)):
    t = Image.new('RGBA', (560, 90)); ImageDraw.Draw(t).text((8, 12), s, font=hf, fill=c + (235,)); t = t.rotate(r, expand=True, resample=Image.BICUBIC); im.paste(t, (int(x), int(y)), t)
A = np.array([vx, vy]); B = np.array([sx, sy]); N_ = np.array([-(B - A)[1], (B - A)[0]]) / np.hypot(*(B - A)); p = [A + (B - A) * t + N_ * (170 * np.sin(np.pi * t) + 30 * np.sin(9 * t)) for t in np.linspace(.04, .86, 80)]
for i in range(0, 78, 3): d.line([tuple(p[i]), tuple(p[i + 2])], fill=blue, width=6)
# border, title, folds, stains, wear
o = Image.new('RGB', (W + 180, W + 300), (238, 231, 212)); o.paste(im, (90, 90)); d = ImageDraw.Draw(o); d.rectangle([90, 90, W + 90, W + 90], outline=(40, 40, 40), width=4)
d.text((96, W + 120), 'NEW HAMPSHIRE', font=font(54, 1), fill=(30, 30, 30)); d.text((96, W + 190), '7.5 MINUTE SERIES (TOPOGRAPHIC)   CONTOUR INTERVAL 20 FEET', font=font(34), fill=(30, 30, 30)); d.text((W - 460, W + 130), 'SCALE 1:6000', font=font(46), fill=(30, 30, 30))
for i in range(4): d.rectangle([W - 460 + i * 100, W + 200, W - 360 + i * 100, W + 216], fill=(30, 30, 30) if i % 2 else (238, 231, 212), outline=(30, 30, 30))
o = o.resize((1024, 1024), Image.LANCZOS); a = np.asarray(o).astype(float) / 255; y, x = np.mgrid[0:1024, 0:1024]
def nz(s, sd): q = gaussian_filter(np.random.default_rng(sd).normal(size=(1024, 1024)), s, mode='wrap'); return q / q.std()
f = np.ones((1024, 1024))
for q in (256, 512, 768):
    for u in (x, y): e = np.abs(u - q + nz(20, q)); f *= 1 - .16 * np.exp(-(e / 2.2) ** 2) * (1 + .5 * nz(3, q + 1)); f *= 1 + .05 * np.exp(-((u - q - 6) / 5) ** 2)
a = a * f[..., None]; k = (np.clip(nz(50, 9) * .5 + nz(12, 4) * .2, 0, 1) * .22)[..., None]; a = a * (1 - k) + a * np.array([.72, .58, .40]) * k
rr = np.abs(np.hypot(x - 800, y - 250) - 62 + nz(9, 6)); k = (np.exp(-(rr / 3) ** 2) * .3 * np.clip(.7 + nz(25, 8) * .4, 0, 1))[..., None]; a = a * (1 - k) + np.array([.42, .27, .14]) * k
a *= (1 + nz(1, 2) * .012)[..., None]; Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], quality=90)
