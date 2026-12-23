# Farm lane and road gravel for the ground shader (layer 5): Poly Haven "Grass Path 3" (CC0), evened out, turned to the pale yellow grey of a New Hampshire gravel road.
# Usage: python tools/ground-road.py <folder with grass_path_3_{d,n,r,h}.jpg> <assets/tex folder>. Writes g5_c.jpg, g5_n.jpg and the third channel of rough_1.jpg.
import sys, os, numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; S = int(os.environ.get('GROUND_SIDE', 0)); CS, NS = S or 1536, S or 1024      # CONSOLE's larger set: tools/ship/big.py -> ground.py -> here
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
im = lambda k, s, m='RGB': np.asarray(Image.open(f'{src}/grass_path_3_{k}.jpg').convert(m).resize((s, s), Image.LANCZOS), np.float32) / 255
def save(a, p, q, ss=2):
    p = f'{out}/{p}'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(p + '.new', 'JPEG', quality=q, subsampling=ss, optimize=True, progressive=True); os.replace(p + '.new', p)
c = lin(im('d', CS)); l = c @ np.array([.2126, .7152, .0722]); low = gaussian_filter(l, CS / 9, mode='wrap'); c = c * ((l.mean() / low) ** .75)[..., None]                    # large blotches out, so that the tile does not show
green = np.clip((c[..., 1] / np.maximum(c[..., 0], 1e-4) - 1.02) * 9, 0, 1); green = gaussian_filter(green, 2, mode='wrap'); l = c @ np.array([.2126, .7152, .0722]); c = c * (1 - green[..., None]) + (l[..., None] * np.array([1.16, 1., .62]) * .9) * green[..., None]      # the few green weeds become straw: real ones stand on top of it
want = np.array([.196, .166, .121]); c = c * (want / c.mean((0, 1))); m = c.mean((0, 1)); c = m * (np.maximum(c, 1e-4) / m) ** 1.12
save(enc(c), 'g5_c.jpg', 82); n = im('n', NS); h = im('h', NS, 'L'); lo, hi = np.percentile(h, [1, 99]); save(np.dstack([n[..., 0], n[..., 1], np.clip((h - lo) / (hi - lo), 0, 1)]), 'g5_n.jpg', 82, 0)
r = np.asarray(Image.open(f'{out}/rough_1.jpg').convert('RGB'), np.float32) / 255; r = r.copy(); r[..., 2] = im('r', r.shape[0], 'L'); save(r, 'rough_1.jpg', 80, 0); print('mean', c.mean((0, 1)), 'rough', r.mean((0, 1)))
