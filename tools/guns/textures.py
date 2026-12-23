# The shared surface library: 14 seamless layers (relief as a normal, height, roughness) and one picture of use (scratches, smears, wear).
#   python textures.py  ->  assets/models/guns-detail.webp (left half: normal x, normal y, height; right half: roughness) and guns-use.webp
import numpy as np, cv2, os, sys
NH = os.environ.get('NH', '.'); DL = NH + '/guns/dl/'; A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/models/'); n = 512; rng = np.random.default_rng(7)
fx, fy = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)
def nz(lo, hi, ax=1., ay=1., s=None):          # seamless noise between two frequencies (waves per tile); ax, ay stretch
    f = np.hypot(fx * ax, fy * ay); w = np.exp(-(np.log2(np.maximum(f, 1e-3)) - np.log2((lo * hi) ** .5)) ** 2 / (2 * (np.log2(hi / lo) / 2.2) ** 2)); a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * w).real; return (a - a.mean()) / a.std()
def lines(count, lmin, lmax, w, spread=3.2, base=0., res=n, soft=0):
    c = np.zeros((res * 3, res * 3), np.float32)
    for _ in range(count):
        x, y = rng.random(2) * res + res; a = base + rng.normal() * spread; l = lmin + (lmax - lmin) * rng.random() ** 3; b = rng.normal() * .15; p = np.array([[x + math_c(a + b * t) * l * t, y + math_s(a + b * t) * l * t] for t in np.linspace(-.5, .5, 9)]); cv2.polylines(c, [np.round(p * 16).astype(np.int32)], False, float(.25 + .75 * rng.random()), w, cv2.LINE_AA, 4)
    if soft: c = cv2.GaussianBlur(c, (0, 0), soft)
    return sum(c[i * res:(i + 1) * res, j * res:(j + 1) * res] for i in range(3) for j in range(3))      # folded back: seamless
