# The twelve small tiling surfaces of all vehicles. Most are scans (Poly Haven, CC0; see assets/CREDITS-vehicles.md), three are worked out from noise (detail.py).
# -> assets/models/vehicles/surf_c.webp  colour (relative to grey .5; rust is a real colour), 512 x 6144
#    assets/models/vehicles/surf_n.webp  slope (red, green) and height (blue), 512 x 6144
# SCANS=folder with one folder per scan (diffuse, nor_gl, displacement as .jpg) python surf.py [out folder]
import os, sys, io, numpy as np
from PIL import Image
from scipy import ndimage as nd
N = 512; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.normpath(HERE + '/../../assets/models/vehicles'); B = os.environ.get('SCANS', 'scans') + '/'; R = np.random.default_rng(7)
LAYERS = ['paint', 'grain', 'vinyl', 'cloth', 'carpet', 'rubber', 'steel', 'rust', 'cast', 'mud', 'wood', 'tread']
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)
def scan(k, what, box=None, n=N):  # box: x, y, size as parts of the scan
    im = Image.open(B + k + '/' + what + '.jpg'); im = im.convert('RGB' if what in ('diffuse', 'nor_gl') else 'L') if im.mode != 'I;16' else im; W = im.width
    if box: x, y, s = box; im = im.crop((int(x * W), int(y * W), int((x + s) * W), int((y + s) * W)))
    a = np.asarray(im.resize((n, n), Image.LANCZOS), float) / 255; return a
def tile(a, m=.16):  # makes a cut-out piece repeat: the far edge is faded into what comes before the near one
    k = int(N * m); g = lambda a: a
    for ax in (0, 1):
        a = np.swapaxes(a, 0, ax); w = np.linspace(0, 1, k); w = (w * w * (3 - 2 * w)).reshape((-1,) + (1,) * (a.ndim - 1)); b = a.copy(); b[-k:] = a[-k:] * (1 - w) + a[k - 1::-1][:k] * w; a = np.swapaxes(b, 0, ax)
    return a
blur = lambda a, s: nd.gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap')
def rel(c, sat=1., k=1., flat=60):  # colour as a factor around grey; slow changes of tone are taken out so that nobody sees the tile
    c = lin(c); c = c / np.maximum(blur(c, flat), 1e-3) if flat else c / c.mean((0, 1)); l = c @ [.3, .6, .1]; c = l[..., None] + (c - l[..., None]) * sat; return np.clip(.5 * np.maximum(c, 0) ** k, 0, 1)
