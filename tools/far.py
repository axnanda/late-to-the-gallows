# Builds the 28 km backdrop around the map from the same public elevation data: height, sun and sky shading.
# Usage: python tools/far.py <folder holding H15.npz and H12.npy>   (after tools/terrain.py; does not move start, site or roads)
import sys, json, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image
src = sys.argv[1]; T = 'assets/terrain/'; j = json.load(open(T + 'terrain.json')); mpp = float(np.load(src + '/H15.npz')['mpp'])
F = np.load(src + '/H12.npy'); M12 = mpp * 8; cx, cy = (9818 + 640 / 256) / 8 - 1225, (11940 + 1400 / 256) / 8 - 1490; B, BH = 769, 14000.
bx = np.linspace(-BH, BH, B); X, Z = np.meshgrid(bx, bx); far = map_coordinates(gaussian_filter(F, .5), [cy * 256 + Z / M12, cx * 256 + X / M12], order=3, mode='nearest')
n, half = j['n'], j['half']; near = np.fromfile(T + 'height.bin', '<u2').reshape(n, n) / 65535 * (j['max'] - j['min']) + j['min']
inside = np.clip((half - np.maximum(abs(X), abs(Z))) / 40, 0, 1)                    # the detailed map wins inside its own square
far = far * (1 - inside) + inside * map_coordinates(near, [(Z + half) / j['cell'], (X + half) / j['cell']], order=1, mode='nearest')
lo, hi = float(far.min()), float(far.max()); np.round((far - lo) / (hi - lo) * 65535).astype('<u2').tofile(T + 'far.bin')
j['far'] = {'n': B, 'half': BH, 'min': lo, 'max': hi}; json.dump(j, open(T + 'terrain.json', 'w'))
# sun and sky visibility, marching the horizon (sun direction must match src/gfx.js)
az, el = np.radians(222), np.radians(12.88); c = 2 * BH / (B - 1); top = far + 12
def horizon(a, reach):
    m = np.full(far.shape, -9.)
    for d in np.geomspace(c, reach, 60):
        s = map_coordinates(top, [(Z - np.cos(a) * d + BH) / c, (X + np.sin(a) * d + BH) / c], order=1, mode='nearest'); m = np.maximum(m, (s - top) / d)
    return m
sun = np.clip((np.tan(el) - horizon(az, 9000)) / .03 + .5, 0, 1); sky = np.mean([1 - np.sin(np.arctan(np.maximum(horizon(a, 2500), 0))) for a in np.arange(8) * np.pi / 4], 0)
Image.fromarray(np.dstack([sun * 255, np.clip(sky, 0, 1) * 255, sun * 0]).astype('u1')).save(T + 'far.jpg', quality=88); print(lo, hi, 'sunlit', sun.mean(), 'sky', sky.min())
