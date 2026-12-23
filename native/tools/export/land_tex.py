"""python3 tools/export/land_tex.py SCANS data/land/tex : photo scans of ground (Poly Haven, CC0; <id>_diffuse.jpg, _nor_gl, _rough, _displacement, _ao at 2k) -> evened out, brought to measured brightness and colour, small.
   Each layer: NN_c.webp the colour; NN_m.webp one grey sheet of four: normal x | normal y / height | roughness (its lower right quarter: occlusion is folded into the height sheet's cook)"""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from concurrent.futures import ProcessPoolExecutor
src, out = sys.argv[1], sys.argv[2]; S = 2048
# id, metres a side, mean colour in light (measured from photographs of the real thing in flat light), saturation kept, contrast, share of slow blotches taken out
L = [('dry_decay_leaves', 2.0, (.128, .094, .062), .62, 1.12, .7), ('forest_leaves_04', 1.5, (.108, .080, .052), .62, 1.0, .6), ('leaves_forest_ground', 1.26, (.142, .110, .070), .60, .92, .6), ('forest_leaves_03', 2.3, (.072, .056, .037), .55, 1.0, .6),
     ('withered_grass', 2.0, (.190, .160, .100), .9, 1.1, .8), ('grass_ground', 2.51, (.095, .100, .045), .85, 1.1, .7), ('rocky_trail', 2.0, (.190, .168, .140), .7, 1.05, .8), ('brown_mud_03', 1.3, (.066, .052, .038), 1.0, 1.05, .7),
     ('river_small_rocks', 2.9, (.120, .112, .098), .8, 1.1, .6), ('rock_boulder_dry', 1.8, (.165, .160, .150), .7, 1.05, .7), ('forest_leaves_02', 3.0, (.080, .078, .030), .72, 1.05, .5), ('forest_ground_04', 3.15, (.150, .125, .095), .7, 1.0, .7)]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - .055)
def slow(a, cells):                                                # the slow part of a picture that repeats: worked out small
    q = np.asarray(Image.fromarray(a.astype(np.float32)).resize((128, 128), Image.BOX)); q = gaussian_filter(q, 128 / cells, mode='wrap'); y = np.tile(q, (3, 3)); return np.asarray(Image.fromarray(y).resize((3 * S, 3 * S), Image.BICUBIC).crop((S, S, 2 * S, 2 * S)))
def im(p, mode='RGB'):
    a = Image.open(p); a = a.convert(mode) if a.mode != 'I;16' else Image.fromarray((np.asarray(a) / 256).astype('u1')).convert(mode); return np.asarray(a.resize((S, S), Image.LANCZOS) if a.size != (S, S) else a, np.float32) / 255
def one(k):
    n, size, mean, sat, con, even = L[k]; c = lin(im(f'{src}/{n}_diffuse.jpg')); w = np.array([.2126, .7152, .0722], np.float32); l = c @ w; low = slow(l, 7); c *= ((l.mean() / low) ** even)[..., None]
    lowc = np.stack([slow(c[..., i], 6) for i in range(3)], 2); c *= (c.mean((0, 1)) / lowc) ** (even * .5); l = c @ w; c = l[..., None] + (c - l[..., None]) * sat; c = np.maximum(c, 1e-4); m = c.mean((0, 1)); c = m * (c / m) ** con; c *= np.array(mean) / c.mean((0, 1))
    nr = im(f'{src}/{n}_nor_gl.jpg'); r = im(f'{src}/{n}_rough.jpg', 'L'); h = im(f'{src}/{n}_displacement.jpg', 'L'); lo, hi = np.percentile(h, [.5, 99.5]); h = np.clip((h - lo) / (hi - lo), 0, 1)
    Image.fromarray((np.clip(enc(c), 0, 1) * 255 + .5).astype('u1')).save(f'{out}/{k:02d}_c.webp', quality=80, method=5); sheet = np.block([[nr[..., 0], nr[..., 1]], [h, r]]); Image.fromarray((np.clip(sheet, 0, 1) * 255 + .5).astype('u1')).save(f'{out}/{k:02d}_m.webp', quality=66, method=4); return n, size, c.mean((0, 1)).round(3), r.mean().round(2)
if __name__ == '__main__':
    with ProcessPoolExecutor(2) as ex:
        for r in ex.map(one, [int(a) for a in sys.argv[3:]] or range(len(L))): print(*r)