def to01(h, k=2.2, flat=0): h = h - blur(h, flat) if flat else h; h = h - h.mean(); return np.clip(.5 + h / (h.std() * 2 * k + 1e-9), 0, 1)
def slope(h, s): gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); n = np.stack([-gx * s, -gy * s], -1); return np.clip(n / np.sqrt(1 + (n ** 2).sum(-1, keepdims=True)) * .5 + .5, 0, 1)
fx = np.fft.fftfreq(N) * N; FR = np.hypot(*np.meshgrid(fx, fx))
def noise(lo, hi, p=1.): w = np.where((FR >= lo) & (FR <= hi), 1 / np.maximum(FR, 1) ** p, 0); a = np.real(np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * w)); return a / a.std()
C = {}; H = {}; S = {}
def put(k, c, h, n): C[k] = c; H[k] = h; S[k] = n
grey = lambda h, a=.25: np.repeat(np.clip(.5 * (1 + a * (h - .5) * 2), 0, 1)[..., None], 3, 2)
nor = lambda k, box=None, g=1.: np.clip((scan(k, 'nor_gl', box)[..., :2] - .5) * [g, -g] + .5, 0, 1)   # the scans have green up; here v runs down the picture
# paint: old enamel. Tone and scratches from a painted steel sheet, the orange skin of a spray gun is worked out
c = scan('blue_metal_plate', 'diffuse', (.31, .50, .42)); c = np.minimum(c, np.median(c, (0, 1)) * 1.5); c = tile(c); h = noise(34, 90, .6) * .6 + noise(8, 30, 1) * .5; put('paint', rel(c, .25, .7, 90), to01(-(rel(c, 0, 1, 90)[..., 0]) * 3 + noise(2, 9, 1) * .35 + noise(60, 200, .7) * .25), slope(h, .10))
c = scan('leather_white', 'diffuse'); put('grain', rel(c, .2, 1.6, 40), to01(scan('leather_white', 'displacement'), 2.4, 30), nor('leather_white', None, 2.2))
bx = (.45, .0, .55); c = tile(scan('fabric_leather_02', 'diffuse', bx)); put('vinyl', rel(c, .18, 1.0, 20), to01(tile(scan('fabric_leather_02', 'displacement', bx)), 2.4, 24), tile(nor('fabric_leather_02', bx, 1.7)))
c = scan('terlenka', 'diffuse', (0, 0, .5)); h = scan('terlenka', 'displacement', (0, 0, .5)); t = np.arange(N) / N; ux, uy = np.meshgrid(t, t); warp = noise(2, 9, 1) * .0016; wx, wy = (ux + warp) * 64, (uy - warp) * 64; over = (np.floor(wx) + 2 * np.floor(wy)) % 4 < 2; a = np.sqrt(np.clip(1 - (2 * (wx % 1) - 1) ** 2, 0, 1)); b = np.sqrt(np.clip(1 - (2 * (wy % 1) - 1) ** 2, 0, 1)); g = np.where(over, .45 + .55 * a, .55 * b) + noise(90, 250, .2) * .07; mel = noise(1, 160, .55); put('cloth', rel(tile(c, .08), .4, 2.2, 40) * (1 + .16 * mel + .30 * (g - .6))[..., None], to01(g + .10 * noise(2, 20, 1), 1.6), slope(g, .75))
c = scan('dirty_carpet', 'diffuse'); put('carpet', rel(c, .15, .9, 70), to01(scan('dirty_carpet', 'displacement'), 2.2, 40), nor('dirty_carpet', None, 1.2))
# rust: the scan is flaking paint on rusty steel. Where paint is, the colour of the rust beside it is carried in; the height says how soon a place rusts, so that every edge of a rust spot is a real one
c = lin(scan('rusty_metal_04', 'diffuse')); l = c @ [.3, .6, .1]; red = c[..., 0] / (c[..., 2] + .01); is_r = np.clip((red - 1.9) / 1.6, 0, 1); is_r = nd.gaussian_filter(is_r, .7, mode='wrap'); w = is_r ** 2 + 1e-4; fill = sum(blur(c * w[..., None], s) / blur(w, s)[..., None] * k for s, k in ((3, .4), (9, .35), (30, .25))); c2 = lin(scan('rust_coarse_01', 'diffuse')); fine = c2 / np.maximum(blur(c2, 25), 1e-3); rc = c * is_r[..., None] + fill * np.clip(fine, .4, 2.2) * (1 - is_r[..., None])
m = is_r > .5; T3 = lambda a: np.tile(a, (3, 3)); d = nd.distance_transform_edt(T3(m))[N:2 * N, N:2 * N] - nd.distance_transform_edt(T3(~m))[N:2 * N, N:2 * N]; rank = d.ravel().argsort(kind='stable').argsort().reshape(N, N) / N ** 2; rank = rank - .8 * (blur(rank, 60) - .5); rank = rank.ravel().argsort(kind='stable').argsort().reshape(N, N) / N ** 2; rank = np.clip(rank + (scan('rusty_metal_04', 'displacement') - .5) * .05, 0, 1); lum = np.maximum(rc @ [.3, .6, .1], 1e-4); lt = np.clip(lum / np.median(lum), .35, 2.6); put('rust', srgb(np.clip(rc * 1.25, 0, 1)), rank, np.clip(nor('rusty_metal_04', None, 1.2) * .5 + nor('rust_coarse_01', None, 1.6) * .5, 0, 1))
c = scan('rust_coarse_01', 'diffuse', (0, 0, 1)); put('cast', rel(c, .45, .9, 12), to01(rel(c, 0, 1, 12)[..., 0] + .03 * noise(3, 30, .8), 2.2), nor('rust_coarse_01', None, 1.6))
c = scan('brown_mud_dry', 'diffuse'); put('mud', rel(c, .6, .8, 60), to01(scan('brown_mud_dry', 'displacement'), 2.3, 60), nor('brown_mud_dry', None, 1.3))
def board(what, x=.215, y=.30, w=.165, l=.33):  # a piece of one board, its grain along u
    im = Image.open(B + 'wood_planks_grey/' + what + '.jpg'); im = im.convert('L' if what == 'displacement' else 'RGB') if im.mode != 'I;16' else im; W = im.width; return np.rot90(np.asarray(im.crop((int(x * W), int(y * W), int((x + w) * W), int((y + l) * W))).resize((N, N), Image.LANCZOS), float) / 255)