math_c, math_s = np.cos, np.sin
def normal(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(gx * gx + gy * gy + 1); return -gx / l, -gy / l   # v grows downward in the picture and in uv
def u(a, s=.18, m=.5): return np.clip(m + a * s, 0, 1)
def rd(f, c=None, res=n, rot=False):
    i = cv2.imread(DL + f).astype(np.float32) / 255; i = i.mean(-1) if c is None else i[..., c]; i = cv2.resize(i, (res, res), interpolation=cv2.INTER_AREA); return np.rot90(i).copy() if rot else i
def flat(i, s=60): i = i - cv2.GaussianBlur(np.tile(i, (3, 3)), (0, 0), s)[n:2 * n, n:2 * n]; return i / i.std()
Y, X = np.mgrid[0:n, 0:n] / n; out = []
def add(h, k, height, rough): nx, ny = normal(h, k); out.append(np.stack([nx * .5 + .5, ny * .5 + .5, np.clip(height, 0, 1), np.clip(rough, 0, 1)], -1))
# 0 machined and blued steel: marks run across the bore (rows), fine as hair
m = nz(40, 200, .06, 1); sc = lines(260, 10, 200, 1); h = m * .5 + nz(60, 220) * .35 - sc * 3; add(h, .10, u(m * .4 + nz(3, 12) * .7 - sc * .6), u(nz(2, 9) * .8 + nz(20, 90) * .5 + sc * 1.6, .16))
# 1 phosphate / parkerising: crystalline grain
g = nz(90, 240); h = np.maximum(g, -.4) + nz(30, 80) * .4; add(h, .34, u(nz(3, 14) * .7 + g * .6), u(-g * .5 + nz(3, 10) * .6))
# 2 anodised: matte blast with a few dings
g = nz(110, 250); d = lines(60, 4, 60, 1); h = g + nz(40, 90) * .3 - d * 3; add(h, .16, u(nz(3, 14) * .6 + g * .3 - d), u(nz(3, 12) * .8 + g * .3 + d * 1.2, .15))
# 3 moulded polymer: leathery spark texture
c = nz(45, 110); h = np.tanh(c * 1.3) + nz(120, 250) * .25; add(h, .30, u(nz(3, 12) * .5 + c * .35), u(-np.tanh(c * 1.3) * .7 + nz(3, 10) * .5))
# 4 wood: figure from two scanned veneers, pores along the grain (v)
f1 = flat(rd('natural_walnut_veneer_d.jpg', rot=True)); f2 = flat(rd('american_walnut_veneer_d.jpg', rot=True)); pores = np.clip(nz(60, 250, 1, .05) - .9, 0, 3); hh = f1 * .45 + f2 * .75 - pores * .5; add(-pores * 1.0 + nz(40, 120, 1, .08) * .15, .22, u(hh, .20, .52), u(pores * .9 - f1 * .3 + nz(2, 7) * .4, .16))
# 5 rubber
c = nz(70, 190); add(np.maximum(c, -.2), .26, u(nz(3, 14) * .7 + c * .3), u(nz(3, 9) * .6, .1, .55))
# 6 webbing: a flat herringbone weave
t = 20; a, b = X * t, Y * t * 1.0; ca, cb = np.floor(a), np.floor(b); fa, fb = a - ca, b - cb; over = ((ca + cb) % 4) < 2; warp = np.sqrt(np.clip(1 - ((fa - .5) * 2.1) ** 2, 0, 1)); weft = np.sqrt(np.clip(1 - ((fb - .5) * 2.1) ** 2, 0, 1)); h = np.where(over, warp * (.75 + .25 * np.cos((fb - .5) * 3)), weft * .7 * (.75 + .25 * np.cos((fa - .5) * 3))) + nz(120, 250) * .10; add(h, 1.6, np.clip(.22 + h * .45 + nz(4, 16) * .06, 0, 1), u(nz(4, 12), .06, .6))
# 7 cloth tape, creased
t = 48; h = (np.sin(X * t * 6.283) * np.sin(Y * t * 6.283)) * .5; cr = np.maximum(nz(3, 14, 1, .35) - 1.2, 0) * 2 + lines(30, 60, 400, 1, .25, 0, soft=1.2) * 2; add(h * .5 + cr * 1.6 + nz(100, 240) * .2, .55, u(h * .6 + nz(3, 12) * .7 - cr * .6), u(nz(3, 12) * .7, .1, .55))
# 8 leather
l1 = flat(rd('brown_leather_h.jpg')); l2 = flat(rd('brown_leather_d.jpg')); add(l1 + nz(120, 250) * .1, .55, u(l1 * .5 + l2 * .6), u(-l1 * .6 + nz(2, 7) * .6))
# 9 cut checkering: diamonds
t = 14; p, q = (X + Y * .5) * t, (X - Y * .5) * t; tri = lambda z: 1 - np.abs((z % 1) - .5) * 2; h = np.minimum(np.minimum(tri(p), tri(q)) * 1.9, 1.05 + nz(60, 200) * .03); add(h * 6, .55, np.clip(.12 + h * .62 + nz(3, 12) * .04, 0, 1), np.clip(.72 - h * .28 + nz(4, 12) * .05, 0, 1))
# 10 stippled grip: burned dots
pts = np.array([[(i + .5 * (j % 2) + rng.normal() * .16) / 22, (j + .5 + rng.normal() * .16) / 22] for j in range(22) for i in range(22)]) ; h = np.zeros((n, n))
for x, y in pts: dx = np.abs(X - x % 1); dx = np.minimum(dx, 1 - dx); dy = np.abs(Y - y % 1); dy = np.minimum(dy, 1 - dy); h = np.maximum(h, np.exp(-(dx * dx + dy * dy) / (2 * (.0125 + .002 * rng.random()) ** 2)))
add(h * 5 + nz(80, 200) * .3, .50, np.clip(.30 + h * .42 + nz(3, 12) * .05, 0, 1), np.clip(.66 - h * .22, 0, 1))
# 11 sand-cast or thickly painted
c = nz(18, 60); add(c + nz(80, 200) * .3, .20, u(nz(2, 9) * .7 + c * .3), u(-c * .5 + nz(3, 9) * .6))
# 12 shell hull: fine ribs along the case
t = 22; h = np.sqrt(np.clip(1 - ((X * t % 1 - .5) * 2) ** 2, 0, 1)); add(h * 5, .45, np.clip(.36 + h * .22 + nz(3, 12) * .04, 0, 1), u(nz(3, 12), .1, .45))
# 13 plain: paint, lacquer, plastic
c = nz(60, 200); add(c + nz(10, 30) * .3, .05, u(nz(3, 12) * .5), u(nz(3, 12) * .7 + c * .2, .12))
S = np.concatenate(out, 0); im = np.concatenate([S[..., :3], np.repeat(S[..., 3:], 3, -1)], 1); im = (im * 255 + .5).astype(np.uint8); cv2.imwrite(A + 'guns-detail.webp', im[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 90]); cv2.imwrite(NH + '/guns/shots/detail.png', im[::2, ::2, ::-1])
for i, o in enumerate(out): print(i, 'mean', np.round(o.mean((0, 1)), 2), 'sd', np.round(o.std((0, 1)), 2))
# how things get used: R scratches of all sizes, G smears and finger grease, B where paint gives up first
n = 1024; fx, fy = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)
s1 = np.clip(lines(420, 8, 260, 1, res=n) * .8 + lines(26, 80, 700, 2, res=n, soft=.7) * .9 + lines(500, 2, 22, 1, res=n) * .6, 0, 1)
g = nz(2, 9) * .6 + nz(8, 40, 1, .5) * .4; fp = np.zeros((n, n), np.float32)
for _ in range(26):
    x, y = rng.random(2) * n; w, hh = 62 + rng.random() * 14, 82 + rng.random() * 22; a = rng.random() * 6.28; dx = (np.arange(n) - x + n / 2) % n - n / 2; dy = (np.arange(n) - y + n / 2) % n - n / 2; DX, DY = np.meshgrid(dx, dy); r1 = DX * np.cos(a) + DY * np.sin(a); r2 = -DX * np.sin(a) + DY * np.cos(a); e = np.clip(1.25 - np.hypot(r1 / w, r2 / hh) * 1.25, 0, 1); ph = np.hypot(r1, r2 * .8 + 26) / 3.4 + np.sin(r1 / 17 + rng.random() * 6) * .9; fp = np.maximum(fp, np.minimum(e * 3, 1) * (.5 + .5 * np.sin(ph * 2 * np.pi / 1.55)) * (.4 + .6 * rng.random()))
G = np.clip(.42 + g * .16 + fp * .30, 0, 1); b = nz(6, 22) * .5 + nz(22, 90) * .4 + nz(90, 300) * .28; B = np.clip(.5 + b * .24, 0, 1)
use = (np.stack([s1, G, B], -1) * 255 + .5).astype(np.uint8); cv2.imwrite(A + 'guns-use.webp', use[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 82]); cv2.imwrite(NH + '/guns/shots/use.png', use[::2, ::2, ::-1])
print(os.path.getsize(A + 'guns-detail.webp') // 1024, os.path.getsize(A + 'guns-use.webp') // 1024, 'kB')