c = tile(board('diffuse')); n = board('nor_gl'); put('wood', rel(c, .7, .9, 90), to01(tile(board('displacement')), 2.2, 60), tile(np.stack([.5 - (n[..., 1] - .5) * 1.4, .5 - (n[..., 0] - .5) * 1.4], -1)))
c = scan('metal_plate', 'diffuse'); put('tread', rel(c, .15, .9, 60), to01(scan('metal_plate', 'displacement'), 1.6), nor('metal_plate', None, 1.3))
def scratches(n, l, dirs=None):
    a = np.zeros((N, N))
    for _ in range(n): x, y = R.random(2); L = R.uniform(*l); t = R.uniform(0, 6.28) if dirs is None else R.normal(*dirs); u = np.linspace(0, 1, int(L * N * 1.5) + 2); px = ((x + np.cos(t) * L * u) * N).astype(int) % N; py = ((y + np.sin(t) * L * u) * N).astype(int) % N; a[py, px] = np.maximum(a[py, px], R.uniform(.3, 1) * np.abs(np.sin(u * np.pi)) ** .4)
    return blur(a, .8)
sc = scratches(170, (.03, .3), (0, .12)) + .8 * scratches(90, (.02, .3)); br = np.real(np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * np.exp(-(np.meshgrid(fx, fx)[0] / 10) ** 2) * (FR > 4))); br /= br.std(); h = br * .25 + noise(2, 12, 1.1) * .8 - sc * 2; put('steel', grey(to01(h, 2), .26), to01(h, 2.2), slope(br * .2 - sc * 1.6, .5))
h = noise(40, 190, .5) * .6 + noise(3, 14, 1) * .5; g = to01(h); put('rubber', grey(g, .22), g, slope(h, .16))
if __name__ == '__main__':
    q = lambda a: np.round(np.clip(a, 0, 1) * 255).astype('u1')
    Image.fromarray(q(np.concatenate([C[k] for k in LAYERS]))).save(OUT + '/surf_c.webp', quality=80, method=6); Image.fromarray(q(np.concatenate([np.dstack([S[k], H[k]]) for k in LAYERS]))).save(OUT + '/surf_n.webp', quality=82, method=6)
    for f in ('surf_c', 'surf_n'): print(f, os.path.getsize(OUT + '/' + f + '.webp'))
    if '--look' in sys.argv: o = Image.new('RGB', (6 * 260, 4 * 260)); [o.paste(Image.fromarray(q(x[k])).convert('RGB').resize((258, 258)), (i % 6 * 260, i // 6 * 260 + j * 520)) for j, x in enumerate((C, {k: np.dstack([S[k], H[k]]) for k in LAYERS})) for i, k in enumerate(LAYERS)]; o.save(OUT + '/look.jpg')
